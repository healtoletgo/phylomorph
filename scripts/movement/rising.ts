// How a body gets up from the floor, and down to it: it folds at the hips and takes them back, so that its weight is over its feet, and a
// hand that bore it stays until they do. Learned from 45 clips of Kimodo's, and the same in the three
// recorded people who get up cleanly.
import { type Body, fk, type Pose, type Skeleton } from '../../src/arising/body.ts';
import { ease, less, long, mix, plus, type Q, qmul, slerp, undo, type V } from '../../src/arising/turns.ts';
import { SIDES } from './points.ts';
import { hingeOf, limbsOf, reach, standing } from './reach.ts';
import { facing } from './shape.ts';

/** How far the trunk leans ahead, degrees, and how far the hips are behind the feet, for hips as high as these: both by a leg's length.
 * The middle of Kimodo's, which people's are within 6 degrees and 0.05 of. */
const HIGH = [0.35, 0.45, 0.55, 0.65, 0.75, 0.85];
const LEANS = [28, 36, 38, 35, 32, 28];
const BACK = [0.25, 0.24, 0.23, 0.21, 0.18, 0.15];
/** going down they lean less, by this much */
const DOWNWARD = 0.6;
/** hips that rise or sink by less than the first of these, by a leg's length, do none of it, and by more than the second all */
const FAR = [0.25, 0.5] as const;
/** the hips' share of the lean, and the head's of looking up again; the back has the rest of the lean, and bends, so that the whole
 * trunk leans by this much of what it is turned */
const [HIPS, HEAD, WHOLE] = [0.6, 0.4, 0.82];
/** a hand whose fingers are this low bears the body, metres, until the hips are so high, by a leg's length, and it is let go within so many seconds */
const [BEARS, LEGS_HAVE_IT, LETS_GO] = [0.05, 0.33, 0.35];
/** within how many seconds of its ends a way comes to do this */
const ENDS = 0.3;
const LOOKS = 40;

const at = (list: readonly number[], high: number): number => {
  const k = HIGH.findIndex((one) => one >= high);
  if (k <= 0) return (k ? list.at(-1) : list[0]) as number;
  const [low, up] = [HIGH[k - 1], HIGH[k]] as [number, number];
  const [a, b] = [list[k - 1], list[k]] as [number, number];
  return a + ((b - a) * (high - low)) / (up - low);
};
const within = (x: number, from: number, to: number): number => ease(from, to, x);

