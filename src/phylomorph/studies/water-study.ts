// water-study.html: the water lab. Water as a vocabulary of phenomena (stream, vortex, wave, ramp; group, repeat, pulse, drift),
// not a simulation. A composition is JSON; it lives in the address as #c={"x":"whirlpool","p":{"circulation":16},"pitch":9,"height":3}
// (or #c={"features":[...]} for a hand-written one). Each frame the CPU flattens it to a feature texture (water-kernel.ts), a
// field pass sums the features into the flow u and the relief h, and the water mesh is drawn from them (water-glsl.ts).
// Hash also: &clock=12 pins the time (for pictures), &panel=0 hides the panel, &res=0.7 scales the resolution.

import { EXPERIMENTS, type Experiment } from './water-experiments.ts';
import { FS_FIELD, FS_SKY, FS_WATER, VS_FULL, VS_WATER } from './water-glsl.ts';
import { type Composition, flatten, MAX, type Prim, pack } from './water-kernel.ts';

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
  lines.push(`${new Date().toLocaleTimeString()} ${msg}`);
  while (lines.length > 8) lines.shift();
  logEl.textContent = lines.join('\n');
}
function problem(msg: string, err?: unknown): void {
  // biome-ignore lint/suspicious/noConsole: the page's messages log also goes to the console
  console.error(msg, err);
  note(`ERROR ${msg}${err ? `: ${err instanceof Error ? err.message : String(err)}` : ''}`);
}
window.addEventListener('error', (e) => problem('uncaught', e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => problem('unhandled rejection', e.reason));

// ---- GL
const canvas = $<HTMLCanvasElement>('view');
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true }) as WebGL2RenderingContext | null;
if (!gl) {
  problem('this browser has no WebGL2');
  throw new Error('no WebGL2 in this browser');
}
const GL = gl;
if (!GL.getExtension('EXT_color_buffer_float') && !GL.getExtension('EXT_color_buffer_half_float')) {
  problem('neither EXT_color_buffer_float nor EXT_color_buffer_half_float is available: the field cannot be rendered');
  throw new Error('no float render targets');
}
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
      const msg = `${name} ${kind} shader did not compile: ${GL.getShaderInfoLog(s)}`;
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
    const msg = `${name} did not link: ${GL.getProgramInfoLog(p)}`;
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
const f1 = (p: WebGLProgram, n: string, v: number) => GL.uniform1f(loc(p, n), v);
const i1 = (p: WebGLProgram, n: string, v: number) => GL.uniform1i(loc(p, n), v);
const f2 = (p: WebGLProgram, n: string, a: number, b: number) => GL.uniform2f(loc(p, n), a, b);
const f3 = (p: WebGLProgram, n: string, v: number[]) =>
  GL.uniform3f(loc(p, n), v[0] as number, v[1] as number, v[2] as number);

function texture(w: number, h: number, internal: number, format: number, type: number, filter: number): WebGLTexture {
  const tex = GL.createTexture() as WebGLTexture;
  GL.bindTexture(GL.TEXTURE_2D, tex);
  GL.texImage2D(GL.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
  GL.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MIN_FILTER, filter);
  GL.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MAG_FILTER, filter);
  GL.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE);
  GL.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE);
  return tex;
}

const FW = 480;
const FH = 160;
const featTex = texture(3, MAX, GL.RGBA32F, GL.RGBA, GL.FLOAT, GL.NEAREST);
const fieldTex = texture(FW, FH, GL.RGBA16F, GL.RGBA, GL.HALF_FLOAT, GL.LINEAR);
const fieldFbo = GL.createFramebuffer() as WebGLFramebuffer;
GL.bindFramebuffer(GL.FRAMEBUFFER, fieldFbo);
GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, fieldTex, 0);
{
  const st = GL.checkFramebufferStatus(GL.FRAMEBUFFER);
  if (st !== GL.FRAMEBUFFER_COMPLETE) {
    const msg = `the ${FW} x ${FH} RGBA16F field framebuffer is incomplete (status ${st})`;
    problem(msg);
    throw new Error(msg);
  }
}
GL.bindFramebuffer(GL.FRAMEBUFFER, null);
const vao = GL.createVertexArray();
GL.bindVertexArray(vao);

const pField = program(VS_FULL, FS_FIELD, 'field');
const pSky = program(VS_FULL, FS_SKY, 'world');
const pWater = program(VS_WATER, FS_WATER, 'water');
glCheck('set up');

// the mesh: x from -10 to 90 m, y from -6 to 26 m, cells of 0.25 m
const MESH = { x0: -10, y0: -6, cell: 0.25, cols: 400, rows: 128 };

