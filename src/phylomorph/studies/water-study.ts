// water-study.html: a river in a winding channel, simulated live. The behaviour is the point: the scheme (water-sim.ts) is a
// textbook central-upwind shallow-water solver on the GPU, the ground (water-ground.ts) an irregular channel in a meadow.
// The picture is plain on purpose: earth, grass and rock; the water a mesh at bed + depth, its normal from the simulated
// surface, reflecting a sky and the banks; faint streaks carried by the simulated velocity.
// Hash: #flow=100 (m3/s) &surge=0..1 &seed=3 &cell=1 (metres; 0.5 for a finer grid) &yaw= &pitch= &dist= &x= &y=
import { FALL, LX, LY, makeGround, steadyStart, stream } from './water-ground.ts';
import { FS_REDUCE, FS_STAGE1, FS_STAGE2, FS_SURFACE, VS_FULL } from './water-sim.ts';

declare const __BUILT__: string;

const $ = <T extends HTMLElement>(id: string): T => {
  const e = document.getElementById(id);
  if (!e) throw new Error(`the page has no #${id}`);
  return e as T;
};
const logEl = $<HTMLPreElement>('log');
const lines: string[] = [];
/** a line in the page's messages (the one place this page shows what went wrong or what it did instead) */
function note(msg: string): void {
  const t = new Date().toLocaleTimeString();
  lines.push(`${t} ${msg}`);
  while (lines.length > 6) lines.shift();
  logEl.textContent = lines.join('\n');
}
function problem(msg: string, err?: unknown): void {
  // biome-ignore lint/suspicious/noConsole: the page's messages log also goes to the console
  console.error(msg, err);
  note(`ERROR ${msg}${err ? `: ${err instanceof Error ? err.message : String(err)}` : ''}`);
}
window.addEventListener('error', (e) => problem('uncaught', e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => problem('unhandled rejection', e.reason));

const hash = new URLSearchParams(location.hash.slice(1));
const num = (k: string, d: number): number => {
  const v = Number(hash.get(k) ?? Number.NaN);
  return Number.isNaN(v) ? d : v;
};

// ---- GL setup
const canvas = $<HTMLCanvasElement>('view');
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false }) as WebGL2RenderingContext | null;
if (!gl) throw new Error('no WebGL2 in this browser');
if (!gl.getExtension('EXT_color_buffer_float')) {
  problem(
    'EXT_color_buffer_float is missing: this browser cannot render to float textures, so the simulation cannot run',
  );
  throw new Error('EXT_color_buffer_float is missing');
}
const GL = gl;
function glCheck(what: string): void {
  const e = GL.getError();
  if (e) problem(`WebGL error ${e} after ${what}`);
}
function program(vs: string, fs: string, name: string): WebGLProgram {
  const mk = (type: number, src: string, kind: string) => {
    const s = GL.createShader(type) as WebGLShader;
    GL.shaderSource(s, src);
    GL.compileShader(s);
    if (!GL.getShaderParameter(s, GL.COMPILE_STATUS)) {
      const msg = `${name} ${kind} shader: ${GL.getShaderInfoLog(s)}`;
      problem(msg);
      throw new Error(msg);
    }
    return s;
  };
  const p = GL.createProgram() as WebGLProgram;
  GL.attachShader(p, mk(GL.VERTEX_SHADER, vs, 'vertex'));
  GL.attachShader(p, mk(GL.FRAGMENT_SHADER, fs, 'fragment'));
  GL.linkProgram(p);
  if (!GL.getProgramParameter(p, GL.LINK_STATUS)) {
    const msg = `${name} link: ${GL.getProgramInfoLog(p)}`;
    problem(msg);
    throw new Error(msg);
  }
  return p;
}
const locs = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
function loc(p: WebGLProgram, n: string): WebGLUniformLocation | null {
  let m = locs.get(p);
  if (!m) {
    m = new Map();
    locs.set(p, m);
  }
  if (!m.has(n)) m.set(n, GL.getUniformLocation(p, n));
  return m.get(n) ?? null;
}
const u1 = (p: WebGLProgram, n: string, v: number) => GL.uniform1f(loc(p, n), v);
const ui = (p: WebGLProgram, n: string, v: number) => GL.uniform1i(loc(p, n), v);
const u2i = (p: WebGLProgram, n: string, a: number, b: number) => GL.uniform2i(loc(p, n), a, b);
const u2 = (p: WebGLProgram, n: string, a: number, b: number) => GL.uniform2f(loc(p, n), a, b);
const u3 = (p: WebGLProgram, n: string, a: number, b: number, c: number) => GL.uniform3f(loc(p, n), a, b, c);