export function rising(body: Body) {
  const bone = (name: string): number => {
    const i = body.h.bones.indexOf(name);
    if (i < 0) throw new Error(`The body has no bone "${name}", which it gets up by.`);
    return i;
  };
  const limbs = limbsOf(body, standing(body).wp);
  const leg = limbs.foot.L.lengths[0] + limbs.foot.L.lengths[1];
  const arm = limbs.hand.L.lengths[0] + limbs.hand.L.lengths[1];
  const [root, chest] = [bone('root'), bone('neck01')];
  const [toes, knees] = ['toe2-1', 'lowerleg01'].map((name) => SIDES.map((side) => bone(`${name}.${side}`))) as [
    number[],
    number[],
  ];
  const fingersOf = (side: 'L' | 'R'): number[] =>
    body.h.bones.flatMap((name, i) => (name.startsWith('finger') && name.endsWith(`.${side}`) ? [i] : []));
  const fingers = { L: fingersOf('L'), R: fingersOf('R') };
  /** the share of the lean that each bone has from where it begins; the arms and legs have none, so that arms hang as they did */
  const shares = new Map<number, number>([
    [root, HIPS],
    ...['spine03', 'spine02', 'spine01'].map((name, k): [number, number] => [
      bone(name),
      HIPS + ((1 - HIPS) * (k + 1)) / 3,
    ]),
    [chest, 1 - HEAD],
    ...SIDES.flatMap((side): [number, number][] => [
      [limbs.foot[side].upper, 0],
      [limbs.hand[side].upper, 0],
    ]),
  ]);
  const { parents } = body.h;
  const shareOf = (i: number): number => (i < 0 ? 0 : (shares.get(i) ?? shareOf(parents[i] as number)));
  const middle = (sk: Skeleton, limb: 'foot' | 'hand'): V =>
    mix(sk.wp[limbs[limb].L.upper] as V, sk.wp[limbs[limb].R.upper] as V, 0.5);
  const highOf = (sk: Skeleton): number => middle(sk, 'foot')[1] / leg;

  /** lean the body so far ahead, radians, and take its hips back so far, metres, with its feet where they are */
  function folded(pose: Pose, sk: Skeleton, lean: number, back: number): void {
    const yaw = facing(body, sk);
    const [ahead, left]: [V, V] = [
      [Math.sin(yaw), 0, Math.cos(yaw)],
      [Math.cos(yaw), 0, -Math.sin(yaw)],
    ];
    const turn = (share: number): Q => {
      const half = (lean * share) / 2;
      return [left[0] * Math.sin(half), 0, left[2] * Math.sin(half), Math.cos(half)];
    };
    const feet = SIDES.map((side) => {
      const limb = limbs.foot[side];
      return { limb, hinge: hingeOf(sk, limb), goal: sk.wp[limb.end] as V, turn: sk.wq[limb.end] as Q };
    });
    for (const [i, share] of shares) {
      const parent = parents[i] as number;
      const over = parent < 0 ? ([0, 0, 0, 1] as Q) : qmul(turn(shareOf(parent)), sk.wq[parent] as Q);
      pose.q.set(qmul(undo(over), qmul(turn(share), sk.wq[i] as Q)), 4 * i);
    }
    const hips = plus(middle(sk, 'foot'), ahead, -back);
    pose.p = plus(pose.p, less(hips, middle(fk(body, pose), 'foot')));
    // (a leg that is too short for that keeps the hips lower)
    const now = fk(body, pose);
    const short = feet.map(({ limb, goal }) => {
      const [x, y, z] = less(now.wp[limb.upper] as V, goal);
      const was = long(less(sk.wp[limb.upper] as V, goal));
      const left2 = Math.max(0.985 * leg, was) ** 2 - x * x - z * z;
      return left2 > 0 ? y - Math.sqrt(left2) : 0;
    });
    pose.p = plus(pose.p, [0, -Math.max(0, ...short), 0]);
    for (const { limb, goal, turn: q, hinge } of feet) reach(body, pose, limb, goal, q, hinge);
  }

  /** What a way becomes, for one that gets up or down; null for any other. */
  return function rises(way: (time: number) => Pose, seconds: number): ((pose: Pose, time: number) => void) | null {
    const looks = Array.from({ length: LOOKS + 1 }, (_, i) => fk(body, way((seconds * i) / LOOKS)));
    const highs = looks.map(highOf);
    const far = within(Math.max(...highs) - Math.min(...highs), ...FAR);
    if (!far) return null;
    const [first, last] = [looks[0], looks.at(-1)] as [Skeleton, Skeleton];
    const up = highOf(last) > highOf(first);
    // (each hand that bears the body at the lower end, and when it is let go, or put down)
    const low = up ? first : last;
    const hands = SIDES.flatMap((side) => {
      const { upper, end } = limbs.hand[side];
      const place = low.wp[end] as V;
      if (Math.min(...fingers[side].map((i) => (low.wp[i] as V)[1])) > BEARS) return [];
      const order = up ? [...looks.keys()] : [...looks.keys()].reverse();
      const lets = order.find((i) => {
        const sk = looks[i] as Skeleton;
        return highOf(sk) > LEGS_HAVE_IT || long(less(sk.wp[upper] as V, place)) > 0.95 * arm;
      });
      if (lets === undefined || lets === order[0]) return [];
      return [{ limb: limbs.hand[side], place, turn: low.wq[end] as Q, when: (seconds * lets) / LOOKS }];
    });
    return (pose, time) => {
      const sk = fk(body, pose);
      const high = highOf(sk);
      const trunk = less(middle(sk, 'hand'), middle(sk, 'foot'));
      const yaw = facing(body, sk);
      const ahead = (v: V): number => v[0] * Math.sin(yaw) + v[2] * Math.cos(yaw);
      const leant = Math.atan2(ahead(trunk), trunk[1]);
      const lowest = (list: readonly number[]): number => Math.min(...list.map((i) => (sk.wp[i] as V)[1]));
      const share =
        far *
        ease(0, ENDS, time) *
        ease(0, ENDS, seconds - time) *
        within(high, 0.15, 0.35) *
        (1 - within(high, 0.85, 1)) *
        // (on its feet, not its knees, and neither lying nor upside down)
        (1 - within(lowest(toes), 0.06, 0.14)) *
        within(lowest(knees), 0.1, 0.25) *
        within(trunk[1] / long(trunk), 0.3, 0.7);
      if (share > 0) {
        const much = share * (up ? 1 : DOWNWARD);
        const lean = Math.max(0, (at(LEANS, high) * Math.PI) / 180 - leant);
        const feet = SIDES.map((side, k) => mix(sk.wp[limbs.foot[side].end] as V, sk.wp[toes[k] as number] as V, 0.5));
        const behind = ahead(less(mix(feet[0] as V, feet[1] as V, 0.5), middle(sk, 'foot')));
        folded(pose, sk, (much * lean) / WHOLE, much * Math.max(0, at(BACK, high) * leg - behind));
      }
      for (const { limb, place, turn, when } of hands) {
        const since = up ? time - when : when - time;
        const holds = 1 - ease(-LETS_GO / 2, LETS_GO / 2, since);
        if (!holds) continue;
        const now = fk(body, pose);
        reach(
          body,
          pose,
          limb,
          mix(now.wp[limb.end] as V, place, holds),
          slerp(now.wq[limb.end] as Q, turn, holds),
          hingeOf(now, limb),
        );
      }
    };
  };
}