// ---- the composition
const hash = new URLSearchParams(location.hash.slice(1));
interface Address {
  x?: string;
  p?: Record<string, number>;
  features?: Composition['features'];
  pitch?: number;
  height?: number;
}
let addr: Address = { x: 'glide' };
try {
  const raw = hash.get('c');
  if (raw) addr = JSON.parse(raw) as Address;
} catch (e) {
  problem('the address "c" is not JSON; showing the first experiment instead', e);
}
let exp: Experiment = EXPERIMENTS.find((e) => e.id === addr.x) ?? (EXPERIMENTS[0] as Experiment);
if (addr.x && exp.id !== addr.x && !addr.features)
  note(`no experiment "${addr.x}" (${EXPERIMENTS.map((e) => e.id).join(', ')}); showing ${exp.id}`);
const values: Record<string, number> = {};
const sel = $<HTMLSelectElement>('exp');
for (const e of EXPERIMENTS) sel.add(new Option(e.label, e.id));
let prims: Prim[] = [];
const feat = new Float32Array(MAX * 12);

function compose(): void {
  const c: Composition = addr.features ? { features: addr.features } : exp.build(values);
  prims = flatten(c, (m) => problem(m));
}
function writeAddress(): void {
  const a: Address = { x: exp.id, p: { ...values }, pitch: cam.pitch, height: cam.height };
  if (addr.features) a.features = addr.features;
  const h = new URLSearchParams(location.hash.slice(1));
  h.set('c', JSON.stringify(a));
  history.replaceState(null, '', `#${h.toString()}`);
}
function buildParams(): void {
  const box = $('params');
  box.textContent = '';
  $('note').textContent = exp.note;
  for (const p of exp.params) {
    const v = addr.x === exp.id && addr.p?.[p.id] !== undefined ? (addr.p[p.id] as number) : p.value;
    values[p.id] = v;
    const lab = document.createElement('label');
    lab.style.display = 'block';
    const out = document.createElement('b');
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(p.min);
    input.max = String(p.max);
    input.step = String(p.step);
    input.value = String(v);
    input.style.width = '100%';
    const show = () => {
      out.textContent = String(Number(values[p.id]?.toFixed(2)));
    };
    input.addEventListener('input', () => {
      values[p.id] = Number(input.value);
      show();
      compose();
      writeAddress();
    });
    lab.append(`${p.label} `, out);
    box.append(lab, input);
    show();
  }
}
sel.addEventListener('change', () => {
  exp = EXPERIMENTS.find((e) => e.id === sel.value) ?? exp;
  addr = { x: exp.id };
  buildParams();
  compose();
  writeAddress();
});

// ---- the camera: on the bank, looking down the river
const cam = { pitch: addr.pitch ?? 9, height: addr.height ?? 4.2 };
const pitchIn = $<HTMLInputElement>('pitch');
const heightIn = $<HTMLInputElement>('height');
pitchIn.min = '-4';
heightIn.min = '2.6';
function showCam(): void {
  $('pitch-out').textContent = `${cam.pitch.toFixed(1)}°`;
  $('height-out').textContent = `${cam.height.toFixed(1)} m`;
}
pitchIn.value = String(cam.pitch);
heightIn.value = String(cam.height);
pitchIn.addEventListener('input', () => {
  cam.pitch = Number(pitchIn.value);
  showCam();
  writeAddress();
});
heightIn.addEventListener('input', () => {
  cam.height = Number(heightIn.value);
  showCam();
  writeAddress();
});
showCam();

const norm = (v: number[]) => {
  const l = Math.hypot(v[0] as number, v[1] as number, v[2] as number);
  return v.map((x) => x / l);
};
const cross = (a: number[], b: number[]) => [
  (a[1] as number) * (b[2] as number) - (a[2] as number) * (b[1] as number),
  (a[2] as number) * (b[0] as number) - (a[0] as number) * (b[2] as number),
  (a[0] as number) * (b[1] as number) - (a[1] as number) * (b[0] as number),
];
const dot = (a: number[], b: number[]) =>
  (a[0] as number) * (b[0] as number) + (a[1] as number) * (b[1] as number) + (a[2] as number) * (b[2] as number);
function camera(aspect: number) {
  const eye = [7, -1.8, cam.height];
  const yaw = Math.atan2(11.3, 15);
  const p = (cam.pitch * Math.PI) / 180;
  const F = [Math.cos(p) * Math.cos(yaw), Math.cos(p) * Math.sin(yaw), -Math.sin(p)];
  const R = norm([Math.sin(yaw), -Math.cos(yaw), 0]);
  const U = cross(R, F);
  const ty = Math.max(Math.tan((21 * Math.PI) / 180), Math.tan((30 * Math.PI) / 180) / aspect);
  const tx = ty * aspect;
  const n = 0.1;
  const f = 800;
  // column-major view-projection
  const vp = new Float32Array([
    (R[0] as number) / tx,
    (U[0] as number) / ty,
    0,
    F[0] as number,
    (R[1] as number) / tx,
    (U[1] as number) / ty,
    0,
    F[1] as number,
    (R[2] as number) / tx,
    (U[2] as number) / ty,
    0,
    F[2] as number,
    -dot(R, eye) / tx,
    -dot(U, eye) / ty,
    0,
    -dot(F, eye),
  ]);
  // depth row: z_clip = (f+n)/(f-n) * d - 2fn/(f-n), with d = F . (p - eye), w = d
  const k = (f + n) / (f - n);
  vp[2] = k * (F[0] as number);
  vp[6] = k * (F[1] as number);
  vp[10] = k * (F[2] as number);
  vp[14] = -k * dot(F, eye) - (2 * f * n) / (f - n);
  return { vp, eye, F, R, U, tx, ty };
}

