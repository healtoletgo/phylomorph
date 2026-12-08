// mountain-shapes.ts: height-field methods for mountains.html, each returning N*N heights (row j, column i) in about
// -0.25..0.35 times `height`. The land is one unit wide. Methods: elevated (Inigo Quilez's eroded fBm), ridged (Musgrave
// ridged multifractal, lightly warped), droplets (particle hydraulic erosion), uplift (stream-power uplift and rivers).

import { defaultParams, erosionFilter } from './erosion.ts';

export const METHODS = ['range', 'filter', 'elevated', 'ridged', 'droplets', 'uplift'] as const;
export type Method = (typeof METHODS)[number];
export type ShapeParams = {
  N: number;
  scale: number;
  seed: number;
  height: number;
  detail: number;
  erosion: number;
  sharp?: number;
};

// ---- gradient noise with derivative, -1..1 ----
function hashI(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed + 1, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
type N3 = [number, number, number];
function noiseD(x: number, y: number, seed: number): N3 {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10),
    uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const dx = 30 * fx * fx * (fx - 1) * (fx - 1),
    dy = 30 * fy * fy * (fy - 1) * (fy - 1);
  const g = (cx: number, cy: number): [number, number] => {
    const a = (hashI(cx, cy, seed) / 4294967296) * 6.283185307;
    return [Math.cos(a), Math.sin(a)];
  };
  const ga = g(ix, iy),
    gb = g(ix + 1, iy),
    gc = g(ix, iy + 1),
    gd = g(ix + 1, iy + 1);
  const va = ga[0] * fx + ga[1] * fy,
    vb = gb[0] * (fx - 1) + gb[1] * fy,
    vc = gc[0] * fx + gc[1] * (fy - 1),
    vd = gd[0] * (fx - 1) + gd[1] * (fy - 1);
  const k = va - vb - vc + vd;
  const S = 1.41;
  return [
    S * (va + ux * (vb - va) + uy * (vc - va) + ux * uy * k),
    S *
      (ga[0] +
        ux * (gb[0] - ga[0]) +
        uy * (gc[0] - ga[0]) +
        ux * uy * (ga[0] - gb[0] - gc[0] + gd[0]) +
        dx * (uy * k + vb - va)),
    S *
      (ga[1] +
        ux * (gb[1] - ga[1]) +
        uy * (gc[1] - ga[1]) +
        ux * uy * (ga[1] - gb[1] - gc[1] + gd[1]) +
        dy * (ux * k + vc - va)),
  ];
}
const rot = (x: number, y: number): [number, number] => [2 * (0.8 * x - 0.6 * y), 2 * (0.6 * x + 0.8 * y)];

// plain fBm of noiseD
function fbm(x: number, y: number, seed: number, oct: number, gain: number): number {
  let a = 0,
    b = 1,
    px = x,
    py = y;
  for (let i = 0; i < oct; i++) {
    a += b * noiseD(px, py, seed + i * 31)[0];
    b *= gain;
    [px, py] = rot(px, py);
  }
  return a;
}

// ---- 2. elevated: eroded fBm, each octave damped by 1/(1+|sum of gradients|^2) ----
function elevated(p: ShapeParams): Float32Array {
  const { N } = p;
  const H = new Float32Array(N * N);
  const oct = Math.min(p.detail + 1, 7);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      let px = (i / (N - 1)) * p.scale * 0.8 + p.seed * 17.3,
        py = (j / (N - 1)) * p.scale * 0.8 + p.seed * 9.7;
      let a = 0,
        b = 0.5,
        sx = 0,
        sy = 0;
      for (let o = 0; o < oct; o++) {
        const [n, nx, ny] = noiseD(px, py, p.seed * 5 + o);
        sx += nx;
        sy += ny;
        a += (b * n) / (1 + 1.0 * (sx * sx + sy * sy));
        b *= 0.5;
        [px, py] = rot(px, py);
      }
      H[j * N + i] = a;
    }
  return H;
}

