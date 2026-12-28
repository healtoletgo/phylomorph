// The named points of a body that every source is read into, and where our own body has them
// (meta/design/movement-library.md).
import type { Body, Skeleton } from '../../src/arising/body.ts';
import { mix, plus, type Q, turned, type V } from '../../src/arising/turns.ts';

const SIDED = [
  'ear',
  'shoulder',
  'elbow',
  'wrist',
  'knuckle.index',
  'knuckle.little',
  'hip',
  'knee',
  'ankle',
  'heel',
  'toe',
] as const;
export type Side = 'L' | 'R';
export const SIDES: readonly Side[] = ['L', 'R'];
/** each finger's joints from the hand outward, by the names anatomy has for them (`knuckle` is the MCP), and its tip */
export const FINGERS = {
  thumb: ['cmc', 'knuckle', 'ip', 'tip'],
  index: ['knuckle', 'pip', 'dip', 'tip'],
  middle: ['knuckle', 'pip', 'dip', 'tip'],
  ring: ['knuckle', 'pip', 'dip', 'tip'],
  little: ['knuckle', 'pip', 'dip', 'tip'],
} as const;
export type Finger = keyof typeof FINGERS;
type Jointed = { [F in Finger]: `${(typeof FINGERS)[F][number]}.${F}` }[Finger];
export type Point = 'head' | 'nose' | 'neck' | `${(typeof SIDED)[number] | Jointed}.${Side}`;
/** a side's fingers, thumb first: the four points of each */
export const fingersOf = (side: Side): Point[][] =>
  Object.entries(FINGERS).map(([finger, joints]) => joints.map((joint) => `${joint}.${finger}.${side}` as Point));
export const POINTS: readonly Point[] = [
  'head',
  'nose',
  'neck',
  ...SIDED.flatMap((name) => SIDES.map((side): Point => `${name}.${side}`)),
  // (two of the knuckles are among those above)
  ...SIDES.flatMap((side) => fingersOf(side).flat()).filter((name) => !/^knuckle\.(index|little)/.test(name)),
];
/** where a body's points are at one time, metres, y up; a point that was not seen is not there */
export type Points = Partial<Record<Point, V>>;

/** the bones of our rig that begin at a point */
const AT: Partial<Record<Point, string>> = { head: 'head', neck: 'neck01' };
for (const side of SIDES) {
  AT[`shoulder.${side}`] = `upperarm01.${side}`;
  AT[`elbow.${side}`] = `lowerarm01.${side}`;
  AT[`wrist.${side}`] = `wrist.${side}`;
  AT[`knuckle.index.${side}`] = `finger2-1.${side}`;
  AT[`knuckle.little.${side}`] = `finger5-1.${side}`;
  AT[`hip.${side}`] = `upperleg01.${side}`;
  AT[`knee.${side}`] = `lowerleg01.${side}`;
  AT[`ankle.${side}`] = `foot.${side}`;
  AT[`toe.${side}`] = `toe2-1.${side}`;
}
/** our own body's points as its bones stand, but for its fingers (it has no bone at the nose, the ears or the heels) */
export function pointsOf(body: Pick<Body, 'h'>, sk: Pick<Skeleton, 'wp'>): Points {
  const out: Points = {};
  for (const [point, bone] of Object.entries(AT)) {
    const i = body.h.bones.indexOf(bone);
    if (i < 0) throw new Error(`The body has no bone "${bone}", where its point "${point}" is.`);
    out[point as Point] = [...(sk.wp[i] as V)];
  }
  return out;
}
export const middle = (points: Points, name: 'hip' | 'shoulder' | 'ear'): V | null => {
  const [a, b] = [points[`${name}.L`], points[`${name}.R`]];
  return a && b ? mix(a, b, 0.5) : null;
};
/** and its fingers' */
export function fingerPointsOf(body: Pick<Body, 'h' | 'rest' | 'tail'>, sk: Pick<Skeleton, 'wp' | 'wq'>): Points {
  const out: Points = {};
  for (const side of SIDES)
    fingersOf(side).forEach((points, finger) => {
      points.forEach((point, k) => {
        const i = body.h.bones.indexOf(`finger${finger + 1}-${Math.min(k + 1, 3)}.${side}`);
        const at = sk.wp[i];
        if (!at) throw new Error(`The body has no bone for the point "${point}".`);
        // (a tip is where the last bone ends)
        const ends = [0, 1, 2].map((x) => (body.tail[3 * i + x] as number) - (body.rest[3 * i + x] as number)) as V;
        out[point] = k < 3 ? [...at] : plus(at, turned(sk.wq[i] as Q, ends));
      });
    });
  return out;
}
