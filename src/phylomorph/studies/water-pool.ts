// water-pool.html: the water lab, part two: interactions. The environment is a land in Terrain's language (water-pool-steps.ts), compiled by Terrain's
// compile() into a bed (water-land.ts); the water is a wave field (iWave, water-pool-glsl.ts) over it, with the materials' reflection and friction at
// the land and the depth's slowing of the waves; a current is the potential flow in the pool (a Poisson solve here, on the CPU) that carries the waves.
// Address: #s=<step id> or #e=<environment JSON>, &pitch=35&yaw=0&gain=1.6, &clock=14 pins the sim time (pictures), &panel=0 hides the panel.

import { materialColours, materialWater } from '../terrain/materials.ts';
import { EXPERIMENTS } from './water-experiments.ts';
import { bedBaker, makeProgram } from './water-land.ts';
import { COARSE, DOMAIN, FS_ADV, FS_SKY, FS_STEP, FS_WATER, GRID, KR, VS_FULL, VS_WATER } from './water-pool-glsl.ts';
import { type Environment, POOL_STEPS } from './water-pool-steps.ts';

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
  while (lines.length > 10) lines.shift();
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
if (!GL.getExtension('EXT_color_buffer_float')) {
  problem('EXT_color_buffer_float is not available: the wave field cannot be rendered in float');
  throw new Error('no float render targets');
}
function glCheck(what: string): void {
  const e = GL.getError();
  if (e) problem(`WebGL error ${e} after ${what}`);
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

function texture(
  w: number,
  h: number,
  internal: number,
  format: number,
  type: number,
  data: ArrayBufferView | null = null,
): WebGLTexture {
  const tex = GL.createTexture() as WebGLTexture;
  GL.bindTexture(GL.TEXTURE_2D, tex);
  GL.texImage2D(GL.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  for (const [k, v] of [
    [GL.TEXTURE_MIN_FILTER, GL.NEAREST],
    [GL.TEXTURE_MAG_FILTER, GL.NEAREST],
    [GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE],
    [GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE],
  ] as const)
    GL.texParameteri(GL.TEXTURE_2D, k, v);
  return tex;
}
function target(tex: WebGLTexture, what: string): WebGLFramebuffer {
  const fb = GL.createFramebuffer() as WebGLFramebuffer;
  GL.bindFramebuffer(GL.FRAMEBUFFER, fb);
  GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, tex, 0);
  const st = GL.checkFramebufferStatus(GL.FRAMEBUFFER);
  if (st !== GL.FRAMEBUFFER_COMPLETE) {
    const msg = `the ${what} framebuffer is incomplete (status ${st})`;
    problem(msg);
    throw new Error(msg);
  }
  return fb;
}
function build(vs: string, fs: string, name: string): WebGLProgram {
  try {
    return makeProgram(GL, vs, fs, name);
  } catch (e) {
    problem(`shader ${name}`, e);
    throw e;
  }
}

const pStep = build(VS_FULL, FS_STEP, 'wave step');
const pAdv = build(VS_FULL, FS_ADV, 'current');
const pSky = build(VS_FULL, FS_SKY, 'world');
const pWater = build(VS_WATER, FS_WATER, 'water');
const vao = GL.createVertexArray();
GL.bindVertexArray(vao);

// the wave field: two states ping-ponged (R the height now, G one step ago)
const stateTex = [0, 1].map(() => texture(GRID, GRID, GL.RGBA32F, GL.RGBA, GL.FLOAT));
const stateFbo = stateTex.map((t, i) => target(t, `wave state ${i}`));
let cur = 0;

// iWave's kernel: |k| (in rad per texel) under a Gaussian window, as a (2KR+1)^2 table, its mean taken out so a flat surface stays flat
function kernel(): Float32Array {
  const N = 64;
  const sigma = 0.6;
  const n = 2 * KR + 1;
  const K = new Float32Array(n * n);
  for (let j = -KR; j <= KR; j++)
    for (let i = -KR; i <= KR; i++) {
      let s = 0;
      for (let a = -N / 2; a < N / 2; a++)
        for (let b = -N / 2; b < N / 2; b++) {
          const kx = (2 * Math.PI * a) / N;
          const ky = (2 * Math.PI * b) / N;
          const k = Math.hypot(kx, ky);
          s += k * Math.exp(-sigma * k * k) * Math.cos(kx * i + ky * j);
        }
      K[(j + KR) * n + (i + KR)] = s / (N * N);
    }
  const mean = K.reduce((a, b) => a + b, 0) / K.length;
  const out = K.map((v) => v - mean);
  // the truncated kernel answers a little below zero at the checkerboard mode (a negative omega^2: it grows); a discrete Laplacian of 0.006 lifts every mode but the flat one above zero
  const at = (i: number, j: number) => (j + KR) * n + (i + KR);
  const eps = 0.006;
  out[at(0, 0)] = (out[at(0, 0)] as number) + 4 * eps;
  for (const [i, j] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const)
    out[at(i, j)] = (out[at(i, j)] as number) - eps;
  return out;
}
const kernelTex = texture(2 * KR + 1, 2 * KR + 1, GL.R32F, GL.RED, GL.FLOAT, kernel());
const velTex = texture(COARSE, COARSE, GL.RGBA32F, GL.RGBA, GL.FLOAT, new Float32Array(COARSE * COARSE * 4));

// the land
const baker = bedBaker(GL, GRID, DOMAIN, (m) => note(m));
const bedFbo = (() => {
  const fb = GL.createFramebuffer() as WebGLFramebuffer;
  GL.bindFramebuffer(GL.FRAMEBUFFER, fb);
  GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, baker.texture, 0);
  return fb;
})();
const bedData = new Float32Array(GRID * GRID * 4);

