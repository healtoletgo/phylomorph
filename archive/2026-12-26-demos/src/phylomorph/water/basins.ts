// The basins, the banks and the objects of the water lab, all as Terrain's land language (terrain/language.ts): a basin is a flat land with its banks as `path` slabs
// in a `union`, the land is the state: these are the presets that make it and the readers that find a bank or an object in it by its points. A bank is the slope, material and roughness of one bank's path, an object is a `cone` or a `path` put into the same union. Places are
// Terrain's: a distance in metres and an angle in degrees from the middle of the world (the disc of 25 m the wave field covers).

import { type Course, isCourses, type Land, MAX_COURSES, type Point, type Step } from '../terrain/language.ts';
import { note as lab_note } from '../terrain/problems.ts';

/** a bank segment: its face runs from `a` to `b` (metres from the middle) and the bank stands on the side `n` points to, a slab `r` metres wide */
export type Segment = { a: [number, number]; b: [number, number]; n: [number, number]; r: number; arm?: boolean };
export type Basin = {
  name: string;
  help: string;
  segments: Segment[];
  /** where the flow enters and leaves (metres from the middle), for a basin with an inflow */
  course?: [number, number][];
  /** the bed is a bowl: an island of this radius (m) carved from the floor, deepest in the middle */
  dome?: number;
  /** the basin is carved: each segment is an arm, a channel cut down into the bank's ground along the line a to b, not a bank slab beside a face */
  arms?: boolean;
  /** a carved basin's channels, read back from its land */
  channels?: Channel[];
  /** a round or oval hole dug in the ground, read back from its land: one bank, one course */
  bowl?: Bowl;
  /** the basin's own land, when it is not a bank slab for each segment (Primitives: round pools carved in a floor) */
  land?: Land;
  /** a flow for each course (places, metres from the middle): a source at the first and a sink at the last, for a basin of separate pools */
  courses?: [number, number][][];
  /** the sea level the basin is made for, m */
  sea?: number;
};
/** a channel: a path from the middle out past the world's edge at `angle` (degrees), its bed `width` m across; it wanders sideways by `strength` m (the path's amplitude) in `turns` bends along its length (scale = length / turns), the pattern `seed`ed; no turns or no strength is straight */
export type Channel = {
  angle: number;
  width: number;
  turns?: number;
  strength?: number;
  seed?: number;
  slope?: number;
  roughness?: number;
  size?: number;
  /** the course flares by this many degrees (-90 to 90) from `flareFrom` m along it: its bed widens by tan of it per metre (90: open water past it; negative narrows, to 0.3 m) */
  flare?: number;
  flareFrom?: number;
  /** how far down this channel is cut (m; the bank's height, BANK, puts its bed at 0) */
  height?: number;
};
/** a bend shorter than this is an edge's relief (Rubble's), not a channel's turns */
const WANDER_MIN_SCALE = 2.5;
/** the bend length that stands for no turns while a strength is kept: the path's longest (language.ts), far longer than a channel */
const STRAIGHT_SCALE = 5000;
const wanderOf = (c: Channel): Record<string, number> => {
  const turns = c.turns ?? 0;
  const strength = c.strength ?? 0;
  // each slider keeps its value while the other is 0: no strength is amplitude 0 with the turns' scale; no turns is the strength with STRAIGHT_SCALE, a bend far longer than
  // the channel (so it lies straight); neither is no wander at all
  if (turns <= 0 && strength <= 0) return { seed: c.seed ?? 0 };
  return { amplitude: strength, scale: turns > 0 ? ARM / turns : STRAIGHT_SCALE, seed: c.seed ?? 0 };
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

const place = (x: number, z: number): Point => ({
  distance: Math.round(Math.hypot(x, z) * 1000) / 1000,
  angle: Math.round((((Math.atan2(z, x) * 180) / Math.PI + 360) % 360) * 1000) / 1000,
});
export const at = (distance: number, angle: number): [number, number] => [
  distance * Math.cos((angle * Math.PI) / 180),
  distance * Math.sin((angle * Math.PI) / 180),
];

const BANK = 1.5; // the ground of a carved basin (m); its channels are cut down to the bed at 0
const ARM = 40; // an arm's length from the middle, past the world's edge (25 m)
/** an arm: a line from the middle out to `b` */
const armTo = (bx: number, bz: number): Segment => ({ a: [0, 0], b: [bx, bz], n: [0, 0], r: 0, arm: true });
export const WIDTH = { min: 2, max: 16, default: 6 }; // a channel's bed, metres across
/** the channel presets of the Basin picker: each a list of channels from the middle */
export const CHANNEL_PRESETS: { name: string; help: string; channels: Channel[] }[] = [
  {
    name: 'Straight',
    help: 'One channel across the world, 6 m wide',
    channels: [
      { angle: 0, width: 6 },
      { angle: 180, width: 6 },
    ],
  },
  {
    name: 'Y',
    help: 'Three channels meet in the middle',
    channels: [
      { angle: 180, width: 6 },
      { angle: 35, width: 6 },
      { angle: -35, width: 6 },
    ],
  },
  {
    name: 'L',
    help: 'Two channels meeting at a right angle',
    channels: [
      { angle: 180, width: 6 },
      { angle: 90, width: 6 },
    ],
  },
  {
    name: 'Harbour',
    help: 'A narrow channel from the west edge to the middle and on, flaring into open sea from 8 m past the middle, cut 6 m deep',
    channels: [
      { angle: 180, width: 4, height: 6 },
      { angle: 0, width: 4, height: 6, flare: 90, flareFrom: 8 },
    ],
  },
  {
    name: 'Cross',
    help: 'Four channels meet in the middle',
    channels: [0, 90, 180, 270].map((angle) => ({ angle, width: 6 })),
  },
];
/** the banks of the old Bowl (14 slabs round a 7 m circle), which is gone: a land that has them still draws, with a note */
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

/** the slide's pools (Peytavie 2019, Examples of Primitives): six round pools, two rows of three, each 3 m in radius, carved 1.5 m into a flat floor */
const POOL_R = 3;
export const POOLS: [number, number][] = [4.2, -4.2].flatMap((z) =>
  [-7.5, 0, 7.5].map((x): [number, number] => [x, z]),
);
const primitives = (): Basin => {
  const steps = POOLS.map(
    ([x, z]): Step =>
      ({
        op: 'path',
        points: [place(x, z), place(x, z)],
        radius: POOL_R / (1 - WALL.falloff),
        ...WALL,
        height: BANK,
      }) as Step,
  );
  return {
    name: 'Primitives',
    help: "Six round pools, 3 m in radius, one primitive in each, in a current (the paper's slide)",
    segments: POOLS.map(([x, z]): Segment => ({ a: [x, z], b: [x, z], n: [0, 0], r: 0 })),
    land: [
      { op: 'flat', level: BANK },
      {
        op: 'carve',
        depth: 1,
        with: [[{ op: 'union', how: 'max', softness: 0, with: steps.map((st): Land => [st]) } as Step]],
      } as Step,
    ],
    courses: POOLS.map(([x, z]): [number, number][] => [
      [x - 2.5, z],
      [x + 2.5, z],
    ]),
    sea: 1.3,
  };
};

/** the banks of the old Harbour basin, which is gone: a land that has them still draws, with a note */
const OLD_HARBOUR: Segment[] = [
  face(-30, 5, 2, 5, 1),
  face(2, -5, -30, -5, 1),
  face(-8, -5, -8, 5, -1),
  face(3, 5, 3, 1.6, 1, 1.2),
  face(3, -1.6, 3, -5, 1, 1.2),
];
/** a bowl: a hole dug in the ground, its bed `radius` m across the half-width, `oval` the length over the width (1 round), turned `turn` degrees, with its one bank's slope and roughness */
export type Bowl = { radius: number; oval: number; turn: number } & Bank;
export const BOWL_LIMITS = { radius: { min: 2, max: 20 }, oval: { min: 1, max: 3 }, turn: { min: 0, max: 180 } };
/** a round bowl needs a course of some length, or its turn is lost on read: the shortest one (m) */
const BOWL_MIN_LENGTH = 0.02;
export const BASINS: Basin[] = [
  {
    name: 'Pool',
    help: 'A rectangle, 16 by 12 m, with walls and a bowl of a bed',
    dome: 12,
    segments: [face(-14, 6, 14, 6, 1), face(8, 14, 8, -14, 1), face(14, -6, -14, -6, 1), face(-8, -14, -8, 14, 1)],
  },
];

/** a bank, as its sliders: its steepness (degrees, 10 a beach to 90 a wall), and the roughness of its edge: an amplitude (m) and a feature size (m) */
export type Bank = { slope: number; roughness: number; size: number };
export const SLOPE = { min: 10, max: 90, default: 80 };
export const ROUGH = { max: 0.8, size: { min: 0.2, max: 4, default: 1 } };
/** the ground a bank is, by its slope: soil (sand) under this many degrees, rock above (the one place this is decided) */
const SOIL_BELOW = 30;
const materialOf = (slope: number): string => (slope < SOIL_BELOW ? 'soil' : 'rock');
/** a wall as the basins' own banks start: stone, a bank 1.5 m high falling over 7% of its slab */
const WALL = { height: 1.5, falloff: 0.07, material: 'rock' } as const;
/** a bank's slope is its height over the run of its fall: the run (m) of a bank of `slope` degrees, and back */
const runOf = (slope: number): number => Math.max(0.001, BANK / Math.tan((Math.min(slope, 90) * Math.PI) / 180));
const slopeOf = (run: number): number =>
  Math.min(SLOPE.max, Math.max(SLOPE.min, Math.round((Math.atan(BANK / Math.max(run, 1e-3)) * 180) / Math.PI)));
/** the warp's shift (m) a metre of roughness is: the noise's slopes run to about 2, and the edge is bent by half the amplitude each way */
const WARP_PER_M = 0.5;
/** a bank's rough edge: the land's own warp, the bank's step bent by the slopes of a one-octave noise of the roughness's feature size (warp moves only where the land has relief, so the bed and the ground away stay as they are) */
const roughStep = (b: Bank, seed: number): Step =>
  ({
    op: 'warp',
    strength: b.roughness * WARP_PER_M,
    with: [[{ op: 'noise', type: 'gradient', scale: b.size, octaves: 1, height: b.size, seed } as Step]],
  }) as Step;
/** the bank of a path's land, read back: the slope from the step's fall, the roughness from its warp (0 where there is none) */
export function bankOf(own: Land): Bank {
  const st = own[0] as Record<string, unknown> | undefined;
  const radius = typeof st?.['radius'] === 'number' ? st['radius'] : 0;
  const falloff = typeof st?.['falloff'] === 'number' ? st['falloff'] : 0;
  const warp = own.find((s) => s.op === 'warp') as Record<string, unknown> | undefined;
  const noise = (warp?.['with'] as Land[] | undefined)?.[0]?.[0] as Record<string, unknown> | undefined;
  return {
    slope: slopeOf(radius * falloff),
    roughness: typeof warp?.['strength'] === 'number' ? Math.round((warp['strength'] / WARP_PER_M) * 100) / 100 : 0,
    size: typeof noise?.['scale'] === 'number' ? noise['scale'] : ROUGH.size.default,
  };
}
/** a bank set: the step's fall and material from the slope, the roughness step made, changed or taken out. A channel (`half`, its bed's half-width) keeps the width of its bed; a bank segment keeps its slab */
function shapeBank(own: Land, b: Bank, half?: number): void {
  const st = own[0] as Record<string, unknown>;
  const run = runOf(b.slope);
  if (half !== undefined) st['radius'] = half + run;
  const radius = st['radius'] as number;
  st['falloff'] = Math.min(0.95, run / radius);
  st['material'] = materialOf(b.slope);
  const i = own.findIndex((s) => s.op === 'warp');
  if (b.roughness > 0) {
    const w = roughStep(b, (st['seed'] as number | undefined) ?? 0);
    if (i < 0) own.push(w);
    else own[i] = w;
  } else if (i >= 0) own.splice(i, 1);
}
BASINS.push(
  {
    name: 'Bowl',
    help: 'A round hole dug in the ground, 14 m across: set its radius, make it oval, turn it',
    segments: [],
    bowl: { radius: 7, oval: 1, turn: 0, slope: SLOPE.default, roughness: 0, size: ROUGH.size.default },
  },
  primitives(),
); // after the edges: the Primitives are made of the wall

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
const samePoint = (a: Point, b: Point) =>
  Math.abs(a.distance - b.distance) < 0.01 && Math.abs(a.angle - b.angle) < 0.01;
const bankPoints = (s: Segment): Point[] => [
  place(s.a[0] + s.n[0] * s.r, s.a[1] + s.n[1] * s.r),
  place(s.b[0] + s.n[0] * s.r, s.b[1] + s.n[1] * s.r),
]; // an arm has no offset (n is 0): its points are its line's ends
const hasPoints = (st: Step, pts: Point[]): boolean => {
  const have = (st as { points?: readonly Point[] }).points;
  return (
    st.op === 'path' && !!have && have.length === pts.length && pts.every((p, i) => samePoint(p, have[i] as Point))
  );
};

/** the fall of a bank's run in its radius; the bed keeps at least 5% of the radius, which a slope shallower than the width allows is clamped to (said) */
const fallOf = (run: number, radius: number, c: Channel): number => {
  const f = run / radius;
  if (f > 0.95)
    lab_note(
      `channel at ${Math.round(c.angle)} degrees: a slope of ${c.slope ?? SLOPE.default} degrees over a ${c.width} m bed needs falloff ${f.toFixed(2)}; used 0.95 (a steeper bank than asked)`,
    );
  return Math.min(0.95, f);
};
/** a channel's course: a path from the middle out to ARM m at its angle, its bed `width` m across at the middle of it, its bank's run from the slope, cut `height` m (the bank's, BANK, as the bed at 0), flaring if it does */
const courseOf = (c: Channel): Course => {
  const run = runOf(c.slope ?? SLOPE.default);
  const radius = c.width / 2 + run;
  const flared = !!c.flare || !!c.flareFrom;
  return {
    points: bankPoints(armTo(...at(ARM, c.angle))),
    radius,
    falloff: fallOf(run, radius, c),
    height: c.height ?? BANK,
    ...wanderOf(c),
    ...(flared ? { flare: c.flare ?? 0, flareFrom: c.flareFrom ?? 0 } : {}),
  };
};
/** the step of a land of channels: one path whose courses are the channels, joined by `fillet` m; its ground is by the steepest bank */
const channelPath = (channels: Channel[], fillet: number): Step =>
  ({
    op: 'path',
    points: channels.map(courseOf),
    fillet,
    material: materialOf(Math.max(SLOPE.min, ...channels.map((c) => c.slope ?? SLOPE.default))),
  }) as Step;

/** the land of a basin as a preset: flat ground, and a union of each bank's path (its edge as the basin starts); a basin with a dome has a bowl of a bed, deepest in the middle */
export function basinLand(b: Basin): Land {
  if (b.land) return structuredClone(b.land);
  if (b.bowl) return bowlLand(b.bowl);
  const banks = b.segments.map((s): Land => [{ op: 'path', points: bankPoints(s), radius: s.r, ...WALL } as Step]);
  if (b.dome)
    banks.push([
      { op: 'flat', level: 1 },
      { op: 'carve', depth: 1, with: [[{ op: 'island', radius: b.dome, falloff: 1, height: 1 }]] } as Step,
    ]);
  return [{ op: 'flat', level: 0 }, { op: 'union', how: 'max', softness: 0, with: banks } as Step];
}
/** the land of channels: flat ground at the bank's height, one path of the channels cut into it (the carve), the banks roughened together; `fillet` m rounds where they meet (0 is sharp) */
export function channelsLand(channels: Channel[], fillet = DEFAULT_FILLET): Land {
  const own: Land = [channelPath(channels, fillet)];
  const first = channels[0];
  if (first?.roughness)
    own.push(
      roughStep({ slope: 0, roughness: first.roughness, size: first.size ?? ROUGH.size.default }, first.seed ?? 0),
    );
  const land = [
    { op: 'flat', level: BANK },
    { op: 'carve', depth: 1, with: [own] },
  ] as Land;
  setKeel(land);
  return land;
}
/** a channel's bed is round, deepest on its centreline: a second carve of a path of KEEL m more along each unflared channel, its fall the whole of the bed's half width (no new op: path, carve) */
export const KEEL = 0.5;
/** the fillet the Channels presets start with, metres: channels blend into one body of water */
export const DEFAULT_FILLET = 4;
function setKeel(land: Land): void {
  const at1 = land.findIndex((s) => s.op === 'carve');
  const main = land[at1]?.with?.[0]?.[0] as unknown as { points?: Course[] } | undefined;
  if (!main?.points) return;
  const round = main.points.filter((c) => !c.flare && !c.flareFrom);
  if (round.length > MAX_COURSES)
    lab_note(
      `${round.length} round beds, at most ${MAX_COURSES} fit: the beds of channels ${round
        .slice(MAX_COURSES)
        .map((c) => Math.round(c.points[1]?.angle ?? 0))
        .join(', ')} degrees are flat`,
    );
  const keel = round.slice(0, MAX_COURSES).map((c) => ({
    points: c.points,
    radius: (c.radius ?? 0) * (1 - (c.falloff ?? 0)),
    falloff: 1,
    height: (c.height ?? BANK) + KEEL,
    amplitude: c.amplitude,
    scale: c.scale,
    seed: c.seed,
  }));
  const has = land[at1 + 1]?.op === 'carve';
  const step = keel.length
    ? ({ op: 'carve', depth: 1, with: [[{ op: 'path', points: keel }]] } as unknown as Step)
    : undefined;
  if (step) land.splice(at1 + 1, has ? 1 : 0, step);
  else if (has) land.splice(at1 + 1, 1);
}
/** the course of a bowl: a path from (-L/2, 0) to (L/2, 0) turned about the middle, its bed `radius` m across the half-width at its ends and along it, L = 2 radius (oval - 1); its bank's run from the slope */
const bowlCourse = (b: Bowl): Course => {
  const run = runOf(b.slope);
  const radius = b.radius + run;
  const half = Math.max(BOWL_MIN_LENGTH, 2 * b.radius * (b.oval - 1)) / 2;
  const t = (b.turn * Math.PI) / 180;
  const [dx, dz] = [half * Math.cos(t), half * Math.sin(t)];
  return { points: [place(-dx, -dz), place(dx, dz)], radius, falloff: Math.min(0.95, run / radius), height: BANK };
};
/** the land of a bowl: flat ground at the bank's height with one path course carved into it (its bed round, deepest in the middle), its edge roughened */
export function bowlLand(b: Bowl): Land {
  const own: Land = [{ op: 'path', points: [bowlCourse(b)], material: materialOf(b.slope) } as Step];
  if (b.roughness > 0) own.push(roughStep(b, 0));
  const land = [
    { op: 'flat', level: BANK },
    { op: 'carve', depth: 1, with: [own] },
  ] as Land;
  setKeel(land);
  return land;
}
/** the basin a land is when it is a bowl (one carved course that is not a channel), read back from its course; none if it is not that */
function bowlIn(land: Land): Basin | undefined {
  const own = carvedLand(land);
  const courses = coursesIn(land);
  const c = courses?.[0];
  if (!own || courses?.length !== 1 || !c || c.points.length !== 2) return undefined;
  const [p, q] = c.points as [Point, Point];
  if (p.distance === 0 && q.distance === ARM) return undefined; // a channel
  if (typeof c.radius !== 'number' || typeof c.falloff !== 'number') return undefined;
  const [px, pz] = at(p.distance, p.angle);
  const [qx, qz] = at(q.distance, q.angle);
  const radius = Math.round(c.radius * (1 - c.falloff) * 10) / 10;
  const length = Math.hypot(qx - px, qz - pz);
  const turn = ((((Math.atan2(qz - pz, qx - px) * 180) / Math.PI) % 180) + 180) % 180;
  const { roughness, size } = roughIn(own);
  const bowl: Bowl = {
    radius,
    oval: Math.round((1 + length / (2 * radius)) * 100) / 100,
    turn: Math.round(turn),
    slope: slopeOf(c.radius * c.falloff),
    roughness,
    size,
  };
  return {
    name: 'Bowl',
    help: BASINS.find((b) => b.bowl)?.help ?? '',
    bowl,
    segments: [{ a: [px, pz], b: [qx, qz], n: [0, 0], r: 0 }],
  };
}
/** the bowl set: its course made again in the land's carve (what else the land holds stays), its roughness the land's */
export function setBowl(land: Land, b: Bowl): void {
  const { own, st } = courseList(land);
  st.points[0] = bowlCourse(b);
  st.material = materialOf(b.slope);
  setKeel(land);
  setRough(own, b, 0);
}
/** the outline of a bowl's bank (m from the middle): its bed's edge, a circle or a stadium */
export function bowlLine(b: Bowl, n = 72): [number, number][] {
  const half = Math.max(BOWL_MIN_LENGTH, 2 * b.radius * (b.oval - 1)) / 2;
  const t = (b.turn * Math.PI) / 180;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const f = -Math.PI / 2 + (2 * Math.PI * i) / n;
    const lx = (i <= n / 2 ? half : -half) + b.radius * Math.cos(f);
    const lz = b.radius * Math.sin(f);
    pts.push([lx * Math.cos(t) - lz * Math.sin(t), lx * Math.sin(t) + lz * Math.cos(t)]);
  }
  pts.push(pts[0] as [number, number]);
  return pts;
}
/** whether the point (m from the middle) is in the bowl's water or within `margin` m of its bank */
export function inBowl(b: Bowl, x: number, z: number, margin: number): boolean {
  const half = Math.max(BOWL_MIN_LENGTH, 2 * b.radius * (b.oval - 1)) / 2;
  const t = (b.turn * Math.PI) / 180;
  const lx = x * Math.cos(t) + z * Math.sin(t);
  const lz = -x * Math.sin(t) + z * Math.cos(t);
  return Math.hypot(lx - Math.max(-half, Math.min(half, lx)), lz) <= b.radius + margin;
}
/** every step of a land and of the lands inside its steps (a union's, a carve's) */
/** a step's own lands; a `with` that is not a list of lands (a hand-written address) is passed over here, and the land's compile reports it in Messages */
const ownLands = (st: Step): Land[] =>
  Array.isArray(st.with) ? st.with.filter((l): l is Land => Array.isArray(l)) : [];