// ---- 3. ridged: Musgrave ridged multifractal, lightly domain-warped ----
function ridged(p: ShapeParams): Float32Array {
  const { N } = p;
  const H = new Float32Array(N * N);
  const oct = Math.min(p.detail, 5);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      let x = (i / (N - 1)) * p.scale + p.seed * 17.3,
        y = (j / (N - 1)) * p.scale + p.seed * 9.7;
      // light domain warp so ridges bend like real ranges
      const wx = noiseD(x * 0.5 + 11.1, y * 0.5 + 3.3, p.seed + 101)[0],
        wy = noiseD(x * 0.5 + 7.7, y * 0.5 + 19.1, p.seed + 202)[0];
      x = x + 0.55 * (wx ?? 0);
      y = y + 0.55 * (wy ?? 0);
      let sum = 0,
        amp = 1,
        w = 1;
      const offset = 1.0,
        gain = 2.2;
      for (let o = 0; o < oct; o++) {
        let s = offset - Math.abs(noiseD(x, y, p.seed * 3 + o)[0]);
        s *= s;
        s *= w;
        w = Math.min(1, Math.max(0, s * gain));
        sum += s * amp;
        amp *= 0.42;
        [x, y] = rot(x, y);
      }
      H[j * N + i] = sum;
    }
  return H;
}

// ---- 4. droplets: particle hydraulic erosion on a noise base (Beyer; Lague) ----
export function droplets(p: ShapeParams): Float32Array {
  const { N } = p;
  const HS = N * 0.3; // working height in cells, so slopes are per-cell
  const h = ridged({ ...p, detail: 3 });
  {
    const srt = Float32Array.from(h).sort();
    const lo = srt[0] as number,
      hi = srt[srt.length - 1] as number;
    for (let k = 0; k < h.length; k++) h[k] = (((h[k] as number) - lo) / (hi - lo)) * HS * 0.6;
  }

  const floor = Float32Array.from(h, (v) => v * 0.2); // erosion never digs below a fifth of the original height
  let rs = (p.seed * 2654435761 + 12345) >>> 0;
  const rnd = (): number => {
    rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0;
    return rs / 4294967296;
  };
  const inertia = 0.05,
    capK = 4,
    minCap = 0.02,
    depK = 0.3,
    eroK = 0.25 * Math.min(1.5, p.erosion + 0.4),
    evap = 0.012,
    grav = 4,
    life = 50,
    R = 3;
  // erosion brush weights
  const bo: number[] = [],
    bw: number[] = [];
  let ws = 0;
  for (let dy = -R; dy <= R; dy++)
    for (let dx = -R; dx <= R; dx++) {
      const d = Math.hypot(dx, dy);
      if (d < R) {
        bo.push(dy * N + dx);
        bw.push(R - d);
        ws += R - d;
      }
    }
  for (let k = 0; k < bw.length; k++) bw[k] = (bw[k] as number) / ws;
  const n = Math.round(N * N * 4);
  const gradAt = (x: number, y: number): [number, number, number] => {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      u = x - xi,
      v = y - yi,
      c = yi * N + xi;
    const a = h[c] as number,
      b = h[c + 1] as number,
      cc = h[c + N] as number,
      d = h[c + N + 1] as number;
    return [
      (b - a) * (1 - v) + (d - cc) * v,
      (cc - a) * (1 - u) + (d - b) * u,
      a * (1 - u) * (1 - v) + b * u * (1 - v) + cc * (1 - u) * v + d * u * v,
    ];
  };
  const border = R + 2;
  for (let it = 0; it < n; it++) {
    let x = border + rnd() * (N - 2 * border - 1),
      y = border + rnd() * (N - 2 * border - 1),
      dx = 0,
      dy = 0,
      sp = 1,
      water = 1,
      sed = 0;
    for (let l = 0; l < life; l++) {
      const xi = Math.floor(x),
        yi = Math.floor(y);
      const [gx, gy, hc] = gradAt(x, y);
      dx = dx * inertia - gx * (1 - inertia);
      dy = dy * inertia - gy * (1 - inertia);
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) break;
      dx /= len;
      dy /= len;
      const nx = x + dx,
        ny = y + dy;
      if (nx < border || nx >= N - border - 1 || ny < border || ny >= N - border - 1) break;
      const dh = gradAt(nx, ny)[2] - hc;
      const cap = Math.max(-dh, minCap) * sp * water * capK;
      if (sed > cap || dh > 0) {
        const dep = dh > 0 ? Math.min(dh, sed) : (sed - cap) * depK;
        sed -= dep;
        const u = x - xi,
          v = y - yi,
          c = yi * N + xi;
        h[c] = (h[c] as number) + dep * (1 - u) * (1 - v);
        h[c + 1] = (h[c + 1] as number) + dep * u * (1 - v);
        h[c + N] = (h[c + N] as number) + dep * (1 - u) * v;
        h[c + N + 1] = (h[c + N + 1] as number) + dep * u * v;
      } else {
        const amt = Math.min((cap - sed) * eroK, -dh);
        const c = yi * N + xi;
        for (let k = 0; k < bo.length; k++) {
          const q = c + (bo[k] as number);
          const take = Math.min(amt * (bw[k] as number), Math.max(0, (h[q] as number) - (floor[q] as number)));
          h[q] = (h[q] as number) - take;
        }
        sed += amt;
      }
      sp = Math.min(3, Math.sqrt(Math.max(0, sp * sp - dh * grav)));
      water *= 1 - evap;
      x = nx;
      y = ny;
    }
  }
  return h;
}

