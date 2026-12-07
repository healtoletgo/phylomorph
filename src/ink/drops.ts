// Every ink thing is drops (ink and light, Every ink thing is drops). A drop is a place in its thing's frame, a mass, a
// weight, a warmth and a grey; it has no colour and no depth of its own (both are its thing's). A stroke is drops along a
// path; a given outline is drops whose places are data.
import { coverage, fieldAt } from './field.ts';

export type Point = readonly [number, number];

/** a place in the world, for a drop or a stroke drawn through a camera (design section 12) */
import type { Bend } from './bend.ts';
export type Point3 = readonly [number, number, number];
const zOf = (p: Point | Point3): number | undefined => (p as readonly number[])[2];
export interface Drop {
  x: number;
  y: number;
  /** given, the drop is in the world (x, y, z) and its mass is in the world's units: a scene drawing through a camera projects its place and shrinks its size with distance. Without a camera it is drawn at x, y as if flat. */
  z?: number;
  /** its area: a drop of mass q is √q across, as a radius */
  mass: number;
  /** how solid: faint while expected (toward 0), full when known (1) */
  weight: number;
  /** from the material's ink (0) to its brightest drop (1), and the light it gives */
  warmth: number;
  /** how far it has gone to the muted colour */
  grey: number;
  /** its own matter's colour, where it differs from its thing's (a drop keeps it wherever it goes; joined, by mass) */
  colour?: readonly [number, number, number];
  /** it shows its thing's back face (a stroke turned over) */
  back?: boolean;
  /** the way the surface it lies on faces, in the world (a leaf's): the scene narrows it as the camera sees it edge-on and shows its back when it faces away. Only for drops in the world. */
  normal?: Point3;
  /** how the stroke it came from rounds across it, when not the default (see StrokeOptions.crossSection) */
  section?: CrossSection;
  /** where it sits in its thing's wind (bend.ts): the wind bends it on the GPU, so a breath never lays it out again. Only for drops in the world. */
  bend?: Bend;
}
/** How a stroke's surface rounds across it: 'round', a long mound (the default: a brush stroke); 'folded', a leaf's upper
 * surface: a slight valley along the midrib, each half arching gently up and out, the margin turning down at the edge; 'grooved', a groove: the round mound turned in; 'raised': a round ridge lying on the surface of the stroke that shares
 * its thing (a vein on a leaf's blade): it tilts the surface across it and adds no surface of its own. */
export type CrossSection = 'round' | 'folded' | 'grooved' | 'raised';
export interface DropOptions {
  weight?: number;
  warmth?: number;
  grey?: number;
}
/** A stroke's options: how its path turns (radians, 0 facing, a half turn showing its back) as s goes 0..1 along it. */
export interface StrokeOptions extends DropOptions {
  orientation?: (s: number) => number;
  /** a stroke in the world lies on a surface facing this way: its drops carry it, and the scene (the renderer, on the GPU) narrows and turns it by the camera, so a turn of the camera never lays it again. Instead of `orientation`. */
  normal?: Point3;
  crossSection?: CrossSection;
}
/** The size a stroke given in the world is laid at: pixels to the world's unit (its grain, not its size on the page). */
export const GRAIN = 100;
const PER_UNIT = GRAIN;
/** A stroke is never narrower than this fraction of its width, so it is never edge-on (the plant study's 0.12). */
export const EDGE_ON = 0.12;
/** How much a stroke turned by this much narrows: its |cos|, never below EDGE_ON. */
export const narrowing = (turn: number): number => Math.max(EDGE_ON, Math.abs(Math.cos(turn)));

export const drop = (x: number, y: number, mass: number, o: DropOptions = {}): Drop => ({
  x,
  y,
  mass: Math.max(0, mass),
  weight: o.weight ?? 1,
  warmth: o.warmth ?? 0,
  grey: o.grey ?? 0,
});

export const radiusOf = (d: Drop): number => Math.sqrt(d.mass);
export const totalMass = (ds: readonly Drop[]): number => ds.reduce((a, d) => a + d.mass, 0);

/** The length of a path. */
export function lengthOf(path: readonly (Point | Point3)[]): number {
  let l = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (a && b) l += Math.hypot(b[0] - a[0], b[1] - a[1], (zOf(b) ?? 0) - (zOf(a) ?? 0));
  }
  return l;
}

