// mountains.html: natural mountains from a noise height map, cheaply. The height map is made once on the CPU with the
// "eroded" fBm of Inigo Quilez's Elevated (each octave damped where the octaves below are already steep, so slopes stay
// smooth and detail gathers on ridges and in valleys). It becomes one static mesh; each frame is one draw with plain sun,
// sky light and distance haze. Drag to look round from where you stand; values come from the hash.
import { compile } from '../terrain.ts';

declare const __COMMIT__: string;
declare const __BUILT__: string;

// any hash value is a number or a range "min,max" (a single value means min = max)
const range = (k: string, d: number): [number, number] => {
  const v = new URLSearchParams(location.hash.slice(1)).get(k);
  const p = (v ?? '').split(',').map((x) => (x.trim() === '' ? Number.NaN : Number(x)));
  const a = p[0] ?? Number.NaN,
    b = p[1] ?? a;
  return Number.isNaN(a) || Number.isNaN(b) ? [d, d] : [Math.min(a, b), Math.max(a, b)];
};
const num = (k: string, d: number): number => range(k, d)[0];

const canvas = document.getElementById('view') as HTMLCanvasElement;
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false }) as WebGL2RenderingContext;

// value noise with its derivative, in -1..1
function hash(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed + 1, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483647.5 - 1;
}
function noised(x: number, y: number, seed: number): [number, number, number] {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx),
    uy = fy * fy * (3 - 2 * fy);
  const dx = 6 * fx * (1 - fx),
    dy = 6 * fy * (1 - fy);
  const a = hash(ix, iy, seed),
    b = hash(ix + 1, iy, seed),
    c = hash(ix, iy + 1, seed),
    d = hash(ix + 1, iy + 1, seed);
  const k1 = b - a,
    k2 = c - a,
    k4 = a - b - c + d;
  return [a + k1 * ux + k2 * uy + k4 * ux * uy, dx * (k1 + k4 * uy), dy * (k2 + k4 * ux)];
}
// eroded fBm: an octave counts for less where the sum of slopes so far is large.
// ruggedness (0..1) mixes each finer octave (from the third on, so the mountains stay where they are) toward its fold
// 1 - 2|n|: a crease where n crosses 0, scoops between; and lets those octaves count undamped on steep sides
function terrain(x: number, y: number, seed: number, octaves: number, rug: number): number {
  let a = 0,
    b = 1,
    sx = 0,
    sy = 0,
    px = x,
    py = y;
  for (let i = 0; i < octaves; i++) {
    const [n0, nx0, ny0] = noised(px, py, seed);
    const f = i >= 2 ? rug : 0;
    const n = n0 + f * (1 - 2 * Math.abs(n0) - n0),
      k = 1 - f - 2 * f * Math.sign(n0);
    sx += k * nx0;
    sy += k * ny0;
    a += b * n * ((1 - f) / (1 + sx * sx + sy * sy) + f);
    b *= 0.5;
    [px, py] = [2 * (0.8 * px - 0.6 * py), 2 * (0.6 * px + 0.8 * py)];
  }
  return a;
}

