// Who sits, sits on the floor, and what of their legs lies on it does. The middle of many holds, or a pose read from a picture, is right in
// its joints by a few degrees, and at the end of a leg that is a heel a hand's breadth up.
import { type Body, fk, type Pose, type Skeleton, skinned } from '../../src/arising/body.ts';
import {
  cross,
  dot,
  ease,
  less,
  long,
  plus,
  type Q,
  qmul,
  turned,
  undo,
  unit,
  type V,
} from '../../src/arising/turns.ts';
import { barsOf, gap } from './clear.ts';
import { handsOver } from './contacts.ts';
import { endsOf, over } from './floor.ts';
import { SIDES, type Side } from './points.ts';
import { type limbsOf, reach } from './reach.ts';

/** hips this low, metres, and a seat no higher over the floor than the second: they sit, or nearly */
const [HIPS, SEAT_NEAR] = [0.32, 0.2];
/** flesh that bears is pressed in by so much, metres: of a seat, and of a leg or a foot */
const [PRESSED, TOUCHES] = [0.012, 0.004];
/** a leg with no part under the knee lower than this, metres, is held up and stays so */
const HELD = 0.17;
/** a leg is moved by this at most, radians, and it is right when it is so near, metres */
const [MOST, NEAR] = [0.5, 0.002];
/** how near to each other two legs may come, for how thick they are: flesh gives */
const PRESS = 0.8;

/** a knee this low, metres, is knelt on, and its foot lies behind it; one that is higher than the other is let down by this at most */
const [KNEELS, EVENS] = [0.07, 0.015];
/** a hand this near to the floor, metres, is to touch it, where the body bears on its feet or knees */
const HAND_NEAR = 0.05;
/** Who stands and reaches the floor has their feet on it, and their arms give: held up by the hands the feet hung this high at most, and
 * the hips were at least so high, metres. (Who has them otherwise is on their hands.) */
const [HUNG, STANDS] = [0.065, 0.46];
/** Feet so far apart along the floor, metres, are both stood on, if the higher is no higher than the second. What was read from a picture can
 * be tipped over by 25 degrees, and the wider it stands, the surer it is that no leg is held out; whoever was recorded had their feet where
 * they are, but for a little. */
const STOOD_ON = { drawn: [[0.9, 0.52] as const, [0.7, 0.15] as const], recorded: [[0.7, 0.06] as const] };
/** A trunk as upright as the second of these, as how far up it goes, stays so, and the legs alone are turned; one that leans like the first
 * is turned with them. */
const UPRIGHT = [0.5, 0.85] as const;
/** what is no seat goes no further under the floor than this, metres */
const DEEPEST = 0.008;
/** and no joint is nearer to it than this, metres: a body folded up has skin that says nothing of where it is */
const BONE = 0.005;
/** Who lies on their front: their hips look down altogether, or this steeply with both thighs straight on from them (one who bends forward
 * from a seat has them ahead). As how far up the way ahead goes, and how far along the trunk the thighs do. */
const [FACE_DOWN, STEEPLY, STRAIGHT] = [-0.9, -0.5, -0.6];

const spun = (axis: V, angle: number): Q => {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
};

/** @returns lets a pose that sits down on the floor, in place, and then each of its legs, as far as the other lets it; and one that stands
 * on its feet. `drawn` is one that was read from a picture. */