interface Target {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
}
function target(tw: number, th: number, data?: Float32Array): Target {
  const tex = GL.createTexture() as WebGLTexture;
  GL.bindTexture(GL.TEXTURE_2D, tex);
  GL.texImage2D(GL.TEXTURE_2D, 0, GL.RGBA32F, tw, th, 0, GL.RGBA, GL.FLOAT, data ?? null);
  GL.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MIN_FILTER, GL.NEAREST);
  GL.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MAG_FILTER, GL.NEAREST);
  GL.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE);
  GL.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE);
  const fbo = GL.createFramebuffer() as WebGLFramebuffer;
  GL.bindFramebuffer(GL.FRAMEBUFFER, fbo);
  GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, tex, 0);
  const st = GL.checkFramebufferStatus(GL.FRAMEBUFFER);
  if (st !== GL.FRAMEBUFFER_COMPLETE) {
    const msg = `a ${tw} x ${th} RGBA32F framebuffer is incomplete (status ${st})`;
    problem(msg);
    throw new Error(msg);
  }
  GL.bindFramebuffer(GL.FRAMEBUFFER, null);
  return { tex, fbo, w: tw, h: th };
}
function bind(unit: number, t: Target | null): void {
  GL.activeTexture(GL.TEXTURE0 + unit);
  GL.bindTexture(GL.TEXTURE_2D, t ? t.tex : null);
}

// ---- the ground and the state
const cellM = num('cell', 1);
const NX = Math.round(LX / cellM);
const NY = Math.round(LY / cellM);
const DX = LX / NX;
const seed = Math.round(num('seed', 3));
const ground = makeGround(seed, NX, NY);
const bedT = target(NX + 1, NY + 1, ground.corners);
const surfT = target(NX + 1, NY + 1);
const S = [target(NX, NY), target(NX, NY), target(NX, NY)];
let cur = 0;
const d0x = Math.ceil(NX / 8);
const d0y = Math.ceil(NY / 8);
const d1x = Math.ceil(d0x / 8);
const d1y = Math.ceil(d0y / 8);
const R0 = target(d0x, d0y);
const R1 = target(d1x, d1y);
const R2 = target(1, 1);
glCheck('targets');

const pStage1 = program(VS_FULL, FS_STAGE1, 'stage 1');
const pStage2 = program(VS_FULL, FS_STAGE2, 'stage 2');
const pReduce = program(VS_FULL, FS_REDUCE, 'reduce');
const pSurface = program(VS_FULL, FS_SURFACE, 'surface');

function fullscreen(p: WebGLProgram, out: Target): void {
  GL.useProgram(p);
  GL.bindFramebuffer(GL.FRAMEBUFFER, out.fbo);
  GL.viewport(0, 0, out.w, out.h);
  GL.disable(GL.DEPTH_TEST);
  GL.disable(GL.BLEND);
  GL.drawArrays(GL.TRIANGLES, 0, 3);
}
function simUniforms(p: WebGLProgram, dt: number, q: number): void {
  GL.useProgram(p);
  ui(p, 'uS', 0);
  ui(p, 'uB', 1);
  ui(p, 'uS0', 3);
  u2i(p, 'uN', NX, NY);
  u1(p, 'uDx', DX);
  u1(p, 'uDt', dt);
  u1(p, 'uQ', q);
}

// ---- flow and surge
let flow = 100; // m3/s, the slider's mean
let surge = 0;
const sliderToFlow = (s: number): number => (s <= 0 ? 0 : 10 ** (((s - 1) / 99) * Math.log10(2000)));
const flowToSlider = (q: number): number => (q < 1 ? 0 : 1 + (99 * Math.log10(q)) / Math.log10(2000));
const knots: [number, number][] = [];
const pulseRng = stream(seed * 31 + 5);
function pulse(t: number): number {
  // irregular pulses 3 to 20 s apart, alternately low (0 to 0.5 of the mean) and high (1.5 to 2): the mean is one
  while (!knots.length || (knots[knots.length - 1] as [number, number])[0] < t + 25) {
    const last = knots[knots.length - 1];
    const k = knots.length;
    const v = k % 2 ? 1.5 + 0.5 * pulseRng() : 0.5 * pulseRng();
    knots.push([last ? last[0] + 3 + 17 * pulseRng() : 0, v]);
  }
  let i = 0;
  while (i + 2 < knots.length && (knots[i + 1] as [number, number])[0] <= t) i++;
  const a = knots[i] as [number, number];
  const b = knots[i + 1] as [number, number];
  const f = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
  return a[1] + (b[1] - a[1]) * (f * f * (3 - 2 * f));
}
const inflow = (t: number): number => flow * (1 + surge * (pulse(t) - 1));