// ---- 5. uplift: stream-power uplift and rivers, Braun and Willett's implicit solver, Cordonnier et al. ----
function uplift(p: ShapeParams): Float32Array {
  const M = Math.min(p.N, 256);
  const d = 1 / (M - 1);
  const U = new Float32Array(M * M),
    h = new Float32Array(M * M);
  for (let j = 0; j < M; j++)
    for (let i = 0; i < M; i++) {
      const x = (i / (M - 1)) * p.scale * 0.9 + p.seed * 17.3,
        y = (j / (M - 1)) * p.scale * 0.9 + p.seed * 9.7;
      const wx = 0.5 * noiseD(x * 0.8 + 3, y * 0.8 + 9, p.seed + 7)[0],
        wy = 0.5 * noiseD(x * 0.8 + 8, y * 0.8 + 2, p.seed + 8)[0];
      const f = 0.5 + 0.55 * fbm(x + wx, y + wy, p.seed + 60, 3, 0.5);
      const u = Math.max(0.15, f);
      U[j * M + i] = u;
      h[j * M + i] = (U[j * M + i] as number) * 10 + 0.5 * fbm(x * 6, y * 6, p.seed, 3, 0.5);
    }
  const nb = [
    [-1, 0, 1],
    [1, 0, 1],
    [0, -1, 1],
    [0, 1, 1],
    [-1, -1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [1, 1, Math.SQRT2],
  ] as const;
  const order = new Int32Array(M * M),
    recv = new Int32Array(M * M),
    area = new Float32Array(M * M),
    heap = new Int32Array(M * M + 8);
  const seen = new Uint8Array(M * M);
  const K = 1, // erodibility, with A in unit-land area
    dt = 1,
    iters = 40;
  for (let it = 0; it < iters; it++) {
    // priority flood from the border (base level 0): the pop order puts receivers before donors
    seen.fill(0);
    let hs = 0;
    const push = (c: number): void => {
      let k = hs++;
      heap[k] = c;
      while (k > 0) {
        const pa = (k - 1) >> 1;
        if ((h[heap[pa] as number] as number) <= (h[c] as number)) break;
        heap[k] = heap[pa] as number;
        k = pa;
      }
      heap[k] = c;
    };
    const pop = (): number => {
      const top = heap[0] as number;
      const last = heap[--hs] as number;
      let k = 0;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= hs) break;
        if (c + 1 < hs && (h[heap[c + 1] as number] as number) < (h[heap[c] as number] as number)) c++;
        if ((h[heap[c] as number] as number) >= (h[last] as number)) break;
        heap[k] = heap[c] as number;
        k = c;
      }
      heap[k] = last;
      return top;
    };
    for (let j = 0; j < M; j++)
      for (let i = 0; i < M; i++)
        if (i === 0 || j === 0 || i === M - 1 || j === M - 1) {
          const c = j * M + i;
          h[c] = 0;
          recv[c] = c;
          seen[c] = 1;
          push(c);
        }
    let cnt = 0;
    while (hs > 0) {
      const c = pop();
      order[cnt++] = c;
      const ci = c % M,
        cj = (c / M) | 0;
      for (const [ox, oy] of nb) {
        const ni = ci + ox,
          nj = cj + oy;
        if (ni < 0 || nj < 0 || ni >= M || nj >= M) continue;
        const q = nj * M + ni;
        if (seen[q]) continue;
        seen[q] = 1;
        recv[q] = c;
        if ((h[q] as number) <= (h[c] as number)) h[q] = (h[c] as number) + 1e-6; // fill a pit, tilted to drain
        push(q);
      }
    }
    area.fill(d * d);
    for (let k = cnt - 1; k > 0; k--) {
      const c = order[k] as number;
      const r = recv[c] as number;
      if (r !== c) area[r] = (area[r] as number) + (area[c] as number);
    }
    for (let k = 0; k < cnt; k++) {
      const c = order[k] as number;
      const r = recv[c] as number;
      if (r === c) continue;
      const dist = Math.hypot(((c % M) - (r % M)) * d, (((c / M) | 0) - ((r / M) | 0)) * d);
      const f = (dt * K * Math.sqrt(area[c] as number)) / dist;
      h[c] = ((h[c] as number) + dt * (U[c] as number) + f * (h[r] as number)) / (1 + f);
    }
    // a little hillslope diffusion
    if (it % 2 === 0 && it < iters - 4) {
      const t = h.slice();
      for (let j = 1; j < M - 1; j++)
        for (let i = 1; i < M - 1; i++) {
          const c = j * M + i;
          h[c] =
            (t[c] as number) +
            0.01 *
              ((t[c - 1] as number) +
                (t[c + 1] as number) +
                (t[c - M] as number) +
                (t[c + M] as number) -
                4 * (t[c] as number));
        }
    }
  }
  // resample to N and add small noise detail where it is steep enough to matter
  const { N } = p;
  const out = new Float32Array(N * N);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const fx = (i / (N - 1)) * (M - 1),
        fy = (j / (N - 1)) * (M - 1);
      const xi = Math.min(M - 2, Math.floor(fx)),
        yi = Math.min(M - 2, Math.floor(fy)),
        u = fx - xi,
        v = fy - yi,
        c = yi * M + xi;
      const a = h[c] as number,
        b = h[c + 1] as number,
        cc = h[c + M] as number,
        dd = h[c + M + 1] as number;
      const hv = a * (1 - u) * (1 - v) + b * u * (1 - v) + cc * (1 - u) * v + dd * u * v;
      const sl = Math.hypot(b - a, cc - a) * (M - 1);
      const x = (i / (N - 1)) * 40 + p.seed,
        y = (j / (N - 1)) * 40 + p.seed;
      out[j * N + i] =
        hv +
        0.0 * sl +
        0.012 * hv * fbm(x, y, p.seed + 5, 3, 0.5) * 0 +
        0.004 * Math.min(1, sl * 0.3) * fbm(x, y, p.seed + 5, 3, 0.5);
    }
  return out;
}

