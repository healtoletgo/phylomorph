// Which way the knee of a nearly straight leg points. A recording hardly shows it: a little noise turns it about the leg, or a knee
// pressed back past straight turns it right round, and then the hip is wrung. So it is kept to what a hip turns.
import { type Body, fk, type Pose } from '../../src/arising/body.ts';
import { dot, ease, less, type Q, qmul, turned, undo, unit, type V } from '../../src/arising/turns.ts';
import { SIDES } from './points.ts';
import { limbsOf, reach, standing } from './reach.ts';

/** a hip turns a straight leg so far out and in, radians (the norm is 45 degrees each way; more is a bent leg's, which shows itself) */
const [OUT, IN] = [0.87, 0.6];
/** past this a knee is not turned but pressed back: it points the other way */
const BACK = 2.1;
/** a knee bent by less than the first of these does not show which way it points, and by more than the second it does, radians */
const SHOWS = [0.35, 0.7] as const;

/** Set the knees of a pose right, in place. Feet stay where they are, and as they are turned. */
export function kneeing(body: Body): (pose: Pose) => void {
  const stood = standing(body);
  const limbs = limbsOf(body, stood.wp);
  const thighs = SIDES.map((side) => {
    const limb = limbs.foot[side];
    const along = unit(less(stood.wp[limb.lower[0] as number] as V, stood.wp[limb.upper] as V));
    return { limb, along, out: side === 'L' ? -1 : 1 };
  });
  return (pose) => {
    for (const { limb, along, out } of thighs) {
      const [x, y, z, w] = pose.q.subarray(4 * limb.upper, 4 * limb.upper + 4) as unknown as Q;
      let turn = 2 * Math.atan2(dot([x, y, z], along), w);
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const outward = turn * out;
      if (outward <= OUT && outward >= -IN) continue;
      const sk = fk(body, pose);
      const [hip, knee, ankle] = [limb.upper, limb.lower[0] as number, limb.end].map((i) => sk.wp[i] as V) as [V, V, V];
      const bent = Math.acos(Math.max(-1, Math.min(1, dot(unit(less(knee, hip)), unit(less(ankle, knee))))));
      const share = 1 - ease(SHOWS[0], SHOWS[1], bent);
      if (!share) continue;
      const near = Math.abs(outward) > BACK ? outward - Math.sign(outward) * Math.PI : outward;
      const right = Math.max(-IN, Math.min(OUT, near));
      const by = (right - outward) * out * (Math.abs(outward) > BACK ? 1 : share);
      const s = Math.sin(by / 2);
      const thigh = qmul(sk.wq[limb.upper] as Q, [along[0] * s, along[1] * s, along[2] * s, Math.cos(by / 2)]);
      const own = sk.wq[limb.end] as Q;
      const parent = sk.wq[body.h.parents[limb.upper] as number] as Q;
      pose.q.set(qmul(undo(parent), thigh), 4 * limb.upper);
      reach(body, pose, limb, ankle, own, turned(thigh, limb.hinge));
    }
  };
}
