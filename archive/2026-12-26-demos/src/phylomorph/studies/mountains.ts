// mountains.html: heroic mountains as a plain grey height map, round to sharp. The height is a base fBm with analytic
// slope, then Rune Skovbo Johansen's erosion filter (erosion.ts) cuts branching gullies and knife ridges into it. It is
// made once on the CPU into one static mesh; each frame is one draw with plain sun, sky light and distance haze.
// Drag to look round from where you stand; values come from the hash.
import { compile } from '../terrain.ts';
import { defaultParams, erosionFilter, fbm } from './erosion.ts';
import { METHODS, type Method, shapeHeights } from './mountain-shapes.ts';

declare const __COMMIT__: string;
declare const __BUILT__: string;

// a hash value as a number, or the default
const num = (k: string, d: number): number => {
  const v = Number(new URLSearchParams(location.hash.slice(1)).get(k) ?? Number.NaN);
  return Number.isNaN(v) ? d : v;
};

// when the page was built, in the viewer's local time, like "Dec 8 8:42am"
const methodName = (): Method => {
  const v = new URLSearchParams(location.hash.slice(1)).get('method') as Method | null;
  return v && METHODS.includes(v) ? v : 'elevated';
};

const builtAt = (): string => {
  const d = typeof __BUILT__ === 'string' ? new Date(__BUILT__) : null;
  if (!d || Number.isNaN(d.getTime())) return '?';
  const mon = d.toLocaleString('en-US', { month: 'short' });
  const h = d.getHours() % 12 || 12;
  return `${mon} ${d.getDate()} ${h}:${String(d.getMinutes()).padStart(2, '0')}${d.getHours() < 12 ? 'am' : 'pm'}`;
};

const canvas = document.getElementById('view') as HTMLCanvasElement;
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false }) as WebGL2RenderingContext;

let N = 256,
  H: Float32Array = new Float32Array(0),
  count = 0;
// the height at a grid cell, clamped at the edges
const at = (i: number, j: number): number =>
  H[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))] ?? 0;
const vao = gl.createVertexArray();
const vbo = gl.createBuffer(),
  ibo = gl.createBuffer();
gl.bindVertexArray(vao);
gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
gl.enableVertexAttribArray(1);
gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);

// the land, made again whenever a land value changes: base fBm, erosion filter, then the mesh with normals from heights
function makeLand(): void {
  const t0 = performance.now();
  N = Math.max(32, Math.min(512, Math.round(num('grid', 256)))); // vertices per side
  const scale = num('scale', 3); // base noise cells across the land: more means more, smaller mountains
  const seed = Math.round(num('seed', 0));
  const height = num('height', 1);
  const sharp = Math.min(1, Math.max(0, num('sharpness', 0.8)));
  const q = defaultParams();
  q.strength = 0.22 * 2 * num('erosion', 0.6);
  q.octaves = Math.max(1, Math.round(num('detail', 6)));
  // sharpness: 0 rounds ridges and creases wide and lets gullies fade in late; 1 keeps them crisp and cuts early
  const soft = 1 - sharp;
  q.rounding = [0.1 + 1.6 * soft, 0.9 * soft, 0.1 + 1.2 * soft, 2];
  q.gullyWeight = 0.3 + 0.3 * sharp;
  q.onset = [1.25 - 0.7 * soft, 1.25 - 0.7 * soft, 2.8, 1.5];
  const ox = seed * 17.31 + 5.3,
    oy = seed * 9.77 + 2.9;
  H = new Float32Array(N * N);
  const method = methodName();
  if (method !== 'filter')
    H = shapeHeights(method, { N, scale, seed, height, detail: q.octaves, erosion: num('erosion', 0.6), sharp });
  else
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const x = i / (N - 1) + ox,
          y = j / (N - 1) + oy;
        // base: a few octaves, so big masses, raised to 0..1 around 0.5
        const b = fbm(x, y, scale, 4, 2, 0.45);
        const A = 0.25;
        const base: [number, number, number] = [0.5 + A * b[0], A * b[1], A * b[2]];
        const fade = Math.min(1, Math.max(-1, (base[0] - 0.5) / (A * 0.6)));
        const d = erosionFilter(x, y, base, fade, q);
        H[j * N + i] = (base[0] + d[0] - 0.5) * height;
      }
  const verts = new Float32Array(N * N * 6);
  const step = 1 / (N - 1);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const nx = at(i - 1, j) - at(i + 1, j),
        nz = at(i, j - 1) - at(i, j + 1),
        ny = 2 * step;
      const l = Math.hypot(nx, ny, nz);
      verts.set([i * step - 0.5, at(i, j), j * step - 0.5, nx / l, ny / l, nz / l], (j * N + i) * 6);
    }
  const idx = new Uint32Array((N - 1) * (N - 1) * 6);
  let q2 = 0;
  for (let j = 0; j < N - 1; j++)
    for (let i = 0; i < N - 1; i++) {
      const v = j * N + i;
      idx.set([v, v + N, v + 1, v + 1, v + N, v + N + 1], q2);
      q2 += 6;
    }
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  count = idx.length;
  (window as unknown as { __landMs: number }).__landMs = performance.now() - t0;
}