let N = 256,
  SEED = 0,
  H: Float32Array = new Float32Array(0),
  count = 0;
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
// the land: height map, erosion, smoothing, mesh; made again whenever a land value changes
// a ranged value varies across the land between its min and max by low-frequency value noise (its own sub-stream of seed)
const SALT: Record<string, number> = { height: 1, repose: 2, smoothing: 3, angularity: 4, ruggedness: 5 };
const field = (k: string, d: number): ((x: number, y: number) => number) => {
  const [lo, hi] = range(k, d);
  if (lo === hi) return () => lo;
  const sd = SEED * 7919 + (SALT[k] ?? 9) * 104729;
  return (x, y) => lo + (hi - lo) * Math.min(1, Math.max(0, 0.5 + 0.7 * noised(x * 2.5 + 3.7, y * 2.5 + 1.3, sd)[0]));
};
const OFF8: [number, number, number][] = [
  [-1, 0, 1],
  [1, 0, 1],
  [0, -1, 1],
  [0, 1, 1],
  [-1, -1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [1, 1, Math.SQRT2],
];
// where much land drains (sign 1: valleys) or, the land turned upside down, where much land rises to (sign -1: ridges):
// each cell passes what it has gathered to its steepest neighbour downhill; cells that gather at least min are the line
function lines(h: Float32Array, n: number, sign: number, min: number): Uint8Array {
  const order = Uint32Array.from({ length: n * n }, (_, i) => i).sort(
    (a, b) => sign * ((h[b] as number) - (h[a] as number)),
  );
  const acc = new Float32Array(n * n).fill(1);
  const out = new Uint8Array(n * n);
  for (const c of order) {
    const i = c % n,
      j = (c - i) / n;
    let best = -1,
      drop = 0;
    for (const [di, dj, w] of OFF8) {
      const x = i + di,
        y = j + dj;
      if (x < 0 || y < 0 || x >= n || y >= n) continue;
      const d = (sign * ((h[c] as number) - (h[y * n + x] as number))) / w;
      if (d > drop) [best, drop] = [y * n + x, d];
    }
    if (best >= 0) acc[best] = (acc[best] as number) + (acc[c] as number);
    if ((acc[c] as number) >= min) out[c] = 1;
  }
  return out;
}
// a box blur of radius k cells, rows then columns, twice
function blur(h: Float32Array, n: number, k: number): Float32Array {
  const b = Float32Array.from(h),
    t = new Float32Array(n * n);
  for (let pass = 0; pass < 2; pass++)
    for (const [stride, other] of [
      [1, n],
      [n, 1],
    ] as const) {
      for (let a = 0; a < n; a++)
        for (let q = 0; q < n; q++) {
          let sum = 0;
          for (let d = -k; d <= k; d++) sum += b[a * other + Math.min(n - 1, Math.max(0, q + d)) * stride] as number;
          t[a * other + q * stride] = sum / (2 * k + 1);
        }
      b.set(t);
    }
  return b;
}
// the nearest marked cell to every cell (-1 if none): nearest-site passes forward and back, twice
function nearest(mark: Uint8Array, n: number): Int32Array {
  const near = new Int32Array(n * n).fill(-1);
  for (let c = 0; c < n * n; c++) if (mark[c]) near[c] = c;
  const d2 = (c: number, t: number): number => {
    const dx = (c % n) - (t % n),
      dy = Math.floor(c / n) - Math.floor(t / n);
    return dx * dx + dy * dy;
  };
  const look = (c: number, x: number, y: number): void => {
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    const t = near[y * n + x] as number,
      m = near[c] as number;
    if (t >= 0 && (m < 0 || d2(c, t) < d2(c, m))) near[c] = t;
  };
  for (let round = 0; round < 2; round++) {
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const c = j * n + i;
        look(c, i - 1, j);
        look(c, i - 1, j - 1);
        look(c, i, j - 1);
        look(c, i + 1, j - 1);
      }
    for (let j = n - 1; j >= 0; j--)
      for (let i = n - 1; i >= 0; i--) {
        const c = j * n + i;
        look(c, i + 1, j);
        look(c, i + 1, j + 1);
        look(c, i, j + 1);
        look(c, i - 1, j + 1);
      }
  }
  return near;
}
// facets: every point lies on the straight line between its nearest ridge and its nearest valley, so the sides lose
// their roundness across the slope and fold only along the land's own ridges and valleys. The heights carried from
// them are blurred a little away from their lines, so where the nearest ridge changes the land folds, not steps.
function facets(h: Float32Array, n: number): Float32Array {
  const nr = nearest(lines(h, n, -1, 0.004 * n * n), n),
    nv = nearest(lines(h, n, 1, 0.008 * n * n), n);
  const hr = Float32Array.from(h),
    hv = Float32Array.from(h),
    dr = new Float32Array(n * n),
    dv = new Float32Array(n * n);
  const dist = (c: number, t: number): number => Math.hypot((c % n) - (t % n), Math.floor(c / n) - Math.floor(t / n));
  for (let c = 0; c < n * n; c++) {
    const r = nr[c] as number,
      v = nv[c] as number;
    if (r >= 0) [hr[c], dr[c]] = [h[r] as number, dist(c, r)];
    if (v >= 0) [hv[c], dv[c]] = [h[v] as number, dist(c, v)];
  }
  const hrb = blur(hr, n, 4),
    hvb = blur(hv, n, 4);
  const f = Float32Array.from(h);
  for (let c = 0; c < n * n; c++) {
    const a = dr[c] as number,
      b = dv[c] as number;
    // exact heights near their own line (peaks and valley floors stay), blurred further off where lines change
    const ur = Math.min(1, a / 6),
      uv = Math.min(1, b / 6);
    const top = (hr[c] as number) * (1 - ur) + (hrb[c] as number) * ur,
      bot = (hv[c] as number) * (1 - uv) + (hvb[c] as number) * uv;
    if (a + b > 0) f[c] = (top * b + bot * a) / (a + b);
  }
  return f;
}
// the land without and with facets; angularity mixes between them, so dragging it does not make the land again
let H0: Float32Array = new Float32Array(0),
  F: Float32Array = new Float32Array(0);