/** The place s (0..1 of the length) along a path, and the direction it runs there. */
export function pointAlong(path: readonly Point[], s: number): { p: Point; dir: Point } {
  const total = lengthOf(path);
  let want = Math.min(1, Math.max(0, s)) * total;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (!a || !b) continue;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (want <= l || i === path.length - 1) {
      const u = l > 0 ? Math.min(1, want / l) : 0;
      return {
        p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u],
        dir: l > 0 ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : [1, 0],
      };
    }
    want -= l;
  }
  const only = path[0] ?? [0, 0];
  return { p: only, dir: [1, 0] };
}

/** n places spaced evenly along paths (a closed path repeats its first place), the first half a step in. */
export function spaced(paths: readonly (readonly Point[])[], n: number): Point[] {
  const segs: [Point, Point, number][] = [];
  let total = 0;
  for (const pl of paths)
    for (let i = 1; i < pl.length; i++) {
      const a = pl[i - 1];
      const b = pl[i];
      if (!a || !b) continue;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      segs.push([a, b, l]);
      total += l;
    }
  const out: Point[] = [];
  if (n <= 0 || total <= 0) return out;
  const step = total / n;
  let at = step / 2;
  let acc = 0;
  for (const [a, b, l] of segs) {
    while (at <= acc + l && out.length < n) {
      const u = (at - acc) / l;
      out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
      at += step;
    }
    acc += l;
  }
  const last = out[out.length - 1] ?? segs[0]?.[0] ?? [0, 0];
  while (out.length < n) out.push(last);
  return out;
}

/** A profile: how far a stroke's ink reaches from its path, as s goes 0..1 along it, in the path's units (its half-width). */
export type Profile = (s: number) => number;
/** A stroke's two sides: how far its ink reaches to the left of its path, as the path runs, and to the right. */
export interface Sides {
  left: Profile;
  right: Profile;
}

/**
 * stroke(path, profile): ink along a path, reaching as far from it as the profile says at each place (or, given two sides,
 * as far to each side; a side below zero is zero). A leaf and a petal are profiles. It is drops, close enough to run
 * together, so it can divide; the renderer draws such a close run as its strip (field.ts), the same field, and the width it
 * draws is the profile's.
 */
export function stroke(path: readonly (Point | Point3)[], profile: Profile | Sides, o: StrokeOptions = {}): Drop[] {
  // a path in the world (points of three) is laid at a fixed size on the page, then given back in the world's units: its
  // drops are spaced by the picture's grain, and the scene sets their size by the camera
  if (path.some((p) => zOf(p) !== undefined)) {
    const U = PER_UNIT;
    const big = path.map((p): Point3 => [p[0] * U, p[1] * U, (zOf(p) ?? 0) * U]);
    const wide =
      (f: Profile): Profile =>
      (u) =>
        f(u) * U;
    const one = typeof profile === 'function' ? wide(profile) : wide((u) => (profile.left(u) + profile.right(u)) / 2);
    return lay(
      big,
      (u) => radiusFor(one(u) * (o.orientation ? narrowing(o.orientation(u)) : 1)),
      () => 0,
      o,
      o.orientation ? (u) => Math.cos((o.orientation as (s: number) => number)(u)) < 0 : undefined,
    ).map((d) => ({
      ...d,
      x: d.x / U,
      y: d.y / U,
      z: (d.z ?? 0) / U,
      mass: d.mass / (U * U),
      ...(o.normal ? { normal: o.normal } : {}),
    }));
  }
  const turn = o.orientation;
  const narrow = (u: number): number => (turn ? narrowing(turn(u)) : 1);
  const back = turn ? (u: number): boolean => Math.cos(turn(u)) < 0 : undefined;
  if (typeof profile === 'function')
    return lay(
      path,
      (u) => radiusFor(profile(u) * narrow(u)),
      () => 0,
      o,
      back,
    );
  const left = (u: number): number => Math.max(0, profile.left(u)) * narrow(u);
  const right = (u: number): number => Math.max(0, profile.right(u)) * narrow(u);
  return lay(
    path,
    (u) => radiusFor((left(u) + right(u)) / 2),
    (u) => (left(u) - right(u)) / 2,
    o,
    back,
  );
}

/** A profile given as its drops' radii, as strokes took it before profiles were drawn widths. For pages not yet moved over. */
export const fromRadius =
  (radius: Profile): Profile =>
  (s) =>
    halfWidthOf(radius(s));

/** The least spacing of a stroke's drops (px): below a texel, closer drops add only cost. */
const FINE = 0.9;
/**
 * A stroke's drops lie this many radii apart, and where they lie farther apart (finer than a pixel) each is heavier by as
 * much: so a stroke's mass per length is its radius / STROKE_SPACING at every size, and its radius is STROKE_SPACING times
 * its mass per length (what a hard edge reads back, gl.ts).
 */
