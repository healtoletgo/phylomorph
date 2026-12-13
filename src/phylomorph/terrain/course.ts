// course.ts: the one implementation of a course's curve. A course (language.ts, `Course`) is a centripetal Catmull-Rom curve through its places with the existing wander (path.glsl's):
// it is sampled HERE, once, into a polyline whose vertices carry the bed's width and depth, and that polyline is what a trench's and a sea's shaders read (a small texture), what a page
// picks, follows and outlines (`bankAt`, `bedHeight`), and what the tests check. The shader only measures the distance to the segments and applies the profile.
import type { Course, Point, Range } from './language.ts';

/** a course as the water lab's CPU side reads it: a river bed's width (m) across at its first and last place (one number: the same), how far it is cut (m) at each end, the banks' slope (degrees) and the flow the course adds at its first end (m3/s; a range surges in the lab, its middle elsewhere). Terrain's land language has no such course (a path's beds are retired: a bed is a `trench`); this is only what water/ and water2/ keep of them */
export type BedCourse = Course & {
  width?: number | readonly [number, number];
  depth?: number | readonly [number, number];
  slope?: number;
  flow?: number | Range;
};
/** a course is a bed when it says any of the bed's values */
export const isBed = (c: BedCourse): boolean =>
  c.width !== undefined || c.depth !== undefined || c.slope !== undefined || c.flow !== undefined;

/** the most vertices of one course's polyline (the texture is this wide) */
export const BED_VERTS = 256;
/** the most courses a path of beds joins (the texture is this high) */
export const MAX_BEDS = 8;
/** the course's own values when it leaves one out: its bed 6 m wide and 2 m deep, its banks at 40 degrees, no wander */
export const BED_DEFAULTS = { width: 6, depth: 2, slope: 40, amplitude: 0, scale: 30, flow: 0 } as const;
/** an end of a course closer than this to a place of another course is joined to it (m) */
export const SNAP = 0.25;

/** a vertex of a sampled course: its place, the bed's width and depth there, and `v`, the values the places carried (a trench: level, radius), by the same fraction along each span */
export type Vertex = { x: number; z: number; w: number; d: number; v?: number[] };
export type Bed = {
  /** the polyline from the first place to the last (two equal vertices for a one-place course: a round pool) */
  verts: Vertex[];
  /** the bank's fall width in the bed's depths: 1.5 / tan(slope), so the steepest part of the bank (smoothstep's) is at the slope */
  fall: number;
  /** the other beds this one is joined to, as a bit mask over the beds' order */
  joined: number;
  /** m3/s the course adds at its first end */
  flow: number;
  /** the course's length (m) along its polyline */
  length: number;
};

export const xzOf = (p: Point): [number, number] => {
  const a = (p.angle * Math.PI) / 180;
  return [p.distance * Math.cos(a), p.distance * Math.sin(a)];
};
/** a value that is one number or the two ends of a course: [start, end] */
export const endsOf = (v: number | readonly [number, number] | undefined, dflt: number): [number, number] =>
  v === undefined ? [dflt, dflt] : typeof v === 'number' ? [v, v] : [v[0], v[1]];

