// route.ts: ours. The low course of a path: the cheapest way over a height grid between waypoints, where the cost of a step grows with the height it climbs
// (a valley floor is cheap, a hill's flank dear), then smoothed and thinned to a polyline of at most MAX_ROUTE points. Pure: heights come in as a function.
import { type Land, OPS, type Step, valueIn } from './language.ts';

export type Pt = [number, number];
/** the found courses, by the path step's text: filled by `resolveRoutes` (it needs the GPU), read by the compiler (land.ts) */
export const ROUTES = new Map<string, Pt[]>();
/** the most points a found course holds (a path step's uniform array is 2 x this + 16 long) */
export const MAX_ROUTE = 64;
/** grid spacing of the search (m) */
const CELL = 30;
/** how far (m) either side of the straight line between two waypoints the search may look */
const MARGIN = 900;
/** the 16 neighbours of a grid node (the eight, and the eight knight's moves), so a route has little grid grain */
const STEPS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
  [2, 1],
  [2, -1],
  [-2, 1],
  [-2, -1],
  [1, 2],
  [1, -2],
  [-1, 2],
  [-1, -2],
];

/** a binary min-heap of node numbers by cost */
class Heap {
  private k: number[] = [];
  private v: number[] = [];
  get size() {
    return this.k.length;
  }
  push(key: number, val: number) {
    let i = this.k.length;
    this.k.push(key);
    this.v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if ((this.k[p] as number) <= key) break;
      this.k[i] = this.k[p] as number;
      this.v[i] = this.v[p] as number;
      i = p;
    }
    this.k[i] = key;
    this.v[i] = val;
  }
  pop(): [number, number] {
    const top: [number, number] = [this.k[0] as number, this.v[0] as number];
    const key = this.k.pop() as number;
    const val = this.v.pop() as number;
    const n = this.k.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && (this.k[c + 1] as number) < (this.k[c] as number)) c++;
        if ((this.k[c] as number) >= key) break;
        this.k[i] = this.k[c] as number;
        this.v[i] = this.v[c] as number;
        i = c;
      }
      this.k[i] = key;
      this.v[i] = val;
    }
    return top;
  }
}

/** the cheapest way from a to b over the heights `h` (m): a polyline of grid nodes, a first and b last */
export function lowWay(h: (x: number, z: number) => number, a: Pt, b: Pt, lo: number): Pt[] {
  const x0 = Math.min(a[0], b[0]) - MARGIN;
  const z0 = Math.min(a[1], b[1]) - MARGIN;
  const w = Math.ceil((Math.max(a[0], b[0]) + MARGIN - x0) / CELL) + 1;
  const d = Math.ceil((Math.max(a[1], b[1]) + MARGIN - z0) / CELL) + 1;
  const at = (i: number): Pt => [x0 + (i % w) * CELL, z0 + Math.floor(i / w) * CELL];
  const node = (p: Pt) => Math.round((p[1] - z0) / CELL) * w + Math.round((p[0] - x0) / CELL);
  // what it costs to walk one metre at height y: 1 on the floor, dearer by the square of the climb over the floor (2 m of climb: 2, 10 m: 26)
  const cost = new Float32Array(w * d);
  for (let i = 0; i < w * d; i++) {
    const p = at(i);
    const up = Math.max(h(p[0], p[1]) - lo, 0) / 2;
    cost[i] = 1 + up * up;
  }
  const from = node(a);
  const to = node(b);
  const best = new Float64Array(w * d).fill(Number.POSITIVE_INFINITY);
  const prev = new Int32Array(w * d).fill(-1);
  const heap = new Heap();
  best[from] = 0;
  heap.push(0, from);
  while (heap.size) {
    const [g, n] = heap.pop();
    if (n === to) break;
    if (g > (best[n] as number)) continue;
    const ni = n % w;
    const nj = Math.floor(n / w);
    for (const [di, dj] of STEPS) {
      const i = ni + di;
      const j = nj + dj;
      if (i < 0 || j < 0 || i >= w || j >= d) continue;
      const m = j * w + i;
      const c = g + CELL * Math.hypot(di, dj) * 0.5 * ((cost[n] as number) + (cost[m] as number));
      if (c < (best[m] as number)) {
        best[m] = c;
        prev[m] = n;
        heap.push(c, m);
      }
    }
  }
  if ((prev[to] as number) < 0 && from !== to) throw new Error(`route: no way found from ${a} to ${b}`);
  const way: Pt[] = [];
  for (let n = to; n >= 0; n = prev[n] as number) way.push(at(n));
  way.reverse();
  way[0] = a;
  way[way.length - 1] = b;
  return way;
}

