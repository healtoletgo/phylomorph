// The named points of a body that every source is read into, and where our own body has them
// (meta/design/movement-library.md).
import type { Body, Skeleton } from '../../src/arising/body.ts';
import { mix, type V } from '../../src/arising/turns.ts';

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
export type Point = 'head' | 'nose' | 'neck' | `${(typeof SIDED)[number]}.${Side}`;
export const POINTS: readonly Point[] = [
  'head',
  'nose',
  'neck',
  ...SIDED.flatMap((name) => SIDES.map((side): Point => `${name}.${side}`)),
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
/** our own body's points as its bones stand (it has no bone at the nose, the ears or the heels) */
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