const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor;
uniform mat4 uView, uProj; out vec3 vPos, vNor;
void main() { vPos = aPos; vNor = aNor; gl_Position = uProj * uView * vec4(aPos, 1.0); }`;
const FS = `#version 300 es
precision highp float;
in vec3 vPos, vNor; uniform vec3 uEye, uSun; uniform float uHaze; out vec4 o;
void main() {
  vec3 n = normalize(vNor);
  float steep = 1.0 - n.y;
  vec3 alb = vec3(0.2); // one grey: the study is about shape
  float sun = max(dot(n, uSun), 0.0);
  float sky = 0.5 + 0.5 * n.y;
  vec3 col = alb * (vec3(1.0, 0.95, 0.85) * 1.5 * sun + vec3(0.35, 0.45, 0.6) * 0.55 * sky);
  float d = length(vPos - uEye);
  vec3 hor = vec3(0.45, 0.55, 0.70);
  col = mix(col, hor, 1.0 - exp(-max(d - 0.15, 0.0) * 1.1 * uHaze));
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;
const prog = compile(gl, VS, FS);
const U = (k: string): WebGLUniformLocation | null => gl.getUniformLocation(prog, k);

const state = { turn: num('turn', 0), tilt: num('tilt', 6), fov: num('fov', 50) };
// a hash change applies at once: land values make the land again, view values move the view; nothing reloads
const LAND = ['height', 'scale', 'seed', 'sharpness', 'erosion', 'detail', 'grid'];
let landKey = '';
const apply = (only?: string): void => {
  const key = LAND.map((k) => num(k, Number.NaN)).join(';') + methodName();
  if (key !== landKey) {
    landKey = key;
    makeLand();
  }
  for (const k of ['turn', 'tilt', 'fov'] as const) if (!only || only === k) state[k] = num(k, state[k]);
  draw();
};
addEventListener('hashchange', () => apply());

// the panel: every hash value, editable; editing writes the hash, which reloads
{
  const panel = document.getElementById('panel');
  // a slider writes the hash without a history entry and applies once per frame
  let pending = '';
  const put = (k: string, v: string): void => {
    const qs = new URLSearchParams(location.hash.slice(1));
    qs.set(k, v);
    history.replaceState(null, '', `#${qs.toString()}`);
    if (pending) return;
    pending = k;
    requestAnimationFrame(() => {
      const only = pending;
      pending = '';
      apply(only);
    });
  };
  const box = panel?.parentElement as HTMLDetailsElement | null;
  const closer = document.createElement('button');
  closer.textContent = '×';
  closer.setAttribute('aria-label', 'Close parameters');
  closer.style.cssText =
    'font:20px/1 system-ui;color:#fff;background:none;border:0;padding:0 2px 4px 8px;cursor:pointer';
  closer.addEventListener('click', () => box?.removeAttribute('open'));
  // which version this is: when it was built, and the build's hash of the source (the same one every page shows)
  const ver = document.createElement('div');
  ver.textContent = `built ${builtAt()} · ${typeof __COMMIT__ === 'string' ? __COMMIT__ : '?'}`;
  ver.style.cssText = 'opacity:0.7';
  const head = document.createElement('div');
  head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin:0 0 4px';
  head.append(ver, closer);
  panel?.append(head);
  // a press anywhere outside the panel closes it
  document.addEventListener('pointerdown', (e) => {
    if (box?.open && !box.contains(e.target as Node)) box.removeAttribute('open');
  });
  const sel = document.createElement('select');
  sel.setAttribute('aria-label', 'method');
  for (const m of METHODS) sel.append(new Option(m, m, false, m === methodName()));
  sel.addEventListener('change', () => put('method', sel.value));
  panel?.append(sel);
  const rows: [string, string, number, number, number, number][] = [
    // key, label, default, min, max, step
    ['height', 'height', 1, 0, 3, 0.05],
    ['scale', 'scale', 3, 1, 12, 0.25],
    ['seed', 'seed', 0, 0, 99, 1],
    ['sharpness', 'sharpness', 0.8, 0, 1, 0.01],
    ['erosion', 'erosion', 0.6, 0, 1.5, 0.01],
    ['detail', 'detail', 6, 1, 8, 1],
    ['sun', 'sun', 0.3, 0, 1, 0.01],
    ['haze', 'haze', 1, 0, 4, 0.05],
    ['lift', 'lift', 1, 0, 4, 0.05],
    ['grid', 'grid', 256, 32, 512, 32],
    ['turn', 'turn', 0, -360, 360, 1],
    ['tilt', 'tilt', 6, -30, 60, 1],
    ['fov', 'fov', 50, 20, 120, 1],
  ];
  for (const [k, label, d, min, max, inc] of rows) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:6px;margin:2px 0';
    const name = document.createElement('span');
    name.textContent = label;
    name.style.cssText = 'width:9.5em';
    const el = document.createElement('input');
    el.type = 'range';
    el.setAttribute('aria-label', label);
    Object.assign(el, { min: String(min), max: String(max), step: String(inc), value: String(num(k, d)) });
    const out = document.createElement('span');
    out.style.cssText = 'width:5em';
    out.textContent = el.value;
    el.addEventListener('input', () => {
      out.textContent = el.value;
      put(k, el.value);
    });
    row.append(name, el, out);
    panel?.append(row);
  }
}

