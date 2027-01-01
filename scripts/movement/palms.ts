// Hands that bear the body lie flat. Recordings with no points on the hands leave them straight on the forearm, and a hand that went through
// the floor had its whole arm raised until the fingertips touched: a body stood on ten straight fingers.
import { type Body, fk, type Pose, type Skeleton } from '../../src/arising/body.ts';
import {
  cross,
  frameTo,
  less,
  long,
  mix,
  plus,
  type Q,
  qmul,
  times,
  turned,
  UP,
  unit,
  type V,
} from '../../src/arising/turns.ts';
import { SIDES, type Side } from './points.ts';
import { type limbsOf, reach } from './reach.ts';

/** a hand is for the floor with its lowest joint under this, and with its wrist under this, metres: some were read hovering over it */
const [TOUCHES, WRIST] = [0.13, 0.26];
/** a body as low as this at the chest, metres, that looks up lies on its back, and its hands bear nothing */
const LIES = 0.25;
/** how high the wrist of a flat hand is, and by how much its first knuckles are lower, metres: the heel of the hand is thick */
const [HEEL, SLOPES] = [0.05, 0.018];
/** who has their weight this near to a foot that is down, metres, seen from above, stands or squats, and only touches the floor */
const OVER_FEET = 0.16;
/** a hand this near to a foot holds it, metres */
const HOLDS = 0.14;
/** an arm that is too short to lay its hand flat is helped by the whole body, which tips about what it rests on, by this at most, radians */
const TIPS = 0.2;
/** only a body whose hips are over this leans on its hands, metres; one that sits only rests them, and a hand that is too far up to lie flat
 * by more than the second of these stays as it was */
const [LEANS, LACKS] = [0.3, 0.02];
/** a hand that lies so flat already goes on pointing where it points; any other is to point ahead */
const POINTS = 0.8;
/** the ways a hand could point are tried so far apart, radians; and each one so far from where it is to is as bad as so much out of flat */
const [TURNS, ASIDE] = [Math.PI / 12, 0.02];

const flat = ([x, , z]: V): V => [x, 0, z];
const spun = (axis: V, angle: number): Q => {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
};
/** how far a place is from the line between two others, all seen from above */
function aside(p: V, a: V, b: V): number {
  const [along, to] = [flat(less(b, a)), flat(less(p, a))];
  const share = Math.max(0, Math.min(1, (to[0] * along[0] + to[2] * along[2]) / (long(along) ** 2 || 1)));
  return long(less(to, [along[0] * share, 0, along[2] * share]));
}