/** Douglas and Peucker: the polyline with the points that stray less than `tol` m from a line dropped */
function thin(p: Pt[], tol: number): Pt[] {
  const keep = new Uint8Array(p.length);
  keep[0] = 1;
  keep[p.length - 1] = 1;
  const stack: [number, number][] = [[0, p.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop() as [number, number];
    const [ax, az] = p[s] as Pt;
    const [bx, bz] = p[e] as Pt;
    const len = Math.hypot(bx - ax, bz - az) || 1;
    let far = -1;
    let dm = tol;
    for (let i = s + 1; i < e; i++) {
      const [x, z] = p[i] as Pt;
      const dd = Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / len;
      if (dd > dm) {
        dm = dd;
        far = i;
      }
    }
    if (far >= 0) {
      keep[far] = 1;
      stack.push([s, far], [far, e]);
    }
  }
  return p.filter((_, i) => keep[i]);
}

/** a point every `step` m along the polyline, its ends included */
function resample(p: Pt[], step: number): Pt[] {
  const out: Pt[] = [p[0] as Pt];
  let carry = 0;
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1] as Pt;
    const [bx, bz] = p[i] as Pt;
    const len = Math.hypot(bx - ax, bz - az);
    for (let s = step - carry; s < len; s += step) out.push([ax + ((bx - ax) * s) / len, az + ((bz - az) * s) / len]);
    carry = (carry + len) % step;
  }
  out.push(p[p.length - 1] as Pt);
  return out;
}

/** a smooth noise in -1..1 along a line, `seed` its own */
const wob = (s: number, seed: number): number => {
  const rnd = (k: number) => {
    const x = Math.sin(k * 127.1 + seed * 311.7) * 43758.5453;
    return 2 * (x - Math.floor(x)) - 1;
  };
  const i = Math.floor(s);
  const f = s - i;
  const u = f * f * (3 - 2 * f);
  return rnd(i) * (1 - u) + rnd(i + 1) * u;
};

/**
 * The low course through `waypoints`: between each two the cheapest way over `h`, joined, smoothed (each vertex moves toward its neighbours' middle only
 * while that does not climb), then wandered sideways by `amplitude` m in bends `scale` m long, a vertex taking the wander only while it does not climb; at most MAX_ROUTE points.
 */
export function lowCourse(
  h: (x: number, z: number) => number,
  waypoints: Pt[],
  amplitude: number,
  scale: number,
  seed: number,
): Pt[] {
  if (waypoints.length < 2) throw new Error(`route: ${waypoints.length} waypoints, at least 2 are needed`);
  const lo = Math.min(...waypoints.map((p) => h(p[0], p[1])));
  let way: Pt[] = [];
  const pinned = new Set<string>();
  waypoints.forEach((p, i) => {
    pinned.add(`${p[0]},${p[1]}`);
    if (i === 0) return;
    const seg = lowWay(h, waypoints[i - 1] as Pt, p, lo);
    way = way.length ? [...way, ...seg.slice(1)] : seg;
  });
  way = resample(way, 20);
  const fixed = (p: Pt) => pinned.has(`${p[0]},${p[1]}`);
  // pinned points keep their place in the resample by being re-inserted: find the nearest vertex to each waypoint and put the waypoint there
  for (const wp of waypoints) {
    let k = 0;
    let dm = Infinity;
    way.forEach((p, i) => {
      const dd = Math.hypot(p[0] - wp[0], p[1] - wp[1]);
      if (dd < dm) {
        dm = dd;
        k = i;
      }
    });
    way[k] = wp;
  }
  const hold = way.map(fixed);
  const move = (i: number, to: Pt, slack: number) => {
    const p = way[i] as Pt;
    for (const f of [1, 0.5, 0.25]) {
      const q: Pt = [p[0] + (to[0] - p[0]) * f, p[1] + (to[1] - p[1]) * f];
      if (h(q[0], q[1]) <= h(p[0], p[1]) + slack) {
        way[i] = q;
        return;
      }
    }
  };
  for (let it = 0; it < 12; it++)
    for (let i = 1; i < way.length - 1; i++) {
      if (hold[i]) continue;
      const a = way[i - 1] as Pt;
      const b = way[i + 1] as Pt;
      move(i, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 0.25);
    }
  if (amplitude > 0) {
    let along = 0;
    const base = way.map((p) => p);
    for (let i = 1; i < way.length - 1; i++) {
      const a = base[i - 1] as Pt;
      const b = base[i + 1] as Pt;
      const p = base[i] as Pt;
      along += Math.hypot(p[0] - a[0], p[1] - a[1]) / 2 + Math.hypot(b[0] - p[0], b[1] - p[1]) / 2;
      if (hold[i]) continue;
      const tg: Pt = [b[0] - a[0], b[1] - a[1]];
      const len = Math.hypot(tg[0], tg[1]) || 1;
      // weighted to 0 at the nearest waypoint (the places pin the course), fully from 150 m away
      let near = Infinity;
      for (const wp of waypoints) near = Math.min(near, Math.hypot(p[0] - wp[0], p[1] - wp[1]));
      const wt = Math.min(near / 150, 1);
      const off = amplitude * wt * wob(along / scale, seed * 13);
      move(i, [p[0] - (tg[1] / len) * off, p[1] + (tg[0] / len) * off], 0.25);
    }
  }
  let tol = 1;
  let out = thin(way, tol);
  while (out.length > MAX_ROUTE) {
    tol *= 1.5;
    out = thin(way, tol);
  }
  return out;
}

