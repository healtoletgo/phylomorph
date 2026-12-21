// Fields: functions of a place (x, z) to a Length, as a DAG built in TypeScript (round 1 of
// meta/design/landfall-next.md).
// Three natives: `noise`, `cone`, `add`. The sum is VARIADIC and PACKED:
// `add` merges every term of one native into one node whose
// constants are a flat list of its terms (arity numbers each), so the shape hash does not see how many terms there are.
// A GLSL loop
// reads the count from the constants texture. This is why adding a pin (a cone)
// re-bakes and does not recompile in round 3 (the
// simplest way to get there: no list-typed constants, no second hash;
// the cost is that the sum's order is by kind, not as written,
// which is harmless because `add` is commutative). A term of another native adds a node and a new shape, as it should.
// Each native DECLARES what the design says a native declares (its arguments, which are
// uniform, that it is pointwise, whether it has bands, its CPU body and its GLSL body),
// so lowering reads declarations and never syntax.
// Pure (no DOM, no GL): the node tests import it.
//
// The two hashes (design, "Recompute by hash"): the SHAPE hash abstracts every constant (it keys a compiled program),
// the VALUE
// hash includes them (it keys a bake). Both are Merkle hashes of the node and its children, memoized per node.
//
// The store/tail split (design, additive rule): a banded native in additive position (here:
// reached only through `add`) is split
// by band. Band k has wavelength scale/2^k; the store (a texture of texel size s)
// carries it with weight ws = clamp(wavelength/s - 2, 0, 1),
// and the fragment's tail carries the rest, (1 - ws), through resolved(wavelength,
// footprint) = clamp(wavelength/footprint - 1, 0, 1);
// what resolved drops goes to `roughness`. The weights are smooth in s, so store + tail has no seam.

import { HASH, hash3 } from './hash.ts';

export type Type = 'Length';
export type Role = 'uniform' | 'varying';
export interface Arg {
  readonly name: string;
  readonly type: Type;
  readonly role: Role;
}
export type Kind =
  | 'noise'
  | 'cone'
  | 'flat'
  | 'bump'
  | 'add'
  | 'blur'
  | 'shore'
  | 'trench'
  | 'peak'
  | 'high'
  | 'low'
  | 'curve'
  | 'sector'
  | 'ridge'
  | 'gullies'
  | 'erode'
  | 'dilate'
  | 'inland'
  | 'within'
  | 'calc'
  | 'distance'
  | 'smoothstep'
  | 'disc';
export interface Native {
  readonly name: string;
  readonly args: readonly Arg[]; // uniform args are the numbers of `k`, in order; varying args are the kids
  readonly out: Type;
  /** reads neighbours: the lowering bakes it to a store of its own (reach in metres) */
  readonly pass: boolean;
  /**
   * not linear in its field argument: that argument is baked whole (its finer bands go to roughness),
   * never split into store and tail
   */
  readonly nonlinear: boolean;
  readonly bands: boolean; // octave k -> a contribution, so the store/tail split applies
  /** a packed native merges the terms of a sum into one node, `args` constants each; the others hold one term */
  readonly packed: boolean;
  /**
   * what the constants carry of the program's shape (a trench with no written level reads a pass,
   * one that has them reads none): part of the shape hash
   */
  readonly shape?: (k: readonly number[]) => string;
  /** k: every term, packed; kid(i, place): the i-th child at any place */
  readonly cpu: (
    place: readonly [number, number],
    k: readonly number[],
    kid: (i: number, place: readonly [number, number]) => number,
    kids: number,
  ) => number;
}
export interface Node {
  readonly kind: Kind;
  /** the constants: for a packed native its terms end to end; for a single one its own list */
  readonly k: readonly number[];
  readonly kids: readonly Node[];
}

/**
 * A field that cannot be lowered or built: named, with the path to the node (spans come with the Form evaluator,
 * round 2).
 */
export class FieldError extends Error {}

// ---- the one integer hash (hash.ts): the same on the CPU (Math.imul) and the GPU (uint), so they agree bit for bit
// ----
export { hash3 };

const unit = (h: number): number => (h >>> 8) / 8388608 - 1; // [-1, 1), 24 bits: exact in float32
const quintic = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
/** One band of value noise in [-1, 1]: lattice values from hash3(ix, iz, salt). */
export function band(x: number, z: number, salt: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = quintic(x - ix);
  const fz = quintic(z - iz);
  const v = (i: number, j: number) => unit(hash3(i | 0, j | 0, salt));
  const a = v(ix, iz) + (v(ix + 1, iz) - v(ix, iz)) * fx;
  const b = v(ix, iz + 1) + (v(ix + 1, iz + 1) - v(ix, iz + 1)) * fx;
  return a + (b - a) * fz;
}
// amplitude per octave: an internal constant of the native (the design: "or internal constants of a native")
const GAIN = 0.5;
const MAX_OCTAVES = 24;

const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
/** the blur's taps: a golden-angle disc of this many, `reach` metres across, the same on the CPU and the GPU */
export const TAPS = 24;
const tap = (j: number, reach: number): [number, number] => {
  const r = reach * Math.sqrt((j + 0.5) / TAPS);
  const a = j * 2.399963;
  return [r * Math.cos(a), r * Math.sin(a)];
};
/**
 * the coast: the signed distance to a course (positive on the left of travel, the sea;
 * negative on the land), from knots x0,z0,x1,z1...
 */
export function seaside(p: readonly [number, number], k: readonly number[], closed: boolean): number {
  const n = k.length / 2;
  let best = Number.POSITIVE_INFINITY;
  let side = 1;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n;
    const ax = k[2 * i] as number;
    const az = k[2 * i + 1] as number;
    const bx = (k[2 * j] as number) - ax;
    const bz = (k[2 * j + 1] as number) - az;
    const px = p[0] - ax;
    const pz = p[1] - az;
    const t = clamp01((px * bx + pz * bz) / (bx * bx + bz * bz));
    const d = Math.hypot(px - t * bx, pz - t * bz);
    if (d < best) {
      best = d;
      side = bx * pz - bz * px < 0 ? 1 : -1; // x east, z south: heading north (-z), the left is west
    }
  }
  return side * best;
}
/**
 * the coast's profile on a course (k: level, bank, beach, lip, depth, closed, knots...):
 * the land comes down to the level over `bank`, the sea falls away in a lip and a beach
 */
const LIP_SLOPE = Math.tan((60 * Math.PI) / 180); // the steep lip's slope: an internal constant of the native
export const SHORE_HEAD = 6;
function shore(h: number, s: number, k: readonly number[]): number {
  const [level, bank, beach, lip, depth] = k as [number, number, number, number, number];
  if (s > 0) return level - (Math.min(lip, s * LIP_SLOPE) + Math.min(depth, s * beach));
  return Math.min(h, level + (h - level) * smooth(clamp01(-s / bank)));
}

// ---- the trench (Terrain's `trenched`, rewritten): a course's bed cut into the ground,
// and the river's level along it ----
export const TRENCH_HEAD = 2; // k: fromGround (1: the levels are the ground's running minimum), n, then n samples
// x, z, half the bed's width, the water's depth, the valley's radius, the level (written; unread when fromGround)
export const TRENCH_STRIDE = 6;
/**
 * the trench's profile at a distance from the course: a round channel to the floor (level - depth),
 * the bank climbing from the level at the bed's edge to the ground over the valley's radius; never raises the ground
 */
function trenchProfile(h: number, e: number, hw: number, dp: number, valley: number, lv: number): number {
  if (e < hw) return Math.min(h, lv - dp * (1 - (e * e) / Math.max(hw * hw, 1e-6)));
  return Math.min(h, lv + (h - lv) * smooth(clamp01((e - hw) / Math.max(valley - hw, 1e-3))));
}
const runLows = new WeakMap<readonly number[], number[]>();
/**
 * the samples' levels: written, or the ground's running minimum down the course (the land before the trench at each
 * sample, the lowest so far)
 */
function trenchLevel(k: readonly number[], j: number, land: (p: readonly [number, number]) => number): number {
  if (k[0] === 0) return k[TRENCH_HEAD + TRENCH_STRIDE * j + 5] as number;
  const low = runLows.get(k) ?? [];
  runLows.set(k, low);
  while (low.length <= j) {
    const q = low.length;
    const g = land([k[TRENCH_HEAD + TRENCH_STRIDE * q] as number, k[TRENCH_HEAD + TRENCH_STRIDE * q + 1] as number]);
    low.push(q === 0 ? g : Math.min(low[q - 1] as number, g));
  }
  return low[j] as number;
}
/** the nearest part of the course to a place: its segment and the fraction along it, and the distance */
function nearestSample(p: readonly [number, number], k: readonly number[]): { seg: number; t: number; e: number } {
  const n = k[1] as number;
  let best = { seg: 0, t: 0, e: Number.POSITIVE_INFINITY };
  for (let i = 0; i + 1 < n; i++) {
    const o = TRENCH_HEAD + TRENCH_STRIDE * i;
    const ax = k[o] as number;
    const az = k[o + 1] as number;
    const dx = (k[o + TRENCH_STRIDE] as number) - ax;
    const dz = (k[o + TRENCH_STRIDE + 1] as number) - az;
    const t = clamp01(((p[0] - ax) * dx + (p[1] - az) * dz) / Math.max(dx * dx + dz * dz, 1e-6));
    const e = Math.hypot(p[0] - ax - dx * t, p[1] - az - dz * t);
    if (e < best.e) best = { seg: i, t, e };
  }
  return best;
}
function trench(
  p: readonly [number, number],
  k: readonly number[],
  land: (p: readonly [number, number]) => number,
): number {
  const { seg, t, e } = nearestSample(p, k);
  const o = TRENCH_HEAD + TRENCH_STRIDE * seg;
  const at = (c: number) => (k[o + c] as number) + ((k[o + TRENCH_STRIDE + c] as number) - (k[o + c] as number)) * t;
  const h = land(p);
  const hw = at(2);
  const valley = at(4);
  // the ground is read only where the bed or its bank can reach (a place past the valley is the land's own)
  if (e >= valley) return h;
  const l0 = trenchLevel(k, seg, land);
  const l1 = trenchLevel(k, seg + 1, land);
  return trenchProfile(h, e, hw, at(3), valley, l0 + (l1 - l0) * t);
}
/**
 * the river's water level at a place (the surface, above the bed's floor), or NaN where the bed has none:
 * the level of the course there, within the bed's half width
 */
