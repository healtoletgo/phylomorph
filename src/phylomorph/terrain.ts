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
export const MATTER = { snowLine: 1750, rockSlope: [44, 56], snowSlope: [34, 48], greenTop: [300, 750] } as const;

export const GLSL_TERRAIN = /* glsl */ `
uniform float uLand;
// the shape's tuning values: constants (1.0 = as designed; spread 1, gully detail 200 m) unless a page defines SHAPE_UNIFORMS
#ifdef SHAPE_UNIFORMS
uniform float uHeight, uDistance, uConcave, uSpread, uGullies, uDetail, uSpurs;
#else
const float uHeight = 1.0, uDistance = 1.0, uConcave = 2.4, uSpread = 1.0, uGullies = 1.0, uDetail = 200.0, uSpurs = 1.0;
#endif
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
// the land is placed forms, one per cell, chosen by the cell's number (hash of cell and land stream, like grad)
float rnd(ivec2 c, uint st, uint k) { return float(uhash(uvec2(c) + uvec2(st * 7919u + k * 104729u, uint(uLand) + k * 31u)) >> 8u) / 16777216.0; }
float smaxK(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return max(a, b) + h * h * k * 0.25 * clamp(min(a, b) / (0.3 * k), 0.0, 1.0);
}
float coast(vec2 p);
float knollAt(float R, float inland);
// one peak: n planar faces, each at its own reach (0.6 to 1.6), the point bent by a slow arc so ridges curve; the sides fall in concave sweeps (power p)
float pyr(vec2 q, float H, float r, float rot, int n, float sd) {
  q += r * 0.22 * vec2(sin(q.y / r * 1.7 + sd), sin(q.x / r * 1.3 + sd * 1.7));
  float f = -1e9;
  for (int k = 0; k < 5; k++) {
    if (k >= n) break;
    float a = rot + 6.2831853 * float(k) / float(n);
    float reach = 0.6 + uSpread * fract(sin(sd * 12.9898 + float(k) * 78.233) * 43758.5453);
    f = max(f, dot(q, vec2(cos(a), sin(a))) / reach);
  }
  return H * pow(max(1.0 - f / r, 0.0), uConcave);
}
// a spur: a ridge running down a face from the summit in a long arc (bend), a crease between two planes with concave fall-off,
// its two sides unequal (asym), so one reads lit and the other shaded. a is its direction, L its length, w its half-width
float spur(vec2 q, float H, float L, float a, float bend, float w, float asym) {
  vec2 d = vec2(cos(a), sin(a));
  float along = dot(q, d);
  float t = along / L;
  if (t <= 0.0 || t >= 1.0) return 0.0;
  float u = dot(q, vec2(-d.y, d.x)) - bend * L * t * t;
  float wt = w * (1.0 - 0.3 * t);
  float k = max(1.0 - abs(u) / (u > 0.0 ? wt * asym : wt / asym), 0.0);
  return uSpurs * H * pow(1.0 - t, 1.5) * k * k;
}
// peaks: one massif per cell, as in the guide: a dominant peak (1.0), three secondaries (0.6 to 0.75) staggered around it, and two front ridges
// (0.35 to 0.5) toward the eye; max() of faces keeps ridgelines sharp. One band of the ring.
float peaks(vec2 p, float cell, uint st, float r0, float r1, float h0, float hs, float eMin, inout float best, inout float top) {
  vec2 g = p / cell; ivec2 ic = ivec2(floor(g));
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 c = ic + ivec2(i, j);
    vec2 ctr = (vec2(c) + 0.5 + 0.7 * (vec2(rnd(c, st, 1u), rnd(c, st, 2u)) - 0.5)) * cell;
    float rc = length(ctr);
    float env = smoothstep(r0 * uDistance, r0 * uDistance + 1500.0, rc) * (1.0 - smoothstep(r1 * uDistance - 1500.0, r1 * uDistance, rc));
    env *= step(eMin, rnd(c, st, 9u));
    if (env <= 0.0) continue;
    float H = uHeight * (h0 + hs * rnd(c, st, 3u)) * (0.5 + 0.5 * env);
    float r = H * (1.7 + 0.3 * rnd(c, st, 4u));
    vec2 q = p - ctr;
    if (dot(q, q) > 6.0 * r * r) continue;
    float rot = 6.2831853 * rnd(c, st, 6u);
    float sd = 10.0 * rnd(c, st, 7u);
    float h = pyr(q, H, r, rot, 4, sd);
    for (int k = 0; k < 4; k++) {
      uint kk = 60u + uint(k) * 4u;
      float a = rot + 6.2831853 * (float(k) + 0.4 * (rnd(c, st, kk) - 0.5)) / 4.0 + 0.6;
      h = max(h, spur(q, H * (0.8 + 0.15 * rnd(c, st, kk + 1u)), 1.8 * r, a, (rnd(c, st, kk + 2u) - 0.5) * 0.8, 0.45 * H, 1.3));
    }
    vec2 toEye = -ctr / rc;
    float ae = atan(toEye.y, toEye.x);
    for (int k = 0; k < 3; k++) {
      uint kk = 20u + uint(k) * 4u;
      float a = rot + 6.2831853 * (float(k) + 0.3 * rnd(c, st, kk)) / 3.0;
      float Hs = H * (0.6 + 0.15 * rnd(c, st, kk + 1u));
      float d = H * (0.8 + 0.4 * rnd(c, st, kk + 2u));
      vec2 qs = q - d * vec2(cos(a), sin(a));
      h = max(h, pyr(qs, Hs, Hs * 1.7, rot + 1.7 * float(k), 3, sd + 1.0 + float(k)));
      for (int m = 0; m < 2; m++)
        h = max(h, spur(qs, Hs * 0.9, 2.2 * Hs, a + (float(m) - 0.5) * 2.4 + 0.5 * rnd(c, st, kk + 3u), (rnd(c, st, kk + 3u) - 0.5) * 0.6, 0.45 * Hs, 1.3));
    }
    for (int k = 0; k < 2; k++) {
      uint kk = 40u + uint(k) * 4u;
      float a = ae + (float(k) - 0.5) * 1.1 + 0.4 * (rnd(c, st, kk) - 0.5);
      float Hf = H * (0.35 + 0.15 * rnd(c, st, kk + 1u));
      float d = H * (1.4 + 0.5 * rnd(c, st, kk + 2u));
      h = max(h, pyr(q - d * vec2(cos(a), sin(a)), Hf, Hf * 2.2, rot + 0.9 * float(k), 3, sd + 5.0 + float(k)));
    }
    if (h > best) { best = h; top = H; }
  }
  return best;
}
float allPeaks(vec2 p, out float top) {
  float best = 0.0; top = 1.0;
  // three ranges in depth: the nearer lower and fewer, the farther taller; dominant peaks stand about 18 to 25 degrees up, the front ridges 6 to 9
  peaks(p, 3600.0, 110u, 4200.0, 7500.0, 550.0, 200.0, 0.1, best, top);
  peaks(p, 4800.0, 120u, 6500.0, 10500.0, 1100.0, 500.0, 0.08, best, top);
  peaks(p, 6200.0, 100u, 9500.0, 14500.0, 2300.0, 800.0, 0.1, best, top);
  return best;
}
// erosion gullies: per octave, scattered points each carry a sharp-crested stripe across the local slope (so crests run downhill); each octave's own
// slope adds to the one the next sees, so the gullies branch. Returns (height, d/dx, d/dz) for one octave, height in -1..1
vec3 gullyOct(vec2 p, vec2 slope, float wl, uint st) {
  float len = length(slope);
  vec2 perp = len > 1e-4 ? vec2(-slope.y, slope.x) / len : vec2(1.0, 0.0);
  float cs = 2.0 * wl, freq = 6.2831853 / wl;
  ivec2 ic = ivec2(floor(p / cs));
  float sv = 0.0, sw = 0.0; vec2 sd = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 c = ic + ivec2(i, j);
    vec2 pt = (vec2(c) + 0.5 + 0.8 * (vec2(rnd(c, st, 1u), rnd(c, st, 2u)) - 0.5)) * cs;
    vec2 q = p - pt;
    float w = exp(-dot(q, q) / (0.45 * cs * cs));
    float ph = dot(q, perp) * freq + 6.2831853 * rnd(c, st, 3u);
    float s = sin(ph);
    sv += w * (1.0 - 2.0 * abs(s));
    sd += w * (-2.0 * sign(s) * cos(ph) * freq) * perp;
    sw += w;
  }
  return vec3(sv, sd) / max(sw, 1e-4);
}
// three octaves (900, 420, 200 m), the finest dropped where the land's grid (rows 2.5% of the distance apart) could not show it
float gullies(vec2 p, vec2 slope, float R) {
  float h = 0.0;
  float wl = 900.0;
  for (int k = 0; k < 3; k++) {
    float fade = smoothstep(R * 0.04, R * 0.08, wl);
    float amp = 0.11 * uGullies * wl * fade;
    vec3 o = gullyOct(p, slope, wl, 200u + uint(k));
    h += amp * o.x;
    slope += amp * o.yz;
    wl *= sqrt(uDetail / 900.0);
  }
  return h;
}
// hills: one dome per cell, stretched along a random turn, 0.12 to 0.2 of its radius high, smooth-maxed with its neighbours
float hills(vec2 p, float cell, uint st) {
  vec2 g = p / cell; ivec2 ic = ivec2(floor(g));
  float acc = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 c = ic + ivec2(i, j);
    vec2 ctr = (vec2(c) + 0.5 + 0.6 * (vec2(rnd(c, st, 1u), rnd(c, st, 2u)) - 0.5)) * cell;
    float r = cell * (0.6 + 0.4 * rnd(c, st, 3u));
    float H = r * (0.15 + 0.1 * rnd(c, st, 4u));
    // seen from the eye a crest lies below the horizon by an angle that shrinks with distance: near swells under the view, far ones stacking up
    float Rc = length(ctr);
    float room = Rc * mix(-0.02, 0.045, smoothstep(0.0, 6000.0, Rc)) - knollAt(Rc, 1.0);
    H = min(H, max(room, 0.0)) * smoothstep(100.0, 250.0, Rc);
    float a = 3.14159 * rnd(c, st, 5u);
    vec2 q = p - ctr;
    q = vec2(dot(q, vec2(cos(a), sin(a))) / 1.25, dot(q, vec2(-sin(a), cos(a))) * 1.25);
    float d2 = dot(q, q) / (r * r);
    if (d2 >= 1.0 || H <= 0.0) continue;
    float t = 1.0 - d2;
    acc = smaxK(acc, H * t * t, 0.3 * H);
  }
  return acc;
}
// how far past the shore p lies (metres, negative on land): a broad tilt (low toward the north-east, high toward the range)
// bent by continental noise at three scales: the one coast, bays and headlands, and the sea is where this is above zero
float coast(vec2 p) {
  // no sea for now: the land is a plain ringed with mountains (the bay below is kept for when the sea comes back)
  return -1e4;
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
  float knoll = knollAt(R, inland);
  // hills: cells grow with distance (300 m near, 900 m, 2.2 km by the foothills), each scale fading in and out
  float wA = 1.0 - smoothstep(500.0, 1400.0, R);
  float wB = smoothstep(400.0, 1000.0, R) * (1.0 - smoothstep(3000.0, 6000.0, R));
  float wC = smoothstep(2500.0, 5000.0, R);
  float hl = 0.0;
  if (wA > 0.0) hl += wA * hills(p, 520.0, 11u) * smoothstep(30.0, 300.0, R);
  if (wB > 0.0) hl += wB * hills(p, 1300.0, 12u);
  if (wC > 0.0) hl += wC * hills(p, 3000.0, 13u) * (1.0 + 0.4 * smoothstep(3000.0, 9000.0, p.y));
  hl *= tame * min(1.0, inland * 8.0);
  // peaks: coarse cells over the range's envelope, with a little gully detail fading toward the summit
  float top;
  float pk = allPeaks(p, top);
  float range = max(pk, 0.0) * inland;
  // gullies on the faces: the slope of the massifs, none on the flat plain, fading to clean summits
  if (pk > 20.0) {
    vec2 e = vec2(40.0, 0.0);
    float tp = 1.0;
    vec2 g = vec2(allPeaks(p + e.xy, tp) - allPeaks(p - e.xy, tp), allPeaks(p + e.yx, tp) - allPeaks(p - e.yx, tp)) / 80.0;
    float steep = smoothstep(0.08, 0.5, length(g));
    float clean = 1.0 - smoothstep(0.78, 0.98, pk / top);
    range += gullies(p, g, R) * steep * clean * smoothstep(20.0, 200.0, pk) * inland;
  }
  // for now the plain is flat and the mountains alone stand on it (the knoll, hills and tilt above are kept, unused)
  return range + 0.0 * (knoll + hl + lift);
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
  // for now no snow, and rock is simply what stands above the plain (the mountains' shape is worked on alone)
  snow = 0.0; rock = smoothstep(20.0, 80.0, h);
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
