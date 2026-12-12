// The basins, the edges and the objects of the water lab, all as Terrain's land language (terrain/language.ts): a basin is a flat land with its banks as `path` slabs
// in a `union`, the land is the state: these are the presets that make it and the readers that find a bank or an object in it by its points. An edge is the material, height, slope and relief of one bank's path, an object is a `cone` or a `path` put into the same union. Places are
// Terrain's: a distance in metres and an angle in degrees from the middle of the world (the disc of 25 m the wave field covers).

import type { Land, Point, Step } from '../terrain/language.ts';

export type EdgeKind = 'wall' | 'beach' | 'rubble';
/** a bank segment: its face runs from `a` to `b` (metres from the middle) and the bank stands on the side `n` points to, a slab `r` metres wide */
export type Segment = { a: [number, number]; b: [number, number]; n: [number, number]; r: number };
export type Basin = {
  name: string;
  help: string;
  segments: Segment[];
  /** where the flow enters and leaves (metres from the middle), for a basin with an inflow */
  course?: [number, number][];
};

const SLAB = 26; // a bank is land from its face out past the world's edge (a disc of 25 m): the basin is cut in a world of land
const norm = (x: number, z: number): [number, number] => {
  const l = Math.hypot(x, z);
  return [x / l, z / l];
};
/** a bank segment by its face, the bank on the side `side` of a to b (+1 left of the way a to b, -1 right) */
const face = (ax: number, az: number, bx: number, bz: number, side: 1 | -1, r = SLAB): Segment => {
  const [dx, dz] = norm(bx - ax, bz - az);
  return { a: [ax, az], b: [bx, bz], n: [-dz * side, dx * side], r };
};

const T35 = Math.tan((35 * Math.PI) / 180);
const arc = (r: number, n: number): Segment[] =>
  Array.from({ length: n }, (_, i) => {
    const t0 = (2 * Math.PI * i) / n;
    const t1 = (2 * Math.PI * (i + 1)) / n;
    const m = (t0 + t1) / 2;
    return {
      a: [r * Math.cos(t0), r * Math.sin(t0)],
      b: [r * Math.cos(t1), r * Math.sin(t1)],
      n: [Math.cos(m), Math.sin(m)],
      r: SLAB,
    };
  });

export const BASINS: Basin[] = [
  {
    name: 'Pool',
    help: 'A rectangle, 16 by 12 m, with walls',
    segments: [face(-14, 6, 14, 6, 1), face(8, 14, 8, -14, 1), face(14, -6, -14, -6, 1), face(-8, -14, -8, 14, 1)],
  },
  {
    name: 'Channel',
    help: 'Two banks, edge to edge, 8 m apart',
    segments: [face(-30, 4, 30, 4, 1), face(30, -4, -30, -4, 1)],
    course: [
      [-23, 0],
      [23, 0],
    ],
  },
  {
    name: 'Y',
    help: 'Two channels join into one',
    segments: [
      face(-30, 3, -3, 3, 1),
      face(-3, 3, 30, 3 + 33 * T35, 1),
      face(-30, -3, -3, -3, -1),
      face(-3, -3, 30, -3 - 33 * T35, -1),
      face(3.1, 0, 30, 26.9 * T35, -1),
      face(3.1, 0, 30, -26.9 * T35, 1),
    ],
    course: [
      [-23, 0],
      [18.5, 15.5],
    ],
  },
  { name: 'Bowl', help: 'Round, 14 m across', segments: arc(7, 14) },
  {
    name: 'Harbour',
    help: 'A pool with an opening to open water',
    segments: [
      face(-30, 5, 2, 5, 1),
      face(2, -5, -30, -5, 1),
      face(-8, -5, -8, 5, -1),
      face(3, 5, 3, 1.6, 1, 1.2),
      face(3, -1.6, 3, -5, 1, 1.2),
    ],
  },
];

