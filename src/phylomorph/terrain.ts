// The land's one height function (design 17), as GLSL, and the GPU pass that renders it into a float texture on the compression's
// grid: rows by radius (fine near the eye, the spacing growing with distance), columns by angle. Real metres, x east, z south
// (s = z is the distance toward the range); the height is above where the person stands, and the sea is SEA below it.
// The form is three scales of one field, each from its own sub-stream of the land's number: the meadow's rolling swells, the
// foothills, the range (ridged noise, domain warped, with its slopes' own derivatives cutting the gullies). Matter (snow, rock,
// meadow) is read from height and slope; the texture carries (height, normal x, normal z, meadow share).

import { numberOf } from '../ink/number.ts';
import { HORIZON } from '../ink/space.ts';

export const FAR = HORIZON;
export const AROUND = 720;
export const GROWTH = 1.025;
export const FIRST = 0.06;
export const SEA = -90;

/** the grid's radii: 0, then FIRST growing by GROWTH, ending at FAR */
export function radii(): number[] {
  const r = [0];
  for (let R = FIRST; R < FAR; R *= GROWTH) r.push(R);
  r.push(FAR);
  return r;
}
export const ROWS = radii().length;

/** the land's stream as the whole number the shader hashes with: from the world's number, never from another part's */
export function landStream(): number {
  return Math.floor(numberOf('land')() * 65536);
}

/** the form's constants, in one place for the shader and the readers */
export const MATTER = { snowLine: 3500, rockSlope: [40, 52], snowSlope: [26, 38], greenTop: [1500, 2300] } as const;

