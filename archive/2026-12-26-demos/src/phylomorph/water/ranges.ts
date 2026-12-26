// Ranges: any number of a water item may be a range [low, high] (Terrain's `Range`: each copy differs), and a range is drawn into a few components by the item's seed.
// This is the one function that does it; the engine reads the components it makes and no kind has randomness code of its own.
//  - a **spectral** number (a wave's period, the swell's direction, the tide's period and range) is drawn into N components, each with a value inside the range and a phase:
//    the item is the sum of N waves, so near periods beat into groups and sets, and a spread of directions makes short-crested swell;
//  - a **level** number (a height, an amplitude, a scale, a flow) is a signal: it wanders between its thumbs, smoothly, as the sum of N slow components.
// Components are never re-drawn over time (incommensurate periods never repeat, and a re-draw would jump). A range collapsed to one value, or a single value, is one component of
// phase 0 and weight 1: exactly the single-value behaviour.
import { tideAt } from '../terrain/coast.ts';
import type { Range } from '../terrain/language.ts';

export type { Range };
export type Ranged = number | Range;
/** components drawn from a range, about 4 to 8 */
export const COMPONENTS = 6;
/** a level wanders on these periods (s) */
export const WANDER: Range = [9, 34];

export const isRanged = (x: unknown): x is Range =>
  Array.isArray(x) && x.length === 2 && x.every((v) => typeof v === 'number');
/** low and high of a number or a range (in either order) */
export const boundsOf = (r: Ranged): [number, number] => (isRanged(r) ? [Math.min(...r), Math.max(...r)] : [r, r]);
export const midOf = (r: Ranged): number => {
  const [lo, hi] = boundsOf(r);
  return (lo + hi) / 2;
};
/** the default range about a value: plus and minus a fifth */
export const aboutOf = (x: number): Range => [x * 0.8, x * 1.2];
/** a number or range, checked: a range with its thumbs the wrong way round, or not a finite number, is said (`say`) and what was used is named */
export function checkedRange(x: unknown, what: string, dflt: number, say: (m: string) => void): Ranged {
  if (typeof x === 'number' && Number.isFinite(x)) return x;
  if (isRanged(x) && x.every(Number.isFinite)) {
    if ((x[0] as number) > (x[1] as number)) {
      say(`${what} is the range ${x[0]} to ${x[1]}, with its low above its high: used ${x[1]} to ${x[0]}`);
      return [x[1] as number, x[0] as number];
    }
    return x;
  }
  say(`${what} is ${JSON.stringify(x)}, not a number or a range: used ${dflt}`);
  return dflt;
}

/** a stream of numbers from a seed and a key (mulberry32 on a hash of both): the same seed and key always give the same numbers */
function stream(seed: number, key: string): () => number {
  let h = 2166136261 ^ Math.imul(seed | 0, 0x9e3779b1);
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** a range drawn into `n` values, one in each n-th of it, in an order of the seed's (so the spread is even and two numbers of an item are not paired by their order); a single value is itself, once */
export function componentsOf(r: Ranged, seed: number, key: string, n = COMPONENTS): number[] {
  const [lo, hi] = boundsOf(r);
  if (lo === hi) return [lo];
  const rnd = stream(seed, key);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j] as number, order[i] as number];
  }
  return order.map((o) => lo + ((hi - lo) * (o + rnd())) / n);
}
/** what an item's spectral numbers draw into: `n` components, each with its own value of every number, a phase (radians), and a weight (1 over the root of n, so the sum keeps its strength) */
export type Parts = { n: number; phase: number[]; weight: number; of: Record<string, number[]> };
export function partsOf(spec: Record<string, Ranged>, seed: number, n = COMPONENTS): Parts {
  const of: Record<string, number[]> = {};
  const ranged = Object.values(spec).some((r) => {
    const [lo, hi] = boundsOf(r);
    return lo !== hi;
  });
  const k = ranged ? n : 1;
  for (const [key, r] of Object.entries(spec)) {
    const v = componentsOf(r, seed, key, k);
    of[key] = v.length === k ? v : Array.from({ length: k }, () => v[0] as number);
  }
  const rnd = stream(seed, 'phase');
  return {
    n: k,
    phase: Array.from({ length: k }, () => (ranged ? rnd() * 2 * Math.PI : 0)),
    weight: 1 / Math.sqrt(k),
    of,
  };
}

/** a level that wanders between its thumbs: `lo + (hi - lo) * s(t)`, s from the sum of slow components, in 0 to 1 */
export type Signal = { lo: number; hi: number; period: number[]; phase: number[] };
export const signalOf = (r: Ranged, seed: number, key: string): Signal | undefined => {
  const [lo, hi] = boundsOf(r);
  if (lo === hi) return undefined;
  const period = componentsOf(WANDER, seed, `${key}.period`);
  const rnd = stream(seed, `${key}.phase`);
  return { lo, hi, period, phase: period.map(() => rnd() * 2 * Math.PI) };
};
export function signalAt(s: Signal | undefined, fallback: number, t: number): number {
  if (!s) return fallback;
  let x = 0;
  for (let i = 0; i < s.period.length; i++)
    x += Math.sin((2 * Math.PI * t) / (s.period[i] as number) + (s.phase[i] as number));
  return s.lo + (s.hi - s.lo) * (0.5 + 0.5 * Math.tanh((0.8 * x) / Math.sqrt(s.period.length / 2)));
}
/** a level as the engine holds it: the value at the middle of its range, and the signal when it is a range */
export const levelOf = (r: Ranged, seed: number, key: string): { value: number; signal?: Signal } => {
  const signal = signalOf(r, seed, key);
  return { value: midOf(r), ...(signal ? { signal } : {}) };
};

/** the tide's level (m) above the mean at a time: the sum of its components (each half its range, in its period); one component of phase 0 is `tideAt` exactly */
export type TideParts = { range: number[]; period: number[]; phase: number[]; weight: number };
export const tideLevel = (p: TideParts, t: number): number => {
  let s = 0;
  for (let i = 0; i < p.range.length; i++) {
    const T = p.period[i] as number;
    s += tideAt(p.range[i] as number, T, t + ((p.phase[i] as number) * T) / (2 * Math.PI));
  }
  return s * p.weight;
};
/** a tide of `range` (m) and `period` (s), either a range, as its components: two (a main and a second tide), each with half the weight, so the sum never exceeds the range */
export function tideOf(range: Ranged, period: Ranged, seed: number): TideParts {
  const p = partsOf({ range, period }, seed, 2);
  return {
    range: p.of['range'] as number[],
    period: p.of['period'] as number[],
    phase: p.phase,
    weight: p.n === 1 ? 1 : 1 / p.n,
  };
}