export function resting(
  body: Body,
  limbs: ReturnType<typeof limbsOf>,
  /** keeps the joints to what they can do */
  range: (pose: Pose) => void,
): (pose: Pose, drawn: boolean) => void {
  const ends = endsOf(body);
  const partsOf = (which: RegExp) => ends.filter(({ name }) => which.test(name));
  const seat = partsOf(/^(root|spine0[45]|upperleg01)/);
  const under = { L: partsOf(/^(lowerleg|foot|toe).*\.L$/), R: partsOf(/^(lowerleg|foot|toe).*\.R$/) };
  const thigh = { L: partsOf(/^upperleg02\.L$/), R: partsOf(/^upperleg02\.R$/) };
  const shin = { L: partsOf(/^lowerleg.*\.L$/), R: partsOf(/^lowerleg.*\.R$/) };
  const foot = { L: partsOf(/^(foot|toe).*\.L$/), R: partsOf(/^(foot|toe).*\.R$/) };
  const hand = { L: partsOf(/^(wrist|finger|metacarpal).*\.L$/), R: partsOf(/^(wrist|finger|metacarpal).*\.R$/) };
  const at = (name: string): number => body.h.bones.indexOf(name);
  const [hips, chest] = [body.h.parents.indexOf(-1), at('spine01')];
  const knee = { L: at('lowerleg01.L'), R: at('lowerleg01.R') };
  function onFront(sk: Skeleton): boolean {
    const way = sk.wq[hips] as Q;
    const [ahead, up] = [turned(way, [0, 0, 1])[1], turned(way, [0, 1, 0])];
    const along = SIDES.map((side) => dot(unit(less(sk.wp[knee[side]] as V, sk.wp[limbs.foot[side].upper] as V)), up));
    return ahead < FACE_DOWN || (ahead < STEEPLY && Math.max(...along) < STRAIGHT);
  }
  /** the lowest skin of some parts, metres, and where it is */
  function lowestOf(parts: typeof ends, sk: Skeleton): V {
    let least: V = [0, Infinity, 0];
    for (const { mesh, placed } of parts) {
      skinned(mesh, sk, placed);
      for (let i = 0; i < placed.length; i += 3)
        if ((placed[i + 1] as number) < least[1]) least = [placed[i], placed[i + 1], placed[i + 2]] as V;
    }
    return least;
  }
  const bars = (side: Side) => {
    const { thigh: up, shin: low } = barsOf(side);
    return [up, low, [`foot.${side}`, `toe2-1.${side}`, 0.035] as const].map(
      ([from, to, thick]) => [at(from), at(to), thick] as const,
    );
  };
  const both = { L: bars('L'), R: bars('R') };
  /** how far each two parts of the two legs are from touching, metres */
  const apart = (sk: Skeleton): number[] =>
    both.L.flatMap(([a, b, one], i) =>
      // (the thighs meet at the hips always)
      both.R.flatMap(([c, d, other], j) =>
        i + j === 0 ? [] : [gap(sk.wp[a] as V, sk.wp[b] as V, sk.wp[c] as V, sk.wp[d] as V) - PRESS * (one + other)],
      ),
    );
  /** the pose with a joint, and all that it carries, turned about an axis */
  function swung(pose: Pose, upper: number, axis: V, angle: number): Pose {
    const sk = fk(body, pose);
    const parent = body.h.parents[upper] as number;
    const q = pose.q.slice();
    const above: Q = parent < 0 ? [0, 0, 0, 1] : (sk.wq[parent] as Q);
    q.set(qmul(undo(above), qmul(spun(axis, angle), sk.wq[upper] as Q)), 4 * upper);
    return { p: pose.p, q };
  }
  /** swing a leg about its hip, or what is under its knee about that, until the lowest of it is on the floor */
  function swing(pose: Pose, side: Side, joint: number, parts: typeof ends): void {
    let gone = 0;
    for (let k = 0; k < 6; k++) {
      const sk = fk(body, pose);
      const low = lowestOf(parts, sk);
      const off = low[1] + TOUCHES;
      if (Math.abs(off) < NEAR || (k === 0 && lowestOf(under[side], sk)[1] > HELD)) return;
      const arm = less(low, sk.wp[joint] as V);
      const flat: V = [arm[0], 0, arm[2]];
      if (long(flat) < 0.1) return;
      // (about the line across the way the leg goes, so that it goes down and not aside)
      const axis = unit(cross(flat, [0, 1, 0]));
      const wants = Math.max(-MOST - gone, Math.min(MOST - gone, -off / long(flat)));
      const was = apart(sk);
      // (as far as it goes without going into the other leg, or further into it than it was)
      let share = 1;
      let next = swung(pose, joint, axis, wants);
      for (; share > 0.05; share *= 0.6) {
        next = swung(pose, joint, axis, wants * share);
        if (apart(fk(body, next)).every((room, i) => room >= Math.min(0, was[i] as number) - 1e-4)) break;
      }
      if (share <= 0.05) return;
      pose.q.set(next.q);
      gone += wants * share;
    }
  }
  /** who kneels has both knees down, and the feet behind them; and hands that are as good as on the floor are on it */
  function kneel(pose: Pose): void {
    const sk = fk(body, pose);
    const knees = SIDES.map((side) => lowestOf(shin[side], sk)[1]);
    const knelt = SIDES.filter((side, i) => (knees[i] as number) < KNEELS && (sk.wp[knee[side]] as V)[1] < 2 * KNEELS);
    if (knelt.length === 2) {
      const even = Math.max(0, Math.min(EVENS, ((knees[0] as number) + (knees[1] as number)) / 2));
      pose.p = plus(pose.p, [0, -even, 0]);
    }
    for (const side of knelt) swing(pose, side, knee[side], foot[side]);
    for (const side of SIDES) {
      const now = fk(body, pose);
      const low = lowestOf(hand[side], now)[1];
      const limb = limbs.hand[side];
      if (low > NEAR && low < HAND_NEAR) reach(body, pose, limb, plus(now.wp[limb.end] as V, [0, -low, 0]), null);
    }
    range(pose);
  }
  /** have these hands on the floor, by the wrist and then by the arm: one that is straight down bends */
  function handsDown(pose: Pose, sides: readonly Side[]): void {
    handsOver(body, pose, limbs);
    for (let k = 0; k < 2; k++)
      for (const side of sides) {
        const sk = fk(body, pose);
        const limb = limbs.hand[side];
        const low = lowestOf(hand[side], sk)[1];
        if (Math.abs(low) > NEAR)
          reach(body, pose, limb, plus(sk.wp[limb.end] as V, [0, -low, 0]), sk.wq[limb.end] as Q);
      }
  }
  /** who stands wide stands on both feet */
  function standWide(pose: Pose, rule: readonly (readonly [wide: number, up: number])[]): void {
    const touched = SIDES.filter((side) => lowestOf(hand[side], fk(body, pose))[1] < HAND_NEAR);
    for (let k = 0; k < 4; k++) {
      const sk = fk(body, pose);
      const [one, other] = SIDES.map((side) => lowestOf(foot[side], sk)) as [V, V];
      const [low, high] = one[1] < other[1] ? [one, other] : [other, one];
      const flat: V = [high[0] - low[0], 0, high[2] - low[2]];
      const up = high[1] - low[1];
      if (k === 0 && (low[1] > HAND_NEAR || !rule.some(([wide, most]) => long(flat) > wide && up < most))) return;
      if (up < NEAR) break;
      const axis = unit(cross(flat, [0, 1, 0]));
      const angle = -Math.atan2(up, long(flat));
      const stays = ease(...UPRIGHT, unit(less(sk.wp[chest] as V, sk.wp[hips] as V))[1]);
      let next = swung(pose, hips, axis, angle * (1 - stays));
      for (const side of SIDES) next = swung(next, limbs.foot[side].upper, axis, angle * stays);
      pose.q.set(next.q);
      const now = fk(body, pose);
      pose.p = plus(pose.p, [0, -Math.min(...SIDES.map((side) => lowestOf(foot[side], now)[1])), 0]);
    }
    handsDown(pose, touched);
    range(pose);
    const now = fk(body, pose);
    pose.p = plus(pose.p, [0, -Math.min(...SIDES.map((side) => lowestOf(foot[side], now)[1])), 0]);
    handsDown(pose, touched);
  }
  /** who stands with the hands on the floor stands, and does not hang from them */
  function stand(pose: Pose): void {
    const sk = fk(body, pose);
    const [feet, hands] = [foot, hand].map((of) => lowestOf([...of.L, ...of.R], sk)[1]) as [number, number];
    // (one on a knee hangs from nothing)
    if (feet < NEAR || feet > HUNG || hands > NEAR || over(body, pose, sk).rest < feet - NEAR) return;
    const touched = SIDES.filter((side) => lowestOf(hand[side], sk)[1] < HAND_NEAR);
    pose.p = plus(pose.p, [0, -feet, 0]);
    handsDown(pose, touched);
  }
  /** let one who sits down by how high their seat is, and then their legs */
  function sit(pose: Pose, seatHigh: number): void {
    pose.p = plus(pose.p, [0, -seatHigh - PRESSED, 0]);
    // (the one that is lower first: the other may lie on it. Then once more, as each makes room)
    for (let k = 0; k < 2; k++) {
      const sk = fk(body, pose);
      const order = SIDES.toSorted((a, b) => lowestOf(under[a], sk)[1] - lowestOf(under[b], sk)[1]);
      for (const side of order) swing(pose, side, limbs.foot[side].upper, [...under[side], ...thigh[side]]);
      range(pose);
    }
    handsOver(body, pose, limbs);
  }
  return (pose, drawn) => {
    const was: Pose = { p: pose.p, q: pose.q.slice() };
    const sk = fk(body, pose);
    const high = lowestOf(seat, sk)[1];
    const sits = pose.p[1] <= HIPS && high <= SEAT_NEAR && !onFront(sk);
    if (sits) sit(pose, high);
    else if (!onFront(sk)) kneel(pose);
    if (pose.p[1] > STANDS) {
      stand(pose);
      standWide(pose, drawn ? STOOD_ON.drawn : STOOD_ON.recorded);
    }
    // (what is still too far under the floor raises it all. Where that leaves it no lower than it was, as with one who lies or squats on
    // their toes, it was on the floor already)
    const now = fk(body, pose);
    const bone = Math.min(...now.wp.map((place) => place[1]));
    const deep = Math.max(over(body, pose, now).under - DEEPEST, BONE - bone);
    if (deep > 0) pose.p = plus(pose.p, [0, deep, 0]);
    if (sits && deep > 0 && lowestOf(seat, fk(body, pose))[1] > high - DEEPEST) Object.assign(pose, was);
  };
}
