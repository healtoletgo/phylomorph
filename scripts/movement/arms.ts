// How an arm goes from one pose straight to another, as people's do: in its own time, by what it has less far to go by, and not so
// wide. On a way that goes by other poses the arms go as they do in those: whoever gets up from the floor needs them for it.
import { type Body, fk, type Pose, type Skeleton } from '../../src/arising/body.ts';
import {
  dot,
  ease,
  less,
  long,
  mix,
  plus,
  type Q,
  qmul,
  slerp,
  turned,
  undo,
  type V,
} from '../../src/arising/turns.ts';
import { SIDES, type Side } from './points.ts';
import { limbsOf, reach, standing } from './reach.ts';
import { facing } from './shape.ts';

/** What 637 recorded hands did: in a move of 0.9 s they went for nearly all of it, and in one of 1.5 s for two thirds, so that of each
 * further second an arm takes this share. The two are not at their fastest together: the one with further to go sets off first. */
const [ALL, FURTHER] = [1, 0.33];
const LEADS = 0.25;
/** of what a hand goes to the side of a straight line, so much is taken off: 637 recorded hands went 0.23 of their way to the side at the
 * most, where ours went 0.29 */
const STRAIGHTENS = 0.3;
/** when an arm is on its way in a move of so many seconds: from when, and for how long */
export function armTime(seconds: number, leads: boolean): { begins: number; takes: number } {
  const takes = seconds <= ALL ? seconds : ALL + FURTHER * (seconds - ALL);
  return { begins: (seconds - takes) * (leads ? LEADS : 1 - LEADS), takes };
}
const about = (yaw: number): Q => [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
const angle = (p: Q, q: Q): number =>
  2 * Math.acos(Math.min(1, Math.abs(p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3])));
export function arming(body: Body) {
  const bones = Object.fromEntries(
    SIDES.map((side) => [
      side,
      body.h.bones.flatMap((bone, i) =>
        /^(clavicle|shoulder|scapula|upperarm|lowerarm|wrist|finger|metacarpal)/.test(bone) && bone.endsWith(`.${side}`)
          ? [i]
          : [],
      ),
    ]),
  ) as Record<Side, number[]>;
  const wrist = Object.fromEntries(SIDES.map((side) => [side, body.h.bones.indexOf(`wrist.${side}`)])) as Record<
    Side,
    number
  >;
  const own = (pose: Pose, i: number): Q => [...pose.q.subarray(4 * i, 4 * i + 4)] as unknown as Q;
  /** how far the arm goes between two poses: the most any joint of it turns between two poses, radians */
  const turnsBy = (a: Pose, b: Pose, side: Side): number =>
    Math.max(...bones[side].map((i) => angle(own(a, i), own(b, i))));
  const upper = Object.fromEntries(SIDES.map((side) => [side, body.h.bones.indexOf(`upperarm01.${side}`)])) as Record<
    Side,
    number
  >;
  /** An upper arm's way as the body faces, not as its trunk leans, where it has less far to go so: who folds forward from standing
   * reaches ahead, and does not first raise the arms along a trunk that is still upright. Null where it goes with the trunk.
   * @returns sets the arm of a pose whose other bones are set */
  function steady(from: Pose, to: Pose, side: Side): ((pose: Pose, share: number) => void) | null {
    const i = upper[side];
    const [a, b] = [from, to].map((pose): Q => {
      const sk = fk(body, pose);
      return qmul(undo(about(facing(body, sk))), sk.wq[i] as Q);
    }) as [Q, Q];
    if (angle(a, b) >= angle(own(from, i), own(to, i))) return null;
    return (pose, share) => {
      const sk = fk(body, pose);
      const whole = qmul(about(facing(body, sk)), slerp(a, b, share));
      pose.q.set(qmul(undo(sk.wq[body.h.parents[i] as number] as Q), whole), 4 * i);
    };
  }
  const limbs = limbsOf(body, standing(body).wp);
  /** where a hand is from the middle of the shoulders, as the body faces */
  const handAt = (sk: Skeleton, side: Side): { at: V; yaw: number; from: V } => {
    const from = mix(sk.wp[upper.L] as V, sk.wp[upper.R] as V, 0.5);
    const yaw = facing(body, sk);
    return { at: turned(about(-yaw), less(sk.wp[wrist[side]] as V, from)), yaw, from };
  };
  /** Joints that each turn evenly swing a hand wider than people do: it is brought some way in, to the line between its two places.
   * @returns brings in the hand of a pose on that way */
  function straighter(from: Pose, to: Pose, side: Side): (pose: Pose, share: number) => void {
    const [a, b] = [from, to].map((pose) => handAt(fk(body, pose), side).at) as [V, V];
    const line = less(b, a);
    const far = long(line);
    const most = STRAIGHTENS * ease(0.1, 0.35, far);
    return (pose, gone) => {
      // (all of it in the middle, and none where the hand sets off and where it comes to be)
      const by = most * ease(0, 0.35, gone) * ease(0, 0.35, 1 - gone);
      if (by < 1e-4) return;
      const sk = fk(body, pose);
      const { at, yaw, from: middle } = handAt(sk, side);
      const share = Math.max(0, Math.min(1, dot(less(at, a), line) / (far * far)));
      const goal = mix(at, mix(a, b, share), by);
      reach(body, pose, limbs.hand[side], plus(middle, turned(about(yaw), goal)), null);
    };
  }
  const leader = (a: Pose, b: Pose): Side => (turnsBy(a, b, 'L') > turnsBy(a, b, 'R') ? 'L' : 'R');
  return {
    /** which arm has further to go */
    leader,
    steady,
    straighter,
  };
}