export function riverLevelAt(node: Node, p: readonly [number, number]): number {
  if (node.kind !== 'trench') throw new FieldError('riverLevelAt: not a trench');
  const { seg, t, e } = nearestSample(p, node.k);
  const o = TRENCH_HEAD + TRENCH_STRIDE * seg;
  const hw = (node.k[o + 2] as number) + ((node.k[o + TRENCH_STRIDE + 2] as number) - (node.k[o + 2] as number)) * t;
  if (e >= hw) return Number.NaN;
  const land = (q: readonly [number, number]) => evalField(node.kids[0] as Node, q);
  const l0 = trenchLevel(node.k, seg, land);
  return l0 + (trenchLevel(node.k, seg + 1, land) - l0) * t;
}

/** distance from a place to a polyline, the knots x0,z0,x1,z1... */
const polyDistance = (p: readonly [number, number], k: readonly number[], from: number): number => {
  let best = Number.POSITIVE_INFINITY;
  for (let i = from; i + 3 < k.length; i += 2) {
    const ax = k[i] as number;
    const az = k[i + 1] as number;
    const bx = (k[i + 2] as number) - ax;
    const bz = (k[i + 3] as number) - az;
    const t = clamp01(((p[0] - ax) * bx + (p[1] - az) * bz) / Math.max(bx * bx + bz * bz, 1e-6));
    best = Math.min(best, Math.hypot(p[0] - ax - t * bx, p[1] - az - t * bz));
  }
  return best;
};
/** a bearing (degrees clockwise from north) of a place, x east and z south */
const bearingOf = (x: number, z: number): number => ((((Math.atan2(x, -z) * 180) / Math.PI) % 360) + 360) % 360;
/**
 * the sector's factor: 0 outside the compass sector `from` clockwise to `to` and the ring near..far,
 * rising to 1 over `edge` metres (Terrain's sector.glsl)
 */
const sectorFactor = (x: number, z: number, k: readonly number[]): number => {
  const [from, to, near, far, edge] = k as [number, number, number, number, number];
  const r = Math.hypot(x, z);
  let span = (((to - from) % 360) + 360) % 360;
  if (span === 0) span = 360;
  const da = (((bearingOf(x, z) - from) % 360) + 360) % 360;
  const within = da <= span ? Math.min(da, span - da) : -Math.min(da - span, 360 - da);
  const arc = span >= 360 ? 1e9 : (within * Math.PI * r) / 180;
  return smooth(clamp01(Math.min(arc, r - near, far - r) / Math.max(edge, 1e-3)));
};

