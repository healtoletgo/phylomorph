// The masses of a range: Terrain's scatter, ported (Terrain's scatter.ts `centres`, land.ts `drawRanges`),
// so the same number lays the
// same cones. Centres are laid on the CPU, the nearest the middle first,
// each cell from its own seed and accepted when clear of the centres
// already laid; each centre is one of 8 variants, each variant drawing its own radius and height from the ranges.
// Angles here are Terrain's
// (degrees, 0 along +x, toward +z, which is clockwise on the map from east).

export const SCATTER_CAP = 2000;
const VARIANTS = 8;

/** a seeded stream in [0, 1) (Terrain's math.ts `rngOf`) */
export const rngOf = (seed: number): (() => number) => {
  let a = (seed * 2654435761 + 12345) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export interface Masses {
  /** distance from the middle, metres (a ring, drawn by area) */
  near: number;
  far: number;
  /** Terrain's angle range, counter-clockwise from `from` to `to`, degrees */
  from: number;
  to: number;
  spacing: number;
  evenness: number;
  number: number;
  radius: readonly [number, number];
  height: readonly [number, number];
}

interface Cone {
  readonly x: number;
  readonly z: number;
  readonly height: number;
  readonly radius: number;
}
/** the last scatters laid, by what was asked: a line said to a scene has all of it read again, with the same ranges */
const laid = new Map<string, readonly Cone[]>();
const KEPT = 8;
/** the cones (x, z, height, radius) of a scatter */
export function scatterCones(m: Masses): readonly Cone[] {
  const key = JSON.stringify(m);
  const had = laid.get(key);
  if (had) return had;
  const cones = scattered(m);
  if (laid.size >= KEPT) laid.delete(laid.keys().next().value as string);
  laid.set(key, cones);
  return cones;
}
function scattered(m: Masses): Cone[] {
  const seed = m.number * 1000003 + 99;
  const cs = m.spacing;
  const [d0, d1] = [m.near, m.far];
  const span = m.to >= m.from ? m.to - m.from : m.to + 360 - m.from;
  const give = Math.round(5 + 295 * m.evenness);
  const need = 0.4 + 0.6 * m.evenness;
  const slack = d1 - d0 < 1e-6 ? cs / 2 : 0;
  const reach = Math.min(40, Math.ceil((d1 + slack) / cs) + 1);
  const cells: [number, number, number][] = [];
  for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) cells.push([i, j, i * i + j * j]);
  cells.sort((p, q) => p[2] - q[2] || p[1] - q[1] || p[0] - q[0]);
  const pts: [number, number][] = [];
  const vsel: number[] = [];
  const grid = new Map<number, number[]>();
  const gk = (i: number, j: number) => i * 65536 + j;
  for (const [ci, cj] of cells) {
    if (pts.length >= SCATTER_CAP) throw new Error(`scatter: more than ${SCATTER_CAP} masses; give them more spacing`);
    const rnd = rngOf(seed + ci * 73856093 + cj * 19349663);
    let fails = 0;
    for (let t = 0; t < give * 4 + 10 && fails < give; t++) {
      const x = (ci + rnd()) * cs;
      const z = (cj + rnd()) * cs;
      rnd(); // the copy's own spacing draw (a range of one value here)
      const pick = rnd();
      const r = Math.hypot(x, z);
      if (r < d0 - slack || r > d1 + slack) continue;
      if (span < 360 && ((((Math.atan2(z, x) * 180) / Math.PI - m.from) % 360) + 360) % 360 > span) continue;
      const gi = Math.floor(x / cs);
      const gj = Math.floor(z / cs);
      let ok = true;
      for (let dj = -1; dj <= 1 && ok; dj++)
        for (let di = -1; di <= 1 && ok; di++) {
          const near = grid.get(gk(gi + di, gj + dj));
          if (near)
            for (let k = 0; k < near.length && ok; k++) {
              const p = pts[near[k] as number] as [number, number];
              const gap = need * cs;
              ok = (x - p[0]) ** 2 + (z - p[1]) ** 2 >= gap * gap;
            }
        }
      if (ok) {
        const g = gk(gi, gj);
        const list = grid.get(g) ?? [];
        grid.set(g, list);
        list.push(pts.length);
        pts.push([x, z]);
        vsel.push(pick);
        fails = 0;
      } else fails++;
    }
  }
  // each variant draws its radius, then its height (the height rounded to a metre), from a stream of its own
  const variants = Array.from({ length: VARIANTS }, (_, v) => {
    const rnd = rngOf(0 * 1000003 + 0 * 131 + (v + 1) * 7919 + 17);
    const radius = m.radius[0] + rnd() * (m.radius[1] - m.radius[0]);
    const height = Math.round(m.height[0] + rnd() * (m.height[1] - m.height[0]));
    return { radius, height };
  });
  return pts.map(([x, z], i) => {
    const v = variants[Math.floor((vsel[i] as number) * VARIANTS)] as { radius: number; height: number };
    return { x, z, height: v.height, radius: v.radius };
  });
}
