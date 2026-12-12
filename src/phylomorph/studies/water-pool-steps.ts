// The pool experiment (Shawn): a calm rectangular pool, one ripple generator, then, one at a time, a wall, a round rock, a submerged rock, a sandy slope,
// a concave wall, a narrow opening, a second generator and a current. Each step is an environment: a land in Terrain's language, the sea level, the
// waves (generators) and, last, a flow. Nothing here says what the water does: the interactions come from the land.
// Places are Terrain's: a distance from the middle of the pool and an angle (degrees, 0 along +x). The pool is 20 m square, 16 x 12 m inside its walls, 0.5 m deep.

import type { Land, Point, Step } from '../terrain/language.ts';

/** a generator: a `wave` with a place, a period, a height and a point (no `length`) or a line (`length` m, along `along` degrees) */
export type Wave = {
  distance: number;
  angle: number;
  period: number;
  height: number;
  length?: number;
  along?: number;
};
/** the current: Terrain's `flow` (m3/s) along a course, a path's places (it enters at the first and leaves at the last) */
export type Flow = { flow: number; course: Point[] };
export type Environment = { land: Land; sea: number; waves: Wave[]; flow?: Flow };
export type PoolStep = { id: string; label: string; note: string; env: Environment };

const place = (x: number, z: number): Point => ({
  distance: Math.round(Math.hypot(x, z) * 1000) / 1000,
  angle: Math.round((((Math.atan2(z, x) * 180) / Math.PI + 360) % 360) * 1000) / 1000,
});
const wall = (points: [number, number][], radius = 0.35, height = 1.5): Land => [
  { op: 'path', points: points.map(([x, z]) => place(x, z)), radius, height, falloff: 0.1, material: 'rock' } as Step,
];
const SEA = 0.5;
/** the pool's four walls: slabs of rock whose inner faces make a 16 x 12 m rectangle (a slab is 4 m wide: a path of radius 4 centred 4 m outside the face) */
const rim = (gap = 0): Land[] => {
  const slab = (x1: number, z1: number, x2: number, z2: number): Land =>
    wall(
      [
        [x1, z1],
        [x2, z2],
      ],
      4,
      1.5,
    ).map((s) => ({ ...s, falloff: 0.02 }) as Step);
  // an opening is cut through a slab by a carve (a path along the course: a straight trench, flat ends are the carve's, not the slab's round caps)
  const cut = (l: Land): Land =>
    gap
      ? [
          ...l,
          {
            op: 'carve',
            depth: 1,
            with: [
              [{ op: 'path', points: [place(-14, 0), place(14, 0)], radius: gap, height: 3, falloff: 0.02 } as Step],
            ],
          } as Step,
        ]
      : l;
  const left = [cut(slab(-12, -14, -12, 14))];
  const right = [cut(slab(12, -14, 12, 14))];
  return [...left, ...right, slab(-14, 10, 14, 10), slab(-14, -10, 14, -10)];
};
const pool = (extra: Land[] = [], gap = 0): Land => [
  { op: 'flat', level: 0 },
  { op: 'union', how: 'max', softness: 0, with: [...rim(gap), ...extra] } as Step,
];
const GEN: Wave = { ...place(-5.5, 0), period: 0.9, height: 0.035 };
const rock = (x: number, z: number, radius: number, height: number): Land => [
  { op: 'cone', ...place(x, z), radius, height, material: 'rock' } as Step,
];
const arc = (cx: number, r: number, from: number, to: number, n: number): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const a = ((from + ((to - from) * i) / (n - 1)) * Math.PI) / 180;
    return [cx + r * Math.cos(a), r * Math.sin(a)];
  });

export const POOL_STEPS: PoolStep[] = [
  {
    id: 'pool',
    label: '1 Calm pool, one ripple generator',
    note: 'A point generator, period 0.7 s, 3 cm. The waves spread in rings, reach the walls and come back.',
    env: { land: pool(), sea: SEA, waves: [GEN] },
  },
  {
    id: 'wall',
    label: '2 + a wall',
    note: 'A wall of rock across the pool, ending 2 m short of the far side: the waves reflect off it, and bend round its end.',
    env: {
      land: pool([
        wall([
          [2.5, -6],
          [2.5, 2],
        ]),
      ]),
      sea: SEA,
      waves: [GEN],
    },
  },
  {
    id: 'rock',
    label: '3 + a round rock',
    note: 'A cone of rock, 1 m across at the water: behind it a shadow zone, and the waves close in again by diffraction.',
    env: { land: pool([rock(2, 0, 1.5, 1.5)]), sea: SEA, waves: [GEN] },
  },
  {
    id: 'submerged',
    label: '4 + a submerged rock',
    note: 'A mound whose top is 8 cm under the surface: shallow water is slow water, so the waves bend toward it (refraction).',
    env: { land: pool([rock(2, 0, 2.6, 0.42)]), sea: SEA, waves: [GEN] },
  },
  {
    id: 'slope',
    label: '5 + a sandy slope',
    note: 'The floor rises as a flat tilted 4.8 degrees (soil: sand is not a material yet) to the shore at x = 5: the waves slow, steepen and die.',
    env: {
      land: [...pool([[{ op: 'flat', level: 0.083, slope: 4.76, angle: 0 } as Step]])],
      sea: SEA,
      waves: [GEN],
    },
  },
  {
    id: 'concave',
    label: '6 + a concave wall',
    note: 'A wall bent as an arc about a centre 0.5 m left of the middle: it reflects the waves toward a point (focusing).',
    env: {
      land: pool([wall(arc(-0.5, 6.5, -55, 55, 7))]),
      sea: SEA,
      waves: [{ ...place(-1.5, 0), period: 0.9, height: 0.035 }],
    },
  },
  {
    id: 'opening',
    label: '7 + a narrow opening',
    note: 'A line generator makes plane waves. A wall with a 0.9 m opening: the waves spread out behind it as rings (diffraction).',
    env: {
      land: pool([
        wall([
          [2.5, -6],
          [2.5, -0.45],
        ]),
        wall([
          [2.5, 0.45],
          [2.5, 6],
        ]),
      ]),
      sea: SEA,
      waves: [{ ...place(-6, 0), period: 0.9, height: 0.035, length: 8, along: 90 }],
    },
  },
  {
    id: 'two',
    label: '8 + a second generator',
    note: 'Two point generators 4 m apart, in step: where their waves meet they add or cancel (interference).',
    env: {
      land: pool(),
      sea: SEA,
      waves: [
        { ...place(-5, -2), period: 0.9, height: 0.035 },
        { ...place(-5, 2), period: 0.9, height: 0.035 },
      ],
    },
  },
  {
    id: 'current',
    label: '9 + a current',
    note: 'The walls open left and right; 0.6 m3/s flows in at the left and out at the right, round a submerged rock. It carries the waves, and over the mound it lifts a standing wave.',
    env: {
      land: pool([rock(2, 0, 2.6, 0.42)], 0.7),
      sea: SEA,
      waves: [GEN],
      flow: { flow: 0.6, course: [place(-9.3, 0), place(9.3, 0)] },
    },
  },
];