/** @returns lays the hands of a pose flat that bear it or rest on the floor, in place, and says whether there were any */
export function palms(
  body: Body,
  limbs: ReturnType<typeof limbsOf>,
  /** keeps the joints to what they can do */
  range: (pose: Pose) => void,
): (pose: Pose) => boolean {
  const at = (name: string): number => {
    const i = body.h.bones.indexOf(name);
    if (i < 0) throw new Error(`The body has no bone "${name}", by which a hand is laid on the floor.`);
    return i;
  };
  const rest = (i: number): V => [0, 1, 2].map((k) => body.rest[3 * i + k]) as V;
  const root = body.h.parents.indexOf(-1);
  const chest = at('spine02');
  const feet = SIDES.map((side) => ({
    heel: at(`foot.${side}`),
    toe: at(`toe2-1.${side}`),
    knee: at(`lowerleg01.${side}`),
  }));
  const hands = Object.fromEntries(
    SIDES.map((side) => {
      const [wrist, knuckle, first, last] = ['wrist', 'finger3-1', 'finger2-1', 'finger5-1'].map((name) =>
        at(`${name}.${side}`),
      ) as [number, number, number, number];
      const fingers = body.h.bones.flatMap((name, i) => (/^finger[2-5]/.test(name) && name.endsWith(side) ? [i] : []));
      const along = less(rest(knuckle), rest(wrist));
      const across = less(rest(first), rest(last));
      // (the thumb's side is to the left of a right hand that points away with its palm down)
      return [
        side,
        { wrist, knuckle, tip: at(`finger3-3.${side}`), fingers, along, across, thumb: side === 'R' ? 1 : -1 },
      ];
    }),
  ) as Record<
    Side,
    { wrist: number; knuckle: number; tip: number; fingers: number[]; along: V; across: V; thumb: number }
  >;
  const place = (sk: Skeleton, i: number): V => sk.wp[i] as V;

  function rests(sk: Skeleton, side: Side): boolean {
    const { wrist, knuckle, tip: last } = hands[side];
    const own = [wrist, knuckle, last].map((i) => place(sk, i));
    if (Math.min(...own.map(([, y]) => y)) > TOUCHES || (own[0] as V)[1] > WRIST) return false;
    return !feet.some(({ heel, toe }) => own.some((p) => [heel, toe].some((i) => long(less(p, place(sk, i))) < HOLDS)));
  }
  function onFeet(sk: Skeleton): boolean {
    const weight = mix(place(sk, root), place(sk, chest), 0.5);
    return feet.some(
      ({ heel, toe, knee }) =>
        place(sk, toe)[1] < TOUCHES &&
        place(sk, knee)[1] > WRIST &&
        aside(weight, place(sk, heel), place(sk, toe)) < OVER_FEET,
    );
  }
  /** where the wrist of a hand is to be, under where it is now */
  const goes = (sk: Skeleton, side: Side): V => {
    const [x, , z] = place(sk, hands[side].wrist);
    return [x, HEEL, z];
  };
  const short = (sk: Skeleton, side: Side): number => {
    const { upper, lengths } = limbs.hand[side];
    return long(less(goes(sk, side), place(sk, upper))) - 0.998 * (lengths[0] + lengths[1]);
  };
  /** the whole body tips over toward its hands, about the part on the floor that is furthest from them */
  function tip(pose: Pose, sides: readonly Side[]): void {
    for (let k = 0; k < 4; k++) {
      const sk = fk(body, pose);
      const lacks = Math.max(...sides.map((side) => short(sk, side)));
      if (lacks <= 0) return;
      const shoulders = sides.map((side) => place(sk, limbs.hand[side].upper));
      const over = shoulders.reduce((sum, p) => plus(sum, p, 1 / shoulders.length), [0, 0, 0] as V);
      const down = [root, ...feet.flatMap(({ heel, toe, knee }) => [heel, toe, knee])]
        .map((i) => place(sk, i))
        .filter(([, y], i) => y < (i === 0 ? 0.2 : 0.12));
      if (!down.length) return;
      // (two feet as far off as each other are tipped about together, and not one of them)
      const off = (p: V): number => long(flat(less(p, over)));
      const furthest = Math.max(...down.map(off));
      const far = down.filter((p) => off(p) > furthest - 0.05);
      const about = far.reduce((sum, p) => plus(sum, p, 1 / far.length), [0, 0, 0] as V);
      const arm = flat(less(over, about));
      const turn = spun(unit(cross(UP, arm)), Math.min(TIPS / 2, lacks / (long(arm) || 1)));
      pose.p = plus(about, turned(turn, less(pose.p, about)));
      pose.q.set(qmul(turn, sk.wq[root] as Q), 4 * root);
    }
  }
  /** which way the body looks along the floor: to where its head is if it lies, and else square to its hips */
  function aheadOf(sk: Skeleton): V {
    const trunk = flat(less(place(sk, chest), place(sk, root)));
    const [left, right] = SIDES.map((side) => place(sk, limbs.foot[side].upper)) as [V, V];
    return long(trunk) > 0.15 && place(sk, chest)[1] - place(sk, root)[1] < long(trunk)
      ? unit(trunk)
      : unit(flat(cross(less(left, right), UP)));
  }
  const liesOnBack = (sk: Skeleton): boolean => {
    const across = less(place(sk, limbs.hand.L.upper), place(sk, limbs.hand.R.upper));
    return place(sk, chest)[1] < LIES && unit(cross(across, less(place(sk, at('neck01')), place(sk, root))))[1] > 0.5;
  };
  /** lay a hand with its fingers pointing some way, and say how far from flat what its arm can do leaves it, metres */
  function lay(pose: Pose, side: Side, to: V, points: V): number {
    const { wrist, knuckle, tip: last, along, across, thumb } = hands[side];
    const lies = unit(plus(points, UP, -SLOPES / long(along)));
    reach(body, pose, limbs.hand[side], to, frameTo(unit(along), across, lies, times(cross(UP, points), thumb)));
    range(pose);
    const sk = fk(body, pose);
    return (
      long(less(place(sk, wrist), to)) +
      Math.abs(place(sk, knuckle)[1] - HEEL + SLOPES) +
      Math.abs(place(sk, last)[1] - 0.015)
    );
  }
  return (pose) => {
    const before = fk(body, pose);
    const sides = SIDES.filter((side) => rests(before, side));
    if (!sides.length || onFeet(before) || liesOnBack(before)) return false;
    if (pose.p[1] > LEANS) tip(pose, sides);
    const sk = fk(body, pose);
    // (each from the same pose, so that a pose and its mirror are laid alike)
    const was = pose.q.slice();
    for (const side of sides) {
      if (pose.p[1] <= LEANS && short(sk, side) > LACKS) continue;
      const { wrist, knuckle, fingers } = hands[side];
      const way = unit(less(place(sk, knuckle), place(sk, wrist)));
      const points = long(flat(way)) > POINTS ? unit(flat(way)) : aheadOf(sk);
      let [best, least]: [Float32Array, number] = [was, Infinity];
      for (let k = -6; k <= 6; k++) {
        const one = { p: pose.p, q: was.slice() };
        for (const i of fingers) one.q.set([0, 0, 0, 1], 4 * i);
        const off = lay(one, side, goes(sk, side), turned(spun(UP, k * TURNS), points)) + ASIDE * Math.abs(k);
        if (off < least) [best, least] = [one.q, off];
      }
      const { upper, lower } = limbs.hand[side];
      for (const i of [upper, ...lower, wrist, ...fingers]) pose.q.set(best.subarray(4 * i, 4 * i + 4), 4 * i);
    }
    return true;
  };
}