/** what a course depends on: the land it follows, the places, the wander and the seed (not its width or height: the three rivers' widths share one search) */
export const routeKey = (st: Step): string =>
  JSON.stringify([
    st.with,
    (st as { points?: unknown }).points,
    (st as { amplitude?: unknown }).amplitude,
    (st as { scale?: unknown }).scale,
    st.seed,
  ]);

/** every path step in a land (and in the lands inside it) that has a `with`: the low ground it follows */
function followers(land: Land, out: Step[] = []): Step[] {
  for (const st of land) {
    if (st.op === 'path' && st.with?.[0]?.length) out.push(st);
    for (const w of st.with ?? []) followers(w, out);
  }
  return out;
}

/** the found courses of a land (each once: the three widths of one river share one), as polylines of metres in x, z, in the order their points are written: the water's current runs along them, first point to last */
export function coursesOf(land: Land): Pt[][] {
  const seen = new Set<string>();
  const out: Pt[][] = [];
  for (const st of followers(land)) {
    const key = routeKey(st);
    const way = ROUTES.get(key);
    if (!way || seen.has(key)) continue;
    seen.add(key);
    out.push(way);
  }
  return out;
}

/**
 * Finds the course of every path of the land that follows a land and has none yet. `survey(land, ext)` bakes a land coarse over `ext` metres about the middle (heights, row by row, `res` a side);
 * the course is searched on the near survey (5 km wide) where it reaches and on the far one (20 km) elsewhere. Returns the paths found and the ms taken.
 */
export function resolveRoutes(
  land: Land,
  survey: (land: Land, ext: number) => { h: Float32Array; res: number; ext: number },
): { found: number; ms: number } {
  const t0 = performance.now();
  let found = 0;
  const grids = new Map<string, ((x: number, z: number) => number)[]>();
  for (const st of followers(land)) {
    const key = routeKey(st);
    if (ROUTES.has(key)) continue;
    const under = st.with?.[0] as Land;
    const ukey = JSON.stringify(under);
    let hs = grids.get(ukey);
    if (!hs) {
      hs = [5000, 20000].map((ext) => {
        const s = survey(under, ext);
        return (x: number, z: number) => {
          const u = (x / s.ext + 0.5) * s.res - 0.5;
          const v = (z / s.ext + 0.5) * s.res - 0.5;
          const i = Math.max(0, Math.min(s.res - 2, Math.floor(u)));
          const j = Math.max(0, Math.min(s.res - 2, Math.floor(v)));
          const fu = Math.max(0, Math.min(1, u - i));
          const fv = Math.max(0, Math.min(1, v - j));
          const g = (a: number, b: number) => s.h[b * s.res + a] as number;
          return (
            (g(i, j) * (1 - fu) + g(i + 1, j) * fu) * (1 - fv) + (g(i, j + 1) * (1 - fu) + g(i + 1, j + 1) * fu) * fv
          );
        };
      });
      grids.set(ukey, hs);
    }
    const [near, far] = hs as [(x: number, z: number) => number, (x: number, z: number) => number];
    const h = (x: number, z: number) => (Math.abs(x) < 2400 && Math.abs(z) < 2400 ? near(x, z) : far(x, z));
    const get = (k: string) => valueIn(st, OPS.path.params.find((q) => q.n === k) as never) as unknown;
    const pts = (get('points') as { distance: number; angle: number }[] | undefined) ?? [];
    const way: Pt[] = pts.map((p) => [
      p.distance * Math.cos((p.angle * Math.PI) / 180),
      p.distance * Math.sin((p.angle * Math.PI) / 180),
    ]);
    const num = (k: string, d: number) => (typeof get(k) === 'number' ? (get(k) as number) : d);
    ROUTES.set(key, lowCourse(h, way, num('amplitude', 0), num('scale', 600), st.seed ?? 0));
    found++;
  }
  return { found, ms: performance.now() - t0 };
}