// ---- gullies and the ball (Terrain's, ported; metres throughout, so the CPU and the GPU share one body) ----
const GU_U0 = 396; // the height (m) the shaping is tuned in
const GU_R0 = 1500; // the width (m) it is tuned at
const GU_TAP = 20; // metres between the taps that read the slope
const BALL_N = 8; // the ball's lattice: (2N+1)^2 taps, a twelfth of the radius apart
const ghash = (cx: number, cy: number, seed: number, i: number): [number, number] => {
  let h =
    (Math.imul(cx, 374761393) ^
      Math.imul(cy, 668265263) ^
      Math.imul(seed + 1, 1442695041) ^
      Math.imul(i + 1, 2246822519)) >>>
    0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  let k = Math.imul(h, 2654435761) >>> 0;
  k = Math.imul((k ^ (k >>> 15)) >>> 0, 2246822519) >>> 0;
  k = (k ^ (k >>> 13)) >>> 0;
  return [Math.fround(h) / 4294967296, Math.fround(k) / 4294967296];
};
/** the gullied height at (x, z); `pre` the land so far; `s` the store's texel (0 = every octave) */
export function gullyAt(
  pre: (x: number, z: number) => number,
  x: number,
  z: number,
  k: readonly number[],
  s = 0,
): number {
  const [scale, octaves, gain, depth, sharp, br, slopeDeg, seed] = k as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const e = GU_TAP;
  const gx = ((pre(x + e, z) - pre(x - e, z)) / (2 * e)) * (GU_R0 / GU_U0);
  const gz = ((pre(x, z + e) - pre(x, z - e)) / (2 * e)) * (GU_R0 / GU_U0);
  const h = pre(x, z) / GU_U0;
  const angle = (slopeDeg * Math.PI) / 180;
  const eight = (8 * Math.PI) / 180;
  let acc = 0;
  let a = depth / GU_U0;
  let f = 1 / scale;
  let dx = 0;
  let dz = 0;
  let mask = 1;
  let prevF = Math.min(1, Math.max(-1, (h - 0.35) / 0.35));
  const L = 0.7 * Math.max(Math.hypot(gx, gz), 0.5);
  for (let i = 0; i < Math.min(octaves, 8); i++) {
    // an octave the texel cannot show is not baked (the fragment's tail does not carry it either)
    const w0 = s > 0 ? clamp01(1 / f / s - 1) : 1;
    if (w0 <= 0) break;
    const Gx = gx + dx * (1 + 2 * br);
    const Gz = gz + dz * (1 + 2 * br);
    const gl = Math.hypot(gx + dx, gz + dz);
    const sa = Math.atan((gl * GU_U0) / GU_R0);
    let gate = slopeDeg <= 0 ? 1 : smooth(clamp01((sa - (angle - eight)) / (2 * eight)));
    if (slopeDeg <= 0 && i === 0) gate = smooth(clamp01((gl * GU_U0) / GU_R0 / 0.05));
    mask *= gate;
    const gn = Math.hypot(Gx, Gz);
    const dirx = gn > 1e-6 ? Gx / gn : 1;
    const dirz = gn > 1e-6 ? Gz / gn : 0;
    const px = -dirz;
    const pz = dirx;
    const qx = x * f;
    const qz = z * f;
    const bx = Math.floor(qx);
    const bz = Math.floor(qz);
    let sv = 0;
    let sw = 0;
    let sc = 0;
    let ss = 0;
    for (let j = -1; j <= 2; j++)
      for (let kk = -1; kk <= 2; kk++) {
        const cx = bx + kk;
        const cz = bz + j;
        const [hx, hz] = ghash(cx, cz, seed, i);
        const ddx = qx - (cx + hx);
        const ddz = qz - (cz + hz);
        const w = Math.max(Math.exp(-2.5 * (ddx * ddx + ddz * ddz)) - 0.01, 0);
        const xx = ddx * px + ddz * pz;
        const ph = 6.283185307 * xx;
        const cs = Math.cos(ph);
        const fr = xx + 0.5 - Math.floor(xx + 0.5);
        const tr = 1 - 4 * Math.abs(fr - 0.5);
        sv += w * (cs + (tr - cs) * sharp);
        sw += w;
        sc += w * cs;
        ss += w * Math.sin(ph);
      }
    sw = Math.max(sw, 1e-6);
    const nrm = 1 / (1 + (Math.max(Math.hypot(sc, ss) / sw, 0.3) - 1) * 0.6);
    const wave = (sv / sw) * nrm;
    const m = 1 + (mask - 1) * sharp;
    const fd = prevF + (wave - prevF) * m;
    prevF = fd;
    acc += a * fd * w0;
    // the slope's push on the next octave (sdv: the wave's slope across the stripes)
    let sdv = 0;
    for (let j = -1; j <= 2; j++)
      for (let kk = -1; kk <= 2; kk++) {
        const cx = bx + kk;
        const cz = bz + j;
        const [hx, hz] = ghash(cx, cz, seed, i);
        const ddx = qx - (cx + hx);
        const ddz = qz - (cz + hz);
        const w = Math.max(Math.exp(-2.5 * (ddx * ddx + ddz * ddz)) - 0.01, 0);
        const xx = ddx * px + ddz * pz;
        const fr = xx + 0.5 - Math.floor(xx + 0.5);
        const dtr = -4 * Math.sign(fr - 0.5);
        const dc = -Math.sin(6.283185307 * xx) * 6.283185307;
        sdv += w * (dc + (dtr - dc) * sharp) * f * GU_R0;
      }
    const slope = (sdv / sw) * nrm;
    dx += mask * a * slope * px + br * L * Math.sign(slope) * px;
    dz += mask * a * slope * pz + br * L * Math.sign(slope) * pz;
    f *= 2;
    a *= gain;
  }
  return (h + acc) * GU_U0;
}
/** the lowest (erode) or highest (dilate) of the field under a ball of radius r, on a lattice of r/12 */
export function ball(
  p: readonly [number, number],
  r: number,
  up: boolean,
  at: (x: number, z: number) => number,
): number {
  const st = r / BALL_N;
  let best = up ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
  for (let j = -BALL_N; j <= BALL_N; j++)
    for (let i = -BALL_N; i <= BALL_N; i++) {
      const dx = i * st;
      const dz = j * st;
      const r2 = dx * dx + dz * dz;
      if (r2 > r * r) continue;
      const g = Math.sqrt(r * r - r2) - r;
      const h = at(p[0] + dx, p[1] + dz);
      best = up ? Math.max(best, h + g) : Math.min(best, h - g);
    }
  return best;
}
const arg = (name: string): Arg => ({ name, type: 'Length', role: 'uniform' });
export const natives: Record<Kind, Native> = {
  noise: {
    name: 'noise',
    // scale: wavelength of octave 0; amp: amplitude of octave 0
    args: [arg('scale'), arg('amp'), arg('octaves'), arg('seed')],
    out: 'Length',
    pass: false,
    nonlinear: false,
    bands: true,
    packed: true,
    cpu: ([x, z], k) => {
      let sum = 0;
      for (let t = 0; t < k.length; t += 4) {
        const [scale, amp, octaves, seed] = k.slice(t, t + 4) as [number, number, number, number];
        for (let o = 0; o < octaves; o++) {
          const lambda = scale / 2 ** o;
          sum += amp * GAIN ** o * band(x / lambda, z / lambda, (seed * 64 + o) >>> 0);
        }
      }
      return sum;
    },
  },
  cone: {
    name: 'cone',
    args: [arg('x'), arg('z'), arg('height'), arg('radius')],
    out: 'Length',
    pass: false,
    nonlinear: false,
    bands: false,
    packed: true,
    cpu: ([x, z], k) => {
      let sum = 0;
      for (let t = 0; t < k.length; t += 4) {
        const [cx, cz, height, radius] = k.slice(t, t + 4) as [number, number, number, number];
        sum += height * Math.max(0, 1 - Math.hypot(x - cx, z - cz) / radius);
      }
      return sum;
    },
  },
  flat: {
    name: 'flat',
    args: [arg('height')],
    out: 'Length',
    pass: false,
    nonlinear: false,
    bands: false,
    packed: true,
    cpu: (_p, k) => k.reduce((a, b) => a + b, 0),
  },
  bump: {
    // a pin's body: `delta` at its place falling smoothly to nothing at `radius`
    name: 'bump',
    args: [arg('x'), arg('z'), arg('delta'), arg('radius')],
    out: 'Length',
    pass: false,
    nonlinear: false,
    bands: false,
    packed: true,
    // Terrain's pin rule: each pin pulls by the inverse-distance share (1/r - 1/R)^2,
    // so overlapping pins interpolate by nearness, and the pull
    // fades in over the pin's outer half (smoothstep of 1 - r/R from 0 to 0.5)
    cpu: ([x, z], k) => {
      let sw = 0;
      let sd = 0;
      let near = 0;
      for (let t = 0; t < k.length; t += 4) {
        const [cx, cz, delta, radius] = k.slice(t, t + 4) as [number, number, number, number];
        const r = Math.hypot(x - cx, z - cz);
        if (r >= radius) continue;
        const w = (1 / Math.max(r, 1e-3) - 1 / radius) ** 2;
        sw += w;
        sd += w * delta;
        near = Math.max(near, 1 - r / radius);
      }
      return sw <= 0 ? 0 : (sd / sw) * smooth(clamp01(near / 0.5));
    },
  },
  add: {
    name: 'add',
    args: [{ name: 'terms', type: 'Length', role: 'varying' }], // variadic
    out: 'Length',
    pass: false,
    nonlinear: false,
    bands: false,
    packed: false,
    cpu: (p, _k, kid, kids) => {
      let sum = 0;
      for (let i = 0; i < kids; i++) sum += kid(i, p);
      return sum;
    },
  },
  blur: {
    // the mean of the field over a disc of `reach` metres: reads neighbours, so a pass
    name: 'blur',
    args: [{ name: 'field', type: 'Length', role: 'varying' }, arg('reach')],
    out: 'Length',
    pass: true,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => {
      let sum = 0;
      for (let j = 0; j < TAPS; j++) {
        const [dx, dz] = tap(j, k[0] as number);
        sum += kid(0, [p[0] + dx, p[1] + dz]);
      }
      return sum / TAPS;
    },
  },
  peak: {
    // masses: the highest of many cones (Terrain's scatter, `how: max`)
    name: 'peak',
    args: [arg('x'), arg('z'), arg('height'), arg('radius')],
    out: 'Length',
    pass: false,
    nonlinear: false,
    bands: false,
    packed: false,
    cpu: ([x, z], k) => {
      let best = 0;
      for (let t = 0; t < k.length; t += 4) {
        // (read in place, and most cones passed over without a root: a world opens with a million of these)
        const height = k[t + 2] as number;
        if (height <= best) continue;
        const dx = x - (k[t] as number);
        const dz = z - (k[t + 1] as number);
        const radius = k[t + 3] as number;
        const d2 = dx * dx + dz * dz;
        if (d2 < radius * radius) best = Math.max(best, height * (1 - Math.sqrt(d2) / radius));
      }
      return best;
    },
  },
  high: {
    // the highest of its fields
    name: 'high',
    args: [{ name: 'fields', type: 'Length', role: 'varying' }],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, _k, kid, kids) => {
      let best = Number.NEGATIVE_INFINITY;
      for (let i = 0; i < kids; i++) best = Math.max(best, kid(i, p));
      return best;
    },
  },
  low: {
    // the lowest of its fields
    name: 'low',
    args: [{ name: 'fields', type: 'Length', role: 'varying' }],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, _k, kid, kids) => {
      let best = Number.POSITIVE_INFINITY;
      for (let i = 0; i < kids; i++) best = Math.min(best, kid(i, p));
      return best;
    },
  },
  curve: {
    // Terrain's curve: the land raised to a power and its contrast stretched about the middle of `height`
    name: 'curve',
    args: [{ name: 'field', type: 'Length', role: 'varying' }, arg('power'), arg('contrast'), arg('height')],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => {
      const [power, contrast, height] = k as [number, number, number];
      const t = Math.max(kid(0, p) / height, 0) ** power;
      return (0.5 + (t - 0.5) * contrast) * height;
    },
  },
  sector: {
    // the field times a compass sector's factor (Terrain's `multiply` by a sector)
    name: 'sector',
    args: [
      { name: 'field', type: 'Length', role: 'varying' },
      arg('from'),
      arg('to'),
      arg('near'),
      arg('far'),
      arg('edge'),
    ],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => {
      // outside the sector the field is never read: a range costs nothing where it has no land
      const factor = sectorFactor(p[0], p[1], k);
      return factor === 0 ? 0 : kid(0, p) * factor;
    },
  },
  ridge: {
    // `height` along a polyline of places, falling to 0 at `radius` from it,
    // the fall taking `falloff` of the radius (Terrain's path)
    name: 'ridge',
    args: [arg('radius'), arg('height'), arg('falloff'), arg('course')],
    out: 'Length',
    pass: false,
    nonlinear: false,
    bands: false,
    packed: false,
    cpu: (p, k) => {
      const [radius, height, falloff] = k as [number, number, number];
      return (
        (1 - smooth(clamp01((polyDistance(p, k, 3) - radius * (1 - falloff)) / Math.max(radius * falloff, 1e-6)))) *
        height
      );
    },
  },
  gullies: {
    // Terrain's gullies (gullies.glsl, land.ts), ported: stripes down the fall line,
    // each finer octave following the slope of the land plus the octaves before it.
    // The slope is read at taps a fixed 20 m apart (the old read them at the level's texel);
    // an octave the store's texel cannot show is weighted out
    name: 'gullies',
    args: [
      { name: 'field', type: 'Length', role: 'varying' },
      arg('scale'),
      arg('octaves'),
      arg('gain'),
      arg('depth'),
      arg('sharpness'),
      arg('branching'),
      arg('slope'),
      arg('seed'),
    ],
    out: 'Length',
    pass: true,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => gullyAt((x, z) => kid(0, [x, z]), p[0], p[1], k),
  },
  erode: {
    // the lowest of the field under a ball of `radius` metres (Terrain's round, first half):
    // a pass reading neighbours on a lattice of metres
    name: 'erode',
    args: [{ name: 'field', type: 'Length', role: 'varying' }, arg('radius')],
    out: 'Length',
    pass: true,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => ball(p, k[0] as number, false, (x, z) => kid(0, [x, z])),
  },
  dilate: {
    // the highest of the field over a ball of `radius` metres (Terrain's round, second half)
    name: 'dilate',
    args: [{ name: 'field', type: 'Length', role: 'varying' }, arg('radius')],
    out: 'Length',
    pass: true,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => ball(p, k[0] as number, true, (x, z) => kid(0, [x, z])),
  },
  shore: {
    // the coast of a course (see `shore` above)
    name: 'shore',
    args: [
      { name: 'field', type: 'Length', role: 'varying' },
      arg('level'),
      arg('bank'),
      arg('beach'),
      arg('lip'),
      arg('depth'),
      arg('closed'),
      arg('course'),
    ],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => shore(kid(0, p), seaside(p, k.slice(SHORE_HEAD), k[5] === 1), k),
  },
  inland: {
    // how far inland of a course's coast a place stands, less `margin` (negative at sea and within the margin):
    // a meadow's `where` stands where it is positive
    name: 'inland',
    args: [arg('margin'), arg('closed'), arg('course')],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k) => -seaside(p, k.slice(INLAND_HEAD), k[1] === 1) - (k[0] as number),
  },
  within: {
    // `reach` less the distance from a place, or from the nearer edge of a course (either side of it): positive within
    name: 'within',
    args: [arg('reach'), arg('places')],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: ([x, z], k) => {
      const at = (j: number, c: number): number => k[WITHIN_HEAD + WITHIN_STRIDE * j + c] as number;
      const n = (k.length - WITHIN_HEAD) / WITHIN_STRIDE;
      let [best, half] = [Math.hypot(x - at(0, 0), z - at(0, 1)), at(0, 2)];
      for (let j = 0; j + 1 < n; j++) {
        const [ax, az, bx, bz] = [at(j, 0), at(j, 1), at(j + 1, 0), at(j + 1, 1)];
        const [dx, dz] = [bx - ax, bz - az];
        const f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / Math.max(dx * dx + dz * dz, 1e-9)));
        const d = Math.hypot(x - ax - f * dx, z - az - f * dz);
        if (d < best) [best, half] = [d, at(j, 2) + (at(j + 1, 2) - at(j, 2)) * f];
      }
      return (k[0] as number) - Math.abs(best - half);
    },
  },
  // The pointwise natives of the shares (a grass stand's `where`, `damping` and `lean`): computed on the CPU and
  // baked beside the land (scripts/bedrock-land.ts); never lowered to GLSL (lower says so). Their dimension, a Length
  // or a Number, is the Form value's (form/eval.ts), not the node's.
  calc: {
    // a + b, a - b or a * b of two fields at each place (k[0]: 0, 1 or 2)
    name: 'calc',
    args: [arg('op'), { name: 'a', type: 'Length', role: 'varying' }, { name: 'b', type: 'Length', role: 'varying' }],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => {
      const [a, b] = [kid(0, p), kid(1, p)];
      return k[0] === 0 ? a + b : k[0] === 1 ? a - b : a * b;
    },
  },
  distance: {
    // the distance from a place, in metres
    name: 'distance',
    args: [arg('x'), arg('z')],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: ([x, z], k) => Math.hypot(x - (k[0] as number), z - (k[1] as number)),
  },
  smoothstep: {
    // 0 below lo, 1 above hi, smooth between, of a field
    name: 'smoothstep',
    args: [arg('lo'), arg('hi'), { name: 'field', type: 'Length', role: 'varying' }],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => smooth(clamp01((kid(0, p) - (k[0] as number)) / ((k[1] as number) - (k[0] as number)))),
  },
  disc: {
    // 1 within `radius` of a place, 0 outside
    name: 'disc',
    args: [arg('x'), arg('z'), arg('radius')],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: ([x, z], k) => (Math.hypot(x - (k[0] as number), z - (k[1] as number)) <= (k[2] as number) ? 1 : 0),
  },
  trench: {
    // a course's bed cut into the ground (see `trench` above); with no written levels it reads the ground's running
    // minimum down the course (a pass of its own)
    name: 'trench',
    args: [{ name: 'field', type: 'Length', role: 'varying' }, arg('fromGround'), arg('samples')],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    shape: (k) => (k[0] === 1 ? 'low' : 'written'),
    cpu: (p, k, kid) => trench(p, k, (q) => kid(0, q)),
  },
};
export const INLAND_HEAD = 2;
const WITHIN_HEAD = 1;
const WITHIN_STRIDE = 3; // x, z, half its width
const SINGLE_HEAD: Partial<Record<Kind, number>> = {
  blur: 1,
  inland: INLAND_HEAD,
  within: WITHIN_HEAD,
  shore: SHORE_HEAD,
  trench: TRENCH_HEAD,
  curve: 3,
  sector: 5,
  ridge: 3,
  gullies: 8,
  calc: 1,
  distance: 2,
  smoothstep: 2,
  disc: 3,
  erode: 1,
  dilate: 1,
};