function makeLand(): void {
  N = Math.max(32, Math.min(512, Math.round(num('grid', 256)))); // vertices per side
  const scale = num('scale', 5); // noise cells across the land: more means more, smaller mountains
  SEED = Math.round(num('seed', 0));
  const heightAt = field('height', 1),
    rugAt = field('ruggedness', 0);
  H = new Float32Array(N * N);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = i / (N - 1),
        y = j / (N - 1);
      // a little lift so the mountains stand above valley floors, not a sea of bumps
      const t = terrain(x * scale + 11.3, y * scale + 7.1, SEED, 9, Math.min(1, Math.max(0, rugAt(x, y))));
      H[j * N + i] = 0.09 * heightAt(x, y) * (t + 0.6 * Math.max(0, t) * Math.max(0, t));
    }
  // thermal erosion: where the drop to a neighbour exceeds tan(repose) * distance, move a fraction of the excess downhill
  const tErode0 = performance.now();
  {
    const rep = field('repose', 35),
      smo = field('smoothing', 0.5);
    const cell = 1 / (N - 1);
    const talus = new Float32Array(N * N);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++)
        talus[j * N + i] = Math.tan((Math.min(rep(i / (N - 1), j / (N - 1)), 89.9) * Math.PI) / 180) * cell;
    const D = new Float32Array(N * N);
    const off = Int32Array.of(-1, 1, -N, N, -N - 1, -N + 1, N - 1, N + 1);
    const wt = Float32Array.of(1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2);
    for (let it = 0; it < 40; it++) {
      D.fill(0);
      for (let j = 1; j < N - 1; j++)
        for (let i = 1; i < N - 1; i++) {
          const c = j * N + i,
            h = H[c] ?? 0,
            T = talus[c] ?? 0;
          let give = 0;
          for (let q = 0; q < 8; q++) {
            const n = c + (off[q] as number);
            const e = h - (H[n] as number) - T * (wt[q] as number);
            if (e > 0) {
              give += 0.1 * e;
              D[n] = (D[n] as number) + 0.1 * e;
            }
          }
          D[c] = (D[c] as number) - give;
        }
      for (let c = 0; c < N * N; c++) H[c] = (H[c] ?? 0) + (D[c] ?? 0);
    }
    // smoothing: 0 keeps the creases, 1 rounds them (mix toward a box-blurred copy, radius 3 cells, twice)
    const B = Float32Array.from(H),
      S = new Float32Array(N * N);
    for (let pass = 0; pass < 2; pass++)
      for (const [stride, other] of [
        [1, N],
        [N, 1],
      ] as const) {
        for (let a = 0; a < N; a++)
          for (let b = 0; b < N; b++) {
            const base = a * other;
            let sum = 0;
            for (let k = -3; k <= 3; k++) sum += B[base + Math.min(N - 1, Math.max(0, b + k)) * stride] as number;
            S[base + b * stride] = sum / 7;
          }
        B.set(S);
      }
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const m = Math.min(1, Math.max(0, smo(i / (N - 1), j / (N - 1))));
        H[j * N + i] = (H[j * N + i] ?? 0) * (1 - m) + (B[j * N + i] ?? 0) * m;
      }
  }
  F = facets(H, N);
  H0 = H;
  H = Float32Array.from(H0);
  (window as unknown as { __erodeMs: number }).__erodeMs = performance.now() - tErode0;
}
function makeMesh(): void {
  const angAt = field('angularity', 0);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const c = j * N + i,
        m = Math.min(1, Math.max(0, angAt(i / (N - 1), j / (N - 1))));
      H[c] = (H0[c] as number) * (1 - m) + (F[c] as number) * m;
    }
  const verts = new Float32Array(N * N * 6);
  const step = 1 / (N - 1);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const k = (j * N + i) * 6;
      const nx = at(i - 1, j) - at(i + 1, j),
        nz = at(i, j - 1) - at(i, j + 1),
        ny = 2 * step;
      const l = Math.hypot(nx, ny, nz);
      verts.set([i * step - 0.5, at(i, j), j * step - 0.5, nx / l, ny / l, nz / l], k);
    }
  const idx = new Uint32Array((N - 1) * (N - 1) * 6);
  let q = 0;
  for (let j = 0; j < N - 1; j++)
    for (let i = 0; i < N - 1; i++) {
      const v = j * N + i;
      idx.set([v, v + N, v + 1, v + 1, v + N, v + N + 1], q);
      q += 6;
    }
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  count = idx.length;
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
const LAND = ['height', 'scale', 'seed', 'grid', 'ruggedness', 'repose', 'smoothing'];
let landKey = '',
  meshKey = '';
