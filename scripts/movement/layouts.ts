// Where each kind of motion capture file has the points of a body.
import { cross, dot, plus, times, type V } from '../../src/arising/turns.ts';
import type { Point } from './points.ts';
import { fingersOf, SIDES } from './points.ts';

/** a joint of the file, or a place carried by one: so far from it, in the file's units, as it stands at rest */
type Place = string | { by: string; off: readonly [number, number, number] };
export interface Layout {
  /** metres in one of the file's units */
  unit: number;
  /** which way is up in the file */
  up: 'y' | 'z';
  /** rows at the start that are a calibration pose and no movement */
  skip: number;
  at: Partial<Record<Point, Place>>;
}

/** Bruce Hahne's BVH files of the CMU recordings: http://mocap.cs.cmu.edu says a unit is 1/0.45 inch */
function cmu(): Layout {
  const at: Layout['at'] = { head: 'Head', neck: 'Neck1' };
  for (const side of SIDES) {
    const word = side === 'L' ? 'Left' : 'Right';
    const out = side === 'L' ? 1 : -1;
    Object.assign(at, {
      [`shoulder.${side}`]: `${word}Arm`,
      [`elbow.${side}`]: `${word}ForeArm`,
      [`wrist.${side}`]: `${word}Hand`,
      // (it has one joint for all the fingers; the thumb is forward of it at rest, so the first finger is on that side)
      [`knuckle.index.${side}`]: { by: `${word}Hand`, off: [1.4 * out, 0, 0.6] },
      [`knuckle.little.${side}`]: { by: `${word}Hand`, off: [1.3 * out, 0, -0.7] },
      [`hip.${side}`]: `${word}UpLeg`,
      [`knee.${side}`]: `${word}Leg`,
      [`ankle.${side}`]: `${word}Foot`,
      [`toe.${side}`]: `${word}ToeBase`,
    });
  }
  return { unit: 0.0254 / 0.45, up: 'y', skip: 1, at };
}
/** A file whose joints are named much as everybody's are, and whose head turns: nose and ears are carried by it, as far off as a
 * person's are.
 * @param names its own words for the joints, and @param ahead which way it faces at rest
 * @param hand from a left wrist to the middle of the knuckles, and @param thumb from there to the first finger's, metres */
function named(
  { unit, up, skip }: Omit<Layout, 'at'>,
  names: Record<'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle' | 'toe', string>,
  ahead: V,
  hand: V,
  thumb: V,
): Layout {
  const high: V = up === 'y' ? [0, 1, 0] : [0, 0, 1];
  const left = cross(high, ahead);
  /** metres up, ahead and to the left, in the file's units */
  const off = (rise: number, on: number, out: number): V =>
    times(plus(plus(times(high, rise), ahead, on), left, out), 1 / unit);
  const at: Layout['at'] = { head: 'Head', neck: 'Neck', nose: { by: 'Head', off: off(0.07, 0.12, 0) } };
  for (const side of SIDES) {
    const word = side === 'L' ? 'Left' : 'Right';
    /** the other side's is the same in a mirror */
    const mirrored = (v: V): V => times(side === 'L' ? v : plus(v, left, -2 * dot(v, left)), 1 / unit);
    at[`ear.${side}`] = { by: 'Head', off: off(0.082, 0.02, side === 'L' ? 0.075 : -0.075) };
    for (const [point, name] of Object.entries(names)) at[`${point}.${side}` as Point] = `${word}${name}`;
    at[`knuckle.index.${side}`] = { by: `${word}${names.wrist}`, off: mirrored(plus(hand, thumb)) };
    at[`knuckle.little.${side}`] = { by: `${word}${names.wrist}`, off: mirrored(plus(hand, thumb, -1)) };
  }
  return { unit, up, skip, at };
}
const USUAL = {
  ...{ shoulder: 'Arm', elbow: 'ForeArm', wrist: 'Hand', hip: 'UpLeg', knee: 'Leg', ankle: 'Foot', toe: 'ToeBase' },
};
const ANKLE = {
  ...{ shoulder: 'Shoulder', elbow: 'Elbow', wrist: 'Wrist', hip: 'Hip', knee: 'Knee', ankle: 'Ankle', toe: 'Toe' },
};
const [METRES, CENTIMETRES] = [
  { unit: 1, up: 'z', skip: 0 },
  { unit: 0.01, up: 'y', skip: 0 },
] as const;
/** with every finger, thumb first, by the file's words for a side's finger and the number of its joint from the hand outward
 * @param tips whether it says where they end */