// ---- building ----
function make(kind: Kind, k: number[], kids: Node[]): Node {
  const n = natives[kind];
  const head = SINGLE_HEAD[kind];
  const uniforms = n.args.filter((a) => a.role === 'uniform').length;
  if (
    kind === 'add'
      ? k.length !== 0
      : n.packed
        ? k.length === 0 || k.length % uniforms !== 0
        : head !== undefined &&
          (k.length < head ||
            ((kind === 'shore' || kind === 'ridge' || kind === 'inland') &&
              (k.length - head < 4 || (k.length - head) % 2 !== 0)) ||
            (kind === 'trench' && (k.length - head < 2 * TRENCH_STRIDE || (k.length - head) % TRENCH_STRIDE !== 0)) ||
            (kind === 'within' && (k.length === head || (k.length - head) % WITHIN_STRIDE !== 0)) ||
            (kind !== 'within' &&
              kind !== 'shore' &&
              kind !== 'ridge' &&
              kind !== 'inland' &&
              kind !== 'trench' &&
              k.length !== head))
  )
    throw new FieldError(
      `${n.name}: expects ${
        n.packed
          ? `a multiple of ${uniforms}`
          : kind === 'shore' || kind === 'ridge' || kind === 'inland' || kind === 'trench'
            ? 'its settings and at least two knots'
            : 'its settings'
      }, got ${k.length} constants`,
    );
  for (const [i, v] of k.entries())
    if (!Number.isFinite(v))
      throw new FieldError(
        `${n.name}: argument "${n.args[i]?.name ?? `knot ${i - SHORE_HEAD}`}" is not a finite number (${v})`,
      );
  if (kind === 'add' && kids.length === 0) throw new FieldError('add: needs at least one term');
  return { kind, k, kids };
}
export const noise = (a: { scale: number; amp: number; octaves: number; seed: number }): Node => {
  if (!Number.isInteger(a.octaves) || a.octaves < 1 || a.octaves > MAX_OCTAVES)
    throw new FieldError(`noise: octaves must be a whole number from 1 to ${MAX_OCTAVES}, got ${a.octaves}`);
  if (!(a.scale > 0)) throw new FieldError(`noise: scale must be positive, got ${a.scale}`);
  return make('noise', [a.scale, a.amp, a.octaves, a.seed], []);
};
export const cone = (a: { x: number; z: number; height: number; radius: number }): Node => {
  if (!(a.radius > 0)) throw new FieldError(`cone: radius must be positive, got ${a.radius}`);
  return make('cone', [a.x, a.z, a.height, a.radius], []);
};
export const flat = (height: number): Node => make('flat', [height], []);
export const OPS = { '+': 0, '-': 1, '*': 2 } as const;
export const calc = (op: keyof typeof OPS, a: Node, b: Node): Node => make('calc', [OPS[op]], [a, b]);
export const distanceOf = (x: number, z: number): Node => make('distance', [x, z], []);
export const smoothstepOf = (lo: number, hi: number, field: Node): Node => {
  if (!(hi > lo)) throw new FieldError(`smoothstep: hi must be over lo, got ${lo} and ${hi}`);
  return make('smoothstep', [lo, hi], [field]);
};
export const discOf = (x: number, z: number, radius: number): Node => {
  if (!(radius > 0)) throw new FieldError(`disc: radius must be over 0, got ${radius} m`);
  return make('disc', [x, z, radius], []);
};
/** the kinds that read time: none yet (a wind field will be the first); a grass stand's shares must read none */
const TIME_KINDS: ReadonlySet<Kind> = new Set();
export const readsTime = (n: Node): boolean => TIME_KINDS.has(n.kind) || n.kids.some(readsTime);
/**
 * Where a stand's share is positive, as the field of lengths it was made from. Landfall reads how many metres inside
 * the stand a place is, and the shares (written for Bedrock) are never lowered to GLSL. smoothstep(lo, hi, f) is
 * positive exactly where f is over lo. Any other share is left as it is, and lower() names it.
 */
export const standsWhere = (share: Node): Node => {
  if (share.kind !== 'smoothstep') return share;
  const [lo, field] = [share.k[0] as number, share.kids[0] as Node];
  return lo === 0 ? field : add(field, flat(-lo));
};
const CPU_ONLY: ReadonlySet<Kind> = new Set<Kind>(['calc', 'distance', 'smoothstep', 'disc']);
const firstCpuOnly = (n: Node): Kind | undefined =>
  CPU_ONLY.has(n.kind) ? n.kind : n.kids.map(firstCpuOnly).find((k) => k !== undefined);
export const peak = (cones: readonly { x: number; z: number; height: number; radius: number }[]): Node => {
  if (cones.length === 0) throw new FieldError('peak: needs at least one cone');
  for (const c of cones) if (!(c.radius > 0)) throw new FieldError(`peak: radius must be positive, got ${c.radius}`);
  return make(
    'peak',
    cones.flatMap((c) => [c.x, c.z, c.height, c.radius]),
    [],
  );
};
export const high = (...fields: Node[]): Node => {
  if (fields.length === 0) throw new FieldError('high: needs at least one field');
  return make('high', [], fields);
};
export const low = (...fields: Node[]): Node => {
  if (fields.length === 0) throw new FieldError('low: needs at least one field');
  return make('low', [], fields);
};
export const curve = (field: Node, a: { power: number; contrast: number; height: number }): Node => {
  if (!(a.height > 0)) throw new FieldError(`curve: height must be positive, got ${a.height} m`);
  return make('curve', [a.power, a.contrast, a.height], [field]);
};
export const sector = (field: Node, a: { from: number; to: number; near: number; far: number; edge: number }): Node =>
  make('sector', [a.from, a.to, a.near, a.far, a.edge], [field]);
export const ridge = (a: {
  radius: number;
  height: number;
  falloff: number;
  knots: readonly (readonly [number, number])[];
}): Node => {
  if (!(a.radius > 0)) throw new FieldError(`ridge: radius must be positive, got ${a.radius} m`);
  if (a.knots.length < 2) throw new FieldError(`ridge: a ridge needs at least two places, got ${a.knots.length}`);
  return make('ridge', [a.radius, a.height, a.falloff, ...a.knots.flat()], []);
};
export const bump = (a: { x: number; z: number; delta: number; radius: number }): Node => {
  if (!(a.radius > 0)) throw new FieldError(`pin: radius must be positive, got ${a.radius}`);
  return make('bump', [a.x, a.z, a.delta, a.radius], []);
};
export const blur = (field: Node, reach: number): Node => {
  if (!(reach > 0)) throw new FieldError(`blur: reach must be positive, got ${reach} m`);
  return make('blur', [reach], [field]);
};
export const gullies = (
  field: Node,
  a: {
    scale: number;
    octaves: number;
    gain: number;
    depth: number;
    sharpness: number;
    branching: number;
    slope: number;
    seed: number;
  },
): Node => {
  if (!(a.scale > 0)) throw new FieldError(`gullies: scale must be positive, got ${a.scale} m`);
  if (!Number.isInteger(a.octaves) || a.octaves < 1 || a.octaves > 8)
    throw new FieldError(`gullies: octaves must be a whole number from 1 to 8, got ${a.octaves}`);
  return make('gullies', [a.scale, a.octaves, a.gain, a.depth, a.sharpness, a.branching, a.slope, a.seed], [field]);
};
/** Terrain's round: the field opened by a ball (eroded, then dilated), the ball `radius` metres across its radius */
export const round = (field: Node, radius: number): Node => {
  if (!(radius > 0)) throw new FieldError(`round: radius must be positive, got ${radius} m`);
  return make('dilate', [radius], [make('erode', [radius], [field])]);
};
export interface Shore {
  level: number;
  bank: number;
  beach: number;
  lip: number;
  depth: number;
  closed: boolean;
  /** the course's knots, in the order of travel: the sea is on the left, the land on the right */
  knots: readonly (readonly [number, number])[];
}
export const shoreOf = (field: Node, c: Shore): Node => {
  if (!(c.bank > 0)) throw new FieldError(`coast: bank must be positive, got ${c.bank} m`);
  if (c.knots.length < 2) throw new FieldError(`coast: a course needs at least two places, got ${c.knots.length}`);
  return make('shore', [c.level, c.bank, c.beach, c.lip, c.depth, c.closed ? 1 : 0, ...c.knots.flat()], [field]);
};
/**
 * How far inland of a course's coast, less `margin` metres: positive on the land past the margin.
 * A population's `where` reads it.
 */
export const inlandOf = (
  c: { knots: readonly (readonly [number, number])[]; closed: boolean },
  margin: number,
): Node => {
  if (c.knots.length < 2) throw new FieldError(`inland: a course needs at least two places, got ${c.knots.length}`);
  return make('inland', [margin, c.closed ? 1 : 0, ...c.knots.flat()], []);
};
/**
 * `reach` less the distance from a place, or from a course's nearer edge, on either side of it. The course is the
 * smoothed one the trench cuts; `widths`, where its places write them, set its edges, and without them it is a line.
 */