export const STROKE_SPACING = 0.35;
/**
 * Drops along a path, each of the radius given there, its centre moved by shift (toward the path's left) from the path.
 * The shift follows each straight piece of the path, so at a sharp corner of a two-sided stroke its edge steps.
 */
function lay(
  path: readonly (Point | Point3)[],
  radius: Profile,
  shift: Profile,
  o: StrokeOptions,
  back?: (s: number) => boolean,
): Drop[] {
  const total = lengthOf(path);
  const out: Drop[] = [];
  if (total <= 0) return out;
  // one walk along the path: the segment a place falls in only moves forward (what pointAlong finds for each place)
  let seg = 1;
  let before = 0; // the length of the path before segment seg
  let at = 0;
  for (let guard = 0; guard < 4096 && at <= total; guard++) {
    const s = at / total;
    const r = Math.max(0.05, radius(s));
    const want = Math.min(1, Math.max(0, s)) * total;
    const first = path[0] ?? [0, 0];
    let p: Point = [first[0], first[1]];
    let pz = zOf(first);
    let left: Point = [0, 0];
    for (; seg < path.length; seg++) {
      const a = path[seg - 1] as Point | Point3;
      const b = path[seg] as Point | Point3;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1], (zOf(b) ?? 0) - (zOf(a) ?? 0));
      if (want - before <= l || seg === path.length - 1) {
        const u = l > 0 ? Math.min(1, (want - before) / l) : 0;
        p = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
        if (pz !== undefined) pz = (zOf(a) ?? 0) + ((zOf(b) ?? 0) - (zOf(a) ?? 0)) * u;
        if (l > 0 && pz === undefined) left = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
        break;
      }
      before += l;
    }
    const k = shift(s);
    // drops 0.35 radii apart; where the stroke is finer than a pixel (radius under 1), up to FINE px apart, each heavier by
    // as much: the mass per length (what the field of a line is) is the same, with far fewer drops, and they still join
    // (field.ts, NEAR). The wider spacing comes in gradually as the radius falls from 1, so the drawn width rises with the
    // radius everywhere and has no step where it begins (a tapering blade passes through it).
    const fine = Math.min(FINE, total / 2) * Math.min(1, Math.max(0, (1 - r) / 0.9));
    const step = Math.max(STROKE_SPACING * r, fine, total / 4000);
    const d = drop(p[0] + left[0] * k, p[1] + left[1] * k, r * r * (step / (STROKE_SPACING * r)), o);
    if (pz !== undefined) d.z = pz;
    if (back?.(s)) d.back = true;
    if (o.crossSection && o.crossSection !== 'round') d.section = o.crossSection;
    out.push(d);
    at += step;
  }
  return out;
}

// ---------------------------------------------------------------- the width a stroke draws
// How far the ink of a straight run of drops of radius r reaches from its path, measured once on the field itself (where
// its coverage is half), at these radii; between them it is linear, past the last it grows as the last did. It rises with
// r everywhere, so it has one inverse: the radius that draws a given half-width.
export const KNOTS = [0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1, 1.5, 2, 4, 8];
let reach: number[] | null = null;
export function reaches(): number[] {
  if (reach) return reach;
  reach = KNOTS.map((r) => {
    const L = Math.max(200, r * 40);
    const ds = lay(
      [
        [0, 0],
        [L, 0],
      ],
      () => r,
      () => 0,
      {},
    );
    let lo = 0;
    let hi = r * 12;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      if (coverage(fieldAt(ds, L / 2, m)) >= 0.5) lo = m;
      else hi = m;
    }
    return lo;
  });
  return reach;
}
const between = (xs: readonly number[], ys: readonly number[], x: number): number => {
  const n = xs.length - 1;
  const first = xs[0] as number;
  if (x <= first) return (x / first) * (ys[0] as number);
  for (let i = 1; i <= n; i++) {
    const x1 = xs[i] as number;
    if (x <= x1 || i === n) {
      const x0 = xs[i - 1] as number;
      const y0 = ys[i - 1] as number;
      const y1 = ys[i] as number;
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return 0;
};
/** The half-width a run of drops of radius r draws. */
export const halfWidthOf = (r: number): number => between(KNOTS, reaches(), r);
/** The radius of drops that draws a half-width. */
export const radiusFor = (halfWidth: number): number => between(reaches(), KNOTS, halfWidth);

/** A given outline: drops at places the data gives (a hill's ridge, a body's skin), each of the given mass. */
export const given = (places: readonly Point[], mass: number | ((i: number) => number), o: DropOptions = {}): Drop[] =>
  places.map((p, i) => drop(p[0], p[1], typeof mass === 'function' ? mass(i) : mass, o));
