// The basins, the edges and the objects of the water lab, all as Terrain's land language (terrain/language.ts): a basin is a flat land with its banks as `path` slabs
// in a `union`, an edge is the material, height, slope and relief of one bank segment, an object is a `cone` or a `path` put into the same union. Places are
// Terrain's: a distance in metres and an angle in degrees from the middle of the world (the 20 m square of the wave field).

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
  /** the edge each segment starts as */
  edge?: EdgeKind;
};

const SLAB = 4;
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
    segments: [face(-14, 4, 14, 4, 1), face(14, -4, -14, -4, 1)],
    course: [
      [-9.5, 0],
      [9.5, 0],
    ],
  },
  {
    name: 'Y',
    help: 'Two channels join into one',
    segments: [
      face(-14, 3, -3, 3, 1),
      face(-3, 3, 12, 3 + 15 * T35, 1),
      face(-14, -3, -3, -3, -1),
      face(-3, -3, 12, -3 - 15 * T35, -1),
      face(3.1, 0, 14, 10.9 * T35, -1),
      face(3.1, 0, 14, -10.9 * T35, 1),
    ],
    course: [
      [-9.5, 0],
      [8.8, 7.4],
    ],
  },
  { name: 'Bowl', help: 'Round, 14 m across', segments: arc(7, 14) },
  {
    name: 'Harbour',
    help: 'A pool with an opening to open water',
    segments: [
      face(-14, 5, 2, 5, 1),
      face(2, -5, -14, -5, 1),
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

/** the objects: land ops put in the basin's union. Rock and Submerged rock are one cone at two heights against the sea */
export type ObjectKind = 'rock' | 'submerged' | 'post' | 'breakwater';
export type Obj = {
  kind: ObjectKind;
  distance: number;
  angle: number;
  /** m: a rock's or post's base radius; a breakwater's length */
  size: number;
  /** a submerged rock's depth under the water (m); a breakwater's angle (degrees) */
  extra: number;
};
export const OBJECTS: Record<
  ObjectKind,
  { label: string; help: string; size: [number, number, number]; extra?: [string, number, number, number] }
> = {
  rock: { label: 'Rock', help: 'Stands out of the water', size: [1.5, 0.4, 4] },
  submerged: {
    label: 'Submerged rock',
    help: 'Its top under the water: waves bend over it',
    size: [2.6, 0.8, 5],
    extra: ['Depth under the surface', 0.08, 0.02, 0.45],
  },
  post: { label: 'Post', help: 'A thin pillar: a wake in a current', size: [0.25, 0.1, 0.8] },
  breakwater: { label: 'Breakwater', help: 'A short wall', size: [5, 1, 12], extra: ['Angle', 0, -90, 90] },
};
export const OBJECT_KINDS = Object.keys(OBJECTS) as ObjectKind[];

const objectStep = (o: Obj, sea: number): Step => {
  const p = { ...place(...at(o.distance, o.angle)) };
  if (o.kind === 'breakwater') {
    const a = ((o.extra + 90) * Math.PI) / 180; // angle 0: along the world's z
    const [cx, cz] = at(o.distance, o.angle);
    const dx = (Math.cos(a) * o.size) / 2;
    const dz = (Math.sin(a) * o.size) / 2;
    return {
      op: 'path',
      points: [place(cx - dx, cz - dz), place(cx + dx, cz + dz)],
      radius: 0.5,
      height: 1.5,
      falloff: 0.1,
      material: 'rock',
    } as Step;
  }
  const height = o.kind === 'rock' ? 1.5 : o.kind === 'post' ? 1.5 : Math.max(0.05, sea - o.extra);
  return { op: 'cone', ...p, radius: o.size, height, material: 'rock' } as Step;
};

/** the land of a basin with its edges and objects; `kinds` says each segment's edge by index (the basin's own where it says none) */
export function landOf(b: Basin, edges: Record<string, EdgeKind>, objects: Obj[], sea: number): Land {
  const bank = (s: Segment, i: number): Land => {
    const k = edges[`s${i}`] ?? b.edge ?? 'wall';
    return [
      {
        op: 'path',
        points: [
          place(s.a[0] + s.n[0] * s.r, s.a[1] + s.n[1] * s.r),
          place(s.b[0] + s.n[0] * s.r, s.b[1] + s.n[1] * s.r),
        ],
        radius: s.r,
        ...EDGES[k].step,
      } as Step,
    ];
  };
  return [
    { op: 'flat', level: 0 },
    {
      op: 'union',
      how: 'max',
      softness: 0,
      with: [...b.segments.map(bank), ...objects.map((o) => [objectStep(o, sea)] as Land)],
    } as Step,
  ];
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