const allSteps = (land: Land): Step[] => land.flatMap((st) => [st, ...ownLands(st).flatMap(allSteps)]);
const unionOf = (land: Land): Step | undefined => land.find((s) => s.op === 'union');
const withOf = (land: Land): Land[] => unionOf(land)?.with ?? [];

/** the carved land of a land of channels: [the path of its courses, its roughness], none if the land is not that */
const carvedLand = (land: Land): Land | undefined => {
  const own = allSteps(land).find((s) => s.op === 'carve')?.with?.[0];
  return own?.[0]?.op === 'path' && isCourses((own[0] as { points?: unknown }).points) ? own : undefined;
};
const coursesIn = (land: Land): Course[] | undefined => {
  const own = carvedLand(land);
  return own ? [...((own[0] as unknown as { points: readonly Course[] }).points ?? [])] : undefined;
};
/** a channel read back from its course: its angle, width (the bed's, 2 x radius x (1 - falloff)), wander, flare, cut and its bank */
const channelOf = (c: Course, rough: Pick<Bank, 'roughness' | 'size'>): Channel | undefined => {
  const p = c.points;
  if (p.length !== 2 || p[0]?.distance !== 0 || p[1]?.distance !== ARM) return undefined;
  if (typeof c.radius !== 'number' || typeof c.falloff !== 'number') return undefined;
  const angle = p[1].angle > 180 ? p[1].angle - 360 : p[1].angle;
  const amp = c.amplitude ?? 0;
  const scale = c.scale ?? 0;
  const bends = scale > WANDER_MIN_SCALE;
  return {
    angle,
    width: Math.round(c.radius * (1 - c.falloff) * 2 * 100) / 100,
    turns: bends && scale < STRAIGHT_SCALE ? Math.min(6, Math.max(1, Math.round(ARM / scale))) : 0,
    strength: bends ? amp : 0,
    seed: c.seed ?? 0,
    flare: c.flare ?? 0,
    flareFrom: c.flareFrom ?? 0,
    height: c.height ?? BANK,
    slope: slopeOf(c.radius * c.falloff),
    ...rough,
  };
};
/** the roughness of a land of channels (one warp for all its banks) */
const roughIn = (own: Land): Pick<Bank, 'roughness' | 'size'> => {
  const { roughness, size } = bankOf(own);
  return { roughness, size };
};
/** the channels of a land (the courses of a carved path), none if it is not that */
export function channelsIn(land: Land): Channel[] | undefined {
  const own = carvedLand(land);
  const courses = coursesIn(land);
  if (!own || !courses?.length) return undefined;
  const cs = courses.map((c) => channelOf(c, roughIn(own)));
  return cs.every((c) => c) ? (cs as Channel[]) : undefined;
}
/** the fillet of a land of channels, metres (0: sharp joins) */
export function filletIn(land: Land): number {
  const f = (carvedLand(land)?.[0] as { fillet?: unknown } | undefined)?.fillet;
  return typeof f === 'number' ? f : 0;
}
/** the basin a land is, read from its banks' points (an edited edge is still that basin); none when no basin's banks are all there */
export function basinIn(land: Land): Basin | undefined {
  const fixed = BASINS.find((b) => b.segments.length > 0 && b.segments.every((_, i) => bankIn(land, b, i)));
  if (fixed) return fixed;
  const bowl = bowlIn(land);
  if (bowl) return bowl;
  const channels = channelsIn(land);
  if (!channels) return undefined;
  return {
    name: 'Channels',
    help: 'Channels from the middle out to the edge of the world',
    arms: true,
    channels,
    segments: channels.map((c) => armTo(...at(ARM, c.angle))),
  };
}
/** the roughness of a land of channels set (every bank: the path's land holds one warp), and its ground by the steepest bank */
function setRough(own: Land, rough: Pick<Bank, 'roughness' | 'size'>, seed: number): void {
  const i = own.findIndex((s) => s.op === 'warp');
  if (rough.roughness > 0) {
    const w = roughStep({ slope: 0, ...rough }, seed);
    if (i < 0) own.push(w);
    else own[i] = w;
  } else if (i >= 0) own.splice(i, 1);
}
const courseList = (land: Land): { own: Land; st: { points: Course[]; material?: string } } => {
  const own = carvedLand(land);
  if (!own) throw new Error('the land has no channels');
  return { own, st: own[0] as unknown as { points: Course[]; material?: string } };
};
const groundOf = (cs: Course[]): string =>
  materialOf(Math.max(SLOPE.min, ...cs.map((c) => slopeOf((c.radius ?? 0) * (c.falloff ?? 0)))));
