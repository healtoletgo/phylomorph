// Where each kind of motion capture file has the points of a body.
import type { Point } from './points.ts';
import { SIDES } from './points.ts';

/** a joint of the file, or a place carried by one: so far from it, in the file's units, as it stands at rest */
type Place = string | { by: string; off: readonly [number, number, number] };
export interface Layout {
  /** metres in one of the file's units */
  unit: number;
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
  return { unit: 0.0254 / 0.45, skip: 1, at };
}
export const LAYOUTS = { cmu: cmu() } satisfies Record<string, Layout>;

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
export const MARKS = { theia: theia() } satisfies Record<string, Marks>;