// ---- the current: potential flow in the pool. Div(depth grad phi) = source, the source the flow at the course's first place, a sink at its last;
// a face passes flow only where both its cells are water, so a wall has none. Successive over-relaxation on COARSE x COARSE cells (0.2 m).
function solveFlow(e0: Environment): Float32Array {
  const N = COARSE;
  const B = GRID / N;
  const h = DOMAIN / N;
  const depth = new Float32Array(N * N);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      let sum = 0;
      let landN = 0;
      for (let b = 0; b < B; b++)
        for (let a = 0; a < B; a++) {
          const d = e0.sea - (bedData[((j * B + b) * GRID + (i * B + a)) * 4] as number);
          if (d < 0.01) landN++;
          else sum += d;
        }
      depth[j * N + i] = landN > 0.3 * B * B ? 0 : sum / (B * B - landN);
    }
  const out = new Float32Array(N * N * 4);
  const flow = e0.flow;
  if (!flow || flow.course.length < 2) return out;
  const at = (p: { distance: number; angle: number }): [number, number] => [
    DOMAIN / 2 + p.distance * Math.cos((p.angle * Math.PI) / 180),
    DOMAIN / 2 + p.distance * Math.sin((p.angle * Math.PI) / 180),
  ];
  const S = new Float32Array(N * N);
  const ends: [number, number, number][] = [
    [...at(flow.course[0] as { distance: number; angle: number }), flow.flow],
    [...at(flow.course[flow.course.length - 1] as { distance: number; angle: number }), -flow.flow],
  ];
  for (const [x, y, q] of ends) {
    const w = new Float32Array(N * N);
    let tot = 0;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        if ((depth[j * N + i] as number) <= 0) continue;
        const dx = (i + 0.5) * h - x;
        const dy = (j + 0.5) * h - y;
        const v = Math.exp(-(dx * dx + dy * dy) / (2 * 0.5 * 0.5));
        w[j * N + i] = v;
        tot += v * h * h;
      }
    if (tot < 1e-6) {
      problem(
        `the flow's course starts or ends at (${x.toFixed(1)}, ${y.toFixed(1)}) m, which is not in the water: no current`,
      );
      return out;
    }
    for (let k = 0; k < N * N; k++) S[k] = (S[k] as number) + (q * (w[k] as number)) / tot;
  }
  const phi = new Float32Array(N * N);
  const om = 1.9;
  const kf = (a: number, b: number) => Math.min(depth[a] as number, depth[b] as number);
  for (let it = 0; it < 3500; it++)
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const c = j * N + i;
        if ((depth[c] as number) <= 0) continue;
        let kk = 0;
        let acc = 0;
        if (i > 0) {
          const k = kf(c, c - 1);
          kk += k;
          acc += k * (phi[c - 1] as number);
        }
        if (i < N - 1) {
          const k = kf(c, c + 1);
          kk += k;
          acc += k * (phi[c + 1] as number);
        }
        if (j > 0) {
          const k = kf(c, c - N);
          kk += k;
          acc += k * (phi[c - N] as number);
        }
        if (j < N - 1) {
          const k = kf(c, c + N);
          kk += k;
          acc += k * (phi[c + N] as number);
        }
        if (kk <= 0) continue;
        const g = (acc - (S[c] as number) * h * h) / kk;
        phi[c] = (phi[c] as number) + om * (g - (phi[c] as number));
      }
  let peak = 0;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const c = j * N + i;
      if ((depth[c] as number) <= 0) continue;
      const face = (o: number) => (kf(c, o) > 0 ? ((phi[o] as number) - (phi[c] as number)) / h : 0);
      const ux = 0.5 * ((i < N - 1 ? face(c + 1) : 0) - (i > 0 ? face(c - 1) : 0));
      const uy = 0.5 * ((j < N - 1 ? face(c + N) : 0) - (j > 0 ? face(c - N) : 0));
      out[c * 4] = ux;
      out[c * 4 + 1] = uy;
      peak = Math.max(peak, Math.hypot(ux, uy));
    }
  note(`current: ${flow.flow} m3/s, fastest ${peak.toFixed(2)} m/s`);
  return out;
}