export const withinOf = (
  knots: readonly (readonly [number, number])[],
  reach: number,
  widths?: readonly number[],
  closed = false,
): Node => {
  if (!(reach > 0)) throw new FieldError(`within: its reach must be over 0, got ${reach} m`);
  const back = closed ? 0 : knots.length - 1; // (a closed one comes back to its first place)
  const loop = closed ? [...knots, knots[0] as readonly [number, number]] : knots;
  const wide = (i: number): number => widths?.[i < knots.length ? i : back] ?? 0;
  const line: readonly (readonly [number, number, number, number])[] =
    loop.length === 1 ? loop.map(([x, z]) => [x, z, 0, 0] as const) : sampleCourse(loop, PIECES);
  const k = line.flatMap(([x, z, i, f]) => [x, z, (wide(i) + (wide(i + 1) - wide(i)) * f) / 2]);
  return make('within', [reach, ...k], []);
};
/** the most a field can be anywhere, metres; Infinity where that is not known */
function mostOf(n: Node): number {
  const k = n.k as readonly number[];
  if (n.kind === 'flat' || n.kind === 'within') return k[0] as number;
  if (n.kind === 'cone') return Math.max(0, k[2] as number);
  if (n.kind === 'noise') {
    let most = 0; // (octaves of half the last's height: under twice the first's)
    for (let i = 0; i < k.length; i += 4) most += 2 * Math.abs(k[i + 1] as number);
    return most;
  }
  if (n.kind === 'add') return n.kids.reduce((sum, kid) => sum + mostOf(kid), 0);
  if (n.kind === 'high') return Math.max(...n.kids.map(mostOf));
  if (n.kind === 'low') return Math.min(...n.kids.map(mostOf));
  return Infinity;
}
type Box = [number, number, number, number]; // least x and z, most x and z
/** a box outside which a field is nowhere over -`spare`; nothing where no box is known */
export function boxOf(n: Node, spare = 0): Box | undefined {
  const k = n.k as readonly number[];
  if (n.kind === 'within') {
    const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = WITHIN_HEAD; i < k.length; i += WITHIN_STRIDE) {
      const r = (k[0] as number) + spare + (k[i + 2] as number);
      const [x, z] = [k[i] as number, k[i + 1] as number];
      box[0] = Math.min(box[0], x - r);
      box[1] = Math.min(box[1], z - r);
      box[2] = Math.max(box[2], x + r);
      box[3] = Math.max(box[3], z + r);
    }
    return box;
  }
  // a sum is bounded as any one of its terms is, however much the others can add to it
  if (n.kind === 'add')
    for (const [i, kid] of n.kids.entries()) {
      const others = n.kids.reduce((sum, o, j) => (i === j ? sum : sum + mostOf(o)), 0);
      const box = Number.isFinite(others) ? boxOf(kid, spare + others) : undefined;
      if (box) return box;
    }
  // the lowest is over -spare only where all of them are: where every box that is known meets
  if (n.kind === 'low') {
    const boxes = n.kids.map((kid) => boxOf(kid, spare)).filter((b) => b !== undefined);
    if (!boxes.length) return undefined;
    return boxes.reduce((a, b) => [
      Math.max(a[0], b[0]),
      Math.max(a[1], b[1]),
      Math.min(a[2], b[2]),
      Math.min(a[3], b[3]),
    ]);
  }
  if (n.kind === 'high') {
    const boxes = n.kids.map((kid) => boxOf(kid, spare));
    return boxes.reduce((a, b) =>
      a && b ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : undefined,
    );
  }
  return undefined;
}
/**
 * One place of a course the trench follows: where, the bed's width across, the water's depth,
 * the valley's width across, and a written level (or none: the ground's running minimum)
 */
export interface Reach {
  x: number;
  z: number;
  width: number;
  depth: number;
  valleyWidth: number;
  level?: number | undefined;
}
/**
 * Cut a course's bed into a field (Terrain's trench, rewritten). The course is smoothed through its places (the
 * centripetal curve, `PIECES` samples between two places,
 * every value interpolated by the same fraction), so the bed bends as the river does.
 * The levels are all written or all the ground's: a mix is the author's mistake.
 */
const PIECES = 4;
export const trenchOf = (field: Node, reaches: readonly Reach[]): Node => {
  if (reaches.length < 2) throw new FieldError(`trench: a course needs at least two places, got ${reaches.length}`);
  const written = reaches.filter((r) => r.level !== undefined).length;
  if (written !== 0 && written !== reaches.length)
    throw new FieldError(
      `trench: ${written} of ${reaches.length} places write a level; write all of them or none (none takes the ` +
        `ground's)`,
    );
  const dense = sampleCourse(
    reaches.map((r) => [r.x, r.z] as const),
    PIECES,
  );
  const k: number[] = [written === 0 ? 1 : 0, dense.length];
  for (const [x, z, i, f] of dense) {
    const a = reaches[i] as Reach;
    const b = reaches[Math.min(i + 1, reaches.length - 1)] as Reach;
    const mix = (u: number, v: number) => u + (v - u) * f;
    k.push(
      x,
      z,
      mix(a.width, b.width) / 2,
      mix(a.depth, b.depth),
      mix(a.valleyWidth, b.valleyWidth) / 2,
      mix(a.level ?? 0, b.level ?? 0),
    );
  }
  return make('trench', k, [field]);
};
/**
 * the centripetal Catmull-Rom curve through places (Terrain's path.glsl):
 * `pieces` samples between two places, each with its span and the fraction along it
 */
export function sampleCourse(
  pts: readonly (readonly [number, number])[],
  pieces: number,
): [number, number, number, number][] {
  const at = (i: number): [number, number] => pts[i] as [number, number];
  const lerp = (a: [number, number], b: [number, number], t: number): [number, number] => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
  ];
  const out: [number, number, number, number][] = [[at(0)[0], at(0)[1], 0, 0]];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p1 = at(i);
    const p2 = at(i + 1);
    const p0: [number, number] = i > 0 ? at(i - 1) : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
    const p3: [number, number] = i + 2 < pts.length ? at(i + 2) : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
    const t1 = Math.sqrt(Math.max(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), 1e-3));
    const t2 = t1 + Math.sqrt(Math.max(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), 1e-3));
    const t3 = t2 + Math.sqrt(Math.max(Math.hypot(p3[0] - p2[0], p3[1] - p2[1]), 1e-3));
    for (let j = 1; j <= pieces; j++) {
      const f = j / pieces;
      const t = t1 + (t2 - t1) * f;
      const a1 = lerp(p0, p1, t / t1);
      const a2 = lerp(p1, p2, (t - t1) / (t2 - t1));
      const a3 = lerp(p2, p3, (t - t2) / (t3 - t2));
      const q = lerp(lerp(a1, a2, t / t2), lerp(a2, a3, (t - t1) / (t3 - t1)), (t - t1) / (t2 - t1));
      out.push([q[0], q[1], j === pieces ? i + 1 : i, j === pieces ? 0 : f]);
    }
  }
  return out;
}
/**
 * Hold the ground to each pin's height. Each pin pulls its place toward its height by the difference there,
 * with a weight that is 1 at
 * its place and 0 at its radius; where pulls overlap they are shares of one (see `bump`),
 * so overlapping pins average and never pile up.
 * An isolated pin is met exactly; pins closer than their radii are met to within their neighbours' pull.
 * The difference is a constant
 * of the bump, so editing a height re-bakes and does not recompile. Additive: the field's bands stay split.
 */
/**
 * A field's height at a place, remembered by the field's value hash:
 * dragging one pin leaves the others' places and the field under them as they were,
 * so only the moved pin is read (the CPU body costs tens of ms a place).
 */
const heightMemo = new Map<string, number>();
const heightAtPlace = (field: Node, x: number, z: number): number => {
  const key = `${valueHash(field)}@${x},${z}`;
  let h = heightMemo.get(key);
  if (h === undefined) {
    if (heightMemo.size >= 4096) heightMemo.clear();
    h = evalField(field, [x, z]);
    heightMemo.set(key, h);
  }
  return h;
};
export const pin = (field: Node, pins: readonly { x: number; z: number; height: number; radius: number }[]): Node =>
  pins.length === 0
    ? field
    : add(
        field,
        ...pins.map((p) =>
          bump({ x: p.x, z: p.z, delta: p.height - heightAtPlace(field, p.x, p.z), radius: p.radius }),
        ),
      );
/**
 * The sum of any number of fields: nested sums are flattened and the terms of one packed native are merged into one
 * node (see the header).
 */
export const add = (...terms: Node[]): Node => {
  const flatTerms = terms.flatMap((t) => (t.kind === 'add' ? t.kids : [t]));
  const kinds = (Object.keys(natives) as Kind[]).filter((kind) => natives[kind].packed);
  const packed = kinds
    .map((kind) => ({ kind, k: flatTerms.filter((t) => t.kind === kind).flatMap((t) => t.k) }))
    .filter((g) => g.k.length > 0)
    .map((g) => make(g.kind, g.k, []));
  const rest = flatTerms.filter((t) => !natives[t.kind].packed);
  const all = [...packed, ...rest];
  if (all.length === 1) return all[0] as Node;
  return make('add', [], all);
};

// ---- hashes ----
export function cyrb53(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}
const shapes = new WeakMap<Node, string>();
const values = new WeakMap<Node, string>();
/** Shape hash: kind and children, constants abstracted. */
export function shapeHash(n: Node): string {
  let h = shapes.get(n);
  if (h === undefined) {
    h = cyrb53(`${n.kind}${natives[n.kind].shape?.(n.k) ?? ''}(${n.kids.map(shapeHash).join(',')})`);
    shapes.set(n, h);
  }
  return h;
}
/** Value hash: shape plus constants. */
export function valueHash(n: Node): string {
  let h = values.get(n);
  if (h === undefined) {
    h = cyrb53(`${n.kind}[${n.k.join(',')}](${n.kids.map(valueHash).join(',')})`);
    values.set(n, h);
  }
  return h;
}

/**
 * The field with its balls and gullies left out (each its own input):
 * the probe checks these on a field of their own, since exact they cost the square of the lattice at every place.
 */
export function withoutBalls(n: Node): Node {
  const kids = n.kids.map(withoutBalls);
  if (n.kind === 'gullies' || n.kind === 'erode' || n.kind === 'dilate' || n.kind === 'trench') return kids[0] as Node;
  return kids.every((k, i) => k === n.kids[i]) ? n : { kind: n.kind, k: n.k, kids };
}

/**
 * What a pass found at each place, remembered by the pass's value hash (a pass reads many neighbours,
 * and the neighbours' neighbours lie on
 * one lattice, so a place's neighbours are mostly found already). A field's value hash says everything it reads,
 * so the memory lasts across
 * fields: dragging a pin leaves the passes under it as they were and nothing under it is read again;
 * the pins' places share one lattice.
 */
const passMemo = new Map<string, Map<string, number>>();
let passMemoSize = 0;
// places remembered over all passes (about 150 MB at most); past it the memory is started again
const PASS_MEMO_MAX = 3_000_000;