function fingered(layout: Layout, joint: (word: string, finger: string, k: number) => string, tips: boolean): Layout {
  const at = { ...layout.at };
  for (const side of SIDES)
    fingersOf(side).forEach((points, finger) => {
      const name = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'][finger] as string;
      points.slice(0, tips ? 4 : 3).forEach((point, k) => {
        at[point] = joint(side === 'L' ? 'Left' : 'Right', name, k + 1);
      });
    });
  return { ...layout, at };
}
export const LAYOUTS = {
  cmu: cmu(),
  // (HOLD has two skeletons, which stand at rest with their backs to each other)
  hold: named(METRES, USUAL, [0, 1, 0], [-0.09, 0, 0], [0, 0.03, 0]),
  holdFingers: named(METRES, USUAL, [0, -1, 0], [0.09, 0, 0], [0, -0.03, 0]),
  accad: named(CENTIMETRES, USUAL, [0, 0, 1], [0.09, 0, 0], [0, 0, 0.03]),
  // (its arms are straight out at rest, the palms down)
  style: named(CENTIMETRES, ANKLE, [0, 0, 1], [0.09, 0, 0], [0, 0, 0.03]),
  // (and its first row is the body at rest, where nobody stood)
  mpi: named({ ...CENTIMETRES, skip: 1 }, ANKLE, [0, 0, 1], [0, -0.09, 0], [0, 0, 0.03]),
  beat: fingered(
    named(CENTIMETRES, USUAL, [0, 0, 1], [0.09, 0, 0], [0, 0, 0.03]),
    (word, finger, k) => `${word}Hand${finger}${k}`,
    true,
  ),
} satisfies Record<string, Layout>;

/** Where labelled places (markers, or segments and the tips of their axes: c3d.py) have the points of a body. */
export interface Marks {
  up: 'y' | 'z';
  /** each point is so much of one label and so much of another, the shares adding to one */
  at: Partial<Record<Point, readonly (readonly [label: string, share: number])[]>>;
  /** the points that are not simply a joint the file has */
  worked: readonly Point[];
}
/** Theia's segments: each begins at its joint, with z back along the limb, y forward and x to the right (measured on the files) */
function theia(): Marks {
  const from = (name: string) => [[`${name}_4X4.o`, 1]] as const;
  /** so many metres along a segment's axes from its origin */
  const off = (name: string, x: number, z: number) =>
    [
      [`${name}_4X4.o`, 1 - x - z],
      [`${name}_4X4.x`, x],
      [`${name}_4X4.z`, z],
    ] as const;
  const at: Marks['at'] = { head: off('head', 0, 0.08), neck: from('head') };
  for (const side of SIDES) {
    const s = side === 'L' ? 'l' : 'r';
    const thumb = side === 'L' ? -1 : 1;
    Object.assign(at, {
      [`shoulder.${side}`]: from(`${s}_uarm`),
      [`elbow.${side}`]: from(`${s}_larm`),
      [`wrist.${side}`]: from(`${s}_hand`),
      [`knuckle.index.${side}`]: off(`${s}_hand`, 0.03 * thumb, -0.08),
      [`knuckle.little.${side}`]: off(`${s}_hand`, -0.03 * thumb, -0.07),
      [`hip.${side}`]: from(`${s}_thigh`),
      [`knee.${side}`]: from(`${s}_shank`),
      [`ankle.${side}`]: from(`${s}_foot`),
      [`toe.${side}`]: from(`${s}_toes`),
    });
  }
  const worked = SIDES.flatMap((side): Point[] => [`knuckle.index.${side}`, `knuckle.little.${side}`]);
  return { up: 'z', at, worked: ['head', ...worked] };
}
type Mix = readonly (readonly [label: string, share: number])[];
/** several places mixed, each with its share */
const mixed = (...parts: readonly (readonly [Mix, number])[]): Mix =>
  parts.flatMap(([mix, share]) => mix.map(([label, part]) => [label, part * share] as const));
const half = (a: string, b: string): Mix => [
  [a, 0.5],
  [b, 0.5],
];
/** UMONS's 68 markers, on the skin: a joint is midway between those on its two sides. The hip and shoulder have one only on the
 * outside, so they are set in from it: the hip by three tenths of the way to the other hip's, the shoulder by a seventh of the
 * way down the upper arm. */