/** a bank's step: what each edge is (the material and the shape of its bank) */
export const EDGES: Record<EdgeKind, { label: string; help: string; step: Record<string, unknown> }> = {
  wall: { label: 'Wall', help: 'Stone: reflects the waves', step: { height: 1.5, falloff: 0.02, material: 'rock' } },
  beach: {
    label: 'Beach',
    help: 'A soil slope: the waves shoal and die',
    step: { height: 0.9, falloff: 0.78, material: 'soil' },
  },
  rubble: {
    label: 'Rubble',
    help: 'Broken rock: part reflects, part scatters',
    step: { height: 1.3, falloff: 0.3, material: 'rock', amplitude: 0.5, scale: 1.6 },
  },
};
export const EDGE_KINDS = Object.keys(EDGES) as EdgeKind[];

const place = (x: number, z: number): Point => ({
  distance: Math.round(Math.hypot(x, z) * 1000) / 1000,
  angle: Math.round((((Math.atan2(z, x) * 180) / Math.PI + 360) % 360) * 1000) / 1000,
});
export const at = (distance: number, angle: number): [number, number] => [
  distance * Math.cos((angle * Math.PI) / 180),
  distance * Math.sin((angle * Math.PI) / 180),
];

/** the objects the Add catalog offers: each a preset of a land step (a cone, or a path), put into the basin's union. None is a kind: the land holds only the step */
export type ObjectPreset = 'rock' | 'submerged' | 'post' | 'breakwater';
export const OBJECTS: Record<ObjectPreset, { label: string; help: string }> = {
  rock: { label: 'Rock', help: 'Stands out of the water' },
  submerged: { label: 'Submerged rock', help: 'Its top under the water: waves bend over it' },
  post: { label: 'Post', help: 'A thin pillar: a wake in a current' },
  breakwater: { label: 'Breakwater', help: 'A short wall' },
};
export const OBJECT_PRESETS = Object.keys(OBJECTS) as ObjectPreset[];

/** the step of a preset at a place; Rock and Submerged rock are one cone at two heights against the sea */
export function newObject(id: ObjectPreset, sea: number, distance: number, angle: number): Step {
  if (id === 'breakwater') return pathAt(distance, angle, 5, 0);
  const cone = (radius: number, height: number) =>
    ({ op: 'cone', distance, angle, radius, height, material: 'rock' }) as Step;
  return id === 'rock' ? cone(1.5, 1.5) : id === 'post' ? cone(0.25, 1.5) : cone(2.6, Math.max(0.05, sea - 0.08));
}
/** which preset an object step reads as, by its form: a path is a breakwater, a thin cone a post, one under the sea a submerged rock */
export const presetOf = (st: Step, sea: number): ObjectPreset =>
  st.op === 'path'
    ? 'breakwater'
    : st.op === 'cone' && typeof st.radius === 'number' && st.radius <= 0.8
      ? 'post'
      : st.op === 'cone' && typeof st.height === 'number' && st.height < sea
        ? 'submerged'
        : 'rock';

/** a two-point path wall of `length` m centred at a place, `turn` degrees from along the world's z (a breakwater) */
function pathAt(distance: number, angle: number, length: number, turn: number): Step {
  const a = ((turn + 90) * Math.PI) / 180;
  const [cx, cz] = at(distance, angle);
  const dx = (Math.cos(a) * length) / 2;
  const dz = (Math.sin(a) * length) / 2;
  return {
    op: 'path',
    points: [place(cx - dx, cz - dz), place(cx + dx, cz + dz)],
    radius: 0.5,
    height: 1.5,
    falloff: 0.1,
    material: 'rock',
  } as Step;
}
/** where a path wall stands: its middle (distance, angle), its length and its turn, read back from its points */
export function pathShape(st: Step): { distance: number; angle: number; length: number; turn: number } {
  const pts = (st as { points?: readonly Point[] }).points ?? [];
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (!first || !last) return { distance: 0, angle: 0, length: 0, turn: 0 };
  const [ax, az] = at(first.distance, first.angle);
  const [bx, bz] = at(last.distance, last.angle);
  const turn = ((((Math.atan2(bz - az, bx - ax) * 180) / Math.PI - 90 + 270) % 180) + 180) % 180;
  return { ...place((ax + bx) / 2, (az + bz) / 2), length: Math.hypot(bx - ax, bz - az), turn: turn - 90 };
}
/** a path wall moved, resized or turned: its points are made again (its other params stay) */
export function setPathShape(st: Step, distance: number, angle: number, length: number, turn: number): void {
  (st as unknown as { points: Point[] }).points = (
    pathAt(distance, angle, length, turn) as unknown as { points: Point[] }
  ).points;
}