// ---- time stepping
const CFL = 0.22;
const CAP = num('cap', 40);
let simT = 0;
const stat = { substeps: 0, dt: 0, vmax: 0, wet: 0, volume: 0, speed: 1, capped: false as boolean };

function reset(): void {
  const s0 = steadyStart(ground, flow);
  GL.bindTexture(GL.TEXTURE_2D, (S[cur] as Target).tex);
  const data = new Float32Array(NX * NY * 4);
  for (let i = 0; i < NX * NY; i++) {
    data[i * 4] = s0[i * 4] as number;
    data[i * 4 + 1] = s0[i * 4 + 1] as number;
  }
  GL.texSubImage2D(GL.TEXTURE_2D, 0, 0, 0, NX, NY, GL.RGBA, GL.FLOAT, data);
  simT = 0;
  knots.length = 0;
  glCheck('reset');
}

const px = new Float32Array(4);
/** the diagnostics of the current state: [greatest wave speed, greatest speed, wet cells, volume] */
function measure(): [number, number, number, number] {
  bind(0, S[cur] as Target);
  bind(2, R2);
  simUniforms(pReduce, 0, 0);
  ui(pReduce, 'uR', 2);
  ui(pReduce, 'uFirst', 1);
  u2i(pReduce, 'uSrc', NX, NY);
  fullscreen(pReduce, R0);
  ui(pReduce, 'uFirst', 0);
  bind(2, R0);
  u2i(pReduce, 'uSrc', d0x, d0y);
  fullscreen(pReduce, R1);
  bind(2, R1);
  u2i(pReduce, 'uSrc', d1x, d1y);
  fullscreen(pReduce, R2);
  GL.bindFramebuffer(GL.FRAMEBUFFER, R2.fbo);
  GL.readPixels(0, 0, 1, 1, GL.RGBA, GL.FLOAT, px);
  const [a, v, w, h] = px as unknown as [number, number, number, number];
  if (!Number.isFinite(a) || !Number.isFinite(v)) {
    problem(`the state is not finite (wave speed ${a}, speed ${v}) at ${simT.toFixed(2)} s; resetting`);
    reset();
    return [1, 0, 0, 0];
  }
  return [a, v, w, h];
}

function step(dt: number): void {
  const q = inflow(simT);
  const i1 = (cur + 1) % 3;
  const i2 = (cur + 2) % 3;
  bind(0, S[cur] as Target);
  bind(1, bedT);
  simUniforms(pStage1, dt, q);
  fullscreen(pStage1, S[i1] as Target);
  bind(0, S[i1] as Target);
  bind(3, S[cur] as Target);
  simUniforms(pStage2, dt, q);
  fullscreen(pStage2, S[i2] as Target);
  cur = i2;
  simT += dt;
}

/** run the simulation for dtReal seconds of simulated time, in as many CFL-limited substeps as it takes (up to cap) */
function advance(dtReal: number, cap: number): void {
  bind(1, bedT);
  let left = dtReal;
  let n = 0;
  let last = 0;
  stat.capped = false;
  while (left > 1e-6 && n < cap) {
    const [a, v, w, h] = measure();
    stat.vmax = v;
    stat.wet = w / (NX * NY);
    stat.volume = h * DX * DX;
    const dt = Math.min((CFL * DX) / Math.max(a, 0.5), left, 0.1);
    for (let k = 0; k < 2 && left > 1e-6 && n < cap; k++) {
      const d = Math.min(dt, left);
      step(d);
      left -= d;
      n++;
      last = d;
    }
  }
  stat.substeps = n;
  stat.dt = last;
  if (left > 1e-6) {
    stat.capped = true;
    stat.speed = (dtReal - left) / dtReal;
  } else stat.speed = 1;
}

