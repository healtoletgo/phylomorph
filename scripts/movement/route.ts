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
import { arming, armTime } from './arms.ts';
import { SIDES, type Side } from './points.ts';
import { hingeOf, limbsOf, reach, standing } from './reach.ts';
import { type Rolling, rolledTo, rolling } from './rolls.ts';
import { between, facing, type Shape, shaper } from './shape.ts';
import { turnOf, type Variation, varied, wayOf } from './variation.ts';
import { goingBy, type Went } from './went.ts';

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
/** A step, by shares of its own time: the heel comes up, then the foot is off the floor before it goes, and it is there before it comes down.
 * @returns how far it has gone, how much of its height it has, and how far it is pitched, toes down, radians, for a long step */
function stepping(u: number): { gone: number; up: number; pitch: number } {
  return {
    gone: ease(0.12, 0.92, u),
    up: ease(0.02, 0.3, u) * (1 - ease(0.7, 1, u)),
    pitch: 0.5 * ease(0, 0.22, u) * (1 - ease(0.25, 0.65, u)) - 0.16 * ease(0.6, 0.85, u) * (1 - ease(0.88, 1, u)),
  };
}
/** a step this far is a long one; a foot that steps goes at least so high, metres */
const [STRIDE, LIFTS] = [0.5, 0.022];
/** and a long one higher by up to this, metres, all of it from the second of these on: between what recorded people do, most of whom glide,
 * and twice that, which Kimodo does */
const [LONG_LIFTS, LONG] = [0.1, [0.4, 1] as const];
/** toes this low at an end are of a foot that stands there on its heel or its edge, metres */
const NEARLY = 0.15;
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
const between1 = (a: number, b: number, share: number): number => a + (b - a) * share;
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
/** the hips are turned over nearly altogether where the turn that is left has less than this for its part about the vertical and its real part */
const UPSIDE_DOWN = 0.3;
/** The turn that has `to` face as `from` does: after it the hips go from the one to the other with no turn about the vertical. One who rolls
 * over, or back until the feet are behind the head, or up into a handstand, does not turn round. Turned over altogether that says nothing,
 * and the line through the hips keeps its heading. */
function facingAs(body: Body, a: Skeleton, b: Skeleton): number {
  const root = body.h.bones.indexOf('root');
  const [was, is] = [a.wq[root], b.wq[root]] as [Q, Q];
  // (onto the shoulders and off them it rolls straight back or forward)
  const rolls = rollsOf(body);
  const [aheadA, aheadB] = [rolls.ahead(a), rolls.ahead(b)];
  if (aheadA && aheadB && (rolls.isOn(a) || rolls.isOn(b)))
    return round(Math.atan2(aheadB[0], aheadB[2]), Math.atan2(aheadA[0], aheadA[2]));
  const [, y, , w] = qmul(is, undo(was));
  if (Math.hypot(y, w) > UPSIDE_DOWN) return round(2 * Math.atan2(y, w), 0);
  const [from, to] = [was, is].map((q) => turned(q, [1, 0, 0])) as [V, V];
  return round(Math.atan2(to[0], to[2]), Math.atan2(from[0], from[2]));
}
const ROLLS = new WeakMap<Body, Rolling>();
/** how a body is rolled back, worked out once for each body */
export function rollsOf(body: Body): Rolling {
  const rolls = ROLLS.get(body) ?? rolling(body, standing(body));
  ROLLS.set(body, rolls);
  return rolls;
}
/** Set `to` down beside `from`: facing the same way, as nobody turns for no reason, and with one of its feet, or the middle of both, where
 * that of `from` is, whichever takes the fewest steps. */
export function beside(body: Body, from: Pose, to: Pose): Pose {
  const [a, b] = [fk(body, from), fk(body, to)];
  const turn = facingAs(body, a, b);
  // (one who rolls onto the shoulders, or off them, has the back where it is, and not the feet)
  const rolls = rollsOf(body);
  const [lies, lands] = [a, b].map(rolls.shoulders) as [V | null, V | null];
  if (lies && lands && (rolls.isOn(a) || rolls.isOn(b))) return moved(body, to, turn, lands, less(lies, lands));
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
    const set = moved(body, to, turn, centre, less(spot(a, sides), centre));
    const now = fk(body, set);
    const gone = SIDES.map((side) => long(flat(less(feetOf(now, body, side).toe, feetOf(a, body, side).toe))));
    const cost = gone.reduce((sum, far) => sum + far + (far > STAYS ? 0.15 : 0), 0);
    if (cost < least) [best, least] = [set, cost];
  }
  return best;
}
/** A pose with each foot that has nowhere to go set down just where that foot stands: over many poses on the way, feet that each went a
 * few centimetres along the floor would slide far. */