export const GLSL_TERRAIN = /* glsl */ `
uniform float uLand;
const float SEA = ${SEA.toFixed(1)};
const float GROWTH = ${GROWTH.toFixed(4)};
const float FIRST = ${FIRST.toFixed(4)};
const float FARR = ${FAR.toFixed(1)};
const float AROUND = ${AROUND.toFixed(1)};
uint uhash(uvec2 q) {
  q = q * 1664525u + 1013904223u;
  q.x += q.y * 1664525u; q.y += q.x * 1664525u;
  q ^= q >> 16u;
  q.x += q.y * 1664525u; q.y += q.x * 1664525u;
  q ^= q >> 16u;
  return q.x ^ q.y;
}
vec2 grad(vec2 i, uint st) {
  uint h = uhash(uvec2(ivec2(i)) + uvec2(st * 7919u, uint(uLand)));
  float a = float(h >> 8u) * (6.2831853 / 16777216.0);
  return vec2(cos(a), sin(a));
}
// gradient noise (-0.7..0.7) and its derivative, in cells
vec3 gn(vec2 p, uint st) {
  vec2 i = floor(p), f = p - i;
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  vec2 ga = grad(i, st), gb = grad(i + vec2(1, 0), st), gc = grad(i + vec2(0, 1), st), gd = grad(i + vec2(1, 1), st);
  float va = dot(ga, f), vb = dot(gb, f - vec2(1, 0)), vc = dot(gc, f - vec2(0, 1)), vd = dot(gd, f - vec2(1, 1));
  float k = va - vb - vc + vd;
  float v = va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * k;
  vec2 d = ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd) + du * (u.yx * k + vec2(vb, vc) - va);
  return vec3(v, d);
}
const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);
// rounded swells: octaves of gradient noise
float swells(vec2 p, uint st, int octaves) {
  float s = 0.0, a = 1.0;
  for (int k = 0; k < 4; k++) {
    if (k >= octaves) break;
    s += a * gn(p, st + uint(k)).x;
    p = TURN * p * 2.03 + 17.0; a *= 0.5;
  }
  return s;
}
// the range: broad massifs (domes about 9 km across) carrying ridged noise, whose own slope damps each octave (gullies and
// flutes), after a domain warp. Five octaves, the finest about 600 m: no single-texel spires, sharp arêtes on broad bases.
float alpine(vec2 p) {
  vec2 w = p + 2200.0 * vec2(gn(p / 11000.0, 80u).x, gn(p / 11000.0 + 3.0, 81u).x);
  float dome = clamp(0.55 + 1.2 * gn(w / 9000.0, 82u).x, 0.0, 1.0);
  dome = dome * dome * (3.0 - 2.0 * dome);
  vec2 q = w / 9500.0;
  float a = 0.0, b = 1.0; vec2 d = vec2(0.0);
  for (int k = 0; k < 3; k++) {
    vec3 n = gn(q, 90u + uint(k));
    float r = 1.0 - abs(n.x) * 1.414;
    d += -sign(n.x) * n.yz * 1.414 * 0.3;
    a += b * pow(max(r, 0.0), 1.25) / (1.0 + dot(d, d));
    q = TURN * q * 2.07 + 31.0; b *= 0.42;
  }
  return (0.3 + 0.8 * dome) * a / 1.5;
}
// how far past the shore p lies (metres, negative on land): a broad tilt (low toward the north-east, high toward the range)
// bent by continental noise at three scales: the one coast, bays and headlands, and the sea is where this is above zero
float coast(vec2 p) {
  // the sea is a bay opening east: a curve (the shore bows away on both sides), headlands and a beach line bending it
  float tilt = 0.95 * p.x - 380.0 - p.y * p.y / 3200.0;
  return tilt + 1400.0 * gn(p / 5200.0 + 5.0, 70u).x + 420.0 * gn(p / 1700.0, 71u).x + 90.0 * gn(p / 520.0, 72u).x;
}
// the crown: the ground falls from the eye's spot at once, convex: grade about 2% at 10 m, 10 to 12% by 100 to 200 m, then eases to a bowl
float knollAt(float R, float inland) {
  inland = min(1.0, inland * 8.0);
  float fall = 0.12 * (R - 55.0 * (1.0 - exp(-R / 55.0)));
  return -45.0 * (1.0 - exp(-fall / 45.0)) * inland;
}
float rawLand(vec2 p, float R, float inland) {
  float tame = (0.3 + 0.7 * inland) * (1.0 - 0.85 * smoothstep(0.0, 700.0, p.x));
  float lift = 36.0 * inland - 320.0 * smoothstep(30.0, 800.0, p.x);
  // the meadow: swells 300 to 1000 m across, rolling 20 to 120 m; fine cover fades with distance
  float m = 380.0 * swells(p / 1500.0, 10u, 2) * tame * smoothstep(80.0, 500.0, R);
  // the knoll: the eye stands on flat ground that falls away, smooth, some 60 m by 900 m out, into a bowl
  float knoll = knollAt(R, inland);
  // dunes in the bowl: long smooth swells, height 0.12 of width, crests running as lines (stretched along y); wavelength
  // grows with distance: near 120 m, middle 350 m, far 1100 m, each fading in and out
  vec2 dp = vec2(p.x / 3.0, p.y) + 300.0;
  float dn = 30.0 * gn(dp / 120.0, 20u).x * smoothstep(25.0, 90.0, R) * (1.0 - smoothstep(250.0, 700.0, R));
  float dm = 90.0 * gn(dp / 350.0 + 5.0, 21u).x * smoothstep(100.0, 300.0, R) * (1.0 - smoothstep(1200.0, 2500.0, R));
  float df = 260.0 * gn(dp / 1100.0 + 9.0, 22u).x * smoothstep(700.0, 1500.0, R) * (1.0 - smoothstep(4000.0, 7000.0, R));
  float dunes = (dn + dm + df) * min(1.0, inland * 8.0);
  // the foothills: long ridges running along the range, 300 to 900 m
  float s = p.y;
  vec2 fp = vec2(p.x / 1.8, p.y) / 2600.0;
  float foot = (0.55 + swells(fp, 40u, 2)) * (450.0 + 550.0 * smoothstep(3000.0, 10000.0, s));
  foot *= smoothstep(1200.0, 5500.0, s) * inland * (1.0 - 0.9 * smoothstep(0.0, 1200.0, p.x));
  // the range: peaks to 4 km standing behind the foothills, easing toward the sea
  float env = smoothstep(8500.0, 14500.0, s) * (1.0 - 0.6 * smoothstep(0.0, 5000.0, p.x));
  float range = 4000.0 * pow(alpine(p), 1.3) * env * inland;
  // the ring: high hills and low ranges standing round to the west and north (the eye in a valley), dropping toward the sea
  float ringAt = 0.5 + 0.5 * gn(p / 7000.0 + 9.0, 50u).x * 1.4;
  float ring = (250.0 + 450.0 * clamp(ringAt, 0.0, 1.0) + 350.0 * clamp(0.5 + swells(p / 4500.0, 52u, 2), 0.0, 1.0)) * smoothstep(2500.0, 9000.0, R) * inland * smoothstep(8000.0, 12500.0, -coast(p));
  // rolling hills: broad smooth rolls 700 m to 2 km, rising with distance so line after line stands over the one in front
  float roll = (110.0 + 300.0 * smoothstep(600.0, 7000.0, R)) * swells(vec2(p.x / 2.0, p.y) / 2000.0 + 70.0, 30u, 2) * tame * smoothstep(300.0, 1800.0, R);
  roll += 160.0 * smoothstep(1500.0, 9000.0, R) * swells(vec2(p.x, p.y * 1.4) / 1700.0 + 40.0, 34u, 1) * tame;
  // the far range: taller and farther than the first, behind it; snow comes from its height
  float farEnv = smoothstep(14500.0, 18500.0, R) * smoothstep(6000.0, 12000.0, -coast(p)) * inland;
  float farRange = 3300.0 * pow(alpine(p * 0.8 + 40000.0), 1.3) * farEnv;
  return m + knoll + dunes + foot + range + lift + ring + roll + farRange;
}
float kept(float x, float f) { return 0.5 * (x + f + sqrt((x - f) * (x - f) + 100.0)); }
float terrainHeight(vec2 p) {
  float R = length(p);
  float d = coast(p);
  float inland = smoothstep(0.0, 1500.0, -d);
  float homeIn = smoothstep(0.0, 1500.0, -coast(vec2(0.0)));
  float home = rawLand(vec2(0.0), 0.0, homeIn);
  float land = rawLand(p, R, inland) - home;
  // no pools inland: the hollows are smoothly kept above the sea
  land = kept(land, SEA + 1.0 + 7.0 * inland) - kept(0.0, SEA + 1.0 + 7.0 * homeIn);
  float shore = smoothstep(-260.0, -8.0, d);
  float bed = SEA + 0.8 - 60.0 * (1.0 - exp(-max(d, 0.0) / 2000.0));
  return mix(land, bed, shore);
}
// matter from height and slope: (snow, rock, meadow) shares
vec3 matterAt(float h, float ny, vec2 p) {
  float deg = degrees(acos(clamp(ny, 0.0, 1.0)));
  float line = ${MATTER.snowLine.toFixed(1)} + 380.0 * gn(p / 1700.0, 60u).x;
  float high = smoothstep(line - 120.0, line + 320.0, h);
  float snow = high * (1.0 - smoothstep(${MATTER.snowSlope[0].toFixed(1)}, ${MATTER.snowSlope[1].toFixed(1)}, deg));
  float rock = max(smoothstep(${MATTER.rockSlope[0].toFixed(1)}, ${MATTER.rockSlope[1].toFixed(1)}, deg), smoothstep(${MATTER.greenTop[0].toFixed(1)}, ${MATTER.greenTop[1].toFixed(1)}, h)) * (1.0 - snow);
  return vec3(snow, rock, max(0.0, 1.0 - snow - rock));
}
float radiusOfRow(float i) { return i < 0.5 ? 0.0 : min(FARR, FIRST * pow(GROWTH, i - 1.0)); }
float rowOfRadius(float R) { return R <= FIRST ? R / FIRST * 1.0 : min(1.0 + log(R / FIRST) / log(GROWTH), float(${ROWS - 1})); }
`;

