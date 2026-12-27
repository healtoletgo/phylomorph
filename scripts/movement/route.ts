// How our body goes from any pose to any other: the way people were found to (learn.ts). Each part starts and ends when it does in
// people, a foot that has somewhere to go steps there while the other bears the body, and what is planted stays.
import { type Body, fk, type Pose, type Skeleton } from '../../src/arising/body.ts';
import {
  ease,
  less,
  long,
  mix,
  plus,
  type Q,
  qmul,
  slerp,
  times,
  turned,
  turnTo,
  undo,
  type V,
} from '../../src/arising/turns.ts';
import { hingeOf, lifted, limbsOf, reach, standing } from './contacts.ts';
import { SIDES, type Side } from './points.ts';
import { between, facing, type Shape, shaper } from './shape.ts';

/** the parts that people move at their own times; the `turn` is of the whole body about the vertical, the `place` where its hips are */
export const GROUPS = ['turn', 'place', 'hips', 'trunk', 'head', 'thigh', 'shin', 'arm', 'forearm', 'hand'] as const;
export type Part = (typeof GROUPS)[number];
/** What was learned, from many people's moves (library/rules.json). */
export interface Rules {
  format: 'rules 1';
  /** seconds = `one` × (degrees / 30) ^ `grows`; four people in five are between `quick` and `slow` times that */
  time: { one: number; grows: number; quick: number; slow: number };
  /** how far each part is on its way at even times through a move, 0 to 1: with both feet where they are, and with a foot that goes */
  order: Record<'still' | 'going', Record<Part, number[]>>;
  /** a step: when the foot leaves and comes down, as shares of the move, for the first or only foot and for the second; how
   * high the toes go, metres, for a metre gone, and at least and at most */
  step: {
    only: [number, number];
    first: [number, number];
    second: [number, number];
    high: [number, number, number];
  };
}
/** a metre up or down is as far as so many degrees: to the floor and back takes a person their time */
const DOWN = 160;
/** a foot this near to where it goes stays where it is, metres */
const STAYS = 0.05;
/** how high a foot on its way clears the floor, metres */
const CLEARS = 0.05;

/** how much of its speed a body keeps through a pose it passes */
const PASSES = 0.7;