/** a path wall given by its two ends (metres from the middle) */
export function setPathEnds(st: Step, ax: number, az: number, bx: number, bz: number): void {
  (st as unknown as { points: Point[] }).points = [place(ax, az), place(bx, bz)];
}
const samePoint = (a: Point, b: Point) => a.distance === b.distance && a.angle === b.angle;
const bankPoints = (s: Segment): Point[] => [
  place(s.a[0] + s.n[0] * s.r, s.a[1] + s.n[1] * s.r),
  place(s.b[0] + s.n[0] * s.r, s.b[1] + s.n[1] * s.r),
];
const hasPoints = (st: Step, pts: Point[]): boolean => {
  const have = (st as { points?: readonly Point[] }).points;
  return (
    st.op === 'path' && !!have && have.length === pts.length && pts.every((p, i) => samePoint(p, have[i] as Point))
  );
};

/** the land of a basin as a preset: flat ground, and a union of each bank's path (its edge as the basin starts) */
export function basinLand(b: Basin): Land {
  return [
    { op: 'flat', level: 0 },
    {
      op: 'union',
      how: 'max',
      softness: 0,
      with: b.segments.map(
        (s): Land => [{ op: 'path', points: bankPoints(s), radius: s.r, ...EDGES.wall.step } as Step],
      ),
    } as Step,
  ];
}
const unionOf = (land: Land): Step | undefined => land.find((s) => s.op === 'union');
const withOf = (land: Land): Land[] => unionOf(land)?.with ?? [];

/** the basin a land is, read from its banks' points (an edited edge is still that basin); none when no basin's banks are all there */
export const basinIn = (land: Land): Basin | undefined =>
  BASINS.find((b) => b.segments.every((_, i) => bankIn(land, b, i)));
/** the path step of a basin's segment `i`, found by its points */
export function bankIn(land: Land, b: Basin, i: number): Step | undefined {
  const s = b.segments[i];
  if (!s) return undefined;
  const pts = bankPoints(s);
  return withOf(land)
    .flat()
    .find((st) => hasPoints(st, pts));
}
/** the object steps of a land: the cones and paths in its union that are not a bank of the basin */
export function objectsIn(land: Land, b: Basin | undefined): Step[] {
  const banks = b ? b.segments.map((s) => bankPoints(s)) : [];
  return withOf(land).flatMap((l) =>
    l.length === 1 && (l[0]?.op === 'cone' || l[0]?.op === 'path') && !banks.some((p) => hasPoints(l[0] as Step, p))
      ? [l[0] as Step]
      : [],
  );
}
/** the land with an object step appended to its union (a land without one is wrapped in one) */
export function addObject(land: Land, st: Step): Land {
  const u = unionOf(land);
  if (u) {
    u.with = [...(u.with ?? []), [st]];
    return land;
  }
  return [{ op: 'union', how: 'max', softness: 0, with: [land, [st]] } as Step];
}
export function removeObject(land: Land, st: Step): void {
  const u = unionOf(land);
  if (u) u.with = (u.with ?? []).filter((l) => !(l.length === 1 && l[0] === st));
}
/** an edge: the material, and the slope and relief, set on a bank's step */
export function setEdge(st: Step, k: EdgeKind): void {
  const o = st as Record<string, unknown>;
  for (const key of ['height', 'falloff', 'material', 'amplitude', 'scale']) delete o[key];
  Object.assign(o, EDGES[k].step);
}

/** the segment whose face is nearest the point (metres from the middle), its index */
export function nearestSegment(b: Basin, x: number, z: number): number {
  let best = 0;
  let bd = Infinity;
  b.segments.forEach((s, i) => {
    const ex = s.b[0] - s.a[0];
    const ez = s.b[1] - s.a[1];
    const t = Math.max(0, Math.min(1, ((x - s.a[0]) * ex + (z - s.a[1]) * ez) / (ex * ex + ez * ez)));
    const d = Math.hypot(x - (s.a[0] + ex * t), z - (s.a[1] + ez * t));
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}