const VS = `#version 300 es
void main() { gl_Position = vec4(float((gl_VertexID << 1) & 2) * 2.0 - 1.0, float(gl_VertexID & 2) * 2.0 - 1.0, 0.0, 1.0); }`;
const FS = `#version 300 es
precision highp float; precision highp int;
${GLSL_TERRAIN}
out vec4 o;
void main() {
  float i = floor(gl_FragCoord.y), j = floor(gl_FragCoord.x);
  float R = radiusOfRow(i), a = j / AROUND * 6.2831853;
  vec2 p = R * vec2(cos(a), sin(a));
  float e = max(0.03, R * 0.0125);
  float h = terrainHeight(p);
  float hx = terrainHeight(p + vec2(e, 0.0)) - terrainHeight(p - vec2(e, 0.0));
  float hz = terrainHeight(p + vec2(0.0, e)) - terrainHeight(p - vec2(0.0, e));
  vec3 n = normalize(vec3(-hx, 2.0 * e, -hz));
  o = vec4(h, n.x, n.z, matterAt(h, n.y, p).z);
}`;

function compile(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const make = (type: number, src: string): WebGLShader => {
    const s = gl.createShader(type) as WebGLShader;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`terrain shader: ${gl.getShaderInfoLog(s)}`);
    return s;
  };
  const p = gl.createProgram() as WebGLProgram;
  gl.attachShader(p, make(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`terrain link: ${gl.getProgramInfoLog(p)}`);
  return p;
}