// ---- the frame
const dprCap =
  Math.min(window.devicePixelRatio || 1, 2) * Math.min(1, Math.max(0.3, Number(hash.get('res') ?? '1') || 1));
let t = 0;
let paused = false;
const clock = hash.get('clock');
if (clock !== null) {
  t = Number(clock);
  paused = true;
}
function draw(): void {
  const w = Math.max(2, Math.round(canvas.clientWidth * dprCap));
  const h = Math.max(2, Math.round(canvas.clientHeight * dprCap));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  // the features, then the field
  const n = pack(prims, t, feat);
  GL.activeTexture(GL.TEXTURE0);
  GL.bindTexture(GL.TEXTURE_2D, featTex);
  GL.texSubImage2D(GL.TEXTURE_2D, 0, 0, 0, 3, MAX, GL.RGBA, GL.FLOAT, feat);
  GL.bindFramebuffer(GL.FRAMEBUFFER, fieldFbo);
  GL.viewport(0, 0, FW, FH);
  GL.disable(GL.DEPTH_TEST);
  GL.useProgram(pField);
  i1(pField, 'uFeat', 0);
  i1(pField, 'uN', n);
  f1(pField, 'uTime', t);
  f2(pField, 'uSize', FW, FH);
  GL.drawArrays(GL.TRIANGLES, 0, 3);
  // the world and the water
  GL.bindFramebuffer(GL.FRAMEBUFFER, null);
  GL.viewport(0, 0, w, h);
  GL.clearColor(0, 0, 0, 1);
  GL.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
  const c = camera(w / h);
  GL.useProgram(pSky);
  f3(pSky, 'uEye', c.eye);
  f3(pSky, 'uF', c.F);
  f3(pSky, 'uR', c.R);
  f3(pSky, 'uU', c.U);
  f2(pSky, 'uTan', c.tx, c.ty);
  f2(pSky, 'uRes', w, h);
  f1(pSky, 'uTime', t);
  GL.drawArrays(GL.TRIANGLES, 0, 3);
  GL.enable(GL.DEPTH_TEST);
  GL.depthFunc(GL.LEQUAL);
  GL.useProgram(pWater);
  GL.activeTexture(GL.TEXTURE1);
  GL.bindTexture(GL.TEXTURE_2D, fieldTex);
  i1(pWater, 'uField', 1);
  GL.uniformMatrix4fv(loc(pWater, 'uVP'), false, c.vp);
  f3(pWater, 'uEye', c.eye);
  f1(pWater, 'uTime', t);
  f1(pWater, 'uRipple', 1);
  GL.uniform4f(loc(pWater, 'uMesh'), MESH.x0, MESH.y0, MESH.cell, MESH.cols);
  GL.drawArrays(GL.TRIANGLES, 0, MESH.cols * MESH.rows * 6);
  GL.activeTexture(GL.TEXTURE0);
  glCheck('draw');
}

// ---- the controls
$('pause').addEventListener('click', () => {
  paused = !paused;
  $('pause').textContent = paused ? 'Play' : 'Pause';
});
$('hide').addEventListener('click', () => {
  $('panel').style.display = 'none';
  canvas.addEventListener(
    'click',
    () => {
      $('panel').style.display = '';
    },
    { once: true },
  );
});
if (hash.get('panel') === '0') $('panel').style.display = 'none';
const win = window as unknown as Record<string, unknown>;
/** a pinned clock for pictures: the lab at time T seconds, paused */
win['__clock'] = (T: number) => {
  paused = true;
  t = T;
  draw();
  GL.finish();
  return t;
};

sel.value = exp.id;
buildParams();
compose();
writeAddress();
note(`${exp.id}: ${prims.length} of ${MAX} features; built ${typeof __BUILT__ === 'string' ? __BUILT__ : '?'}`);
const statsEl = $<HTMLPreElement>('stats');
let last = performance.now();
let fps = 60;
let shown = 0;
function frame(now: number): void {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (dt > 0) fps += (1 / dt - fps) * 0.1;
  if (!paused) t += dt;
  draw();
  if (now - shown > 300) {
    shown = now;
    statsEl.textContent = `t ${t.toFixed(1)} s   ${fps.toFixed(0)} fps   ${canvas.width}x${canvas.height}`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
