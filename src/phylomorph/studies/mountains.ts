// mountains.html: the land's mountain ring and plain drawn with nothing in the way, to judge the shape code apart from the renderer.
// A regular world-space grid (heights baked once from terrainHeight into a float texture), per-pixel normals by central differences
// of terrainHeight, one sun (Lambert), a sky ambient, a light haze, a sky gradient. One pass, MSAA, no ink, no blur.
// Hash: turn (degrees; default faces the tallest massif), tilt (degrees, default 6), fov (vertical degrees, default 35), sun (phase, default 0.38), world.
import { setWorld } from '../../ink/number.ts';
import { compile, GLSL_TERRAIN, landStream } from '../terrain.ts';

const HALF = 20000; // the grid covers 40 km x 40 km about the eye
const N = 1024; // quads along a side
const num = (k: string, d: number): number => {
  const v = new URLSearchParams(location.hash.slice(1)).get(k);
  return v === null || v === '' || Number.isNaN(Number(v)) ? d : Number(v);
};
/** the shape's tuning values, from the hash; the defaults are the land's own */
const SHAPE = { height: 1, distance: 1, concave: 2.4, spread: 1, gullies: 1, detail: 200, spurs: 1 };
const UNIFORM: Record<keyof typeof SHAPE, string> = {
  height: 'uHeight',
  distance: 'uDistance',
  concave: 'uConcave',
  spread: 'uSpread',
  gullies: 'uGullies',
  detail: 'uDetail',
  spurs: 'uSpurs',
};
function shape(prog: WebGLProgram): void {
  gl.uniform1f(gl.getUniformLocation(prog, 'uLand'), landStream());
  for (const k of Object.keys(SHAPE) as (keyof typeof SHAPE)[])
    gl.uniform1f(gl.getUniformLocation(prog, UNIFORM[k]), num(k, SHAPE[k]));
}
setWorld(num('world', 0));

const canvas = document.getElementById('view') as HTMLCanvasElement;
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false }) as WebGL2RenderingContext;
if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('needs float render targets');

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define SHAPE_UNIFORMS
#define SHAPE_UNIFORMS
${GLSL_TERRAIN}
`;
const FULL =
  'void main() { gl_Position = vec4(float((gl_VertexID << 1) & 2) * 2.0 - 1.0, float(gl_VertexID & 2) * 2.0 - 1.0, 0.0, 1.0); }';

// bake: the heights at the grid's vertices (N+1 square)
const bake = compile(
  gl,
  HEAD + FULL,
  `${HEAD}out vec4 o;
void main() { vec2 g = floor(gl_FragCoord.xy); o = vec4(terrainHeight((g / ${N}.0 * 2.0 - 1.0) * ${HALF}.0 * vec2(1.0, 1.0)), 0.0, 0.0, 1.0); }`,
);
const tex = gl.createTexture() as WebGLTexture;
gl.bindTexture(gl.TEXTURE_2D, tex);
gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, N + 1, N + 1);
for (const [k, v] of [
  [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
  [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
] as const)
  gl.texParameteri(gl.TEXTURE_2D, k, v);
const fbo = gl.createFramebuffer() as WebGLFramebuffer;
gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
function rebake(): void {
  setWorld(num('world', 0));
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.viewport(0, 0, N + 1, N + 1);
  gl.useProgram(bake);
  shape(bake);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
rebake();
gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
// the tallest massif: its bearing (turn 0 faces +z, the way the range lies, turning toward +x)
type V = [number, number, number];
const px = new Float32Array((N + 1) * (N + 1) * 4);
gl.readPixels(0, 0, N + 1, N + 1, gl.RGBA, gl.FLOAT, px);
let best = -1e9;
let bx = 0;
let bz = 1;
for (let j = 0; j <= N; j++)
  for (let i = 0; i <= N; i++) {
    const h = px[(j * (N + 1) + i) * 4] ?? 0;
    if (h > best) [best, bx, bz] = [h, (i / N) * 2 - 1, (j / N) * 2 - 1];
  }
const bearing = (Math.atan2(bx, bz) * 180) / Math.PI;
document.documentElement.dataset['tallest'] =
  `${best.toFixed(0)} m at ${(Math.hypot(bx, bz) * HALF).toFixed(0)} m, bearing ${bearing.toFixed(0)}`;
gl.bindFramebuffer(gl.FRAMEBUFFER, null);

const CAMERA = `
uniform vec3 uF, uR, uU; uniform vec2 uView; // forward, right, up; tan(half fov) across and up
uniform vec3 uSun;
const vec3 HORIZON = vec3(0.64, 0.75, 0.86), ZENITH = vec3(0.22, 0.45, 0.82);
vec3 skyAt(vec3 d) { return mix(HORIZON, ZENITH, clamp(pow(max(d.y, 0.0), 0.5) * 1.2, 0.0, 1.0)); }
`;
const sky = compile(
  gl,
  `${HEAD}${CAMERA}out vec2 q; void main() { vec2 v = vec2(float((gl_VertexID << 1) & 2) * 2.0 - 1.0, float(gl_VertexID & 2) * 2.0 - 1.0); q = v; gl_Position = vec4(v, 1.0, 1.0); }`,
  `${HEAD}${CAMERA}in vec2 q; out vec4 o;
