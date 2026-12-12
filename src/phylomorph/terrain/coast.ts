// coast.ts: the one implementation of a sea's shape (language.ts, the `sea` step). A sea is bounded by a coast: a smooth curve (course.ts's, sampled once into a polyline) whose two ends
// are on the world's edge. The sea lies to the RIGHT of the coast's direction (clockwise from its heading, in the plane where an angle runs from x toward z); the beach falls from the coast
// at the beach slope down to the sea's depth, below the land there, and the floor is level after that. sea.glsl measures the same distance and applies the same profile; a page picks, draws
// and tests with these. The tide and the swell are the sea's own values: they are read by the water lab (nothing in Terrain's picture moves with them).
import { sampleCourse, type Vertex, xzOf } from './course.ts';
import type { Point, Range } from './language.ts';

/** the sea's own values when it leaves one out */
export const SEA_DEFAULTS = {
  depth: 3,
  slope: 10,
  tideRange: 0,
  tidePeriod: 30,
  swellHeight: 0,
  swellPeriod: 6,
  swellDirection: 0,
} as const;
/** the fewest places a coast holds, and the most */
export const COAST_PLACES: readonly [number, number] = [2, 8];
/** the samples along each of the world's four edges, for the mask of where the swell may enter (the engine reads it) */
export const RIM_SAMPLES = 128;

/** a sea step's values, as the land holds them */
export type SeaValues = {
  points: readonly Point[];
  depth?: number;
  slope?: number;
  /** the tide's and the swell's numbers may each be a range (water/ranges.ts): the sea is then the sum of components drawn from it */
  tideRange?: number | Range;
  tidePeriod?: number | Range;
  swellHeight?: number | Range;
  swellPeriod?: number | Range;
  swellDirection?: number | Range;
};
export type Coast = { verts: Vertex[]; depth: number; tan: number };

/** a number of the step, or its default; a value that is not a number is said (`say`) and the default used */
const numberOf = (x: unknown, dflt: number, what: string, say: (m: string) => void): number => {
  if (x === undefined) return dflt;
  if (typeof x === 'number' && Number.isFinite(x)) return x;
  say(`${what} is ${JSON.stringify(x)}, not a number: used ${dflt}`);
  return dflt;
};
const throwing = (m: string): never => {
  throw new Error(m);
};

/** the coast of a sea: its polyline, its depth (m), and the tangent of the beach slope; undefined when it holds fewer than two places (a coast that is still being drawn) */
export function coastOf(sea: SeaValues, say: (m: string) => void = throwing): Coast | undefined {
  if (sea.points.length < COAST_PLACES[0]) return undefined;
  const places = sea.points.slice(0, COAST_PLACES[1]).map(xzOf);
  const { verts } = sampleCourse(places, { amplitude: 0, scale: 30, seed: 0 }, [0, 0], [0, 0]);
  const depth = Math.max(0.05, numberOf(sea.depth, SEA_DEFAULTS.depth, 'sea depth', say));
  const slopeIn = numberOf(sea.slope, SEA_DEFAULTS.slope, 'sea slope', say);
  const slope = Math.min(60, Math.max(1, slopeIn));
  if (slope !== slopeIn) say(`sea slope is ${slopeIn} degrees, between 1 and 60: used ${slope}`);
  return { verts, depth, tan: Math.tan((slope * Math.PI) / 180) };
}

/** how far (m) a place is from the coast, positive in the sea (to the right of the coast's direction), negative on the land side: the nearest segment's side */
export function seaward(verts: readonly Vertex[], x: number, z: number): number {
  let best = 1e9;
  let side = 1;
  for (let i = 1; i < verts.length; i++) {
    const a = verts[i - 1] as Vertex;
    const b = verts[i] as Vertex;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const rx = x - a.x;
    const rz = z - a.z;
    const t = Math.min(1, Math.max(0, (rx * dx + rz * dz) / Math.max(dx * dx + dz * dz, 1e-6)));
    const d = Math.hypot(rx - dx * t, rz - dz * t);
    if (d < best) {
      best = d;
      side = rx * dz - rz * dx > 0 ? 1 : -1; // the right of (dx, dz) is (dz, -dx): that side is the sea
    }
  }
  return best * side;
}
/** the smooth minimum of two numbers (a polynomial, radius k) */
const smin = (a: number, b: number, k: number) => Math.min(a, b) - Math.max(k - Math.abs(a - b), 0) ** 2 / (4 * k);
/** how far the sea cuts the land at (x, z), m, 0 or more: nothing on the land side, then the beach's slope, then the level floor (sea.glsl, in TypeScript) */
export function seaCut(c: Coast, x: number, z: number): number {
  const sd = seaward(c.verts, x, z);
  return sd <= 0 ? 0 : smin(sd * c.tan, c.depth, 0.25 * c.depth);
}
/** the height the sea gives the land at (x, z), m, 0 or below */
export const seaHeight = (c: Coast, x: number, z: number): number => -seaCut(c, x, z);
export const inSea = (c: Coast, x: number, z: number): boolean => seaward(c.verts, x, z) > 0;

/** the tide's level above the sea's mean (m) at a time (s): the sea rises and falls by `tideRange` between its low and high, in `tidePeriod` */
export const tideAt = (range: number, period: number, t: number): number =>
  range > 0 && period > 0 ? 0.5 * range * Math.sin((2 * Math.PI * t) / period) : 0;

/** where the swell may enter: 1 on the stretch of the world's edge that is in the sea, 0 elsewhere; four edges (x = -r, x = r, z = -r, z = r) of RIM_SAMPLES each, along the other axis from -r to r */
export function rimMask(c: Coast | undefined, r: number): Float32Array {
  const m = new Float32Array(4 * RIM_SAMPLES);
  if (!c) return m;
  for (let e = 0; e < 4; e++)
    for (let k = 0; k < RIM_SAMPLES; k++) {
      const u = -r + (2 * r * (k + 0.5)) / RIM_SAMPLES;
      const [x, z] = e === 0 ? [-r, u] : e === 1 ? [r, u] : e === 2 ? [u, -r] : [u, r];
      m[e * RIM_SAMPLES + k] = inSea(c, x, z) ? 1 : 0;
    }
  return m;
}

/**
 * the state of a texel of the wave field (height now, height a step ago, both from the sea's level) after a step in which the tide may have wet it: a cell that was land and is water
 * starts as still water (no height, no motion), so nothing of the dry cell's state (a reflection of its neighbours) enters the field as a spike; the shader's rule, in TypeScript
 */
export function wetState(
  wasWet: boolean,
  nowWet: boolean,
  now: number,
  before: number,
): { now: number; before: number } {
  if (!nowWet) return { now, before };
  if (!wasWet) return { now: 0, before: 0 };
  return { now, before };
}