/** channel `i` set (its course made again); its roughness is the land's, shared */
export function setChannel(land: Land, i: number, c: Channel): void {
  const { own, st } = courseList(land);
  if (!st.points[i]) throw new Error(`channel ${i} is not in the land`);
  st.points[i] = courseOf(c);
  st.material = groundOf(st.points);
  setKeel(land);
  setRough(own, { roughness: c.roughness ?? roughIn(own).roughness, size: c.size ?? roughIn(own).size }, c.seed ?? 0);
}
/** a channel added to the land's path */
export function addChannel(land: Land, c: Channel): void {
  const { st } = courseList(land);
  st.points.push(courseOf(c));
  st.material = groundOf(st.points);
  setKeel(land);
}
export function removeChannel(land: Land, i: number): void {
  const { st } = courseList(land);
  st.points.splice(i, 1);
  st.material = groundOf(st.points);
  setKeel(land);
}
/** the fillet set (metres) */
export function setFillet(land: Land, m: number): void {
  Object.assign(courseList(land).st, { fillet: m });
}
/** the old Channel basin (two banks, 8 m apart), a land the lab no longer reads as a basin */
export function isOldChannel(land: Land): boolean {
  const old = [face(-30, 4, 30, 4, 1), face(30, -4, -30, -4, 1)];
  return old.every((s) => allSteps(land).some((st) => hasPoints(st, bankPoints(s))));
}
/** an old Harbour (its banks, the basin is gone), or old channels: a carve of a union of paths with the round pool of no length (Roundness) */
export function isOldLand(land: Land): boolean {
  const harbour = OLD_HARBOUR.every((s) => allSteps(land).some((st) => hasPoints(st, bankPoints(s))));
  const pool = allSteps(land).some(
    (st) => st.op === 'path' && (st as { points?: readonly Point[] }).points?.[1]?.distance === 0,
  );
  const bowl = arc(7, 14).every((s) => allSteps(land).some((st) => hasPoints(st, bankPoints(s))));
  return harbour || pool || bowl || isOldChannel(land);
}
/** every land inside a land (a union's, a carve's) and the land itself */
const landsIn = (land: Land): Land[] => [land, ...allSteps(land).flatMap(ownLands)];
/** the land of a basin's segment `i` (its path first, then its roughness), found by the path's points */
export function bankLandIn(land: Land, b: Basin, i: number): Land | undefined {
  const s = b.segments[i];
  if (!s) return undefined;
  const pts = bankPoints(s);
  return landsIn(land).find((l) => l[0] && hasPoints(l[0], pts));
}
/** the path step of a basin's segment `i`, found by its points */
export const bankIn = (land: Land, b: Basin, i: number): Step | undefined => bankLandIn(land, b, i)?.[0];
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
/** a bank segment's slope and roughness set (its slab and, in a channel, its bed's width, are kept) */
export function setBank(land: Land, b: Basin, i: number, bank: Partial<Bank>): void {
  const own = bankLandIn(land, b, i);
  if (!own) throw new Error(`bank ${i} is not in the land`);
  const st = own[0] as Record<string, unknown>;
  const half = b.arms ? (st['radius'] as number) * (1 - (st['falloff'] as number)) : undefined;
  shapeBank(own, { ...bankOf(own), ...bank }, half);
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

// ---- features follow their channel: a thing in a channel keeps its fraction along it and its share across it when the channel is edited
const pcg = (x: number): number => {
  let b = (Math.imul(x >>> 0, 747796405) + 2891336453) >>> 0;
  b = (Math.imul(((b >>> ((b >>> 28) + 4)) ^ b) >>> 0, 277803737) >>> 0) >>> 0;
  return ((b >>> 22) ^ b) >>> 0;
};
/** Terrain's hashM (land.ts PRELUDE) on the CPU: the same lattice value the path's wander reads */
const hashM = (ix: number, iy: number): number => {
  const a = pcg(iy >>> 0);
  return pcg((ix + a) >>> 0) / 4294967296;
};
/** Terrain's vnoiseM on the CPU */
const vnoiseM = (x: number, y: number): number => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const m = (a: number, b: number, t: number) => a + (b - a) * t;
  return m(m(hashM(ix, iy), hashM(ix + 1, iy), sx), m(hashM(ix, iy + 1), hashM(ix + 1, iy + 1), sx), sy);
};
/** the point of channel `c`'s centre line `u` (0 the middle, 1 ARM m out): path.glsl's wander, sideways by amplitude x sin(pi u) x noise */
/** channel `c`'s centre line (m from the middle), middle to the world's edge, as it is drawn: its wander, bends included */
export function channelLine(c: Channel, n = 64): [number, number][] {
  const reach = 25 / ARM; // the world's edge (25 m) as a fraction of the arm
  return Array.from({ length: n + 1 }, (_, i) => channelPoint(c, (i / n) * reach));
}
function channelPoint(c: Channel, u: number): [number, number] {
  const a = (c.angle * Math.PI) / 180;
  const w = wanderOf(c);
  const seed = w['seed'] as number;
  const off =
    'amplitude' in w
      ? (w['amplitude'] as number) *
        Math.sin(Math.PI * u) *
        (2 * vnoiseM((u * ARM) / (w['scale'] as number), seed * 13) - 1)
      : 0;
  return [u * ARM * Math.cos(a) - off * Math.sin(a), u * ARM * Math.sin(a) + off * Math.cos(a)];
}
/** the half-width (m) of channel `c`'s bed `u` of the way out: half its width, and past `flareFrom` m widening by tan(flare) a metre (a quarter turn is a half plane: capped at the world's width), narrowing to 0.3 m or its own width */
function halfAt(c: Channel, u: number): number {
  const hw = c.width / 2;
  const fl = c.flare ?? 0;
  const past = Math.max(0, u * ARM - (c.flareFrom ?? 0));
  // before flareFrom nothing grows; past it a quarter turn is a half plane (1e3 m), anything less widens by tan(flare) a metre
  const grown = past <= 0 ? 0 : Math.abs(fl) >= 89.5 ? (fl > 0 ? 1e3 : -1e3) : past * Math.tan((fl * Math.PI) / 180);
  return fl >= 0 ? Math.min(1e3, hw + grown) : Math.max(Math.min(hw, 0.3), hw + grown);
}
const SAMPLES = 400;
/** where (x, z) lies in channel `c`: the nearest point of its centre line (u) and the signed share of its half-width across (negative to the right of the way out) */
function locateIn(c: Channel, x: number, z: number): { u: number; share: number; across: number; dist: number } {
  let best = Infinity;
  let k = 0;
  const pts: [number, number][] = [];
  for (let i = 0; i <= SAMPLES; i++) pts.push(channelPoint(c, i / SAMPLES));
  pts.forEach((s, si) => {
    const d = Math.hypot(s[0] - x, s[1] - z);
    if (d < best) {
      best = d;
      k = si;
    }
  });
  const a = pts[Math.max(0, k - 1)] as [number, number];
  const b = pts[Math.min(SAMPLES, k + 1)] as [number, number];
  const p = pts[k] as [number, number];
  const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const across = ((x - p[0]) * -(b[1] - a[1]) + (z - p[1]) * (b[0] - a[0])) / tl;
  return { u: k / SAMPLES, across, dist: best, share: across / halfAt(c, k / SAMPLES) };
}
/**
 * The place (x, z) moves to when channel `i` of `channels` is edited into `next`: the same fraction along it and share across its half-width, if it lies in channel `i` (the nearest, within its half-width,
 * and outside the junction, `fillet` m of the middle); otherwise undefined (it stays where it is).
 */