// ---- the environment
const hash = new URLSearchParams(location.hash.slice(1));
const sel = $<HTMLSelectElement>('exp');
const g1 = document.createElement('optgroup');
g1.label = 'The pool experiment (part two)';
for (const s of POOL_STEPS) g1.append(new Option(s.label, s.id));
const g2 = document.createElement('optgroup');
g2.label = 'Phenomena (part one)';
for (const e of EXPERIMENTS) g2.append(new Option(e.label, `one:${e.id}`));
sel.append(g1, g2);
const envBox = $<HTMLTextAreaElement>('env');
let env: Environment = (POOL_STEPS[0] as (typeof POOL_STEPS)[number]).env;
let stepId = hash.get('s') ?? 'pool';
const wavesUsed = { n: 0 };

function setEnvironment(e: Environment, label: string): boolean {
  try {
    const bed = baker.bake(e.land);
    GL.bindFramebuffer(GL.FRAMEBUFFER, bedFbo);
    GL.readPixels(0, 0, GRID, GRID, GL.RGBA, GL.FLOAT, bedData);
    void bed;
    env = e;
    GL.bindTexture(GL.TEXTURE_2D, velTex);
    GL.texSubImage2D(GL.TEXTURE_2D, 0, 0, 0, COARSE, COARSE, GL.RGBA, GL.FLOAT, solveFlow(e));
    wavesUsed.n = Math.min(4, e.waves.length);
    if (e.waves.length > 4) note('only the first four generators are used');
    note(
      `${label}: ${e.land.length} steps of land, ${e.waves.length} generator${e.waves.length === 1 ? '' : 's'}${e.flow ? ', a current' : ''}`,
    );
    glCheck('baking the land');
    return true;
  } catch (err) {
    problem(`the environment (${label}) could not be set up; the previous one stays`, err);
    return false;
  }
}
function showStep(id: string): void {
  const s = POOL_STEPS.find((x) => x.id === id) ?? (POOL_STEPS[0] as (typeof POOL_STEPS)[number]);
  if (s.id !== id) note(`no step "${id}" (${POOL_STEPS.map((x) => x.id).join(', ')}); showing ${s.id}`);
  stepId = s.id;
  sel.value = s.id;
  $('note').textContent = s.note;
  envBox.value = JSON.stringify(s.env, null, 1);
  setEnvironment(s.env, s.id);
  resetWaves();
  writeAddress(false);
}
function applyBox(): void {
  let e: Environment;
  try {
    e = JSON.parse(envBox.value) as Environment;
  } catch (err) {
    problem('the environment is not JSON', err);
    return;
  }
  if (!Array.isArray(e.land) || typeof e.sea !== 'number' || !Array.isArray(e.waves)) {
    problem('the environment needs "land" (a list of steps), "sea" (a number, m) and "waves" (a list)');
    return;
  }
  if (setEnvironment(e, 'your environment')) {
    resetWaves();
    writeAddress(true);
  }
}
function writeAddress(custom: boolean): void {
  const h = new URLSearchParams(location.hash.slice(1));
  if (custom) {
    h.delete('s');
    h.set('e', JSON.stringify(env));
  } else {
    h.set('s', stepId);
    h.delete('e');
  }
  h.set('pitch', String(cam.pitch));
  h.set('yaw', String(cam.yaw));
  h.set('gain', String(cam.gain));
  history.replaceState(null, '', `#${h.toString()}`);
}
sel.addEventListener('change', () => {
  if (sel.value.startsWith('one:')) {
    location.href = `water-study.html#c=${encodeURIComponent(JSON.stringify({ x: sel.value.slice(4) }))}`;
    return;
  }
  showStep(sel.value);
});
$('apply').addEventListener('click', applyBox);

