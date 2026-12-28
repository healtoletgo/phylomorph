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
import { turnOf, type Variation, varied, wayOf } from './variation.ts';

/** the parts that people move at their own times; the `turn` is of the whole body about the vertical, the `place` where its hips are */
export const GROUPS = ['turn', 'place', 'hips', 'trunk', 'head', 'thigh', 'shin', 'arm', 'forearm', 'hand'] as const;
export type Part = (typeof GROUPS)[number];
/** How people go, learned from many of their moves. */
export interface Way {
  /** seconds = `one` × (degrees / 30) ^ `grows` */
  time: { one: number; grows: number };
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
  variation: Variation<Part>;
}
/** What was learned (library/rules.json): how everybody goes, and the people of each source, who differ by their art. */
export interface Rules extends Way {
  format: 'rules 2';
  sources: Record<string, Way>;
}
/** a metre up or down is as far as so many degrees: to the floor and back takes a person their time */
const DOWN = 160;
/** a foot this near to where it goes stays where it is, metres */
const STAYS = 0.05;
/** how high a foot on its way clears the floor, metres */
const CLEARS = 0.05;

/** hands lower than this bear the body, and nearer each other than this are together, metres */
const BEARS = 0.12;
const MEET = 0.16;
/** a leg this much of its length from hip to ankle is as straight as it goes by straying */
const STRAIGHT = 0.975;
/** the joints that stray to the side of their way, by the part whose they are; those of one row stray as one */
export const STRAYS: readonly (readonly [part: Part, bones: readonly string[]])[] = [
  ['hips', ['root']],
  ['head', ['neck01', 'neck02', 'neck03', 'head']],
  ...SIDES.flatMap((side) => [
    ['thigh', [`upperleg01.${side}`]] as const,
    ['arm', [`upperarm01.${side}`]] as const,
    ['hand', [`wrist.${side}`]] as const,
  ]),
];

/** The middle of the trunk, which is what strays from its place: people's hips and chest go to opposite sides of it when they lean,
 * so that it goes least. (Were it the hips, each lean would swing the head.) */