export function planter(body: Body): (from: Pose, to: Pose) => Pose {
  const limbs = limbsOf(body, standing(body).wp);
  return (from, to) => {
    const [a, b] = [fk(body, from), fk(body, to)];
    const pose = { p: to.p, q: Float32Array.from(to.q) };
    for (const side of SIDES) {
      const [was, is] = [feetOf(a, body, side), feetOf(b, body, side)];
      if (was.toe[1] >= 0.06 || is.toe[1] >= 0.06 || long(flat(less(is.toe, was.toe))) > STAYS) continue;
      reach(body, pose, limbs.foot[side], plus(is.ankle, flat(less(was.toe, is.toe))), is.q);
    }
    return pose;
  };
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
/** which feet have somewhere to go, and when each goes */
function stepsOf(body: Body, rules: Way, a: Skeleton, b: Skeleton, went?: Went): Stepping[] {
  const feet = SIDES.map((side): Stepping => {
    const [from, to] = [feetOf(a, body, side), feetOf(b, body, side)];
    return { side, from, to, when: null, far: long(flat(less(to.toe, from.toe))) };
  });
  const down = ({ from, to }: Stepping): boolean => from.toe[1] < 0.06 && to.toe[1] < 0.06;
  const go = feet.filter((foot) => down(foot) && foot.far > STAYS).sort((x, y) => y.far - x.far);
  if (went) for (const foot of go) foot.when = went.steps[foot.side === 'L' ? 0 : 1] ?? rules.step.only;
  else if (go.length === 1) (go[0] as Stepping).when = rules.step.only;
  else if (go.length === 2) {
    // (the foot that the body leaves goes first: the one further from where the hips will be)
    const goal = flat(b.wp[body.h.parents.indexOf(-1)] as V);
    go.sort((x, y) => long(less(flat(y.from.toe), goal)) - long(less(flat(x.from.toe), goal)));
    (go[0] as Stepping).when = rules.step.first;
    (go[1] as Stepping).when = rules.step.second;
  }
  return feet;
}
/** Before a foot leaves the floor the hips go toward the other one, and back when it is down: a share of the way to it that is `goes` for each
 * metre the step is long and `most` at the most, and up by so much, metres. (Recorded hips, in 376 moves of one step: 0.04 of the way
 * for steps of 5 to 10 cm, 0.1 for 10 to 35 and 0.2 for longer ones.) */
const OVER = { goes: 0.4, most: 0.2, rises: 0.012 };
/** where the hips are for the steps there are at a share of the way */
function overFeet(steps: readonly Stepping[], share: number, hips: V): V {
  let to = hips;
  steps.forEach(({ when, far }, k) => {
    const other = steps[1 - k] as Stepping;
    if (!when || other.from.toe[1] >= 0.06 || other.to.toe[1] >= 0.06) return;
    const [leaves, lands] = when;
    const over =
      ease(Math.max(0, leaves - 0.3), leaves + 0.08, share) *
      (1 - ease(lands - 0.12, Math.min(1, lands + 0.25), share));
    // (the other foot stands where it is by then: where it was if it goes after, where it goes if it went before)
    const stands = other.when && other.when[0] < leaves ? other.to : other.from;
    const under = mix(stands.ankle, stands.toe, 0.4);
    to = plus(to, [under[0] - hips[0], 0, under[2] - hips[2]], Math.min(OVER.most, OVER.goes * far) * over);
    to = plus(to, [0, OVER.rises * over * Math.min(1, far / 0.2), 0]);
  });
  return to;
}
/** Where a foot's ankle goes at a share of the way, and how the foot is turned; null for one that is on the floor at neither end.
 * @param free where the leg has it of itself, turned as `held` @param later how much later its step is than usual
 * @param shin how far the leg is on its way @param rises how high a step goes (`Way.step.high`) */
function footAt(
  { from: was, to: is, when, far }: Stepping,
  free: V,
  held: Q,
  share: number,
  later: number,
  shin: number,
  [low, least, most]: Way['step']['high'],
): { goal: V; turn: Q } | null {
  const [downA, downB] = [was.toe[1] < 0.06, is.toe[1] < 0.06];
  if (!downA && !downB) return null;
  const lift = when ? stepping((share + later - when[0]) / (when[1] - when[0])) : null;
  const s = lift ? lift.gone : shin;
  const pitch = (lift?.pitch ?? 0) * Math.min(1, far / STRIDE);
  const q = qmul(slerp(was.q, is.q, s), [Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2)]);
  // (a foot turns and rises about its toes, which are what stays)
  const [heelA, heelB] = [was, is].map((foot) => turned(undo(foot.q), less(foot.ankle, foot.toe))) as [V, V];
  const place = plus(mix(was.toe, is.toe, s), turned(q, mix(heelA, heelB, s)));
  const high = lift
    ? (Math.min(most, Math.max(least, LIFTS, low * far)) + LONG_LIFTS * ease(...LONG, far)) * lift.up
    : 0;
  // (a foot that goes up, or comes down, leaves its place or finds it as the move begins or ends)
  const holds = downA && downB ? 1 : downA ? 1 - ease(0, 0.3, shin) : ease(0.7, 1, shin);
  const bound = downA && downB ? place : downA ? was.ankle : is.ankle;
  const goal = mix(free, plus(bound, [0, high, 0]), holds);
  // (a foot off its place is off the floor: it lifts before it goes, and comes down when it is there)
  if (!(downA && downB)) {
    const clears = bound[1] + Math.min(CLEARS, 0.8 * long(flat(less(goal, bound))));
    goal[1] += Math.max(0, clears - goal[1]) * ease(0, 0.2, share) * (1 - ease(0.8, 1, share));
    if ((downA ? is : was).toe[1] < NEARLY)
      goal[1] += LONG_LIFTS * ease(...LONG, far) * ease(0.1, 0.45, share) * (1 - ease(0.55, 0.9, share));
  }
  return { goal, turn: slerp(held, downA && downB ? q : downA ? was.q : is.q, holds) };
}
/** how a body is to go from one pose to another (`router`) */
interface Going {
  passes?: { from?: boolean; to?: boolean };
  seed?: number | undefined;
  sources?: readonly string[];
  /** the way people were recorded going there, if they were, and the bones that it is told by */
  went?: Went | undefined;
  toldBy?: readonly string[];
  /** whether that is a way between two others like these: it takes no less than people do to go so far */
  lent?: boolean;
}
export function router(body: Body, learned: Rules) {
  const shape = shaper(body);
  const limbs = limbsOf(body, standing(body).wp);
  const parts = body.h.bones.map(partOf);
  const arms = arming(body);
  /** whose arm a bone is of, if it is of one */
  const sides = body.h.bones.map((bone, i): Side | null =>
    ['arm', 'forearm', 'hand'].includes(parts[i] as Part) ? (bone.endsWith('.L') ? 'L' : 'R') : null,
  );
  const root = body.h.parents.indexOf(-1);
  const trunk = trunkOf(body);
  const rolls = rollsOf(body);
  const strays = STRAYS.map(([part, bones]) => [part, bones.map((bone) => body.h.bones.indexOf(bone))] as const);
  const wrists = SIDES.map((side) => body.h.bones.indexOf(`wrist.${side}`)) as [number, number];

  /** from one pose to another that stands where it is to stand (`beside`), in the time people take. A pose it only passes is not
   * stopped at: the body is on its way there from the start, or still at the end. A seed picks one of the many ways a person might
   * go; without one it is the usual way. `sources` are those the pose comes from: the body goes as their people do, the first of them
   * that enough people were seen in. */
  return function route(
    from: Pose,
    to: Pose,
    { passes = {}, seed, sources = [], went, toldBy = [], lent = false }: Going = {},
  ): Route {
    const rules = sources.map((source) => learned.sources[source]).find(Boolean) ?? learned;
    const [a, b] = [fk(body, from), fk(body, to)];
    const [shapeA, shapeB] = [shape(a), shape(b)] as [Shape, Shape];
    const far = between(shapeA, shapeB);
    const steps = stepsOf(body, rules, a, b, went);
    const asSeen = went && goingBy(body, went, toldBy, from, to);
    // (turned over altogether, which way a body faces says nothing: it only rolls)
    const back = rolls.between(a, b);
    const turn = back === null ? round(facing(body, a), facing(body, b)) : 0;
    const gone = Math.max(...steps.map((step) => step.far));
    // (a turn, a stride and going down are ways to go as well as a change of shape)
    const down = rolls.travels(a, b);
    const over = Math.max((Math.abs(turn) * 180) / Math.PI, Math.abs(back ?? 0));
    const whole = Math.hypot(far, over / 3, 40 * gone, DOWN * down);
    const usual = rules.time.one * (Math.max(whole, 3) / 30) ** rules.time.grows;
    const [hipsA, hipsB] = [a.wp[root] as V, b.wp[root] as V];
    const [rootA, rootB] = [a.wq[root] as Q, b.wq[root] as Q];
    const unturned = qmul(about(-turn), rootB);
    const rolled = back === null ? null : rolledTo(rootA, rootB, back);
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
    // (each arm goes in its own time, but on a way that goes on)
    const leads = passes.from || passes.to || borne || joined ? null : arms.leader(from, to);
    const seconds = Math.max(went?.seconds ?? usual, lent ? usual : 0) * (own?.time ?? 1);
    const steady = leads
      ? SIDES.map((side) => ({ side, set: arms.steady(from, to, side), straighten: arms.straighter(from, to, side) }))
      : [];
    const armShare = (side: Side, share: number): number => {
      const { begins, takes } = armTime(seconds, side === leads);
      return Math.max(0, Math.min(1, (share * seconds - begins) / takes));
    };
    const at = (share: number): Pose => {
      if (share <= 0) return from;
      if (share >= 1) return to;
      const way = Object.fromEntries(
        GROUPS.map((part) => {
          return [part, passing(along(order[part], share), share)];
        }),
      ) as Record<Part, number>;
      // (a body that stops there comes to rest, and one that begins there sets off; what was recorded did neither)
      const rests = ease(0, 1, share);
      const through =
        passes.from && passes.to
          ? share
          : passes.from
            ? between1(share, rests, share)
            : passes.to
              ? between1(rests, share, share)
              : rests;
      const recorded = asSeen?.(through);
      const pose: Pose = recorded?.pose ?? { p: from.p, q: new Float32Array(from.q.length) };
      if (!recorded) {
        parts.forEach((part, i) => {
          const side = leads && sides[i];
          const done = side ? along(order[part], armShare(side, share)) : way[part];
          pose.q.set(slerped(from.q, to.q, i, done), 4 * i);
        });
        pose.q.set(rolled?.(way.hips) ?? qmul(about(turn * way.turn), slerp(rootA, unturned, way.hips)), 4 * root);
        for (const { side, set, straighten } of steady) {
          const done = along(order.arm, armShare(side, share));
          set?.(pose, done);
          straighten(pose, done);
        }
      }
      const upright = [...pose.q.subarray(4 * root, 4 * root + 4)] as unknown as Q;
      for (const { bones, at: off } of aside) {
        const stray = turnOf(off(share));
        for (const i of bones) pose.q.set(qmul([...pose.q.subarray(4 * i, 4 * i + 4)] as unknown as Q, stray), 4 * i);
      }
      let hips = recorded?.hips ?? overFeet(steps, share, mix(hipsA, hipsB, way.place));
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
        const { side } = step;
        const end = limbs.foot[side].end;
        const later = along(order.shin, share) - along(usually.shin, share);
        const put = footAt(step, now.wp[end] as V, now.wq[end] as Q, share, later, way.shin, rules.step.high);
        if (!put) continue;
        const [hingeA, hingeB] = hinges[steps.indexOf(step)] as [V, V];
        // (turned from the one to the other: mixed, two that are nearly opposite would change over in one frame)
        const bends = turned(slerp([0, 0, 0, 1], turnTo(hingeA, hingeB), way.thigh), hingeA);
        const hinge = turned(now.wq[limbs.foot[side].upper] as Q, bends);
        reach(body, pose, limbs.foot[side], put.goal, put.turn, hinge);
      }
      // (the floor is seen to once all else is done, by who shows it: library.ts)
      return pose;
    };
    return { seconds, far: whole, at };
  };
}