// ---- the camera: looking at the pool's middle from `pitch` degrees above the water
const cam = {
  pitch: Number(hash.get('pitch') ?? '35') || 35,
  yaw: Number(hash.get('yaw') ?? '0') || 0,
  gain: Number(hash.get('gain') ?? '3') || 1.6,
};
for (const [id, key] of [
  ['pitch', 'pitch'],
  ['yaw', 'yaw'],
  ['gain', 'gain'],
] as const) {
  const input = $<HTMLInputElement>(id);
  const out = $(`${id}-out`);
  input.value = String(cam[key]);
  const show = () => {
    out.textContent = key === 'gain' ? `x${cam[key].toFixed(1)}` : `${cam[key].toFixed(0)}°`;
  };
  input.addEventListener('input', () => {
    cam[key] = Number(input.value);
    show();
    writeAddress(hash.has('e') || stepId === '');
  });
  show();
}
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
  const p = (cam.pitch * Math.PI) / 180;
  const yaw = (cam.yaw * Math.PI) / 180;
  const F = [Math.sin(yaw) * Math.cos(p), Math.cos(yaw) * Math.cos(p), -Math.sin(p)];
  const R = norm([Math.cos(yaw), -Math.sin(yaw), 0]);
  const U = cross(R, F);
  const ty = Math.max(Math.tan((21 * Math.PI) / 180), Math.tan((29 * Math.PI) / 180) / aspect);
  const tx = ty * aspect;
  const dist = 21;
  const aim = [DOMAIN / 2, DOMAIN / 2 - 0.5, 0.3];
  const eye = [
    (aim[0] as number) - (F[0] as number) * dist,
    (aim[1] as number) - (F[1] as number) * dist,
    (aim[2] as number) - (F[2] as number) * dist,
  ];
  const n = 0.1;
  const f = 800;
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
  const k = (f + n) / (f - n);
  vp[2] = k * (F[0] as number);
  vp[6] = k * (F[1] as number);
  vp[10] = k * (F[2] as number);
  vp[14] = -k * dot(F, eye) - (2 * f * n) / (f - n);
  return { vp, eye, F, R, U, tx, ty };
}

// ---- the frame
const SPEED = Math.max(1, Math.min(6, Math.round(Number(hash.get('speed') ?? '2') || 2))); // steps a frame
const DT = 0.03; // seconds of the wave field a step moves it
let simT = 0;
let paused = false;
const dprCap =
  Math.min(window.devicePixelRatio || 1, 2) * Math.min(1, Math.max(0.3, Number(hash.get('res') ?? '1') || 1));