/** the channel whose water (with `margin` m of its bank) holds the point, the nearest centre line among those that do; none outside them all. It reads the same
 * wander and flare as the land (channelPoint, halfAt), so a flared mouth or a bend is picked where it is drawn */
export function channelAt(channels: Channel[], x: number, z: number, margin: number): number | undefined {
  let best: number | undefined;
  let bd = Infinity;
  channels.forEach((c, j) => {
    const l = locateIn(c, x, z);
    if (l.dist <= halfAt(c, l.u) + margin && l.dist < bd) {
      bd = l.dist;
      best = j;
    }
  });
  return best;
}
export function followChannel(
  channels: Channel[],
  i: number,
  next: Channel,
  fillet: number,
  x: number,
  z: number,
): [number, number, number] | undefined {
  if (Math.hypot(x, z) <= Math.max(fillet, 0.5)) return undefined;
  const here = channels.map((c) => locateIn(c, x, z));
  let n = -1;
  here.forEach((l, j) => {
    if (n < 0 || l.dist < (here[n] as { dist: number }).dist) n = j;
  });
  const h = here[i];
  const own = channels[i];
  if (n !== i || !h || !own || h.dist > halfAt(own, h.u)) return undefined;
  const e = 1 / SAMPLES;
  const q = channelPoint(next, h.u);
  const s0 = channelPoint(next, Math.max(0, h.u - e));
  const s1 = channelPoint(next, Math.min(1, h.u + e));
  const tl = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) || 1;
  const off = h.share * halfAt(next, h.u);
  // the third value: how far the channel turns where this place lies (degrees), for what has a direction of its own
  const o0 = channelPoint(own, Math.max(0, h.u - e));
  const o1 = channelPoint(own, Math.min(1, h.u + e));
  const turn = (Math.atan2(s1[1] - s0[1], s1[0] - s0[0]) - Math.atan2(o1[1] - o0[1], o1[0] - o0[0])) * (180 / Math.PI);
  return [q[0] + (off * -(s1[1] - s0[1])) / tl, q[1] + (off * (s1[0] - s0[0])) / tl, turn];
}