// ---- drawing
const COMMON_R = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uB;
uniform ivec2 uN;
uniform float uDx;
uniform mat4 uVP;
uniform vec3 uEye;
uniform vec2 uL;
const vec3 SUN = vec3(0.3939, -0.4924, 0.7754);
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return 0.5 * vn(p) + 0.25 * vn(p * 2.03 + 7.1) + 0.125 * vn(p * 4.1 + 3.3) + 0.0625 * vn(p * 8.3 + 1.7); }
vec3 sky(vec3 d) {
  float z = max(d.z, 0.0);
  vec3 c = mix(vec3(0.80, 0.86, 0.92), vec3(0.20, 0.40, 0.74), pow(z, 0.45));
  vec2 cp = d.xy / (d.z + 0.3) * 1.2;
  float cl = fbm(cp * 1.4 + 11.0);
  c = mix(c, vec3(1.0), smoothstep(0.52, 0.9, cl) * 0.6 * smoothstep(0.0, 0.25, d.z));
  float sd = max(dot(d, SUN), 0.0);
  c += vec3(1.0, 0.85, 0.6) * (pow(sd, 500.0) * 3.0 + pow(sd, 14.0) * 0.12);
  if (d.z < 0.0) c = mix(c, vec3(0.30, 0.36, 0.30), smoothstep(0.0, -0.25, d.z));
  return c;
}
vec3 palette(vec2 xy, vec2 mat, vec3 n) {
  float nz = fbm(xy * 0.4) * 0.7 + 0.3 * vn(xy * 1.7);
  vec3 grass = mix(vec3(0.22, 0.34, 0.11), vec3(0.38, 0.48, 0.18), nz);
  vec3 earth = mix(vec3(0.34, 0.25, 0.17), vec3(0.52, 0.43, 0.30), nz);
  vec3 rock = vec3(0.43, 0.42, 0.40) * (0.75 + 0.5 * nz);
  float meadow = smoothstep(0.15, 0.75, 1.0 - mat.x);
  float steep = smoothstep(0.8, 0.55, n.z);
  vec3 c = mix(earth, grass, meadow * (1.0 - 0.8 * steep));
  c = mix(c, rock, mat.y);
  float lit = max(dot(n, SUN), 0.0);
  return c * (0.38 + 0.2 * n.z + 0.75 * lit);
}
`;

const VS_SKY = `#version 300 es
out vec2 vP;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vP = p * 2.0 - 1.0;
  gl_Position = vec4(vP, 0.9999, 1.0);
}
`;
const FS_SKY = `${COMMON_R}
uniform vec3 uF, uRt, uUp;
uniform vec2 uTan;
in vec2 vP;
out vec4 o;
void main() { o = vec4(sky(normalize(uF + uRt * vP.x * uTan.x + uUp * vP.y * uTan.y)), 1.0); }
`;
const VS_TERRAIN = `${COMMON_R}
out vec3 vP; out vec3 vN; out vec2 vM;
vec4 cn(ivec2 k) { return texelFetch(uB, clamp(k, ivec2(0), uN), 0); }
void main() {
  int id = gl_VertexID, cell = id / 6, v = id % 6;
  ivec2 off = (v == 0 || v == 3) ? ivec2(0, 0) : (v == 1) ? ivec2(1, 0) : (v == 2 || v == 4) ? ivec2(1, 1) : ivec2(0, 1);
  ivec2 k = ivec2(cell % uN.x, cell / uN.x) + off;
  vec4 t = cn(k);
  vP = vec3(vec2(k) * uDx, t.x);
  float hx = cn(k + ivec2(1, 0)).x - cn(k - ivec2(1, 0)).x, hy = cn(k + ivec2(0, 1)).x - cn(k - ivec2(0, 1)).x;
  vN = normalize(vec3(-hx, -hy, 2.0 * uDx));
  vM = t.zw;
  gl_Position = uVP * vec4(vP, 1.0);
}
`;
const FS_TERRAIN = `${COMMON_R}
in vec3 vP; in vec3 vN; in vec2 vM;
out vec4 o;
void main() { o = vec4(palette(vP.xy, vM, normalize(vN)), 1.0); }
`;
const VS_WATER = `${COMMON_R}
uniform sampler2D uW;
out vec3 vP; out vec3 vN; out float vD; out vec2 vV;
vec4 sf(ivec2 k) { return texelFetch(uW, clamp(k, ivec2(0), uN), 0); }
void main() {
  int id = gl_VertexID, cell = id / 6, v = id % 6;
  ivec2 off = (v == 0 || v == 3) ? ivec2(0, 0) : (v == 1) ? ivec2(1, 0) : (v == 2 || v == 4) ? ivec2(1, 1) : ivec2(0, 1);
  ivec2 c = ivec2(cell % uN.x, cell / uN.x);
  float dm = max(max(sf(c).y, sf(c + ivec2(1, 0)).y), max(sf(c + ivec2(0, 1)).y, sf(c + ivec2(1, 1)).y));
  ivec2 k = c + off;
  vec4 t = sf(k);
  vP = vec3(vec2(k) * uDx, t.x);
  float hx = sf(k + ivec2(1, 0)).x - sf(k - ivec2(1, 0)).x, hy = sf(k + ivec2(0, 1)).x - sf(k - ivec2(0, 1)).x;
  vN = normalize(vec3(-hx, -hy, 2.0 * uDx));
  vD = t.y;
  vV = t.zw;
  gl_Position = dm < 0.003 ? vec4(2.0, 2.0, 2.0, 1.0) : uVP * vec4(vP, 1.0);
}
`;
const FS_WATER = `${COMMON_R}
uniform float uT;
in vec3 vP; in vec3 vN; in float vD; in vec2 vV;
out vec4 o;
float bedAt(vec2 xy) {
  vec2 g = clamp(xy / uDx, vec2(0.0), vec2(uN) - 1.0e-3);
  ivec2 i = ivec2(floor(g)); vec2 f = g - vec2(i);
  float a = texelFetch(uB, i, 0).x, b = texelFetch(uB, i + ivec2(1, 0), 0).x;
  float c = texelFetch(uB, i + ivec2(0, 1), 0).x, d = texelFetch(uB, i + ivec2(1, 1), 0).x;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
vec2 matAt(vec2 xy) {
  vec2 g = clamp(xy / uDx, vec2(0.0), vec2(uN) - 1.0e-3);
  ivec2 i = ivec2(floor(g)); vec2 f = g - vec2(i);
  vec2 a = texelFetch(uB, i, 0).zw, b = texelFetch(uB, i + ivec2(1, 0), 0).zw;
  vec2 c = texelFetch(uB, i + ivec2(0, 1), 0).zw, d = texelFetch(uB, i + ivec2(1, 1), 0).zw;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
// what the surface mirrors: the banks (the bed's own height field marched along the reflected ray), else the sky
vec3 mirror(vec3 P, vec3 R) {
  float t = 0.5;
  for (int i = 0; i < 30; i++) {
    vec3 q = P + R * t;
    if (q.x < 0.0 || q.y < 0.0 || q.x > uL.x || q.y > uL.y || q.z > 40.0) break;
    float b = bedAt(q.xy);
    if (q.z < b) {
      vec3 n = normalize(vec3(bedAt(q.xy - vec2(0.7, 0.0)) - bedAt(q.xy + vec2(0.7, 0.0)), bedAt(q.xy - vec2(0.0, 0.7)) - bedAt(q.xy + vec2(0.0, 0.7)), 1.4));
      return palette(q.xy, matAt(q.xy), n);
    }
    t += 0.7 + t * 0.12;
  }
  return sky(R);
}
float streaks(vec2 xy, vec2 v, float t) {
  float sp = length(v);
  if (sp < 0.15) return 0.0;
  vec2 d = v / sp, pp = vec2(-d.y, d.x);
  float T = 2.0, p0 = fract(t / T), p1 = fract(t / T + 0.5);
  float w0 = 1.0 - abs(2.0 * p0 - 1.0), w1 = 1.0 - w0;
  vec2 a = xy - v * p0 * T, b = xy - v * p1 * T + 17.0;
  float n0 = vn(vec2(dot(a, d) / 7.0, dot(a, pp) / 1.1)) * 0.65 + vn(vec2(dot(a, d) / 3.0, dot(a, pp) / 0.6)) * 0.35;
  float n1 = vn(vec2(dot(b, d) / 7.0, dot(b, pp) / 1.1)) * 0.65 + vn(vec2(dot(b, d) / 3.0, dot(b, pp) / 0.6)) * 0.35;
  return smoothstep(0.55, 0.85, n0 * w0 + n1 * w1) * smoothstep(0.2, 1.6, sp);
}
void main() {
  // the simulated slopes are small at 1 m cells: drawn three times steeper so the shape of the surface can be read
  vec3 N = normalize(vec3(vN.xy * 3.0, vN.z)), V = normalize(uEye - vP);
  float cosv = max(dot(N, V), 0.0);
  float fr = 0.02 + 0.98 * pow(1.0 - cosv, 5.0);
  vec3 R = reflect(-V, N);
  if (R.z < 0.0) R.z = -R.z * 0.3;
  vec3 refl = mirror(vP, R);
  float depth = vD;
  vec3 deep = vec3(0.08, 0.24, 0.30), shallow = vec3(0.22, 0.40, 0.35);
  vec3 body = mix(shallow, deep, 1.0 - exp(-depth * 0.5)) * (0.55 + 0.6 * max(dot(N, SUN), 0.0));
  float st = streaks(vP.xy, vV, uT) * 0.22;
  float absorb = 1.0 - exp(-depth * 0.9);
  float edge = smoothstep(0.0, 0.05, depth);
  vec3 col = refl * fr + body * (1.0 - fr) * absorb + vec3(st);
  float a = (fr + (1.0 - fr) * absorb + st) * edge;
  o = vec4(col * edge, min(a, 1.0));
}
`;
const pSky = program(VS_SKY, FS_SKY, 'sky');
const pTerrain = program(VS_TERRAIN, FS_TERRAIN, 'terrain');
const pWater = program(VS_WATER, FS_WATER, 'water');
glCheck('programs');

// ---- the camera
const cam = { yaw: -0.62, pitch: 0.58, dist: 175, x: LX / 2, y: LY / 2 };
const THREE = { ...cam };
const FOV = 0.8;
function matrices(aspect: number) {
  const cp = Math.cos(cam.pitch);
  const eye: [number, number, number] = [
    cam.x + cam.dist * cp * Math.cos(cam.yaw),
    cam.y + cam.dist * cp * Math.sin(cam.yaw),
    cam.dist * Math.sin(cam.pitch),
  ];
  const f: [number, number, number] = [cam.x - eye[0], cam.y - eye[1], -eye[2]];
  const fl = Math.hypot(...f);
  const F = f.map((v) => v / fl) as [number, number, number];
  let r: [number, number, number] = [F[1], -F[0], 0];
  const rl = Math.hypot(...r);
  r = r.map((v) => v / rl) as [number, number, number];
  const up: [number, number, number] = [
    r[1] * F[2] - r[2] * F[1],
    r[2] * F[0] - r[0] * F[2],
    r[0] * F[1] - r[1] * F[0],
  ];
  const t = Math.tan(FOV / 2);
  const near = 1;
  const far = 1500;
  const dot = (a: number[], b: number[]) =>
    (a[0] as number) * (b[0] as number) + (a[1] as number) * (b[1] as number) + (a[2] as number) * (b[2] as number);
  // view rows: right, up, -forward; projection folded in (column-major)
  const m = new Float32Array(16);
  const rows = [r, up, F.map((v) => -v)];
  const tr = [dot(r, eye), dot(up, eye), -dot(F, eye)];
  const A = 1 / (t * aspect);
  const B = 1 / t;
  const C = -(far + near) / (far - near);
  const D = (-2 * far * near) / (far - near);
  for (let c = 0; c < 3; c++) {
    m[c * 4] = A * ((rows[0] as number[])[c] as number);
    m[c * 4 + 1] = B * ((rows[1] as number[])[c] as number);
    m[c * 4 + 2] = C * ((rows[2] as number[])[c] as number);
    m[c * 4 + 3] = -((rows[2] as number[])[c] as number);
  }
  m[12] = -A * (tr[0] as number);
  m[13] = -B * (tr[1] as number);
  m[14] = C * -(tr[2] as number) + D;
  m[15] = tr[2] as number;
  return { vp: m, eye, F, r, up, t };
}

const MIN_PITCH = 0.06;
const MAX_PITCH = 1.553;
const clampCam = () => {
  cam.pitch = Math.min(MAX_PITCH, Math.max(MIN_PITCH, cam.pitch));
  cam.dist = Math.min(700, Math.max(8, cam.dist));
};
const pointers = new Map<number, [number, number]>();
function pan(dx: number, dy: number): void {
  const k = (2 * Math.tan(FOV / 2) * cam.dist) / canvas.clientHeight;
  const rx = -Math.sin(cam.yaw),
    ry = Math.cos(cam.yaw); // right on the ground
  const fx = -Math.cos(cam.yaw),
    fy = -Math.sin(cam.yaw); // forward on the ground
  cam.x += (-dx * rx + dy * fx) * k;
  cam.y += (-dx * ry + dy * fy) * k;
}
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
});
const lift = (e: PointerEvent) => pointers.delete(e.pointerId);
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  if (pointers.size === 1) {
    const dx = e.clientX - p[0];
    const dy = e.clientY - p[1];
    if (e.shiftKey || e.buttons & 2) pan(dx, dy);
    else {
      cam.yaw -= dx * 0.006;
      cam.pitch += dy * 0.006;
    }
  } else if (pointers.size === 2) {
    const other = [...pointers.entries()].find(([id]) => id !== e.pointerId)?.[1] as [number, number];
    const before = Math.hypot(p[0] - other[0], p[1] - other[1]);
    const after = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
    if (after > 1) cam.dist *= before / after;
    pan((e.clientX - p[0]) / 2, (e.clientY - p[1]) / 2);
  }
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  clampCam();
});
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    cam.dist *= Math.exp(e.deltaY * 0.0012);
    clampCam();
  },
  { passive: false },
);

const VIEW_VAL = { yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist, x: cam.x, y: cam.y };
cam.yaw = num('yaw', VIEW_VAL.yaw);
cam.pitch = num('pitch', VIEW_VAL.pitch);
cam.dist = num('dist', VIEW_VAL.dist);
cam.x = num('x', VIEW_VAL.x);
cam.y = num('y', VIEW_VAL.y);
clampCam();

function draw(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(2, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(2, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  // the water surface on the corners
  bind(0, S[cur] as Target);
  bind(1, bedT);
  simUniforms(pSurface, 0, 0);
  fullscreen(pSurface, surfT);
  bind(4, surfT);
  GL.bindFramebuffer(GL.FRAMEBUFFER, null);
  GL.viewport(0, 0, w, h);
  GL.clearColor(0, 0, 0, 1);
  GL.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
  const m = matrices(w / h);
  const common = (p: WebGLProgram) => {
    GL.useProgram(p);
    ui(p, 'uB', 1);
    ui(p, 'uW', 4);
    u2i(p, 'uN', NX, NY);
    u1(p, 'uDx', DX);
    u2(p, 'uL', LX, LY);
    GL.uniformMatrix4fv(loc(p, 'uVP'), false, m.vp);
    u3(p, 'uEye', m.eye[0], m.eye[1], m.eye[2]);
  };
  GL.disable(GL.DEPTH_TEST);
  GL.disable(GL.BLEND);
  common(pSky);
  u3(pSky, 'uF', m.F[0], m.F[1], m.F[2]);
  u3(pSky, 'uRt', m.r[0], m.r[1], m.r[2]);
  u3(pSky, 'uUp', m.up[0], m.up[1], m.up[2]);
  u2(pSky, 'uTan', m.t * (w / h), m.t);
  GL.drawArrays(GL.TRIANGLES, 0, 3);
  GL.enable(GL.DEPTH_TEST);
  GL.depthFunc(GL.LEQUAL);
  common(pTerrain);
  GL.drawArrays(GL.TRIANGLES, 0, NX * NY * 6);
  GL.enable(GL.BLEND);
  GL.blendFunc(GL.ONE, GL.ONE_MINUS_SRC_ALPHA);
  GL.enable(GL.POLYGON_OFFSET_FILL);
  GL.polygonOffset(-1, -1);
  common(pWater);
  u1(pWater, 'uT', simT);
  GL.drawArrays(GL.TRIANGLES, 0, NX * NY * 6);
  GL.disable(GL.POLYGON_OFFSET_FILL);
  GL.disable(GL.BLEND);
}

// ---- the controls
const flowIn = $<HTMLInputElement>('flow');
const surgeIn = $<HTMLInputElement>('surge');
const showFlow = () => {
  $('flow-out').textContent = `${flow < 10 ? flow.toFixed(1) : Math.round(flow)} m³/s`;
  $('surge-out').textContent = surge.toFixed(2);
};
function setFlow(q: number): void {
  flow = Math.min(2000, Math.max(0, q));
  flowIn.value = String(flowToSlider(flow));
  showFlow();
}
flowIn.addEventListener('input', () => {
  flow = sliderToFlow(Number(flowIn.value));
  showFlow();
});
surgeIn.addEventListener('input', () => {
  surge = Number(surgeIn.value);
  showFlow();
});
let paused = false;
$('pause').addEventListener('click', () => {
  paused = !paused;
  $('pause').textContent = paused ? 'Play' : 'Pause';
});
$('reset').addEventListener('click', reset);
$('top').addEventListener('click', () => {
  Object.assign(cam, { pitch: MAX_PITCH, yaw: -Math.PI / 2, dist: 270, x: LX / 2, y: LY / 2 });
});
$('three').addEventListener('click', () => Object.assign(cam, THREE));
setFlow(num('flow', 100));
surge = Math.min(1, Math.max(0, num('surge', 0)));
surgeIn.value = String(surge);
showFlow();

// ---- the loop, and a pinned clock for pictures
const win = window as unknown as Record<string, unknown>;
win['__flow'] = setFlow;
win['__surge'] = (s: number) => {
  surge = s;
  surgeIn.value = String(s);
  showFlow();
};
win['__view'] = (v: Partial<typeof cam>) => {
  Object.assign(cam, v);
  clampCam();
};
win['__clock'] = (T: number) => {
  paused = true;
  reset();
  const t0 = performance.now();
  while (simT < T - 1e-6) advance(Math.min(0.25, T - simT), 100000);
  draw();
  GL.finish();
  return { simT, ms: Math.round(performance.now() - t0), ...stat };
};
// the water on the meadow (cells off the channel): a check that nothing leaks, read back whole
win['__peek'] = (row = -1) => {
  const a = new Float32Array(NX * NY * 4);
  GL.bindFramebuffer(GL.FRAMEBUFFER, (S[cur] as Target).fbo);
  GL.readPixels(0, 0, NX, NY, GL.RGBA, GL.FLOAT, a);
  let off = 0;
  let sum = 0;
  let first = '';
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const h = a[(j * NX + i) * 4] as number;
      if (h < 0.01) continue;
      sum++;
      if ((ground.corners[(j * (NX + 1) + i) * 4 + 2] as number) < 0.2) {
        off++;
        if (!first) first = `${i},${j} h=${h.toFixed(3)}`;
      }
    }
  let best = 0;
  let at = '';
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const h = a[(j * NX + i) * 4] as number;
      if (h < 0.05) continue;
      const sp = Math.hypot(a[(j * NX + i) * 4 + 1] as number, a[(j * NX + i) * 4 + 2] as number) / h;
      if (sp > best) {
        best = sp;
        at = `${i},${j} h=${h.toFixed(4)} hu=${(a[(j * NX + i) * 4 + 1] as number).toFixed(3)} hv=${(a[(j * NX + i) * 4 + 2] as number).toFixed(3)}`;
      }
    }
  const line: string[] = [];
  if (row >= 0)
    for (let i = NX - 12; i < NX; i++) {
      const k = (row * NX + i) * 4;
      line.push(
        `${i}: h=${(a[k] as number).toFixed(2)} hu=${(a[k + 1] as number).toFixed(1)} hv=${(a[k + 2] as number).toFixed(1)} B=${(ground.corners[(row * (NX + 1) + i) * 4] as number).toFixed(2)}`,
      );
    }
  return { wet: sum, offChannel: off, first, fastest: at, line };
};
win['__stats'] = () => ({ simT, ...stat });

reset();
note(
  `ground seed ${seed}, ${NX} x ${NY} cells of ${DX} m; fall ${FALL * 100}%; built ${typeof __BUILT__ === 'string' ? __BUILT__ : '?'}`,
);
const statsEl = $<HTMLPreElement>('stats');
let lastT = performance.now();
let fps = 60;
let lastShown = 0;
let lastCapNote = -1e9;
function frame(now: number): void {
  const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  if (dt > 0) fps += (1 / dt - fps) * 0.1;
  if (!paused) {
    advance(dt, CAP);
    if (stat.capped && now - lastCapNote > 5000) {
      lastCapNote = now;
      note(
        `substep cap ${CAP} hit (dt ${stat.dt.toFixed(4)} s, speed ${stat.vmax.toFixed(1)} m/s): the river runs at ${(stat.speed * 100).toFixed(0)}% of real time`,
      );
    }
  }
  draw();
  if (now - lastShown > 250) {
    lastShown = now;
    statsEl.textContent =
      `t ${simT.toFixed(1)} s   ${fps.toFixed(0)} fps\n` +
      `substeps ${stat.substeps}/frame   dt ${(stat.dt * 1000).toFixed(1)} ms\n` +
      `largest speed ${stat.vmax.toFixed(1)} m/s   wet ${(stat.wet * 100).toFixed(0)}%\n` +
      `inflow now ${inflow(simT).toFixed(0)} m³/s   volume ${(stat.volume / 1000).toFixed(0)} dam³`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