/** The CPU body: the whole field, every band, at a place. */
export function evalField(n: Node, place: readonly [number, number]): number {
  const nat = natives[n.kind];
  const run = () => nat.cpu(place, n.k, (i, p) => evalField(n.kids[i] as Node, p), n.kids.length);
  if (!nat.pass) return run();
  const hash = valueHash(n);
  let at = passMemo.get(hash);
  if (!at) {
    at = new Map();
    passMemo.set(hash, at);
  }
  const key = `${Math.round(place[0] * 1e4)},${Math.round(place[1] * 1e4)}`;
  const seen = at.get(key);
  if (seen !== undefined) return seen;
  const v = run();
  if (passMemoSize >= PASS_MEMO_MAX) {
    passMemo.clear();
    passMemoSize = 0;
    passMemo.set(hash, at);
  }
  at.set(key, v);
  passMemoSize++;
  return v;
}

// ---- lowering to GLSL ----
export interface Pass {
  readonly id: number;
  readonly node: Node;
  /**
   * the GLSL of this pass alone (its child's functions and `float B<id>(vec2 p, float s)`, the blur at a place);
   * the passes it reads come before it
   */
  readonly glsl: string;
  /**
   * a pass over a course's samples, not over the grid: it bakes `course` texels (one a sample) into `uLevel<id>`,
   * the ground's running minimum down the course
   */
  readonly course?: number;
}
export interface Lowered {
  readonly shape: string;
  readonly value: string;
  /** every constant, in the order the GLSL reads them (K(i)): they go to a texture, never a capped array */
  readonly constants: Float32Array;
  /**
   * `float F_store(vec2 p, float s)` and `float F_tail(vec2 p, float s, float f, inout float rough)`; needs K(), band()
   */
  readonly glsl: string;
  /** the passes the store reads, in the order to bake them: each bakes to a texture `uPass<id>` over the grid */
  readonly passes: readonly Pass[];
}

/** What the lowered GLSL expects around it (shared by the bake, the vertex and the fragment shader). */
export const FIELD_PRELUDE = /* glsl */ `${HASH}
uniform highp sampler2D uConstants;
float K(int i) { return texelFetch(uConstants, ivec2(i & 255, i >> 8), 0).r; }
float lat(int i, int j, uint salt) { return float(hash3(uint(i), uint(j), salt) >> 8) / 8388608.0 - 1.0; }
float band(vec2 q, uint salt) {
  vec2 c = floor(q); vec2 f = q - c; ivec2 i = ivec2(c);
  vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = mix(lat(i.x, i.y, salt), lat(i.x + 1, i.y, salt), w.x);
  float b = mix(lat(i.x, i.y + 1, salt), lat(i.x + 1, i.y + 1, salt), w.x);
  return mix(a, b, w.y);
}
// band at q, at d to its right and at d below it, d at most 1: the three stand in one cell, or a step into the next, so
// the corners they share are worked out once
vec3 band3(vec2 q, float d, uint salt) {
  vec2 c = floor(q); vec2 f = q - c; ivec2 i = ivec2(c);
  float a = lat(i.x, i.y, salt), b = lat(i.x + 1, i.y, salt);
  float e = lat(i.x, i.y + 1, salt), g = lat(i.x + 1, i.y + 1, salt);
  vec4 t = vec4(f, f + d);
  bvec2 next = greaterThanEqual(t.zw, vec2(1.0));
  t.zw -= vec2(next);
  vec4 w = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  vec3 v;
  v.x = mix(mix(a, b, w.x), mix(e, g, w.x), w.y);
  v.y = next.x ? mix(mix(b, lat(i.x + 2, i.y, salt), w.z), mix(g, lat(i.x + 2, i.y + 1, salt), w.z), w.y)
    : mix(mix(a, b, w.z), mix(e, g, w.z), w.y);
  v.z = next.y ? mix(mix(e, g, w.x), mix(lat(i.x, i.y + 2, salt), lat(i.x + 1, i.y + 2, salt), w.x), w.w)
    : mix(mix(a, b, w.x), mix(e, g, w.x), w.w);
  return v;
}
float smooth01(float t) { t = clamp(t, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
`;

/** The GLSL term of each packed pointwise native: `o` is the index of its first constant */
const TERMS: Partial<Record<Kind, string>> = {
  cone: 'K(o + 2) * max(0.0, 1.0 - length(p - vec2(K(o), K(o + 1))) / K(o + 3))',
  flat: 'K(o)',
};

/**
 * The GLSL of each pass native: `float B<i>(vec2 p, float s)`, the pass at a place for a store texel s;
 * Q<i> is its input; b the index of its constants
 */
const PASS_BODY: Record<'blur' | 'gullies' | 'erode' | 'dilate', (i: number, b: number) => string> = {
  blur: (i, b) => `float B${i}(vec2 p, float s) {
  float sum = 0.0;
  for (int j = 0; j < ${TAPS}; j++) {
    float r = K(${b}) * sqrt((float(j) + 0.5) / ${TAPS}.0); float a = float(j) * 2.399963;
    sum += Q${i}(p + r * vec2(cos(a), sin(a)), s);
  }
  return sum / ${TAPS}.0;
}`,
  erode: (i, b) => ball_glsl(i, b, false),
  dilate: (i, b) => ball_glsl(i, b, true),
  gullies: (i, b) => `vec2 gh${i}(ivec2 c, int seed, int o) {
  uint h = uint(c.x) * 374761393u ^ uint(c.y) * 668265263u ^ uint(seed + 1) * 1442695041u ^ uint(o + 1) * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16;
  uint k = h * 2654435761u; k = (k ^ (k >> 15)) * 2246822519u; k ^= k >> 13;
  return vec2(float(h) / 4294967296.0, float(k) / 4294967296.0);
}
float B${i}(vec2 xz, float s) {
  const float U0 = ${GU_U0.toFixed(1)}; const float R0g = ${GU_R0.toFixed(1)}; const float e = ${GU_TAP.toFixed(1)};
  float scale = K(${b}); int oct = int(K(${b + 1})); float gain = K(${b + 2}); float depth = K(${b + 3});
  float sharp = K(${b + 4}); float br = K(${b + 5}); float slopeDeg = K(${b + 6}); int seed = int(K(${b + 7}));
  vec2 g = vec2(Q${i}(xz + vec2(e, 0.0), s) - Q${i}(xz - vec2(e, 0.0), s),
    Q${i}(xz + vec2(0.0, e), s) - Q${i}(xz - vec2(0.0, e), s)) / (2.0 * e) * (R0g / U0);
  float h = Q${i}(xz, s) / U0;
  float angle = radians(slopeDeg);
  float acc = 0.0; float a = depth / U0; float f = 1.0 / scale;
  vec2 dacc = vec2(0.0);
  float mask = 1.0; float prevF = clamp((h - 0.35) / 0.35, -1.0, 1.0);
  float L = 0.7 * max(length(g), 0.5);
  for (int i = 0; i < 8; i++) {
    if (i >= oct) break;
    float w0 = clamp(1.0 / f / s - 1.0, 0.0, 1.0);
    if (w0 <= 0.0) break;
    vec2 G = g + dacc * (1.0 + 2.0 * br);
    float gln = length(g + dacc); float sa = atan(gln * U0 / R0g);
    float gate = slopeDeg <= 0.0 ? 1.0 : smoothstep(angle - radians(8.0), angle + radians(8.0), sa);
    if (slopeDeg <= 0.0 && i == 0) gate = smoothstep(0.0, 0.05, gln * U0 / R0g);
    mask *= gate;
    float gn = length(G);
    vec2 dir = gn > 1e-6 ? G / gn : vec2(1.0, 0.0); vec2 perp = vec2(-dir.y, dir.x);
    vec2 q0 = xz * f; ivec2 bb = ivec2(floor(q0));
    float sv = 0.0; float sdv = 0.0; float sw = 0.0; float sc = 0.0; float ss = 0.0;
    for (int j = -1; j <= 2; j++) for (int k = -1; k <= 2; k++) {
      ivec2 c = bb + ivec2(k, j);
      vec2 d = q0 - (vec2(c) + gh${i}(c, seed, i));
      float w = max(exp(-2.5 * dot(d, d)) - 0.01, 0.0); float x = dot(d, perp); float ph = 6.283185307 * x;
      float cs = cos(ph); float sn = sin(ph); float tr = 1.0 - 4.0 * abs(fract(x + 0.5) - 0.5);
        float dtr = -4.0 * sign(fract(x + 0.5) - 0.5);
      sv += w * mix(cs, tr, sharp); sdv += w * mix(-sn * 6.283185307, dtr, sharp) * f * R0g; sw += w; sc += w * cs;
        ss += w * sn;
    }
    sw = max(sw, 1e-6);
    float nrm = 1.0 / mix(1.0, max(length(vec2(sc, ss)) / sw, 0.3), 0.6);
    float wave = sv / sw * nrm; float slope = sdv / sw * nrm;
    float fd = mix(prevF, wave, mix(1.0, mask, sharp)); prevF = fd;
    acc += a * fd * w0;
    dacc += mask * a * slope * perp + br * L * sign(slope) * perp;
    f *= 2.0; a *= gain;
  }
  return (h + acc) * U0;
}`,
};
function ball_glsl(i: number, b: number, up: boolean): string {
  return `float B${i}(vec2 p, float s) {
  float R = K(${b});
  if (R < 0.5 * s) return Q${i}(p, s);   // a ball narrower than half a texel changes nothing the store can hold
  float st = R / ${BALL_N}.0; float best = ${up ? '-1e9' : '1e9'};
  for (int j = -${BALL_N}; j <= ${BALL_N}; j++) for (int i = -${BALL_N}; i <= ${BALL_N}; i++) {
    vec2 d = vec2(i, j) * st; float r2 = dot(d, d); if (r2 > R * R) continue;
    float g = sqrt(R * R - r2) - R; float h = Q${i}(p + d, s);
    best = ${up ? 'max(best, h + g)' : 'min(best, h - g)'};
  }
  return best;
}`;
}

/**
 * Lower a field to GLSL. `inline` (the probe) draws a pass as the exact computation at the place,
 * with no store behind it.
 * The additive rule (design): a banded native reached from the output through `add` only is split into store and tail;
 * under
 * anything nonlinear (blur, shore) a banded native is baked whole at the store's texel and its finer bands go to
 * roughness.
 */