function umons(): Marks {
  const front = half('LFHD', 'RFHD');
  const neck = half('CV7', 'CLAV');
  const at: Marks['at'] = {
    head: mixed([front, 0.5], [half('LBHD', 'RBHD'), 0.5]),
    neck,
    // (the band is worn higher in front than behind: the nose is under it)
    nose: mixed([front, 0.87], [neck, 0.13]),
  };
  for (const side of SIDES) {
    const other = side === 'L' ? 'R' : 'L';
    const elbow = half(`${side}_HLE`, `${side}_HME`);
    Object.assign(at, {
      [`ear.${side}`]: half(`${side}FHD`, `${side}BHD`),
      [`shoulder.${side}`]: mixed([[[`${side}AC`, 1]], 6 / 7], [elbow, 1 / 7]),
      [`elbow.${side}`]: elbow,
      [`wrist.${side}`]: half(`${side}_RSP`, `${side}_USP`),
      [`knuckle.index.${side}`]: [[`${side}_HM1`, 1]],
      [`knuckle.little.${side}`]: [[`${side}_HL5`, 1]],
      [`hip.${side}`]: [
        [`${side}_FTC`, 0.7],
        [`${other}_FTC`, 0.3],
      ],
      [`knee.${side}`]: half(`${side}_FLE`, `${side}_FME`),
      [`ankle.${side}`]: half(`${side}_FAL`, `${side}_TAM`),
      [`heel.${side}`]: [[`${side}_FCC`, 1]],
      [`toe.${side}`]: half(`${side}_FM1`, `${side}_FM5`),
    });
  }
  const worked = SIDES.flatMap((side): Point[] => [`shoulder.${side}`, `hip.${side}`]);
  return { up: 'z', at, worked: ['nose', ...worked] };
}
/** Vicon's Plug-in Gait, which works out where the joints are from its 39 markers: each part of the body has an origin (O) and the
 * tips of three axes: ahead or along (A), left (L) and up toward the body (P). Measured on the files. */
function gait(): Marks {
  /** so far along a part's axes from its origin, in axes' lengths */
  const off = (part: string, a: number, l: number, p: number): Mix => [
    [`${part}O`, 1 - a - l - p],
    [`${part}A`, a],
    [`${part}L`, l],
    [`${part}P`, p],
  ];
  const at: Marks['at'] = { head: off('HED', 0, 0, 0.2), neck: half('C7', 'CLAV'), nose: off('HED', 0.4, 0, 0.12) };
  for (const side of SIDES) {
    const out = side === 'L' ? 1 : -1;
    /** the hand's middle, and from there toward the thumb's side of the wrist or away from it */
    const hand = (way: number): Mix => [
      [`${side}HNO`, 1],
      [`${side}WRA`, 0.4 * way],
      [`${side}WRB`, -0.4 * way],
    ];
    Object.assign(at, {
      [`ear.${side}`]: off('HED', 0, 0.25 * out, 0.17),
      [`shoulder.${side}`]: [[`${side}CLO`, 1]],
      [`elbow.${side}`]: [[`${side}HUO`, 1]],
      [`wrist.${side}`]: [[`${side}RAO`, 1]],
      [`knuckle.index.${side}`]: hand(1),
      [`knuckle.little.${side}`]: hand(-1),
      [`hip.${side}`]: [[`${side}FEP`, 1]],
      [`knee.${side}`]: [[`${side}FEO`, 1]],
      [`ankle.${side}`]: [[`${side}TIO`, 1]],
      [`heel.${side}`]: [[`${side}HEE`, 1]],
      [`toe.${side}`]: [[`${side}TOE`, 1]],
    });
  }
  const worked = SIDES.flatMap((side): Point[] => [`ear.${side}`, `knuckle.index.${side}`, `knuckle.little.${side}`]);
  return { up: 'z', at, worked: ['head', 'nose', ...worked] };
}
/** The standstill's 20, on the skin. The shoulder and the hip are set in from theirs as UMONS's are. */
function still(): Marks {
  const at: Marks['at'] = { head: half('HL', 'HR'), neck: half('BU', 'CH') };
  for (const side of SIDES) {
    const other = side === 'L' ? 'R' : 'L';
    Object.assign(at, {
      [`shoulder.${side}`]: [
        [`SH${side}`, 6 / 7],
        [`EL${side}`, 1 / 7],
      ],
      [`elbow.${side}`]: [[`EL${side}`, 1]],
      [`wrist.${side}`]: [[`HAND${side}`, 1]],
      [`hip.${side}`]: [
        [`HIP${side}`, 0.7],
        [`HIP${other}`, 0.3],
      ],
      [`knee.${side}`]: [[`KN${side}`, 1]],
      [`heel.${side}`]: [[`HEEL${side}`, 1]],
      [`toe.${side}`]: [[`TOE${side}`, 1]],
      // (an ankle has no marker: it is a quarter of the way to the toes, and over that by a tenth of the way to the knee)
      [`ankle.${side}`]: mixed(
        [
          [
            [`HEEL${side}`, 0.72],
            [`TOE${side}`, 0.28],
          ],
          0.88,
        ],
        [[[`KN${side}`, 1]], 0.12],
      ),
    });
  }
  const worked = SIDES.flatMap((side): Point[] => [`shoulder.${side}`, `hip.${side}`, `ankle.${side}`]);
  return { up: 'z', at, worked };
}
export const MARKS = { theia: theia(), umons: umons(), gait: gait(), still: still() } satisfies Record<string, Marks>;