// the hash and the value noise of pathcourses.glsl (hashM, vnoiseM), as integers do them in a shader
const hashM = (px: number, py: number): number => {
  const ux = Math.floor(px) >>> 0;
  const uy = Math.floor(py) >>> 0;
  let a = (Math.imul(uy, 747796405) + 2891336453) >>> 0;
  a = Math.imul(((a >>> ((a >>> 28) + 4)) ^ a) >>> 0, 277803737) >>> 0;
  a = ((a >>> 22) ^ a) >>> 0;
  const v = (ux + a) >>> 0;
  let b = (Math.imul(v, 747796405) + 2891336453) >>> 0;
  b = Math.imul(((b >>> ((b >>> 28) + 4)) ^ b) >>> 0, 277803737) >>> 0;
  b = ((b >>> 22) ^ b) >>> 0;
  return b / 4294967296;
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const vnoise = (px: number, py: number): number => {
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  let fx = px - ix;
  let fy = py - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  return mix(mix(hashM(ix, iy), hashM(ix + 1, iy), fx), mix(hashM(ix, iy + 1), hashM(ix + 1, iy + 1), fx), fy);
};
type V2 = [number, number];
const mixV = (a: V2, b: V2, t: number): V2 => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const dist2 = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** the curve between p1 and p2 at u (0..1), its neighbours p0 and p3 (Barry and Goldman's form of the centripetal spline) */
export function curveAt(p0: V2, p1: V2, p2: V2, p3: V2, u: number): V2 {
  const t1 = Math.sqrt(Math.max(dist2(p1, p0), 1e-3));
  const t2 = t1 + Math.sqrt(Math.max(dist2(p2, p1), 1e-3));
  const t3 = t2 + Math.sqrt(Math.max(dist2(p3, p2), 1e-3));
  const t = mix(t1, t2, u);
  const a1 = mixV(p0, p1, t / t1);
  const a2 = mixV(p1, p2, (t - t1) / (t2 - t1));
  const a3 = mixV(p2, p3, (t - t2) / (t3 - t2));
  const b1 = mixV(a1, a2, t / t2);
  const b2 = mixV(a2, a3, (t - t1) / (t3 - t1));
  return mixV(b1, b2, (t - t1) / (t2 - t1));
}

/** the polyline of a course's places (metres x, z): the curve with its wander (sideways by `amplitude` m in bends `scale` m long, none at a place), at most BED_VERTS vertices; width and depth by the arc's fraction */
export function sampleCourse(
  places: readonly V2[],
  wander: { amplitude: number; scale: number; seed: number },
  width: [number, number],
  depth: [number, number],
  carried: readonly (readonly number[])[] = [],
): { verts: Vertex[]; length: number } {
  // as many places as the polyline can hold: a span is at least one piece, and a polyline has BED_VERTS vertices
  const pts = places.slice(0, BED_VERTS);
  const valuesAt: number[][] = []; // per output vertex, the carried values there
  const at = (verts: V2[]): Vertex[] => {
    const withValues = (i: number) => (valuesAt[i] ? { v: valuesAt[i] } : {});
    const cum = [0];
    for (let i = 1; i < verts.length; i++) cum.push((cum[i - 1] as number) + dist2(verts[i - 1] as V2, verts[i] as V2));
    const total = cum[cum.length - 1] as number;
    return verts.map((p, i) => {
      const f = total > 0 ? (cum[i] as number) / total : 0;
      return { x: p[0], z: p[1], w: mix(width[0], width[1], f), d: mix(depth[0], depth[1], f), ...withValues(i) };
    });
  };
  if (pts.length < 2) {
    const p = (pts[0] ?? [0, 0]) as V2;
    if (carried[0]) valuesAt.push([...carried[0]], [...carried[0]]);
    return { verts: at([p, p]), length: 0 };
  }
  const n = pts.length;
  let chords = 0;
  for (let i = 1; i < n; i++) chords += dist2(pts[i - 1] as V2, pts[i] as V2);
  const pieces = Math.max(
    n - 1 <= 127 ? 2 : 1,
    Math.min(Math.ceil(chords / 0.5 / (n - 1)), Math.floor((BED_VERTS - 1) / (n - 1))),
  );
  const out: V2[] = [pts[0] as V2];
  if (carried[0]) valuesAt.push([...carried[0]]);
  let along = 0;
  for (let i = 0; i < n - 1; i++) {
    const p1 = pts[i] as V2;
    const p2 = pts[i + 1] as V2;
    const p0: V2 = i > 0 ? (pts[i - 1] as V2) : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
    const p3: V2 = i + 2 < n ? (pts[i + 2] as V2) : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
    const chord = dist2(p2, p1);
    for (let j = 1; j <= pieces; j++) {
      const u = j / pieces;
      const c = curveAt(p0, p1, p2, p3, u);
      const a = curveAt(p0, p1, p2, p3, Math.min(u + 0.02, 1));
      const b = curveAt(p0, p1, p2, p3, Math.max(u - 0.02, 0));
      const tx = a[0] - b[0];
      const tz = a[1] - b[1];
      const nx = -tz + 1e-6;
      const nl = Math.hypot(nx, tx) || 1;
      const s = (along + u * chord) / Math.max(wander.scale, 1);
      const off = wander.amplitude * Math.sin(Math.PI * u) * (2 * vnoise(s, wander.seed * 13) - 1);
      out.push([c[0] + (nx / nl) * off, c[1] + (tx / nl) * off]);
      const from = carried[i];
      const to = carried[i + 1];
      if (from && to) valuesAt.push(from.map((f, k) => mix(f, to[k] as number, u)));
    }
    along += chord;
  }
  let length = 0;
  for (let i = 1; i < out.length; i++) length += dist2(out[i - 1] as V2, out[i] as V2);
  return { verts: at(out), length };
}

/** the beds of a path's courses: each course sampled once, with the beds it is joined to (an end of one at a place of the other, within SNAP). A value that is not a number is said (`say`) and the default used. */
export function bedsOf(
  courses: readonly BedCourse[],
  seedOf: (c: BedCourse, k: number) => number = (c) => c.seed ?? 0,
  say: (what: string) => void = (what) => {
    throw new Error(what);
  },
): Bed[] {
  const used = courses.slice(0, MAX_BEDS);
  const num = (x: unknown, dflt: number, what: string) => {
    if (x === undefined) return dflt;
    if (typeof x === 'number' && Number.isFinite(x)) return x;
    say(`${what} is ${JSON.stringify(x)}, not a number: used ${dflt}`);
    return dflt;
  };
  const ends = (v: BedCourse['width'], dflt: number, what: string): [number, number] => {
    if (v === undefined) return [dflt, dflt];
    if (typeof v === 'number') {
      const a = num(v, dflt, what);
      return [a, a];
    }
    return [num(v[0], dflt, `${what} first end`), num(v[1], dflt, `${what} last end`)];
  };
  const places = used.map((c) => c.points.map(xzOf));
  const beds = used.map((c, k): Bed => {
    const at = `course ${k + 1}`;
    const { verts, length } = sampleCourse(
      places[k] as V2[],
      {
        amplitude: num(c.amplitude, BED_DEFAULTS.amplitude, `${at} amplitude`),
        scale: num(c.scale, BED_DEFAULTS.scale, `${at} scale`),
        seed: seedOf(c, k),
      },
      ends(c.width, BED_DEFAULTS.width, `${at} width`),
      ends(c.depth, BED_DEFAULTS.depth, `${at} depth`),
    );
    const slopeIn = num(c.slope, BED_DEFAULTS.slope, `${at} slope`);
    const slope = Math.min(89, Math.max(3, slopeIn));
    if (slope !== slopeIn) say(`${at} slope is ${slopeIn} degrees, between 3 and 89: used ${slope}`);
    return {
      verts,
      fall: 1.5 / Math.tan((slope * Math.PI) / 180),
      joined: 0,
      flow: Array.isArray(c.flow) ? num((c.flow[0] + c.flow[1]) / 2, 0, `${at} flow`) : num(c.flow, 0, `${at} flow`),
      length,
    };
  });
  const near = (a: V2, b: V2) => dist2(a, b) <= SNAP;
  places.forEach((pa, i) => {
    const tips = pa.length ? [pa[0] as V2, pa[pa.length - 1] as V2] : [];
    places.forEach((pb, j) => {
      if (i === j) return;
      if (tips.some((e) => pb.some((q) => near(e, q)))) {
        (beds[i] as Bed).joined |= 1 << j;
        (beds[j] as Bed).joined |= 1 << i;
      }
    });
  });
  return beds;
}

/** the bank of a bed at (x, z): e (m, negative inside the bed), the half width and depth where it is nearest, and how far along the course (m) */
export function bankAt(bed: Bed, x: number, z: number): { e: number; hw: number; depth: number; along: number } {
  let best = { e: 1e9, hw: 0, depth: 0, along: 0 };
  let acc = 0;
  for (let i = 1; i < bed.verts.length; i++) {
    const a = bed.verts[i - 1] as Vertex;
    const b = bed.verts[i] as Vertex;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / Math.max(dx * dx + dz * dz, 1e-6)));
    const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    const hw = 0.5 * mix(a.w, b.w, t);
    if (d - hw < best.e) best = { e: d - hw, hw, depth: mix(a.d, b.d, t), along: acc + t * len };
    acc += len;
  }
  return best;
}
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / Math.max(b - a, 1e-9)));
  return t * t * (3 - 2 * t);
};
const cut = (e: number, depth: number, fall: number) =>
  depth * (1 - smoothstep(0, Math.max(Math.abs(depth) * fall, 1e-3), e)); // a negative depth is a raised bank (a breakwater)