void main() { o = vec4(skyAt(normalize(uF + q.x * uView.x * uR + q.y * uView.y * uU)), 1.0); }`,
);
const ground = compile(
  gl,
  `${HEAD}${CAMERA}
uniform sampler2D uTex; uniform mat4 uVP;
out vec3 w;
void main() {
  int q = gl_VertexID / 6, k = gl_VertexID % 6;
  int c = k == 1 || k == 4 || k == 5 ? 1 : 0, r = k == 2 || k == 3 || k == 5 ? 1 : 0;
  ivec2 g = ivec2(q % ${N} + c, q / ${N} + r);
  float h = texelFetch(uTex, g, 0).x;
  w = vec3((float(g.x) / ${N}.0 * 2.0 - 1.0) * ${HALF}.0, h, (float(g.y) / ${N}.0 * 2.0 - 1.0) * ${HALF}.0);
  gl_Position = uVP * vec4(w, 1.0);
}`,
  `${HEAD}${CAMERA}
in vec3 w; out vec4 o;
void main() {
  float step_ = max(20.0, max(fwidth(w.x), fwidth(w.z)));
  vec2 p = w.xz;
  float hx = terrainHeight(p + vec2(step_, 0.0)) - terrainHeight(p - vec2(step_, 0.0));
  float hz = terrainHeight(p + vec2(0.0, step_)) - terrainHeight(p - vec2(0.0, step_));
  vec3 n = normalize(vec3(-hx, 2.0 * step_, -hz));
  float h = terrainHeight(p);
  vec3 albedo = mix(vec3(0.27, 0.42, 0.17), vec3(0.46, 0.44, 0.42), smoothstep(30.0, 120.0, h));
  vec3 lit = albedo * (max(dot(n, uSun), 0.0) * vec3(1.0, 0.95, 0.85) * 0.9 + vec3(0.3) * vec3(0.8, 0.9, 1.0));
  vec3 d = w - vec3(0.0, 1.7, 0.0);
  float dist = length(d);
  o = vec4(mix(lit, skyAt(normalize(vec3(d.xz, 0.0).xzy)), 1.0 - exp(-dist / 40000.0)), 1.0);
}`,
);

const state = { turn: 0, tilt: 6, fov: 35, sun: 0.38 };
const fromHash = (first: boolean): void => {
  if (first || new URLSearchParams(location.hash.slice(1)).has('turn')) state.turn = num('turn', bearing);
  state.tilt = num('tilt', state.tilt);
  state.fov = num('fov', state.fov);
  state.sun = num('sun', state.sun);
};
fromHash(true);
const rad = (d: number): number => (d * Math.PI) / 180;
const loc = (p: WebGLProgram, n: string): WebGLUniformLocation | null => gl.getUniformLocation(p, n);

function frame(): void {
  const dpr = Math.min(devicePixelRatio || 1, 3);
  const W = Math.round(canvas.clientWidth * dpr);
  const H = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== W || canvas.height !== H) [canvas.width, canvas.height] = [W, H];
  const [t, p] = [rad(state.turn), rad(state.tilt)];
  const f: V = [Math.sin(t) * Math.cos(p), Math.sin(p), Math.cos(t) * Math.cos(p)];
  const r: V = [-Math.cos(t), 0, Math.sin(t)]; // looking along +z the right hand is -x
  const u: V = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const ty = Math.tan(rad(state.fov) / 2);
  const tx = (ty * W) / H;
  const a = rad(360 * state.sun);
  const sc = Math.cos(a);
  const sun: V = [0.6 * sc, Math.sin(a), 0.8 * sc];
  const sl = Math.hypot(...sun);
  const NEAR = 5;
  const FARZ = 80000;
  // view-projection: columns are (right/tx, up/ty, depth, forward) by the eye at (0, 1.7, 0)
  const eye: V = [0, 1.7, 0];
  const dot = (a3: V, b3: V): number => a3[0] * b3[0] + a3[1] * b3[1] + a3[2] * b3[2];
  const row = (v: V, s: number): number[] => [v[0] * s, v[1] * s, v[2] * s, -dot(v, eye) * s];
  const A = (FARZ + NEAR) / (FARZ - NEAR);
  const B = (-2 * FARZ * NEAR) / (FARZ - NEAR);
  const rx = row(r, 1 / tx);
  const ry = row(u, 1 / ty);
  const rf = row(f, A);
  rf[3] = (rf[3] ?? 0) + B;
  const rw = row(f, 1);
  const rows = [rx, ry, rf, rw];
  const vp = new Float32Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) vp[j * 4 + i] = rows[i]?.[j] ?? 0;
  gl.viewport(0, 0, W, H);
  gl.clearColor(0, 0, 0, 1);
  gl.clearDepth(1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  for (const prog of [sky, ground]) {
    gl.useProgram(prog);
    gl.uniform3fv(loc(prog, 'uF'), f);
    gl.uniform3fv(loc(prog, 'uR'), r);
    gl.uniform3fv(loc(prog, 'uU'), u);
    gl.uniform2f(loc(prog, 'uView'), tx, ty);
    gl.uniform3f(loc(prog, 'uSun'), sun[0] / sl, sun[1] / sl, sun[2] / sl);
    shape(prog);
  }
  gl.useProgram(sky);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.useProgram(ground);
  gl.uniformMatrix4fv(loc(ground, 'uVP'), false, vp);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform1i(loc(ground, 'uTex'), 0);
  gl.drawArrays(gl.TRIANGLES, 0, N * N * 6);
}

let queued = false;
const draw = (): void => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    frame();
  });
};
addEventListener('resize', draw);
addEventListener('hashchange', () => {
  fromHash(false);
  rebake();
  draw();
});
let last: [number, number] | null = null;
canvas.addEventListener('pointerdown', (e) => {
  last = [e.clientX, e.clientY];
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!last) return;
  state.turn -= (e.clientX - last[0]) * 0.15;
  state.tilt = Math.max(-30, Math.min(60, state.tilt + (e.clientY - last[1]) * 0.15));
  last = [e.clientX, e.clientY];
  draw();
});
canvas.addEventListener('pointerup', () => {
  last = null;
});
draw();

// the frame's cost once, on the GPU's clock: ten frames, then a read to wait for them
requestAnimationFrame(() =>
  requestAnimationFrame(() => {
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) frame();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    const ms = (performance.now() - t0) / 10;
    document.title = `frame ${ms.toFixed(1)} ms`;
    (window as unknown as { __frameMs: number }).__frameMs = ms;
  }),
);