function resetWaves(): void {
  simT = 0;
  for (const fb of stateFbo) {
    GL.bindFramebuffer(GL.FRAMEBUFFER, fb);
    GL.clearColor(0, 0, 0, 1);
    GL.clear(GL.COLOR_BUFFER_BIT);
  }
}
function step(): void {
  GL.bindFramebuffer(GL.FRAMEBUFFER, stateFbo[1 - cur] as WebGLFramebuffer);
  GL.viewport(0, 0, GRID, GRID);
  GL.disable(GL.DEPTH_TEST);
  GL.useProgram(pStep);
  for (const [unit, tex, name] of [
    [0, stateTex[cur], 'uState'],
    [1, baker.texture, 'uBed'],
    [2, kernelTex, 'uKernel'],
    [3, velTex, 'uVel'],
  ] as const) {
    GL.activeTexture(GL.TEXTURE0 + unit);
    GL.bindTexture(GL.TEXTURE_2D, tex as WebGLTexture);
    i1(pStep, name, unit);
  }
  f1(pStep, 'uSea', env.sea);
  f1(pStep, 'uDt', DT);
  f1(pStep, 'uTime', simT);
  f1(pStep, 'uCurrent', env.flow ? 1 : 0);
  f1(pStep, 'uK0', 6.5);
  f1(pStep, 'uPump', Number(hash.get('pump') ?? '1.5'));
  GL.uniform3fv(loc(pStep, 'uWater'), materialWater());
  i1(pStep, 'uNGen', wavesUsed.n);
  const a = new Float32Array(16);
  const b = new Float32Array(16);
  env.waves.slice(0, 4).forEach((w, i) => {
    const ang = (w.angle * Math.PI) / 180;
    a.set(
      [
        DOMAIN / 2 + w.distance * Math.cos(ang),
        DOMAIN / 2 + w.distance * Math.sin(ang),
        ((w.along ?? 0) * Math.PI) / 180,
        w.length ?? 0,
      ],
      i * 4,
    );
    b.set([w.period, w.height, 0, 0], i * 4);
  });
  GL.uniform4fv(loc(pStep, 'uGenA'), a);
  GL.uniform4fv(loc(pStep, 'uGenB'), b);
  GL.drawArrays(GL.TRIANGLES, 0, 3);
  if (env.flow) {
    // the current carries the waves: the new state is moved by it, back into the buffer it came from
    GL.bindFramebuffer(GL.FRAMEBUFFER, stateFbo[cur] as WebGLFramebuffer);
    GL.useProgram(pAdv);
    for (const [unit, tex, name] of [
      [0, stateTex[1 - cur], 'uState'],
      [1, baker.texture, 'uBed'],
      [2, velTex, 'uVel'],
    ] as const) {
      GL.activeTexture(GL.TEXTURE0 + unit);
      GL.bindTexture(GL.TEXTURE_2D, tex as WebGLTexture);
      i1(pAdv, name, unit);
    }
    f1(pAdv, 'uDt', DT);
    f1(pAdv, 'uSea', env.sea);
    GL.drawArrays(GL.TRIANGLES, 0, 3);
  } else cur = 1 - cur;
  simT += DT;
}
const MESH = { cell: 0.1, cols: Math.round(DOMAIN / 0.1) };
function draw(): void {
  const w = Math.max(2, Math.round(canvas.clientWidth * dprCap));
  const h = Math.max(2, Math.round(canvas.clientHeight * dprCap));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  GL.bindFramebuffer(GL.FRAMEBUFFER, null);
  GL.viewport(0, 0, w, h);
  GL.clearColor(0, 0, 0, 1);
  GL.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
  const c = camera(w / h);
  const common = (p: WebGLProgram) => {
    GL.activeTexture(GL.TEXTURE0);
    GL.bindTexture(GL.TEXTURE_2D, stateTex[cur] as WebGLTexture);
    i1(p, 'uState', 0);
    GL.activeTexture(GL.TEXTURE1);
    GL.bindTexture(GL.TEXTURE_2D, baker.texture);
    i1(p, 'uBed', 1);
    f1(p, 'uSea', env.sea);
    f1(p, 'uTime', simT);
    GL.uniform3fv(loc(p, 'uColours'), materialColours());
    f1(p, 'uGain', cam.gain);
  };
  GL.disable(GL.DEPTH_TEST);
  GL.useProgram(pSky);
  common(pSky);
  f3(pSky, 'uEye', c.eye);
  f3(pSky, 'uF', c.F);
  f3(pSky, 'uR', c.R);
  f3(pSky, 'uU', c.U);
  f2(pSky, 'uTan', c.tx, c.ty);
  f2(pSky, 'uRes', w, h);
  GL.drawArrays(GL.TRIANGLES, 0, 3);
  GL.enable(GL.DEPTH_TEST);
  GL.depthFunc(GL.LEQUAL);
  GL.useProgram(pWater);
  common(pWater);
  GL.uniformMatrix4fv(loc(pWater, 'uVP'), false, c.vp);
  f3(pWater, 'uEye', c.eye);
  GL.uniform4f(loc(pWater, 'uMesh'), MESH.cell, MESH.cols, 0, 0);
  GL.drawArrays(GL.TRIANGLES, 0, MESH.cols * MESH.cols * 6);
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
/** a pinned clock for pictures: the field from rest, run to T seconds of its own time, then drawn, paused */
win['__clock'] = (T: number) => {
  paused = true;
  resetWaves();
  while (simT < T) step();
  draw();
  GL.finish();
  return simT;
};

const raw = hash.get('e');
if (raw) {
  try {
    const e = JSON.parse(raw) as Environment;
    envBox.value = JSON.stringify(e, null, 1);
    sel.value = '';
    $('note').textContent = 'Your own environment, from the address.';
    if (setEnvironment(e, 'the address')) resetWaves();
    else showStep('pool');
  } catch (err) {
    problem('the address "e" is not an environment; showing the first step instead', err);
    showStep('pool');
  }
} else {
  showStep(stepId);
}
note(`built ${typeof __BUILT__ === 'string' ? __BUILT__ : '?'}`);
const clock = hash.get('clock');
if (clock !== null) {
  (win['__clock'] as (t: number) => number)(Number(clock));
}
const statsEl = $<HTMLPreElement>('stats');
let last = performance.now();
let fps = 60;
let shown = 0;
function frame(now: number): void {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (dt > 0) fps += (1 / dt - fps) * 0.1;
  if (!paused) {
    for (let i = 0; i < SPEED; i++) step();
    draw();
  }
  if (now - shown > 300) {
    shown = now;
    statsEl.textContent = `t ${simT.toFixed(1)} s   ${fps.toFixed(0)} fps   ${canvas.width}x${canvas.height}`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
/** the bed as text, for a look at what the land compiled to: one character a 0.5 m cell, '#' land, '.' deeper than 1 m, a digit the depth in tenths of a metre */
win['__bed'] = (): string => {
  const rows: string[] = [];
  for (let j = 39; j >= 0; j--) {
    let r = '';
    for (let i = 0; i < 40; i++) {
      const d = env.sea - (bedData[((j * 10 + 5) * GRID + (i * 10 + 5)) * 4] as number);
      r += d < 0.01 ? '#' : d < 1 ? String(Math.min(9, Math.floor(d * 10))) : '.';
    }
    rows.push(r);
  }
  return rows.join('\n');
};
/** the largest height in the wave field and how many texels are not numbers (a check on the sim) */
win['__stat'] = (): string => {
  const px = new Float32Array(GRID * GRID * 4);
  GL.bindFramebuffer(GL.FRAMEBUFFER, stateFbo[cur] as WebGLFramebuffer);
  GL.readPixels(0, 0, GRID, GRID, GL.RGBA, GL.FLOAT, px);
  let max = 0;
  let bad = 0;
  for (let i = 0; i < GRID * GRID; i++) {
    const v = px[i * 4] as number;
    if (Number.isFinite(v)) max = Math.max(max, Math.abs(v));
    else bad++;
  }
  return `max |h| ${max.toFixed(4)} m, ${bad} texels not numbers, t ${simT.toFixed(1)}`;
};
