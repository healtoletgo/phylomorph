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