const partOf = (bone: string): Part => {
  if (/^(neck|head)/.test(bone)) return 'head';
  if (/^(spine|clavicle|shoulder|breast|scapula)/.test(bone)) return 'trunk';
  if (/^(pelvis|upperleg)/.test(bone)) return 'thigh';
  if (/^(lowerleg|foot|toe)/.test(bone)) return 'shin';
  if (/^upperarm/.test(bone)) return 'arm';
  if (/^lowerarm/.test(bone)) return 'forearm';
  if (/^(wrist|finger|metacarpal)/.test(bone)) return 'hand';
  return 'hips';
};
/** a curve at a share of its length, smooth between the numbers it is given by */
const along = (curve: readonly number[], share: number): number => {
  const x = Math.max(0, Math.min(1, share)) * (curve.length - 1);
  const i = Math.min(curve.length - 2, Math.floor(x));
  const u = x - i;
  const [b, c] = [curve[i] as number, curve[i + 1] as number];
  const [a, d] = [curve[i - 1] ?? b, curve[i + 2] ?? c];
  const [m, n] = [(c - a) / 2, (d - b) / 2];
  return b + u * (m + u * (3 * (c - b) - 2 * m - n + u * (2 * (b - c) + m + n)));
};
const about = (yaw: number): Q => [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
const flat = (v: V): V => [v[0], 0, v[2]];
/** the nearer way round from one heading to another */
const round = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** a pose turned about the vertical through a place, and moved */
export function moved(body: Body, pose: Pose, yaw: number, centre: V, by: V): Pose {
  const root = body.h.parents.indexOf(-1);
  const turn = about(yaw);
  const q = Float32Array.from(pose.q);
  q.set(qmul(turn, [...pose.q.subarray(4 * root, 4 * root + 4)] as unknown as Q), 4 * root);
  const at = fk(body, pose).wp[root] as V;
  const to = plus(plus(centre, turned(turn, less(at, centre))), by);
  return { p: plus(pose.p, less(to, at)), q };
}
const feetOf = (sk: Skeleton, body: Body, side: Side): { ankle: V; toe: V; q: Q } => ({
  ankle: sk.wp[body.h.bones.indexOf(`foot.${side}`)] as V,
  toe: sk.wp[body.h.bones.indexOf(`toe2-1.${side}`)] as V,
  q: sk.wq[body.h.bones.indexOf(`foot.${side}`)] as Q,
});
/** Set `to` down beside `from` so that a person gets there with the fewest steps and the least turning: with one of its feet, or
 * the middle of both, where that of `from` is. */
export function beside(body: Body, from: Pose, to: Pose): Pose {
  const [a, b] = [fk(body, from), fk(body, to)];
  const heading = (sk: Skeleton, sides: readonly Side[]): number => {
    if (sides.length > 1) return facing(body, sk);
    const foot = feetOf(sk, body, sides[0] as Side);
    const way = less(foot.toe, foot.ankle);
    return Math.atan2(way[0], way[2]);
  };
  const spot = (sk: Skeleton, sides: readonly Side[]): V =>
    flat(
      times(
        sides.map((side) => feetOf(sk, body, side).toe).reduce((x, y) => plus(x, y)),
        1 / sides.length,
      ),
    );
  let [best, least] = [to, Infinity];
  for (const sides of [['L'], ['R'], ['L', 'R']] as const) {
    // (a foot in the air is nothing to stand by)
    if (sides.some((side) => feetOf(a, body, side).toe[1] > 0.08 || feetOf(b, body, side).toe[1] > 0.08)) {
      if (sides.length === 1) continue;
    }
    const centre = spot(b, sides);
    const set = moved(body, to, round(heading(b, sides), heading(a, sides)), centre, less(spot(a, sides), centre));
    const now = fk(body, set);
    const gone = SIDES.map((side) => long(flat(less(feetOf(now, body, side).toe, feetOf(a, body, side).toe))));
    const turns = Math.abs(round(facing(body, a), facing(body, now)));
    const cost = gone.reduce((sum, far) => sum + far + (far > STAYS ? 0.15 : 0), 0) + 0.25 * turns;
    if (cost < least) [best, least] = [set, cost];
  }
  return best;
}
export interface Route {
  seconds: number;
  /** degrees from one pose to the other */
  far: number;
  /** the body a share of the time through */
  at: (share: number) => Pose;
}
interface Stepping {
  side: Side;
  from: ReturnType<typeof feetOf>;
  to: ReturnType<typeof feetOf>;
  /** when it is off the floor, shares of the move; none: it stays */
  when: [number, number] | null;
  far: number;
}
export function router(body: Body, rules: Rules) {
  const shape = shaper(body);
  const limbs = limbsOf(body, standing(body).wp);
  const parts = body.h.bones.map(partOf);
  const root = body.h.parents.indexOf(-1);

  function stepsOf(a: Skeleton, b: Skeleton): Stepping[] {
    const feet = SIDES.map((side): Stepping => {
      const [from, to] = [feetOf(a, body, side), feetOf(b, body, side)];
      return { side, from, to, when: null, far: long(flat(less(to.toe, from.toe))) };
    });
    const down = ({ from, to }: Stepping): boolean => from.toe[1] < 0.06 && to.toe[1] < 0.06;
    const go = feet.filter((foot) => down(foot) && foot.far > STAYS).sort((x, y) => y.far - x.far);
    if (go.length === 1) (go[0] as Stepping).when = rules.step.only;
    else if (go.length === 2) {
      // (the foot that the body leaves goes first: the one further from where the hips will be)
      const goal = flat(b.wp[root] as V);
      go.sort((x, y) => long(less(flat(y.from.toe), goal)) - long(less(flat(x.from.toe), goal)));
      (go[0] as Stepping).when = rules.step.first;
      (go[1] as Stepping).when = rules.step.second;
    }
    return feet;
  }
  /** from one pose to another that stands where it is to stand (`beside`), in the time people take. A pose it only passes is not
   * stopped at: the body is on its way there from the start, or still at the end. */
  return function route(from: Pose, to: Pose, passes: { from?: boolean; to?: boolean } = {}): Route {
    const [a, b] = [fk(body, from), fk(body, to)];
    const [shapeA, shapeB] = [shape(a), shape(b)] as [Shape, Shape];
    const far = between(shapeA, shapeB);
    const steps = stepsOf(a, b);
    const turn = round(facing(body, a), facing(body, b));
    const gone = Math.max(...steps.map((step) => step.far));
    // (a turn, a stride and going down are ways to go as well as a change of shape)
    const down = Math.abs((b.wp[root] as V)[1] - (a.wp[root] as V)[1]);
    const whole = Math.hypot(far, (Math.abs(turn) * 180) / Math.PI / 3, 40 * gone, DOWN * down);
    const usual = rules.time.one * (Math.max(whole, 3) / 30) ** rules.time.grows;
    const [hipsA, hipsB] = [a.wp[root] as V, b.wp[root] as V];
    const [rootA, rootB] = [a.wq[root] as Q, b.wq[root] as Q];
    const unturned = qmul(about(-turn), rootB);
    const slerped = (q: Pose['q'], r: Pose['q'], i: number, share: number): Q =>
      slerp(
        [...q.subarray(4 * i, 4 * i + 4)] as unknown as Q,
        [...r.subarray(4 * i, 4 * i + 4)] as unknown as Q,
        share,
      );
    const order =
      rules.order[
        steps.every(({ from: was, to: is, when }) => !when && was.toe[1] < 0.06 && is.toe[1] < 0.06) ? 'still' : 'going'
      ];
    const passing = (way: number, share: number): number => {
      const lets = (passes.from ? 1 - share : 0) + (passes.to ? share : 0);
      return way + PASSES * lets * (share - way);
    };
    // (which way each knee bends, by its thigh: carried from the one pose to the other, as one nearly straight on the way cannot say)
    const hinges = steps.map(({ side }) =>
      [a, b].map((sk) => turned(undo(sk.wq[limbs.foot[side].upper] as Q), hingeOf(sk, limbs.foot[side]))),
    ) as [V, V][];
    const at = (share: number): Pose => {
      if (share <= 0) return from;
      if (share >= 1) return to;
      const way = Object.fromEntries(GROUPS.map((part) => [part, passing(along(order[part], share), share)])) as Record<
        Part,
        number
      >;
      const pose: Pose = { p: from.p, q: new Float32Array(from.q.length) };
      parts.forEach((part, i) => {
        pose.q.set(slerped(from.q, to.q, i, way[part]), 4 * i);
      });
      pose.q.set(qmul(about(turn * way.turn), slerp(rootA, unturned, way.hips)), 4 * root);
      const hips = mix(hipsA, hipsB, way.place);
      pose.p = plus(pose.p, less(hips, fk(body, pose).wp[root] as V));
      const now = fk(body, pose);
      for (const step of steps) {
        const { side, from: was, to: is, when } = step;
        const free = now.wp[limbs.foot[side].end] as V;
        const [downA, downB] = [was.toe[1] < 0.06, is.toe[1] < 0.06];
        if (!downA && !downB) continue;
        const s = when ? ease(when[0], when[1], share) : way.shin;
        const place = mix(was.ankle, is.ankle, s);
        const q = slerp(was.q, is.q, s);
        const [low, least, most] = rules.step.high;
        const high = when ? Math.min(most, Math.max(least, low * step.far)) * 4 * s * (1 - s) : 0;
        // (a foot that goes up, or comes down, leaves its place or finds it as the move begins or ends)
        const holds = downA && downB ? 1 : downA ? 1 - ease(0, 0.3, way.shin) : ease(0.7, 1, way.shin);
        const bound = downA && downB ? place : downA ? was.ankle : is.ankle;
        const goal = mix(free, plus(bound, [0, high, 0]), holds);
        // (a foot off its place is off the floor: it lifts before it goes, and comes down when it is there)
        if (!(downA && downB)) {
          const clears = bound[1] + Math.min(CLEARS, 0.8 * long(flat(less(goal, bound))));
          goal[1] += Math.max(0, clears - goal[1]) * ease(0, 0.2, share) * (1 - ease(0.8, 1, share));
        }
        const own = now.wq[limbs.foot[side].end] as Q;
        const [hingeA, hingeB] = hinges[steps.indexOf(step)] as [V, V];
        // (turned from the one to the other: mixed, two that are nearly opposite would change over in one frame)
        const bends = turned(slerp([0, 0, 0, 1], turnTo(hingeA, hingeB), way.thigh), hingeA);
        const hinge = turned(now.wq[limbs.foot[side].upper] as Q, bends);
        reach(body, pose, limbs.foot[side], goal, slerp(own, downA && downB ? q : downA ? was.q : is.q, holds), hinge);
      }
      lifted(body, [pose], limbs, [0]);
      return pose;
    };
    return { seconds: usual, far: whole, at };
  };
}