export const trunkOf = (body: Body): ((sk: Skeleton) => V) => {
  const [low, high] = ['root', 'neck01'].map((name) => body.h.bones.indexOf(name)) as [number, number];
  return (sk) => mix(sk.wp[low] as V, sk.wp[high] as V, 0.5);
};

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
export function router(body: Body, learned: Rules) {
  const shape = shaper(body);
  const limbs = limbsOf(body, standing(body).wp);
  const parts = body.h.bones.map(partOf);
  const root = body.h.parents.indexOf(-1);
  const trunk = trunkOf(body);
  const strays = STRAYS.map(([part, bones]) => [part, bones.map((bone) => body.h.bones.indexOf(bone))] as const);
  const wrists = SIDES.map((side) => body.h.bones.indexOf(`wrist.${side}`)) as [number, number];

  function stepsOf(rules: Way, a: Skeleton, b: Skeleton): Stepping[] {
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
   * stopped at: the body is on its way there from the start, or still at the end. A seed picks one of the many ways a person might
   * go; without one it is the usual way. `sources` are those the pose comes from: the body goes as their people do, the first of them
   * that enough people were seen in. */
  return function route(
    from: Pose,
    to: Pose,
    {
      passes = {},
      seed,
      sources = [],
    }: { passes?: { from?: boolean; to?: boolean }; seed?: number | undefined; sources?: readonly string[] } = {},
  ): Route {
    const rules = sources.map((source) => learned.sources[source]).find(Boolean) ?? learned;
    const [a, b] = [fk(body, from), fk(body, to)];
    const [shapeA, shapeB] = [shape(a), shape(b)] as [Shape, Shape];
    const far = between(shapeA, shapeB);
    const steps = stepsOf(rules, a, b);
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
    const usually =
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
    const own = seed === undefined ? null : varied(rules.variation, GROUPS, seed);
    const order = own
      ? (Object.fromEntries(
          GROUPS.map((part) => [part, own.ordered(part, (share) => along(usually[part], share))]),
        ) as typeof usually)
      : usually;
    const [handsA, handsB] = [a, b].map((sk) => wrists.map((i) => sk.wp[i] as V)) as [[V, V], [V, V]];
    // (hands that bear the body stay where they are, and hands that are together stay so)
    const borne = [0, 1].some((k) => (handsA[k] as V)[1] < BEARS && (handsB[k] as V)[1] < BEARS);
    const joined = [handsA, handsB].every(([l, r]) => long(less(l, r)) < MEET);
    const aside =
      own && !borne
        ? strays.flatMap(([part, bones], k) => {
            if (joined && (part === 'arm' || part === 'hand')) return [];
            const i = bones[0] as number;
            const [q, r] = [from.q, to.q].map((all) => [...all.subarray(4 * i, 4 * i + 4)] as unknown as Q) as [Q, Q];
            return [{ bones, at: own.aside(part, k + 1, wayOf(qmul(undo(q), r))) }];
          })
        : [];
    const wanders = own && !borne ? own.aside('place', 0, less(trunk(b), trunk(a))) : null;
    /** How far down hips that stray have to come, metres, for the legs that are planted: they keep their knees a little bent, or as
     * straight as they usually are by then. (A knee that comes to be straight all at once would snap.) */
    const above = (sk: Skeleton, share: number, by: V, strayed: V): number =>
      Math.max(
        0,
        ...steps.map(({ side, from: was, to: is, when }) => {
          const limb = limbs.foot[side];
          const [downA, downB] = [was.toe[1] < 0.06, is.toe[1] < 0.06];
          if (!downA || !downB) return 0;
          const s = when ? ease(when[0], when[1], share) : share;
          const hip = less(sk.wp[limb.upper] as V, mix(was.ankle, is.ankle, s));
          const most = Math.max(STRAIGHT * (limb.lengths[0] + limb.lengths[1]), long(plus(hip, by)));
          const [x, y, z] = plus(hip, strayed);
          const left = most ** 2 - x * x - z * z;
          return left > 0 ? y - Math.sqrt(left) : 0;
        }),
      );
    const at = (share: number): Pose => {
      if (share <= 0) return from;
      if (share >= 1) return to;
      const way = Object.fromEntries(
        GROUPS.map((part) => {
          return [part, passing(along(order[part], share), share)];
        }),
      ) as Record<Part, number>;
      const pose: Pose = { p: from.p, q: new Float32Array(from.q.length) };
      parts.forEach((part, i) => {
        pose.q.set(slerped(from.q, to.q, i, way[part]), 4 * i);
      });
      pose.q.set(qmul(about(turn * way.turn), slerp(rootA, unturned, way.hips)), 4 * root);
      const upright = [...pose.q.subarray(4 * root, 4 * root + 4)] as unknown as Q;
      for (const { bones, at: off } of aside) {
        const stray = turnOf(off(share));
        for (const i of bones) pose.q.set(qmul([...pose.q.subarray(4 * i, 4 * i + 4)] as unknown as Q, stray), 4 * i);
      }
      let hips = mix(hipsA, hipsB, way.place);
      if (wanders) {
        const sk = fk(body, pose);
        const by = less(hips, sk.wp[root] as V);
        // (the hips go to the other side of the trunk's middle as it leans)
        const up = less(trunk(sk), sk.wp[root] as V);
        const leant = less(up, turned(qmul(upright, undo(sk.wq[root] as Q)), up));
        const off = less(wanders(share), leant);
        // (nobody rises off a leg)
        hips = plus(plus(hips, off), [0, -above(sk, share, by, plus(by, off)), 0]);
      }
      pose.p = plus(pose.p, less(hips, fk(body, pose).wp[root] as V));
      const now = fk(body, pose);
      for (const step of steps) {
        const { side, from: was, to: is, when } = step;
        const free = now.wp[limbs.foot[side].end] as V;
        const [downA, downB] = [was.toe[1] < 0.06, is.toe[1] < 0.06];
        if (!downA && !downB) continue;
        const s = when
          ? ease(when[0], when[1], share + along(order.shin, share) - along(usually.shin, share))
          : way.shin;
        const q = slerp(was.q, is.q, s);
        // (a foot turns and rises about its toes, which are what stays)
        const [heelA, heelB] = [was, is].map((foot) => turned(undo(foot.q), less(foot.ankle, foot.toe))) as [V, V];
        const place = plus(mix(was.toe, is.toe, s), turned(q, mix(heelA, heelB, s)));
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
        const held = now.wq[limbs.foot[side].end] as Q;
        const [hingeA, hingeB] = hinges[steps.indexOf(step)] as [V, V];
        // (turned from the one to the other: mixed, two that are nearly opposite would change over in one frame)
        const bends = turned(slerp([0, 0, 0, 1], turnTo(hingeA, hingeB), way.thigh), hingeA);
        const hinge = turned(now.wq[limbs.foot[side].upper] as Q, bends);
        reach(body, pose, limbs.foot[side], goal, slerp(held, downA && downB ? q : downA ? was.q : is.q, holds), hinge);
      }
      lifted(body, [pose], limbs, [0]);
      return pose;
    };
    return { seconds: usual * (own?.time ?? 1), far: whole, at };
  };
}
