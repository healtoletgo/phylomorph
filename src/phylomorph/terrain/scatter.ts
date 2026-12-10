// Scatter, the centres: laid once per land on the CPU, the same way the first terrain page laid them (same rng, same order, so the same centres), then binned for the shader.
// The centres go in the world's own square cells (as wide as the widest spacing), the nearest the middle first, each cell drawn from its own seed and accepted
// when clear of the centres already laid. They depend on nothing a level changes, so every level reads the one set.
import { isRange } from './language.js';

export const SCATTER_CAP = 2000;
export const VARIANTS = 8;
export const COPY_W = 2048; // the copies texture is one row

type Kid = Record<string, unknown>;
export type Scatter = {
  n: number;
  /** per copy x, z, variant, laying index (RGBA32F, one row), sorted by bin and, inside a bin, by laying index */
  copies: Float32Array;
  /** per bin (start, count) (RG32F), gx by gz bins of B metres from (ox, oz) */
  bins: Float32Array;
  gx: number;
  gz: number;
  geom: [number, number, number, number]; // ox, oz, B, reach
};

const rngOf = (seed: number) => {
  let a = (seed * 2654435761 + 12345) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const pair = (v: unknown, dflt: number): [number, number] =>
  isRange(v) ? (v as [number, number]) : typeof v === 'number' ? [v, v] : [dflt, dflt];

/** the centres: spacing (metres, or a range: each centre its own), evenness 0..1, the copy's own distance and angle ranges; `salt` is the land's own */
export function centres(
  seedIn: number,
  spacing: unknown,
  evenness: number,
  kid: Kid,
  salt: number,
): { pts: [number, number][]; vsel: number[]; capped: boolean } {
  const seed = seedIn * 1000003 + salt * 7919 + 99;
  const [s0, s1] = pair(spacing, 112.5);
  const cs = Math.max(s0, s1);
  const place = (n: string, whole: [number, number]): [number, number] => {
    const v = kid[n];
    return isRange(v) ? (v as [number, number]) : typeof v === 'number' ? [v, v] : whole;
  };
  const [d0, d1] = place('distance', [0, 40 * cs]);
  const [a0, a1] = place('angle', [0, 360]);
  const span = a1 >= a0 ? a1 - a0 : a1 + 360 - a0;
  const give = Math.round(5 + 295 * evenness);
  const need = 0.4 + 0.6 * evenness;
  const slack = d1 - d0 < 1e-6 ? cs / 2 : 0;
  const reach = Math.min(40, Math.ceil((d1 + slack) / cs) + 1);
  const cells: [number, number, number][] = [];
  for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) cells.push([i, j, i * i + j * j]);
  cells.sort((p, q) => p[2] - q[2] || p[1] - q[1] || p[0] - q[0]);
  const pts: [number, number][] = [];
  const sp: number[] = [];
  const vsel: number[] = [];
  const grid = new Map<number, number[]>();
  const gk = (i: number, j: number) => i * 65536 + j;
  let capped = false;
  for (const [ci, cj] of cells) {
    if (pts.length >= SCATTER_CAP) {
      capped = true;
      break;
    }
    const rnd = rngOf(seed + ci * 73856093 + cj * 19349663);
    let fails = 0;
    for (let t = 0; t < give * 4 + 10 && fails < give; t++) {
      const x = (ci + rnd()) * cs;
      const z = (cj + rnd()) * cs;
      const w = s0 + rnd() * (s1 - s0);
      const pick = rnd();
      const r = Math.hypot(x, z);
      if (r < d0 - slack || r > d1 + slack) continue;
      if (span < 360 && ((((Math.atan2(z, x) * 180) / Math.PI - a0) % 360) + 360) % 360 > span) continue;
      const gi = Math.floor(x / cs);
      const gj = Math.floor(z / cs);
      let ok = true;
      for (let dj = -1; dj <= 1 && ok; dj++)
        for (let di = -1; di <= 1 && ok; di++) {
          const near = grid.get(gk(gi + di, gj + dj));
          if (near)
            for (let k = 0; k < near.length && ok; k++) {
              const i = near[k] as number;
              const p = pts[i] as [number, number];
              const m = (need * (w + (sp[i] as number))) / 2;
              ok = (x - p[0]) ** 2 + (z - p[1]) ** 2 >= m * m;
            }
        }
      if (ok) {
        const g = gk(gi, gj);
        const list = grid.get(g) ?? [];
        grid.set(g, list);
        list.push(pts.length);
        pts.push([x, z]);
        sp.push(w);
        vsel.push(pick);
        fails = 0;
      } else fails++;
    }
  }
  return { pts, vsel, capped };
}

/** the copies binned in squares of B >= 2 reach, so the copies within reach of any point lie in 2 by 2 bins */
export function bin(n: number, pts: [number, number][], vsel: number[], reach: number): Scatter {
  let minx = 0;
  let minz = 0;
  let maxx = 0;
  let maxz = 0;
  if (pts.length) {
    minx = Math.min(...pts.map((p) => p[0]));
    maxx = Math.max(...pts.map((p) => p[0]));
    minz = Math.min(...pts.map((p) => p[1]));
    maxz = Math.max(...pts.map((p) => p[1]));
  }
  const B = Math.max(2 * reach, (Math.max(maxx - minx, maxz - minz) + 1) / 256, 1);
  const gx = Math.floor((maxx - minx) / B) + 1;
  const gz = Math.floor((maxz - minz) / B) + 1;
  const order = pts.map((_, i) => i);
  const cellOf = (i: number) => {
    const p = pts[i] as [number, number];
    return Math.floor((p[1] - minz) / B) * gx + Math.floor((p[0] - minx) / B);
  };
  order.sort((p, q) => cellOf(p) - cellOf(q) || p - q);
  const copies = new Float32Array(COPY_W * 4);
  const bins = new Float32Array(gx * gz * 2);
  order.forEach((i, k) => {
    const p = pts[i] as [number, number];
    copies.set([p[0], p[1], Math.floor((vsel[i] as number) * VARIANTS), i], k * 4);
    const c = cellOf(i);
    if (bins[c * 2 + 1] === 0) bins[c * 2] = k;
    bins[c * 2 + 1] = (bins[c * 2 + 1] as number) + 1;
  });
  return { n, copies, bins, gx, gz, geom: [minx, minz, B, reach] };
}