const apply = (only?: string): void => {
  const key = LAND.map((k) => range(k, Number.NaN).join(',')).join(';');
  if (key !== landKey) {
    landKey = key;
    makeLand();
  }
  const mk = `${key};${range('angularity', Number.NaN).join(',')}`;
  if (mk !== meshKey) {
    meshKey = mk;
    makeMesh();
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
  ver.textContent = `built ${typeof __BUILT__ === 'string' ? __BUILT__ : '?'} · ${typeof __COMMIT__ === 'string' ? __COMMIT__ : '?'}`;
  ver.style.cssText = 'opacity:0.7';
  const head = document.createElement('div');
  head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin:0 0 4px';
  head.append(ver, closer);
  panel?.append(head);
  // a press anywhere outside the panel closes it
  document.addEventListener('pointerdown', (e) => {
    if (box?.open && !box.contains(e.target as Node)) box.removeAttribute('open');
  });
  const rows: [string, string, number, number, number, number, boolean][] = [
    // key, label, default, min, max, step, ranged
    ['height', 'height', 1, 0, 3, 0.05, false],
    ['scale', 'scale', 5, 1, 20, 0.5, false],
    ['seed', 'seed', 0, 0, 99, 1, false],
    ['sun', 'sun', 0.3, 0, 1, 0.01, false],
    ['haze', 'haze', 1, 0, 4, 0.05, false],
    ['lift', 'lift', 1, 0, 4, 0.05, false],
    ['grid', 'grid', 256, 32, 512, 32, false],
    ['turn', 'turn', 0, -360, 360, 1, false],
    ['tilt', 'tilt', 6, -30, 60, 1, false],
    ['fov', 'fov', 50, 20, 120, 1, false],
    ['repose', 'angle of repose (°)', 35, 5, 89, 1, true],
    ['smoothing', 'smoothing', 0.5, 0, 1, 0.01, true],
    ['ruggedness', 'ruggedness', 0, 0, 1, 0.01, true],
    ['angularity', 'angularity', 0, 0, 1, 0.01, true],
  ];
  for (const [k, label, d, min, max, inc, ranged] of rows) {
    const [lo, hi] = range(k, d);
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:6px;margin:2px 0';
    const name = document.createElement('span');
    name.textContent = label;
    name.style.cssText = 'width:9.5em';
    const mk = (v: number): HTMLInputElement => {
      const el = document.createElement('input');
      el.type = 'range';
      el.setAttribute('aria-label', label);
      Object.assign(el, { min: String(min), max: String(max), step: String(inc), value: String(v) });
      return el;
    };
    const a = mk(lo),
      b = mk(hi);
    const out = document.createElement('span');
    out.style.cssText = 'width:5em';
    const show = (): void => {
      const x = Math.min(Number(a.value), Number(b.value)),
        y = Math.max(Number(a.value), Number(b.value));
      out.textContent = ranged && x !== y ? `${x},${y}` : String(x);
    };
    show();
    const commit = (): void => {
      show();
      put(k, ranged ? out.textContent || String(d) : a.value);
    };
    a.addEventListener('input', commit);
    b.addEventListener('input', commit);
    if (ranged) {
      const wrap = document.createElement('span');
      wrap.style.cssText = 'position:relative;display:inline-block;width:140px;height:20px';
      for (const el of [a, b]) {
        el.style.cssText = 'position:absolute;left:0;top:0;width:100%;margin:0;pointer-events:none;background:none';
        el.classList.add('thumb2');
        wrap.append(el);
      }
      row.append(name, wrap, out);
    } else row.append(name, a, out);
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