/** the height the beds give the land at (x, z), m, 0 or below (the cut, as pathbeds.glsl writes it): each bed's own carve (the deepest), and between joined beds the carve of the smooth minimum of their banks, its radius the narrower of the two half widths there (pathbeds.glsl, in TypeScript) */
export function bedHeight(beds: readonly Bed[], x: number, z: number): number {
  const banks = beds.map((b) => bankAt(b, x, z));
  let h = 0;
  let lo = 0;
  banks.forEach((k, i) => {
    const c = cut(k.e, k.depth, (beds[i] as Bed).fall);
    h = Math.max(h, c);
    lo = Math.min(lo, c);
  });
  for (let i = 0; i < beds.length; i++)
    for (let j = i + 1; j < beds.length; j++) {
      if (!(((beds[i] as Bed).joined >> j) & 1)) continue;
      const a = banks[i] as (typeof banks)[number];
      const b = banks[j] as (typeof banks)[number];
      const k = Math.max(Math.min(a.hw, b.hw), 1e-4);
      const w = Math.min(1, Math.max(0, 0.5 + (0.5 * (b.e - a.e)) / k));
      const e = mix(b.e, a.e, w) - k * w * (1 - w);
      const c = cut(e, mix(b.depth, a.depth, w), mix((beds[j] as Bed).fall, (beds[i] as Bed).fall, w));
      h = Math.max(h, c);
      lo = Math.min(lo, c);
    }
  return -(h + lo);
}
/** the polylines of the beds, for a page to outline and follow: x, z, width and depth at each vertex; the flow the course adds at its first end */
export const polylines = (beds: readonly Bed[]) =>
  beds.map((b) => ({ verts: b.verts, flow: b.flow, length: b.length }));