// ---- 6. range: big ridged massifs lifting elevated's eroded fBm, then the erosion filter cuts gullies into the faces ----
function range(p: ShapeParams): Float32Array {
  const { N } = p;
  const sharp = p.sharp ?? 0.8,
    soft = 1 - sharp;
  const step = 1 / (N - 1);
  const ox = p.seed * 17.31 + 5.3,
    oy = p.seed * 9.77 + 2.9;
  const base = new Float32Array(N * N);
  const el = elevated({ ...p, detail: Math.max(p.detail, 4) });
  const f = 1.5 * (p.scale / 3); // massifs across the land
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = i * step * f + p.seed * 7.1 + 3.3,
        y = j * step * f + p.seed * 4.3 + 1.7;
      // warp, then crest: 1 - |noise| makes connected main ridgelines; a second octave adds side ridges
      const wx = 0.6 * noiseD(x * 0.7 + 5, y * 0.7 + 9, p.seed + 11)[0],
        wy = 0.6 * noiseD(x * 0.7 + 2, y * 0.7 + 1, p.seed + 12)[0];
      const c1 = 1 - Math.abs(noiseD(x + wx, y + wy, p.seed + 21)[0]);
      const c2 = 1 - Math.abs(noiseD(2.1 * (x + wx) + 9, 2.1 * (y + wy) + 4, p.seed + 22)[0]);
      const crest = c1 * c1 * (0.75 + 0.25 * c2);
      // a broad swell so the massifs rise from one high land, with flat lower floors between
      const sw = 0.5 + 0.5 * noiseD(x * 0.45 + 40, y * 0.45 + 40, p.seed + 31)[0];
      // the eye stands at the middle: keep a valley floor there with the massifs standing round it
      const r = Math.hypot(i * step - 0.5, j * step - 0.5);
      const rim = Math.min(1, Math.max(0, (r - 0.06) / 0.4));
      const mass = Math.min(1, Math.max(0, crest * (0.55 + 0.6 * sw) - 0.15)) ** 1.35 * (rim * rim * (3 - 2 * rim));
      const e = (el[j * N + i] as number) + 0.35; // about 0..1.2
      base[j * N + i] = 0.1 * Math.max(0, e) + mass * (0.35 + 0.65 * Math.max(0, e));
    }
  const out = new Float32Array(N * N);
  const q = defaultParams();
  q.scale = 0.2;
  q.strength = 0.22 * 2 * p.erosion * 1.3;
  q.octaves = Math.max(1, Math.min(4, Math.round(p.detail) - 1));
  q.rounding = [0.1 + 1.6 * soft, 0.9 * soft, 0.1 + 1.2 * soft, 2];
  q.gullyWeight = 0.3 + 0.3 * sharp;
  q.onset = [1.25 - 0.7 * soft, 1.25 - 0.7 * soft, 2.8, 1.5];
  q.detail = 2.5;
  const b = (i: number, j: number): number =>
    base[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))] as number;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const h = b(i, j);
      const dx = (b(i + 1, j) - b(i - 1, j)) / (2 * step),
        dy = (b(i, j + 1) - b(i, j - 1)) / (2 * step);
      const fade = Math.min(1, Math.max(-1, (h - 0.35) / 0.3));
      const d = erosionFilter(i * step + ox, j * step + oy, [h, dx, dy], fade, q);
      out[j * N + i] = h + d[0];
    }
  return out;
}

// ---- entry: heights scaled to the page's land ----
export function shapeHeights(method: Method, p: ShapeParams): Float32Array {
  const H =
    method === 'range'
      ? range(p)
      : method === 'elevated'
        ? elevated(p)
        : method === 'ridged'
          ? ridged(p)
          : method === 'droplets'
            ? droplets(p)
            : uplift(p);
  const s = Float32Array.from(H).sort();
  const lo = s[Math.floor(s.length * 0.01)] as number,
    hi = s[Math.floor(s.length * 0.995)] as number;
  const pw = method === 'elevated' ? 1.4 : 1;
  const relief = method === 'range' ? 0.7 : 1;
  for (let k = 0; k < H.length; k++) {
    const v = Math.min(1.12, Math.max(0, ((H[k] as number) - lo) / (hi - lo)));
    H[k] = (v ** pw - 0.35) * 0.4 * p.height * relief;
  }
  return H;
}
