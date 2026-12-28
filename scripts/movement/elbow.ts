// Where an elbow is that was not seen, when its hand was: where people's elbows are when their hand is there. It is told from the poses
// of the library, those with a hand nearest to that place counting most.
import { type Body, fk } from '../../src/arising/body.ts';
import { bend } from '../../src/arising/limbs.ts';
import {
  cross,
  dot,
  frameTo,
  less,
  long,
  plus,
  type Q,
  times,
  turned,
  undo,
  unit,
  type V,
} from '../../src/arising/turns.ts';
import { type Entry, poseOf } from './library.ts';
import { middle, type Points, pointsOf, SIDES, type Side } from './points.ts';

/** a hand this far from another, as a share of the arm, counts for much less */
const NEAR = 0.12;
/** how surely an elbow goes down where few poses say otherwise, as poses */
const DOWN = 0.05;

/** how a chest stands: across from the right shoulder to the left, and up from the hips */
export function chestOf(points: Points): Q | null {
  const [l, r, chest, hips] = [
    points['shoulder.L'],
    points['shoulder.R'],
    middle(points, 'shoulder'),
    middle(points, 'hip'),
  ];
  if (!l || !r || !chest) return null;
  return frameTo([1, 0, 0], [0, 1, 0], less(l, r), hips ? less(chest, hips) : [0, 1, 0]);
}
const mirrored = (v: V, side: Side): V => (side === 'L' ? v : [-v[0], v[1], v[2]]);

export type Elbows = (side: Side, shoulder: V, wrist: V, chest: Q, lengths: readonly [number, number]) => V;
export function elbowsOf(body: Body, poses: readonly Entry[]): Elbows {
  const known: { hand: V; out: V }[] = [];
  for (const entry of poses) {
    const points = pointsOf(body, fk(body, poseOf(body, entry)));
    const chest = chestOf(points);
    if (!chest) continue;
    for (const side of SIDES) {
      const [shoulder, elbow, wrist] = [points[`shoulder.${side}`], points[`elbow.${side}`], points[`wrist.${side}`]];
      if (!shoulder || !elbow || !wrist) continue;
      const own = (v: V): V => mirrored(turned(undo(chest), v), side);
      const arm = long(less(elbow, shoulder)) + long(less(wrist, elbow));
      const [hand, mid] = [own(less(wrist, shoulder)), own(less(elbow, shoulder))];
      const way = unit(hand);
      const out = plus(mid, way, -dot(mid, way));
      // (an arm that is all but straight does not say which way it bends)
      if (long(out) > 0.02) known.push({ hand: times(hand, 1 / arm), out: unit(out) });
    }
  }
  if (!known.length) throw new Error('No pose of the library has a bent arm, by which an elbow could be told.');
  return (side, shoulder, wrist, chest, lengths) => {
    const own = (v: V): V => mirrored(turned(undo(chest), v), side);
    const hand = own(less(wrist, shoulder));
    const at = times(hand, 1 / (lengths[0] + lengths[1]));
    let out: V = [0, -DOWN, 0];
    for (const one of known) {
      const far = long(less(one.hand, at)) / NEAR;
      if (far < 4) out = plus(out, one.out, Math.exp((-far * far) / 2));
    }
    const way = unit(hand);
    // (as `bend` has it, the middle joint goes to the side that the hinge and the way to the end make)
    const hinge = cross(way, unit(plus(out, way, -dot(out, way))));
    const { mid } = bend([0, 0, 0], hand, lengths[0], lengths[1], hinge);
    return plus(shoulder, turned(chest, mirrored(mid, side)));
  };
}