export function lower(root: Node, inline = false, own: { name?: string; id0?: number; k0?: number } = {}): Lowered {
  const name = own.name ?? 'F';
  const cpuOnly = firstCpuOnly(root);
  if (cpuOnly) throw new FieldError(`${cpuOnly} computes a share on the CPU and cannot be part of the ground's height`);
  // where this field's constants begin in the one constants texture (another field's come before)
  const K0 = own.k0 ?? 0;
  const constants: number[] = [];
  const defs: string[] = [];
  const passes: Pass[] = [];
  const waters: string[] = [];
  const flows: string[] = [];
  let id = own.id0 ?? 0;
  // returns the GLSL expressions of a node's store part and its tail part (in `p`, `s`, `f` and `rough`)
  const go = (n: Node, path: string, whole: boolean): { store: string; tail: string } => {
    const nat = natives[n.kind];
    const i = id++;
    if (n.kind === 'add') {
      const parts = n.kids.map((c, j) => go(c, `${path}/add[${j}]`, whole));
      return { store: parts.map((p) => p.store).join(' + '), tail: parts.map((p) => p.tail).join(' + ') };
    }
    if (nat.pass) {
      const from = defs.length;
      const kid = go(n.kids[0] as Node, `${path}/${nat.name}`, true); // under a nonlinear native: baked whole
      const b = K0 + constants.length;
      constants.push(...n.k);
      defs.push(`float Q${i}(vec2 p, float s) { return ${kid.store}; }`);
      defs.push(PASS_BODY[n.kind as 'blur' | 'gullies' | 'erode' | 'dilate'](i, b));
      if (inline) defs.push(`float PL${i}(vec2 p, float s) { return B${i}(p, s); }`);
      else {
        // inside the grid the pass's store; past its edge the store's last row (only the cheap,
        // additive bands may be evaluated directly out there)
        passes.push({ id: i, node: n, glsl: defs.slice(from).join('\n') });
        defs.push(`uniform highp sampler2D uPass${i};
float PL${i}(vec2 p, float s) {
  vec2 d = p - fr_origin.xy; float u = min(log(1.0 + length(d) / R0), float(NU) * DU);
  return gridRead(uPass${i}, u, atan(d.y, d.x));
}`);
      }
      return { store: `PL${i}(p, s)`, tail: '0.0' };
    }
    if (n.kind === 'high' || n.kind === 'low') {
      const kids = n.kids.map((c, j) => go(c, `${path}/${n.kind}[${j}]`, true));
      const pick = n.kind === 'high' ? 'max' : 'min';
      return {
        store: kids.map((c) => c.store).reduce((so, e) => `${pick}(${so}, ${e})`),
        tail: kids.map((c) => c.tail).join(' + '),
      };
    }
    if (n.kind === 'curve') {
      const kid = go(n.kids[0] as Node, `${path}/curve`, true);
      const b = K0 + constants.length;
      constants.push(...n.k);
      defs.push(`float V${i}(vec2 p, float s) {
  float h = ${kid.store};
  float t = pow(max(h / K(${b + 2}), 0.0), K(${b}));
  return (0.5 + (t - 0.5) * K(${b + 1})) * K(${b + 2});
}`);
      return { store: `V${i}(p, s)`, tail: kid.tail };
    }
    if (n.kind === 'sector') {
      const kid = go(n.kids[0] as Node, `${path}/sector`, true);
      const b = K0 + constants.length;
      constants.push(...n.k);
      defs.push(`float V${i}(vec2 p, float s) {
  float h = ${kid.store};
  float r = length(p);
  float span = mod(K(${b + 1}) - K(${b}) + 360.0, 360.0); if (span == 0.0) span = 360.0;
  float da = mod(degrees(atan(p.x, -p.y)) + 360.0 - K(${b}) + 360.0, 360.0);
  float within = da <= span ? min(da, span - da) : -min(da - span, 360.0 - da);
  float arc = span >= 360.0 ? 1e9 : radians(within) * r;
  return h * smooth01(min(arc, min(r - K(${b + 2}), K(${b + 3}) - r)) / max(K(${b + 4}), 1e-3));
}`);
      return { store: `V${i}(p, s)`, tail: kid.tail };
    }
    if (n.kind === 'ridge') {
      const b = K0 + constants.length;
      constants.push((n.k.length - 3) / 2, ...n.k);
      defs.push(`float V${i}(vec2 p) {
  float best = 1e30;
  for (int j = 0, c = int(K(${b})) - 1; j < c; j++) {
    vec2 a = vec2(K(${b + 4} + 2 * j), K(${b + 5} + 2 * j));
    vec2 ab = vec2(K(${b + 6} + 2 * j), K(${b + 7} + 2 * j)) - a; vec2 ap = p - a;
    best = min(best, length(ap - ab * clamp(dot(ap, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0)));
  }
  float R = K(${b + 1}); float F = K(${b + 3});
  return (1.0 - smooth01((best - R * (1.0 - F)) / max(R * F, 1e-6))) * K(${b + 2});
}`);
      return { store: `V${i}(p)`, tail: '0.0' };
    }
    if (n.kind === 'inland') {
      const b = K0 + constants.length;
      constants.push(...n.k);
      defs.push(`float I${i}(vec2 p) {
  int n = (${n.k.length - INLAND_HEAD}) / 2; bool closed = K(${b + 1}) > 0.5;
  float best = 1e30; float side = 1.0;
  for (int j = 0; j < n; j++) {
    int j1 = j + 1; if (j1 == n) { if (!closed) break; j1 = 0; }
    vec2 a = vec2(K(${b + INLAND_HEAD} + 2 * j), K(${b + INLAND_HEAD + 1} + 2 * j));
    vec2 ab = vec2(K(${b + INLAND_HEAD} + 2 * j1), K(${b + INLAND_HEAD + 1} + 2 * j1)) - a; vec2 ap = p - a;
    float t = clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0);
    float d = length(ap - t * ab);
    if (d < best) { best = d; side = ab.x * ap.y - ab.y * ap.x < 0.0 ? 1.0 : -1.0; }
  }
  return -side * best - K(${b});
}`);
      return { store: `I${i}(p)`, tail: '0.0' };
    }
    if (n.kind === 'within') {
      const b = K0 + constants.length;
      constants.push(...n.k);
      const at = (j: string, c: number) => `K(${b + WITHIN_HEAD + c} + ${WITHIN_STRIDE} * (${j}))`;
      defs.push(`float W${i}(vec2 p) {
  float best = length(p - vec2(${at('0', 0)}, ${at('0', 1)})), across = ${at('0', 2)};
  for (int j = 0; j + 1 < ${(n.k.length - WITHIN_HEAD) / WITHIN_STRIDE}; j++) {
    vec2 a = vec2(${at('j', 0)}, ${at('j', 1)}), ab = vec2(${at('j + 1', 0)}, ${at('j + 1', 1)}) - a, ap = p - a;
    float f = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-9), 0.0, 1.0), d = length(ap - f * ab);
    if (d < best) { best = d; across = mix(${at('j', 2)}, ${at('j + 1', 2)}, f); }
  }
  return K(${b}) - abs(best - across);
}`);
      return { store: `W${i}(p)`, tail: '0.0' };
    }
    if (n.kind === 'peak') {
      const b = K0 + constants.length;
      constants.push(n.k.length / 4, ...n.k);
      defs.push(`float V${i}(vec2 p) {
  float best = 0.0;
  for (int j = 0, n = int(K(${b})); j < n; j++) {
    int o = ${b + 1} + 4 * j;
    best = max(best, K(o + 2) * max(0.0, 1.0 - length(p - vec2(K(o), K(o + 1))) / K(o + 3)));
  }
  return best;
}`);
      return { store: `V${i}(p)`, tail: '0.0' };
    }
    if (n.kind === 'shore') {
      const kid = go(n.kids[0] as Node, `${path}/shore`, true);
      const b = K0 + constants.length;
      constants.push((n.k.length - SHORE_HEAD) / 2, ...n.k);
      defs.push(`float S${i}(vec2 p, float s) {
  float h = ${kid.store};
  float level = K(${b + 1}); float bank = K(${b + 2}); float beach = K(${b + 3}); float lip = K(${b + 4});
    float depth = K(${b + 5});
  int n = int(K(${b})); bool closed = K(${b + 6}) > 0.5;
  float best = 1e30; float side = 1.0;
  for (int j = 0; j < n; j++) {
    int j1 = j + 1; if (j1 == n) { if (!closed) break; j1 = 0; }
    vec2 a = vec2(K(${b + 7} + 2 * j), K(${b + 8} + 2 * j));
    vec2 ab = vec2(K(${b + 7} + 2 * j1), K(${b + 8} + 2 * j1)) - a; vec2 ap = p - a;
    float t = clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0);
    float d = length(ap - t * ab);
    if (d < best) { best = d; side = ab.x * ap.y - ab.y * ap.x < 0.0 ? 1.0 : -1.0; }
  }
  if (side > 0.0) return level - (min(lip, best * ${LIP_SLOPE.toFixed(7)}) + min(depth, best * beach));
  return min(h, level + (h - level) * smooth01(best / bank));
}`);
      return { store: `S${i}(p, s)`, tail: kid.tail };
    }
    if (n.kind === 'trench') {
      const from = defs.length;
      const kid = go(n.kids[0] as Node, `${path}/trench`, true);
      const b = K0 + constants.length;
      const count = n.k[1] as number;
      constants.push(...n.k);
      const lowest = n.k[0] === 1;
      const at = (j: string, c: number) => `K(${b + TRENCH_HEAD + c} + ${TRENCH_STRIDE} * ${j})`;
      defs.push(`float Q${i}(vec2 p, float s) { return ${kid.store}; }`);
      if (lowest) {
        // the ground's running minimum down the course: a value along the course, read from a texture of its own (or,
        // for the probe, found exactly)
        defs.push(`float LVX${i}(int idx) {
  float m = 1e30;
  for (int q = 0; q <= idx; q++) m = min(m, Q${i}(vec2(${at('q', 0)}, ${at('q', 1)}), 0.001));
  return m;
}`);
        if (inline) defs.push(`float LV${i}(int j) { return LVX${i}(j); }`);
        else {
          passes.push({ id: i, node: n, glsl: defs.slice(from).join('\n'), course: count });
          defs.push(
            `uniform highp sampler2D uLevel${i};\nfloat LV${i}(int j) { return texelFetch(uLevel${i}, ivec2(j, 0), ` +
              '0).r; }',
          );
        }
      } else defs.push(`float LV${i}(int j) { return ${at('j', 5)}; }`);
      defs.push(`float T${i}(vec2 p, float s, out float lv, out float hw, out float dp, out float valley, out float e) {
  float h = Q${i}(p, s);
  int n = int(K(${b + 1}));
  float best = 1e30; int seg = 0; float tt = 0.0;
  for (int j = 0; j + 1 < n; j++) {
    vec2 a = vec2(${at('j', 0)}, ${at('j', 1)});
    vec2 ab = vec2(${at('(j + 1)', 0)}, ${at('(j + 1)', 1)}) - a;
    float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    float d = length(p - a - ab * t);
    if (d < best) { best = d; seg = j; tt = t; }
  }
  e = best;
  hw = mix(${at('seg', 2)}, ${at('(seg + 1)', 2)}, tt);
  dp = mix(${at('seg', 3)}, ${at('(seg + 1)', 3)}, tt);
  valley = mix(${at('seg', 4)}, ${at('(seg + 1)', 4)}, tt);
  lv = e < valley ? mix(LV${i}(seg), LV${i}(seg + 1), tt) : 0.0;   // a place past the valley reads no level
  return h;
}
float TH${i}(vec2 p, float s) {
  float lv, hw, dp, valley, e; float h = T${i}(p, s, lv, hw, dp, valley, e);
  if (e >= valley) return h;
  if (e < hw) return min(h, lv - dp * (1.0 - (e * e) / max(hw * hw, 1e-6)));
  return min(h, lv + (h - lv) * smooth01((e - hw) / max(valley - hw, 1e-3)));
}
float TW${i}(vec2 p, float s) {
  float lv, hw, dp, valley, e; T${i}(p, s, lv, hw, dp, valley, e);
  // the level, falling by a metre a metre past the bed's edge, so the store is smooth and the water's edge is the
  // ground's
  return e < valley ? lv - max(e - hw, 0.0) : -1e5;
}`);
      // the river's current, in world x, z (m/s): the segment's direction, head to mouth,
      // at the speed continuity gives, v = discharge / A with A = (2/3) width depth (the round bed), the discharge
      // Manning's at the head and gathered as the bed widens; across the bed 1 - (e/hw)^2.
      // Past the last place the current carries on as a plane jet (the plume):
      // v sqrt(b0/b) exp(-(e/b)^2), b = b0 + 0.2 s
      defs.push(`vec2 TF${i}(vec2 p, float s) {
  int n = int(K(${b + 1}));
  float best = 1e30; int seg = 0; float tt = 0.0, raw = 0.0;
  for (int j = 0; j + 1 < n; j++) {
    vec2 a = vec2(${at('j', 0)}, ${at('j', 1)});
    vec2 ab = vec2(${at('(j + 1)', 0)}, ${at('(j + 1)', 1)}) - a;
    float r = dot(p - a, ab) / max(dot(ab, ab), 1e-6);
    float t = clamp(r, 0.0, 1.0);
    float d = length(p - a - ab * t);
    if (d < best) { best = d; seg = j; tt = t; raw = r; }
  }
  vec2 a = vec2(${at('seg', 0)}, ${at('seg', 1)});
  vec2 ab = vec2(${at('(seg + 1)', 0)}, ${at('(seg + 1)', 1)}) - a;
  float L = max(length(ab), 1e-3); vec2 dir = ab / L;
  float hw = mix(${at('seg', 2)}, ${at('(seg + 1)', 2)}, tt), dp = mix(${at('seg', 3)}, ${at('(seg + 1)', 3)}, tt);
  float hw0 = max(${at('0', 2)}, 1e-3), d0 = max(${at('0', 3)}, 0.2);
  vec2 h1 = vec2(${at('1', 0)}, ${at('1', 1)}) - vec2(${at('0', 0)}, ${at('0', 1)});
  float slope = max((LV${i}(0) - LV${i}(1)) / max(length(h1), 1.0), 0.0005);
  float Q = (2.0 / 3.0) * 2.0 * hw0 * d0 * pow(d0, 2.0 / 3.0) * sqrt(slope) / 0.04;
  float v = min(Q * (hw / hw0) / max((2.0 / 3.0) * 2.0 * hw * dp, 1e-3), 4.0);
  if (seg + 2 == n && raw > 1.0) {
    vec2 rr = p - a - ab; float lat = abs(dir.x * rr.y - dir.y * rr.x);
    float b0 = max(hw, 1e-3), b = b0 + 0.2 * (raw - 1.0) * L;
    return dir * v * sqrt(b0 / b) * exp(-lat * lat / (b * b));
  }
  float valley = mix(${at('seg', 4)}, ${at('(seg + 1)', 4)}, tt);
  return best < hw && best < valley ? dir * v * (1.0 - best * best / (hw * hw)) : vec2(0.0);
}`);
      waters.push(`TW${i}(p, s)`);
      flows.push(`TF${i}(p, s)`);
      return { store: `TH${i}(p, s)`, tail: kid.tail };
    }
    const b = K0 + constants.length;
    const arity = n.k.length / (nat.args.filter((a) => a.role === 'uniform').length || 1);
    constants.push(arity, ...n.k); // the term count first: the loop reads it, so a new term is data
    if (n.kind === 'bump') {
      defs.push(`float C${i}(vec2 p) {
  float sw = 0.0; float sd = 0.0; float near = 0.0;
  for (int j = 0, n = int(K(${b})); j < n; j++) {
    int o = ${b + 1} + 4 * j;
    float R = K(o + 3); float r = length(p - vec2(K(o), K(o + 1)));
    if (r >= R) continue;
    float w = pow(1.0 / max(r, 1e-3) - 1.0 / R, 2.0);
    sw += w; sd += w * K(o + 2); near = max(near, 1.0 - r / R);
  }
  return sw <= 0.0 ? 0.0 : sd / sw * smooth01(near / 0.5);
}`);
      return { store: `C${i}(p)`, tail: '0.0' };
    }
    const term = TERMS[n.kind];
    if (term) {
      const w = nat.args.length;
      defs.push(`float C${i}(vec2 p) {
  float sum = 0.0;
  for (int j = 0, n = int(K(${b})); j < n; j++) {
    int o = ${b + 1} + ${w} * j;
    sum += ${term};
  }
  return sum;
}`);
      return { store: `C${i}(p)`, tail: '0.0' };
    }
    if (n.kind !== 'noise') throw new FieldError(`${path}: ${nat.name} has no GLSL`);
    // noise: banded. mode 0 the store part, 1 the tail, 2 whole (the store's texel, what it drops counted as
    // roughness), 3 that roughness alone, 4 the tail at three places (F_tail3)
    defs.push(`
void N${i}(vec2 p, float s, float f, int mode, inout float rough, inout vec3 sum) {
  for (int j = 0, nt = int(K(${b})); j < nt; j++) {
  int o = ${b + 1} + 4 * j;
  float scale = K(o); float amp = K(o + 1); int oct = int(K(o + 2)); uint seed = uint(K(o + 3));
  int lo = 0; int hi = oct - 1; bool tail = mode == 1 || mode == 4;
  if (mode == 0) { hi = min(oct - 1, int(floor(max(log2(scale / (2.0 * s)), -1.0)))); }
  else if (tail) {
    lo = max(0, int(floor(log2(scale / (3.0 * s)))) + 1);
    hi = min(oct - 1, int(ceil(log2(scale / f))));
    // what is dropped past the finest band kept: the geometric sum of the bands left out,
    // so the roughness is continuous as hi steps
    if (hi + 1 < oct) rough += 2.0 * amp * exp2(-float(hi + 1)) * (1.0 - exp2(-float(oct - hi - 1)));
  }
  for (int k = lo; k <= hi; k++) {
    float lambda = scale * exp2(-float(k)); float a = amp * exp2(-float(k));
    float ws = clamp(lambda / s - 2.0, 0.0, 1.0);
    float wt = tail ? (1.0 - ws) * clamp(lambda / f - 1.0, 0.0, 1.0) : ws;
    if (tail) rough += a * (1.0 - ws) * (1.0 - clamp(lambda / f - 1.0, 0.0, 1.0));
    if (mode == 2 || mode == 3) rough += a * (1.0 - ws);
    if (mode == 3 || wt <= 0.0) continue;
    uint salt = seed * 64u + uint(k);
    sum += a * wt * (mode == 4 ? band3(p / lambda, f / lambda, salt) : vec3(band(p / lambda, salt)));
  }
  }
}
float N${i}_store(vec2 p, float s) { vec3 sum = vec3(0.0); float r = 0.0; N${i}(p, s, 1.0, 0, r, sum); return sum.x; }
float N${i}_whole(vec2 p, float s) { vec3 sum = vec3(0.0); float r = 0.0; N${i}(p, s, 1.0, 2, r, sum); return sum.x; }
float N${i}_rough(float s, inout float rough) {
  vec3 sum = vec3(0.0); vec2 p = vec2(0.0); N${i}(p, s, 1.0, 3, rough, sum); return 0.0; }
float N${i}_tail(vec2 p, float s, float f, inout float rough) {
  vec3 sum = vec3(0.0); N${i}(p, s, f, 1, rough, sum); return sum.x; }
vec3 N${i}_tail3(vec2 p, float s, float f, inout float rough) {
  vec3 sum = vec3(0.0); N${i}(p, s, f, 4, rough, sum); return sum; }`);
    if (whole) return { store: `N${i}_whole(p, s)`, tail: `N${i}_rough(s, rough)` };
    return { store: `N${i}_store(p, s)`, tail: `N${i}_tail(p, s, f, rough)` };
  };
  const top = go(root, natives[root.kind].name, false);
  const glsl = `${defs.join('\n')}
float ${name}_store(vec2 p, float s) { return ${top.store}; }
float ${name}_tail(vec2 p, float s, float f, inout float rough) { return ${top.tail}; }
// the tail at p, at f to the east of it and at f to the south: its slope there, for the price of little more than one
vec3 ${name}_tail3(vec2 p, float s, float f, inout float rough) {
  return vec3(0.0) + ${top.tail.replaceAll('_tail(', '_tail3(')}; }
float ${name}_water(vec2 p, float s) { return ${waters.length ? waters.reduce((m, w) => `max(${m}, ${w})`) : '-1e5'}; }
vec2 ${name}_flow(vec2 p, float s) { return ${flows.length ? flows.reduce((m, w) => `${m} + ${w}`) : 'vec2(0.0)'}; }
`;
  // The program's key is its own text. The shape hash does not see how many terms a sum has, but a longer sum moves the
  // constants after it, and their places are written in the text: a kept program would read the wrong numbers.
  const shape = cyrb53([glsl, ...passes.map((p) => p.glsl)].join('\n'));
  return { shape, value: valueHash(root), constants: Float32Array.from(constants), glsl, passes };
}