export { compile };

export interface Terrain {
  /** the height texture (RGBA32F, AROUND wide, ROWS tall: height, normal x, normal z, meadow) */
  texture: WebGLTexture;
  /** render the field for the land's stream (the world's number unless overridden) */
  build: () => void;
  /** the field's texels, read back once after a build */
  read: () => Float32Array;
  /** height under the person (0 by construction; the field is relative to it) */
  eyeHeight: () => number;
  /** places for trees: x, y, z in metres, in hollows and on the gentle lower slopes of the meadow, from the world's trees stream */
  treePlaces: (count: number) => { x: number; y: number; z: number }[];
}

export function terrain(gl: WebGL2RenderingContext): Terrain {
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('terrain needs float render targets');
  const program = compile(gl, VS, FS);
  const texture = gl.createTexture() as WebGLTexture;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, AROUND, ROWS);
  for (const [k, v] of [
    [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
    [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
    [gl.TEXTURE_WRAP_S, gl.REPEAT],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const)
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  const fbo = gl.createFramebuffer() as WebGLFramebuffer;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  let data: Float32Array | null = null;
  const build = (): void => {
    const was = gl.getParameter(gl.VIEWPORT) as Int32Array;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, AROUND, ROWS);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.SCISSOR_TEST);
    gl.useProgram(program);
    gl.uniform1f(gl.getUniformLocation(program, 'uLand'), landStream());
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(was[0] ?? 0, was[1] ?? 0, was[2] ?? 0, was[3] ?? 0);
    data = null;
  };
  const read = (): Float32Array => {
    if (data) return data;
    const out = new Float32Array(AROUND * ROWS * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.readPixels(0, 0, AROUND, ROWS, gl.RGBA, gl.FLOAT, out);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    data = out;
    return out;
  };
  const eyeHeight = (): number => read()[0] ?? 0;
  const treePlaces = (count: number): { x: number; y: number; z: number }[] => {
    const d = read();
    const rs = radii();
    const pick = numberOf('trees');
    const out: { x: number; y: number; z: number }[] = [];
    const at = (i: number, j: number): number => d[(i * AROUND + ((j + AROUND) % AROUND)) * 4] ?? 0;
    for (let tries = 0; out.length < count && tries < count * 60; tries++) {
      const i = 20 + Math.floor(pick() * (ROWS - 120));
      const j = Math.floor(pick() * AROUND);
      const k = (i * AROUND + j) * 4;
      const ny = Math.sqrt(Math.max(0, 1 - (d[k + 1] ?? 0) ** 2 - (d[k + 2] ?? 0) ** 2));
      const hollow = (at(i - 3, j) + at(i + 3, j) + at(i, j - 3) + at(i, j + 3)) / 4 - at(i, j);
      const R = rs[i] ?? 0;
      if ((d[k + 3] ?? 0) < 0.95 || ny < 0.94 || at(i, j) < 1 || at(i, j) > 700 || hollow < -0.002 * R) continue;
      const a = (j / AROUND) * Math.PI * 2;
      out.push({ x: R * Math.cos(a), y: at(i, j), z: R * Math.sin(a) });
    }
    return out;
  };
  return { texture, build, read, eyeHeight, treePlaces };
}