function frame(): void {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = Math.round(canvas.clientWidth * dpr),
    h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
  gl.viewport(0, 0, w, h);
  gl.clearColor(0.55, 0.68, 0.85, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  // the eye stands at the middle of the land, a little above the ground there; a drag turns it where it stands
  const a = (state.turn * Math.PI) / 180;
  const ex = 0,
    ez = 0;
  const ey =
    Math.max(at(Math.round((ex + 0.5) * (N - 1)), Math.round((ez + 0.5) * (N - 1))) + 0.025, 0.07) * num('lift', 1);
  const t = (state.tilt * Math.PI) / 180;
  const fx = -Math.sin(a) * Math.cos(t),
    fy = -Math.sin(t),
    fz = -Math.cos(a) * Math.cos(t);
  // view matrix from forward f, up y
  const rx = -fz,
    rz = fx,
    rl = Math.hypot(rx, rz);
  const r: [number, number, number] = [rx / rl, 0, rz / rl];
  const u: [number, number, number] = [r[1] * fz - r[2] * fy, r[2] * fx - r[0] * fz, r[0] * fy - r[1] * fx];
  const e: [number, number, number] = [ex, ey, ez],
    f: [number, number, number] = [fx, fy, fz];
  const dot = (p: number[], s: number[]): number =>
    (p[0] ?? 0) * (s[0] ?? 0) + (p[1] ?? 0) * (s[1] ?? 0) + (p[2] ?? 0) * (s[2] ?? 0);
  // prettier-ignore
  const view = [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, e), -dot(u, e), dot(f, e), 1];
  const ft = 1 / Math.tan((state.fov * Math.PI) / 360),
    asp = w / h,
    nr = 0.002,
    fr = 3;
  // prettier-ignore
  const proj = [ft / asp, 0, 0, 0, 0, ft, 0, 0, 0, 0, (fr + nr) / (nr - fr), -1, 0, 0, (2 * fr * nr) / (nr - fr), 0];
  gl.useProgram(prog);
  gl.uniformMatrix4fv(U('uView'), false, view);
  gl.uniformMatrix4fv(U('uProj'), false, proj);
  gl.uniform3f(U('uEye'), ex, ey, ez);
  const sa = num('sun', 0.3) * Math.PI * 2,
    se = 0.45;
  gl.uniform3f(U('uSun'), Math.sin(sa) * Math.cos(se), Math.sin(se), Math.cos(sa) * Math.cos(se));
  gl.uniform1f(U('uHaze'), num('haze', 1));
  gl.bindVertexArray(vao);
  gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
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
apply();
let last: [number, number] | null = null;
canvas.addEventListener('pointerdown', (e) => {
  last = [e.clientX, e.clientY];
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!last) return;
  state.turn -= (e.clientX - last[0]) * 0.15;
  state.tilt = Math.max(-30, Math.min(60, state.tilt + (e.clientY - last[1]) * 0.12));
  last = [e.clientX, e.clientY];
  draw();
});
canvas.addEventListener('pointerup', () => {
  last = null;
});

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
