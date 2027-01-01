// The library as the body uses it: each entry a pose of our body, any of them found by words, and a way to it from wherever the
// body is. The page and the scene both read it.

import { type Body, fk, type Pose, type Skeleton } from '../../src/arising/body.ts';
import { ease, less, long, type V } from '../../src/arising/turns.ts';
import { hash3 } from '../../src/language/hash.ts';
import { clearing } from './clear.ts';
import { onFloor, over as overFloor } from './floor.ts';
import { kneeing } from './knees.ts';
import { palms } from './palms.ts';
import { ranging } from './ranges.ts';
import { limbsOf, standing } from './reach.ts';
import { resting } from './resting.ts';
import { rising } from './rising.ts';
import { beside, planter, type Route, type Rules, rollsOf, router } from './route.ts';
import { between, type Shape, shaper } from './shape.ts';
import { named } from './take.ts';
import { troubling } from './troubles.ts';
import { turnBetween } from './turn-lists.ts';
import { WAY_IN } from './ways-in.ts';
import { weigher } from './weight.ts';
import { mirroredWay, type Went } from './went.ts';

/** one pose of the library */
export interface Entry {
  /** its official name, which no other has */
  name: string;
  /** what else it is called */
  synonyms: string[];
  /** how its trunk, legs and hands are, in words made from where its points are: many have the same */
  description: string;
  /** what is down */
  on: string;
  /** how many people were seen to hold it; none: it was made by hand, from photographs */
  people: number;
  holds: number;
  /** seconds, the middle one of how long it was held */
  long: number;
  /** what the recordings it comes from say of themselves, the commonest first */
  seen: string[];
  sources: string[];
  /** the takes it is the middle of, by name, and the seconds into each at which it was held: where the body was stillest, or first
   * still if it stayed so. A pose has these, or a `page` */
  takes?: Record<string, number[]>;
  /** the page of the file it was made from, for one that no recording is behind */
  page?: string;
  /** the pose that this is so near to that the list has only that one, and whether it is nearest to its other side */
  variantOf?: { pose: string; otherSide: boolean };
  /** how high the root is, metres, and each turned bone's own turn, ten-thousandths */
  root: [number, number, number];
  turns: Record<string, [number, number, number, number]>;
}
/** where poses come from: all that a source holds, or the one take of it that has a page and terms of its own */
export interface From {
  source: string;
  take?: string;
  url: string;
  licence: string;
  credit: string;
}
export interface Poses {
  format: 'poses 4';
  from: From[];
  poses: Entry[];
}
/** what a take is from: its own page, or its source's, whose name its own begins with */
export function fromOf({ from }: Pick<Poses, 'from'>, take: string): From {
  const found =
    from.find((one) => one.take === take) ?? from.find((one) => !one.take && one.source === take.split(' ')[0]);
  if (!found) throw new Error(`Nothing says where the take "${take}" is from, or on what terms.`);
  return found;
}
/** Refuse poses that do not say what each was made from. @param name what to call them in an error */
export function checkedPoses(poses: Poses, name: string): Poses {
  const wrong = (what: string): never => {
    throw new Error(`${name} is not whole: ${what}. Run movement.ts index.`);
  };
  if (poses.format !== 'poses 4') wrong(`its format is ${JSON.stringify(poses.format)}, and this reads "poses 4"`);
  for (const one of poses.from)
    for (const key of ['source', 'url', 'licence', 'credit'] as const)
      if (!one[key]) wrong(`something it is from has no ${key}`);
  const names = new Set<string>();
  for (const { name: pose } of poses.poses) {
    if (!pose || names.has(pose.toLowerCase()))
      wrong(`${pose ? `two poses are called "${pose}"` : 'a pose has no name'}`);
    names.add(pose.toLowerCase());
  }
  const own = new Set(poses.poses.filter((one) => !one.variantOf).map((one) => one.name));
  for (const { name: pose, takes, page, holds, sources, synonyms, description, variantOf } of poses.poses) {
    if (!Array.isArray(synonyms) || !description) wrong(`"${pose}" needs synonyms, if only none, and a description`);
    const other = synonyms.find((one) => names.has(one.toLowerCase()));
    if (other) wrong(`"${other}" is a synonym of "${pose}" and also the name of a pose`);
    if (variantOf && (!own.has(variantOf.pose) || typeof variantOf.otherSide !== 'boolean'))
      wrong(`"${pose}" is a variant of ${JSON.stringify(variantOf)}, which is no pose that has variants`);
    if (Boolean(takes) === Boolean(page)) wrong(`"${pose}" needs either its takes or its page`);
    if (page && !poses.from.some(({ source }) => sources.includes(source)))
      wrong(`"${pose}" is from no source it names`);
    const times = Object.entries(takes ?? {});
    for (const [take] of times)
      if (!sources.includes(fromOf(poses, take).source)) wrong(`"${pose}" has the take "${take}", not of its sources`);
    const all = times.flatMap(([, at]) => at);
    if (!all.every((at) => Number.isFinite(at) && at >= 0)) wrong(`"${pose}" has a time that is no number of seconds`);
    if (takes && all.length !== holds) wrong(`"${pose}" has ${holds} holds and the times of ${all.length}`);
  }
  return poses;
}
/** Puts right what the middle of many holds can have wrong: a knee read the wrong way round, a joint past where one goes, a toe under
 * the floor. The same is asked of every moment on the way, so that a move begins just as its pose is. */
const [SETTLES_IN, LAYS_IN] = [6, 3];
const SETTLES = new WeakMap<Body, ReturnType<typeof resting>>();
function settling(body: Body): ReturnType<typeof resting> {
  const known = SETTLES.get(body);
  if (known) return known;
  const [knees, range, limbs] = [kneeing(body), ranging(body), limbsOf(body, standing(body).wp)];
  const lays = palms(body, limbs, range);
  const rests = resting(body, limbs, range);
  const settle = (pose: Pose, drawn: boolean): void => {
    knees(pose);
    // (a joint put in its range by one of its turns can be out by another: 434 of 2,109 poses had one after once, 57 after this)
    for (let k = 0; k < SETTLES_IN; k++) range(pose);
    onFloor(body, pose, limbs, true);
    // (put on the floor again once its hands are down, its knees may be what is lowest)
    for (let k = 0; k < LAYS_IN; k++) {
      if (!lays(pose) && k === 0) break;
      onFloor(body, pose, limbs, true);
    }
    for (let k = 0; k < SETTLES_IN; k++) range(pose);
    onFloor(body, pose, limbs, true);
    rests(pose, drawn);
  };
  SETTLES.set(body, settle);
  return settle;
}
/** a pose in a mirror: left for right */
export function mirroredPose({ h: { bones } }: Body, { p, q }: Pose): Pose {
  const over = new Float32Array(q.length);
  bones.forEach((bone, i) => {
    const other = bone.replace(/\.([LR])$/, (_, side: string) => (side === 'L' ? '.R' : '.L'));
    const k = 4 * bones.indexOf(other);
    // (a turn about the axis that points across stays, and one about the others goes the other way)
    over.set([q[k] as number, -(q[k + 1] as number), -(q[k + 2] as number), q[k + 3] as number], 4 * i);
  });
  return { p: [-p[0], p[1], p[2]], q: over };
}
/** an entry's pose on our body, or its other side: that is the same pose in a mirror, and not one that is laid on the floor by itself */
export function poseOf(body: Body, entry: Entry, mirrored = false): Pose {
  const q = new Float32Array(body.h.bones.length * 4);
  for (let i = 3; i < q.length; i += 4) q[i] = 1;
  for (const [bone, turn] of Object.entries(entry.turns)) {
    const i = body.h.bones.indexOf(bone);
    if (i < 0) throw new Error(`The pose "${entry.name}" turns the bone "${bone}", which the body has not.`);
    const size = Math.hypot(...turn);
    q.set(
      turn.map((x) => x / size),
      4 * i,
    );
  }
  const pose: Pose = { p: [...entry.root], q };
  // (one with a page of its own was made from a picture, and no one was recorded in it)
  settling(body)(pose, entry.page !== undefined);
  return mirrored ? mirroredPose(body, pose) : pose;
}
/** how far, degrees, one goes in one move: past it people go by way of something, as from standing to lying */
const REACH = 60;
/** What each more pose on the way costs, beside one move as far as that: much, as nobody goes by a pose that they don't need. (At 0.25 a
 * body went from standing to the floor by 4 poses, and by 10 in one time of ten; at 3 by 2 and 4, and with less wrong.) */
const STOP = 3;
/** a metre up or down is as far as so many degrees */
export const UPWARD = 60;

/** how far outside what bears it, metres, a body's weight may go on the way without cost: 95 of 100 moments of tai chi are nearer */
const LEANS = 0.11;
/** how much a further metre costs, squared: at 0.3 outside as much as a long move */
const FALLS = 60;
/** what it may come to where one goes straight to a pose */
const FALLEN = 1;

/** Hips over the first of these are up, and under the second down, metres: between them the legs bear most. Whoever goes from the one to
 * the other does it on two feet, or a foot and a hand, and few can on one: what that costs, for each that is missing. */
const [HIPS_UP, HIPS_DOWN] = [0.55, 0.32];
const STRAINS = 1.2;
/** a foot or a hand this low is there to bear the body, metres */
const [FOOT_BEARS, HAND_BEARS] = [0.06, 0.12];

/** how fast a knee, a foot or an elbow may go, metres in the time of the whole move, and in how many looks that is seen */
const WHIPS = 8;
/** and in a way that is drawn: 99 of 100 usual ways are slower */
const DRAWN_WHIPS = 4;
const WHIP_LOOKS = 40;

/** Which poses each pose goes to well, found beforehand (link.ts), as every pair is too many to ask while someone waits: for
 * each entry, others by twice their place in the list, and one more for their other side, each with its cost. */
export interface Links {
  format: 'links 2';
  /** the names of the entries, in the order the numbers mean */
  poses: string[];
  links: [to: number, cost: number][][];
  /** the ways that people were recorded going, and those a model generated: for each entry, to others numbered in the same way. They go
   * one way only */
  went: [to: number, Went][][];
  /** the bones that those are told by */
  bones: string[];
}
/** the other side of a pose, and of its other side the pose */
const across = (i: number): number => i ^ 1;

/** what is seen of a pose to say how hard it is to get to */
interface Looks {
  shape: Shape;
  high: number;
  feet: boolean[];
  hands: boolean[];
}
/** what it costs to go from one pose straight to another */
export function coster(body: Body, rules: Rules) {
  const shape = shaper(body);
  const route = router(body, rules);
  const weight = weigher(body);
  const root = body.h.parents.indexOf(-1);
  const [toes, wrists] = ['toe2-1', 'wrist'].map((bone) =>
    ['L', 'R'].map((side) => body.h.bones.indexOf(`${bone}.${side}`)),
  ) as [number[], number[]];
  const bends = body.h.bones.flatMap((bone, k) => (/^(lower(leg|arm)01|foot)/.test(bone) ? [k] : []));
  return {
    seen(pose: Pose): Looks {
      const sk = fk(body, pose);
      const low = (list: readonly number[], under: number): boolean[] => list.map((i) => (sk.wp[i] as V)[1] < under);
      return {
        ...{ shape: shape(sk), high: (sk.wp[root] as V)[1] },
        ...{ feet: low(toes, FOOT_BEARS), hands: low(wrists, HAND_BEARS) },
      };
    },
    /** what it costs to go down, or up, on fewer than two of one's feet and hands */
    strains(a: Looks, b: Looks): number {
      const [low, high] = a.high < b.high ? [a, b] : [b, a];
      if (high.high < HIPS_DOWN || low.high > HIPS_UP || high.high - low.high < 0.08) return 0;
      const bear = [...low.feet.map((down, k) => down && high.feet[k]), ...low.hands].filter(Boolean).length;
      return STRAINS * Math.max(0, 2 - bear);
    },
    /** how hard it is by how far: further is worse than in proportion, and up or down is far as well */
    far: (a: Looks, b: Looks): number =>
      (Math.hypot(between(a.shape, b.shape), UPWARD * (a.high - b.high)) / REACH) ** 2.2,
    /** and by how far the weight goes outside what bears it on the way */
    falls(from: Pose, to: Pose): number {
      const way = route(from, beside(body, from, to));
      return [0.2, 0.35, 0.5, 0.65, 0.8].reduce((sum, share) => {
        const out = weight(fk(body, way.at(share))) ?? 0.4;
        return sum + FALLS * Math.max(0, out - LEANS) ** 2;
      }, 0);
    },
    /** whether a knee, a foot or an elbow whips round on the way, as it does where a limb would have to pass through the body */
    whips(from: Pose, to: Pose): boolean {
      return this.whipping(route(from, beside(body, from, to)), WHIPS);
    },
    /** Whether one goes straight there, and not by way of others: from standing to standing always, as a step catches the weight, and
     * from or to the floor where the weight stays over what bears it. */
    straight(from: Pose, to: Pose, a: Looks, b: Looks): boolean {
      if (this.strains(a, b) > 0) return false;
      const stand = [a, b].every(({ high, feet }) => high > HIPS_UP && feet.some(Boolean));
      return (stand || this.falls(from, to) < FALLEN) && !this.whips(from, to);
    },
    whipping(way: Route, limit: number): boolean {
      let last: V[] | null = null;
      for (let i = 0; i <= WHIP_LOOKS; i++) {
        const { wp } = fk(body, way.at(i / WHIP_LOOKS));
        const now = bends.map((k) => wp[k] as V);
        if (last?.some((was, k) => long(less(now[k] as V, was)) * WHIP_LOOKS > limit)) return true;
        last = now;
      }
      return false;
    },
  };
}
/** what a way that people were seen to go costs, beside a made one as far; and each leg of it, so that few are gone through */
const SEEN = 0.4;
const LEG = 2;
/** what it costs to go by a pose that one person was seen in, or nobody: few would go that way */
const RARE = 0.25;
/** how many ways are drawn for a move before it goes the usual one */
const DRAWS = 6;
/** how many of the nearest poses are asked for a first step from where the body is */
const NEAREST = 24;

/** Poses that people of every kind go by when they change what they rest on: a way that has something wrong is tried by way of each. */
const WAYPOSTS = [
  ...['Table', 'Child', 'Thunderbolt', 'Hero', 'Easy seat', 'Staff', 'Sitting, leaning back on the hands'],
  ...['Garland', 'Crouching, hands to the floor', 'Chair', 'Forward fold', 'Wide-legged forward bend I', 'Low lunge'],
  ...['Plank', 'Cobra', 'Lying on the back', 'Mountain', 'Standing at ease'],
];
/** the nearest so many of them are tried; and one is gone by only where that takes away so much of what is wrong (troubles.ts) */
const [POSTS_TRIED, WORTH] = [14, 0.3];
/** so many are tried by way of one of them and the ways out and in that are taught; and each further pose must be worth so much */
const [TAUGHT_TRIED, EACH] = [6, 0.15];
/** A way that a model generated is gone unless another has so much less wrong (troubles.ts). By eye it is often the better one all the
 * same: Shawn found so, and so did films of twelve that had been left out (2026-12-31). */
export const LIKED = 2;
/** and one that is borrowed, unless another has so much less: what was changed at its ends nobody has gone */
const LENT = 1;
/** That holds between poses this far apart, degrees with the hips' height counted (`UPWARD`), and where the hips go up and down no more
 * than so much further than they usually would, metres: from Crane to Crow one stood up on the way. */
const [APART, NEEDLESS] = [70, 0.1];
/** And a way by other poses may be so much further than the straight one, as a share of that, and has this much held against it for each
 * time over that it is further yet: from squatting to folding forward over the legs one lay down on the back first (1.3), as an arm would
 * touch the body on the way that is straight. (Down from a handstand by one foot and then the other is 0.3.) */
const DETOUR = { free: 0.5, costs: 2 };
/** Between the shoulders and the feet one sits on the way: a leg of our own that goes from the one to the other, the hips over so many
 * metres high where it stands, has so much held against it. */
const SPRINGS = { stands: 0.45, costs: 2 };
/** and by these it is always tried, however far they are from both */
const SITS_BY = ['Staff', 'Lying on the back'];
/** the hips' height is seen so many times on a way for that */
const HIPS_SEEN = 24;
/** a body this near to a pose is in it, degrees */
const THERE = 6;
/** a pose's two sides this near to each other, degrees, are as good as one: standing with the hands down they are 9 apart */
const EVEN = 10;
/** a body that sets off by the square of the time goes by this power of it evenly, nearly */
const THROUGH = 0.7;

/** A way that is known between two others is gone by where each is this near to the one it stands for, degrees with the hips' height
 * counted (`UPWARD`); and so many of the nearest are tried. */
const [BORROWS, BORROWED_TRIED] = [75, 5];
/** and one that is shorter than this share of what there is to go, degrees, says nothing of how to go it */
const SHORT = 0.5;

/** within how many seconds of either end of a way the joints come to be kept in their ranges */
const RANGES_IN = 0.25;

/** a way as it is shown: how long it takes, the poses it goes by, the last of them where it goes, and the body at each second */
export interface Way {
  seconds: number;
  by: string[];
  /** the models that generated any of it */
  models: string[];
  at: (seconds: number) => Pose;
  /** when it is in each of the poses it goes by, seconds */
  ends: number[];
}
/** The library's poses, both sides of each, as the ways between them are found. */
interface Known {
  all: readonly Pose[];
  seen: readonly Looks[];
  entries: readonly Entry[];
  links: Links;
  cost: ReturnType<typeof coster>;
}
/** Which of some is the least, over and over, as they come to be less. Of two alike it is the first. */
function soonest(least: readonly number[]): { add: (i: number) => void; next: () => number } {
  const heap: [cost: number, i: number][] = [];
  const before = (a: number, b: number): boolean => {
    const [[p, i], [q, j]] = [heap[a], heap[b]] as [[number, number], [number, number]];
    return p < q || (p === q && i < j);
  };
  const swap = (a: number, b: number): void => {
    [heap[a], heap[b]] = [heap[b], heap[a]] as [[number, number], [number, number]];
  };
  const add = (i: number): void => {
    let k = heap.push([least[i] as number, i]) - 1;
    while (k > 0 && before(k, (k - 1) >> 1)) {
      swap(k, (k - 1) >> 1);
      k = (k - 1) >> 1;
    }
  };
  const take = (): [number, number] | undefined => {
    const top = heap[0];
    const last = heap.pop();
    if (!top || !last || !heap.length) return top;
    heap[0] = last;
    for (let k = 0; ; ) {
      const [l, r] = [2 * k + 1, 2 * k + 2];
      let low = k;
      if (l < heap.length && before(l, low)) low = l;
      if (r < heap.length && before(r, low)) low = r;
      if (low === k) return top;
      swap(k, low);
      k = low;
    }
  };
  least.forEach((cost, i) => {
    if (cost < Infinity) add(i);
  });
  return {
    add,
    next() {
      // (one that has come to be less since, or was ruled out, is passed over)
      for (let one = take(); one; one = take()) if (one[0] === least[one[1]]) return one[1];
      return -1;
    },
  };
}
/** The ways between poses that people went or a model generated, on either side, and which of them begin where a body is. */
function waysGone({ all, seen, links }: Known) {
  const from: Map<number, Went>[] = all.map(() => new Map());
  links.went.forEach((list, k) => {
    for (const [to, way] of list) {
      from[2 * k]?.set(to, way);
      from[across(2 * k)]?.set(across(to), mirroredWay(way, links.bones));
    }
  });
  // (a pose that is as good as the same on its other side is gone to there by the same way, if none of its own is known)
  const even = seen.map((one, i) => between(one.shape, (seen[across(i)] as Looks).shape) < EVEN);
  for (const ways of from)
    for (const [to, way] of [...ways]) if (even[to] && !ways.has(across(to))) ways.set(across(to), way);
  /** the poses, by their places, that a body is as good as in, the nearest first */
  const isIn = (here: Looks): number[] =>
    seen
      .map((one, i) => [i, between(here.shape, one.shape)] as const)
      .filter(([, far]) => far < THERE)
      .sort((a, b) => a[1] - b[1])
      .map(([i]) => i);
  const apart = (a: Looks, b: Looks): number => Math.hypot(between(a.shape, b.shape), UPWARD * (a.high - b.high));
  const every = from.flatMap((ways, a) =>
    [...ways].map(([b, way]) => ({ a, b, way, far: apart(seen[a] as Looks, seen[b] as Looks) })),
  );
  /** the ways known between two poses like these, the most like first, and no two of them between the same */
  function like(here: Looks, there: Looks): Went[] {
    const far = SHORT * apart(here, there);
    const [offs, ends] = [here, there].map((to) => seen.map((one) => apart(one, to))) as [number[], number[]];
    return every
      .filter((one) => one.far > far && (offs[one.a] as number) < BORROWS && (ends[one.b] as number) < BORROWS)
      .map((one) => [Math.hypot(offs[one.a] as number, ends[one.b] as number), one.way] as const)
      .sort((x, y) => x[0] - y[0])
      .slice(0, BORROWED_TRIED)
      .map(([, way]) => way);
  }
  return {
    isIn,
    like,
    apart,
    from: (a: number): ReadonlyMap<number, Went> => from[a] as Map<number, Went>,
    /** the way to a pose from any of those that the body is in */
    to: (poses: readonly number[], to: number): Went | undefined =>
      poses.map((a) => from[a]?.get(to)).find((way) => way !== undefined),
  };
}
type Gone = ReturnType<typeof waysGone>;
/** The cheapest ways from where a body is to a pose, by others where that is better. */
function searching({ all, seen, entries, links, cost }: Known, gone: Gone) {
  const strain = (a: number, b: number): number => cost.strains(seen[a] as Looks, seen[b] as Looks);
  // (each link goes both ways, and between the other sides of both as well)
  const from: [number, number][][] = all.map(() => []);
  links.links.forEach((list, k) => {
    for (const [to, c] of list)
      for (const [a, b] of [
        [2 * k, to],
        [across(2 * k), across(to)],
      ] as const) {
        const whole = c + strain(a, b);
        from[a]?.push([b, whole]);
        from[b]?.push([a, whole]);
      }
  });

  // (what people did is the better way: it costs a share of what a made one does, and going on by it is no stop. What a model generated
  // costs the same as a made one: it begins and ends still, so to go on by it is to stop)
  const costs = (way: Went, a: Looks, b: Looks, falls: () => number): number =>
    'people' in way ? SEEN * cost.far(a, b) + LEG : cost.far(a, b) + cost.strains(a, b) + falls();
  all.forEach((_, a) => {
    for (const [b, way] of gone.from(a)) {
      // (how it falls is asked when the search first comes to it: to ask it of all of them took half a second as the page opened)
      from[a]?.push([b, costs(way, seen[a] as Looks, seen[b] as Looks, () => 0)]);
    }
  });
  const fallen = new Map<number, number>();
  const falling = (a: number, b: number): number => {
    const way = wentTo(a, b);
    if (!way || goesOn(way)) return 0;
    const key = a * all.length + b;
    const falls = fallen.get(key) ?? cost.falls(all[a] as Pose, all[b] as Pose);
    fallen.set(key, falls);
    return falls;
  };
  const goesOn = (way: Went | undefined): boolean => way !== undefined && 'people' in way;
  const rare = (i: number): number => ((entries[i >> 1] as Entry).people < 2 ? RARE : 0);
  const wentTo = (a: number, b: number): Went | undefined => gone.from(a).get(b);

  /** which of the library's poses to go by, the last of them where it goes: the cheapest way */
  function by(start: Pose, to: number): number[] {
    const here = cost.seen(start);
    if (cost.straight(start, all[to] as Pose, here, seen[to] as Looks)) return [to];
    const near = seen.map((one, i) => [i, cost.far(here, one)] as const).sort((a, b) => a[1] - b[1]);
    const least = all.map(() => Infinity);
    const before = all.map(() => -1);
    for (const [i, c] of near.slice(0, NEAREST))
      least[i] =
        c + cost.strains(here, seen[i] as Looks) + cost.falls(start, all[i] as Pose) + (i === to ? 0 : STOP + rare(i));
    // (from a pose that ways begin in, they can be gone at once)
    const begins = new Set<number>();
    const isIn = gone.isIn(here);
    for (const a of isIn)
      for (const [i, way] of gone.from(a)) {
        const falls = (): number => cost.falls(start, all[i] as Pose);
        const c = costs(way, here, seen[i] as Looks, falls) + (i === to ? 0 : (goesOn(way) ? 0 : STOP) + rare(i));
        if (gone.to(isIn, i) !== way || c >= (least[i] as number)) continue;
        least[i] = c;
        begins.add(i);
      }
    const waits = soonest(least);
    const done = new Set<number>();
    while (!done.has(to)) {
      const next = waits.next();
      if (next < 0) break; // (nothing leads there: it goes straight)
      if (done.has(next)) continue;
      // (the links are known not to whip; a first step from where the body is has to be asked, and only once it is the best)
      if ((before[next] as number) < 0 && !begins.has(next) && cost.whips(start, all[next] as Pose)) {
        least[next] = Infinity;
        continue;
      }
      done.add(next);
      for (const [i, c] of from[next] as [number, number][]) {
        let through =
          (least[next] as number) + c + (i === to || goesOn(wentTo(next, i)) ? 0 : STOP) + (i === to ? 0 : rare(i));
        if (through < (least[i] as number)) through += falling(next, i);
        if (through >= (least[i] as number)) continue;
        [least[i], before[i]] = [through, next];
        waits.add(i);
      }
    }
    const way = [to];
    while ((before[way[0] as number] as number) >= 0) way.unshift(before[way[0] as number] as number);
    return fewest(start, way, isIn);
  }
  /** The same way by as few of its poses as will do. Links lead only to what is near (link.ts), so that a way by them has many that the
   * body would do as well without. */
  function fewest(start: Pose, way: readonly number[], isIn: readonly number[]): number[] {
    const poses = [start, ...way.map((i) => all[i] as Pose)];
    const looks = poses.map(cost.seen);
    const least = [0, ...way.map(() => Infinity)];
    const before = poses.map(() => 0);
    for (let till = 1; till < poses.length; till++)
      for (let since = till - 1; since >= 0; since--) {
        const next = way[till - 1] as number;
        const went =
          since < till - 1 ? undefined : since ? wentTo(way[since - 1] as number, next) : gone.to(isIn, next);
        const [a, b] = [poses[since], poses[till]] as [Pose, Pose];
        const [here, there] = [looks[since], looks[till]] as [Looks, Looks];
        const far = cost.far(here, there);
        // (where one was seen to go on, it is no stop, as in the search: charged for one, hardly a recorded way was left)
        const stops = till === poses.length - 1 ? 0 : (goesOn(went) ? 0 : STOP) + rare(next);
        let through =
          (least[since] as number) +
          stops +
          (went ? costs(went, here, there, () => 0) : far + cost.strains(here, there));
        if (through >= (least[till] as number)) continue;
        if (!goesOn(went)) through += cost.falls(a, b);
        // (one step was asked beforehand; one that leaves some out has to be asked)
        if (through >= (least[till] as number) || (since < till - 1 && cost.whips(a, b))) continue;
        [least[till], before[till]] = [through, since];
      }
    const kept: number[] = [];
    for (let k = poses.length - 1; k > 0; k = before[k] as number) kept.unshift(way[k - 1] as number);
    return kept;
  }
  return { by };
}
/** Other ways to try where the cheapest has something wrong: by a pose that people of every kind go by, and as it is taught. */
function trying({ seen, entries, cost }: Known, gone: Gone): (start: Pose, to: number, sits: boolean) => number[][] {
  const places = new Map(entries.map((entry, i) => [entry.name, i]));
  const placed = (name: string): number => {
    const i = places.get(name);
    if (i === undefined) throw new Error(`The library has no pose "${name}", which ways are tried by.`);
    return i;
  };
  const posts = WAYPOSTS.flatMap((name) => [2 * placed(name), 2 * placed(name) + 1]);
  // (a variant is gone into as its pose is)
  const waysIn = new Map([...WAY_IN].map(([pose, before]) => [placed(pose), placed(before)]));
  const wayIn = (i: number, out = false): number | undefined => {
    const entry = entries[i >> 1] as Entry;
    const before = waysIn.get(i >> 1) ?? (entry.variantOf && waysIn.get(placed(entry.variantOf.pose)));
    if (before === undefined) return undefined;
    const went = [2 * before, 2 * before + 1].find((k) => (out ? gone.from(i).has(k) : gone.from(k).has(i)));
    if (went !== undefined) return went;
    // (from the side of it that a way is known from, or else whichever is nearer)
    const [one, other] = [2 * before, 2 * before + 1].map((k) => cost.far(seen[k] as Looks, seen[i] as Looks));
    return 2 * before + ((other as number) < (one as number) ? 1 : 0);
  };
  const seats = SITS_BY.flatMap((name) => [2 * placed(name), 2 * placed(name) + 1]);
  return (start, to, sits) => {
    const here = cost.seen(start);
    const far = (way: readonly number[]): number =>
      [...way, to].reduce(
        ([sum, was], i) => [sum + cost.far(was, seen[i] as Looks), seen[i] as Looks] as [number, Looks],
        [0, here] as [number, Looks],
      )[0];
    const nearest = (ways: readonly number[][], count: number): number[][] =>
      ways
        .filter((way) => way.every((i) => i >> 1 !== to >> 1))
        .map((way) => [way, far(way)] as const)
        .sort((a, b) => a[1] - b[1])
        .slice(0, count)
        .map(([way]) => way);
    // as it is taught: out of the one pose and into the other, straight between the two or by way of a pose that all go by
    const [at] = gone.isIn(here);
    const [out, into] = [at === undefined ? undefined : wayIn(at, true), wayIn(to)];
    const ends = (middle: number[]): number[] =>
      [out, ...middle, into]
        .flatMap((i) => (i === undefined ? [] : [i]))
        .filter((i, k, way) => i >> 1 !== (way[k - 1] ?? -1) >> 1);
    const taught = [[out], [into], [out, into]]
      .map((way) => way.flatMap((i) => (i === undefined ? [] : [i])))
      .filter((way) => way.length);
    return [
      ...taught,
      ...(sits
        ? nearest(
            seats.map((i) => [i]),
            seats.length,
          )
        : []),
      ...nearest(
        posts.map((i) => [i]),
        POSTS_TRIED,
      ),
      ...(taught.length
        ? nearest(
            posts.map((i) => ends([i])),
            TAUGHT_TRIED,
          )
        : []),
    ];
  };
}
/** How far along a way that begins and ends still a body is, that goes on through its first pose or its last: it is quicker there. */
function unresting(share: number, from: boolean, to: boolean): number {
  const begun = from ? share ** THROUGH : share;
  const ended = to ? 1 - (1 - share) ** THROUGH : share;
  return begun + (ended - begun) * share;
}
/** the poses to go by, the last of them where it goes; and where that is the only one, a way between two others like these to go as */
export interface Choice {
  by: readonly number[];
  as?: Went;
  /** in a pack (packs.ts), the way to each of them: nothing else is gone by there */
  each?: readonly Went[];
}
/** Ways from where the body is to any pose, by way of others where that is better.
 * @param all each entry's pose, and its other side, if that is known (stood.ts) */
export function traveller(
  body: Body,
  rules: Rules,
  entries: readonly Entry[],
  links: Links,
  all: readonly Pose[] = entries.flatMap((entry) => [poseOf(body, entry), poseOf(body, entry, true)]),
) {
  if (links.poses.length !== entries.length || entries.some((entry, i) => entry.name !== links.poses[i]))
    throw new Error('The links are of another library than these poses. Run movement.ts link.');
  const route = router(body, rules);
  const cost = coster(body, rules);
  const range = ranging(body);
  const trouble = troubling(body);
  const rolls = rollsOf(body);
  const limbs = limbsOf(body, standing(body).wp);
  const planted = planter(body);
  const clear = clearing(body);
  const rises = rising(body);
  const seen = all.map(cost.seen);
  const known: Known = { all, seen, entries, links, cost };
  const gone = waysGone(known);
  // (what ways are chosen by needs the whole library, and a pack has its ways chosen)
  let chooses: { by: ReturnType<typeof searching>['by']; ways: ReturnType<typeof trying> } | null = null;
  const choosing = () => {
    chooses ??= { ...searching(known, gone), ways: trying(known, gone) };
    return chooses;
  };
  /** the way by some of the library's poses, as it is shown */
  function shown(start: Pose, { by: way, as, each: gives }: Choice, seed?: number): Way {
    if (gives && gives.length !== way.length)
      throw new Error(`A way by ${way.length} poses of a pack has ${gives.length} moves, and needs one to each.`);
    const legs: Route[] = [];
    let here = start;
    const isIn = gone.isIn(cost.seen(start));
    const went = way.map((i, k) => as ?? gives?.[k] ?? gone.to(k > 0 ? [way[k - 1] as number] : isIn, i));
    way.forEach((i, k) => {
      const goal = all[i] as Pose;
      const there = planted(here, beside(body, here, goal));
      const going = {
        passes: { from: k > 0, to: k < way.length - 1 },
        sources: (entries[i >> 1] as Entry).sources,
        ...{ went: went[k], toldBy: links.bones, lent: as !== undefined },
      };
      let leg: Route | null = null;
      // (nobody goes a way that whips a limb round: another is drawn, and if none will do it is the usual one)
      for (let draw = 0; seed !== undefined && !leg && draw < DRAWS; draw++) {
        const one = route(here, there, { ...going, seed: hash3(seed, draw, k) });
        if (!cost.whipping(one, DRAWN_WHIPS)) leg = one;
      }
      legs.push(leg ?? route(here, there, going));
      here = there;
    });
    const seconds = legs.reduce((sum, leg) => sum + leg.seconds, 0);
    const legAt = (time: number): Pose => {
      let left = time;
      const leg = legs.find((each) => {
        if (left <= each.seconds || each === legs.at(-1)) return true;
        left -= each.seconds;
        return false;
      }) as Route;
      const k = legs.indexOf(leg);
      const one = went[k];
      const share = Math.max(0, Math.min(1, left / leg.seconds));
      const pose = leg.at(one && 'model' in one ? unresting(share, k > 0, k < legs.length - 1) : share);
      return { ...pose, q: pose.q.slice() };
    };
    const ends = legs.map((_, k) => legs.slice(0, k + 1).reduce((sum, one) => sum + one.seconds, 0));
    const rise = rises(legAt, seconds);
    // (a model's moves are no leaps: their body is on the floor, or as far over it as a pose is that it stands on its hands in)
    const highs = [start, ...way.map((i) => all[i] as Pose)].map((pose) => Math.max(0, overFloor(body, pose).rest));
    const mostAt = (time: number): number => {
      const k = Math.max(
        0,
        ends.findIndex((end) => time <= end),
      );
      const one = went[k];
      if (!one || !('model' in one)) return Infinity;
      const share = (time - (ends[k - 1] ?? 0)) / (legs[k] as Route).seconds;
      return (1 - share) * (highs[k] as number) + share * (highs[k + 1] as number);
    };
    const going = (time: number): Pose => {
      const pose = legAt(time);
      rise?.(pose, time);
      return pose;
    };
    const clears = clear(going, seconds);
    return {
      seconds,
      ends,
      models: [...new Set(went.flatMap((one) => (one && 'model' in one ? [one.model] : [])))],
      by: way.map((i) => named({ pose: (entries[i >> 1] as Entry).name, otherSide: i % 2 === 1 })),
      at(time) {
        const pose = going(time);
        clears?.(pose, time);
        // (half way between two turns a wrist can make is not always one that it can; the ends stay as they are)
        const rim = Math.min(RANGES_IN, seconds / 4);
        const share = ease(0, rim, time) * ease(0, rim, seconds - time);
        const was = pose.q.slice();
        range(pose);
        for (let k = 0; share < 1 && k < was.length; k += 4) {
          pose.q.set(turnBetween(was, pose.q, k / 4, share), k);
        }
        // (and what that turned may have gone under the floor)
        onFloor(body, pose, limbs, false, mostAt(time));
        return pose;
      },
    };
  }
  /** how far the hips go up and down on a way more than they have to, metres */
  function bobs(start: Pose, choice: Choice): number {
    const { at, seconds } = shown(start, choice);
    const highs = Array.from({ length: HIPS_SEEN + 1 }, (_, i) => at((seconds * i) / HIPS_SEEN).p[1]);
    const travelled = highs.slice(1).reduce((sum, high, i) => sum + Math.abs(high - (highs[i] as number)), 0);
    return travelled - Math.abs((highs.at(-1) as number) - (highs[0] as number));
  }
  /** what is held against a way for how far round the poses are that it goes by (`DETOUR`) */
  function detour(here: Looks, { by: way }: Choice): number {
    const stops = [here, ...way.map((i) => seen[i] as Looks)];
    const far = stops.slice(1).reduce((sum, one, i) => sum + gone.apart(stops[i] as Looks, one), 0);
    const further = far / Math.max(1, gone.apart(here, stops.at(-1) as Looks)) - 1;
    return DETOUR.costs * Math.max(0, further - DETOUR.free);
  }
  /** what is held against a way that goes from the shoulders to the feet, or back, with nothing between (`SPRINGS`) */
  function springs(start: Pose, isIn: readonly number[], { by: way, as }: Choice): number {
    const stops = [start, ...way.map((i) => all[i] as Pose)];
    const does = way.some((i, k) => {
      if (as ?? gone.to(k > 0 ? [way[k - 1] as number] : isIn, i)) return false;
      const ends = [stops[k], stops[k + 1]] as [Pose, Pose];
      const [a, b] = ends.map((pose) => fk(body, pose)) as [Skeleton, Skeleton];
      return rolls.goesDown(a, b) && ends[rolls.isOn(a) ? 1 : 0].p[1] > SPRINGS.stands;
    });
    return does ? SPRINGS.costs : 0;
  }
  /** How to go: the cheapest way, or where that has something wrong another that has much less. */
  function soundest(start: Pose, to: number): Choice {
    const { by, ways } = choosing();
    // (nobody goes to a pose that they are in)
    const here = cost.seen(start);
    const isIn = gone.isIn(here);
    const settingOff = (list: readonly number[]): readonly number[] =>
      list.length > 1 && isIn.includes(list[0] as number) ? list.slice(1) : list;
    const wrongWith = (choice: Choice, enough?: number): number => {
      const way = shown(start, choice);
      return trouble(way.at, way.seconds, enough);
    };
    // (a way that is known straight from the one to the other is the first choice; then one that is known between two others like them)
    const straight: Choice = { by: [to] };
    const direct = gone.to(isIn, to);
    const amiss = direct ? wrongWith(straight) : Infinity;
    const liked = direct && 'model' in direct ? LIKED : 0;
    if (amiss <= liked) return straight;
    const there = seen[to] as Looks;
    const usual: Choice = { by: settingOff(by(start, to)) };
    const lent = gone.like(here, there).map((as): Choice => ({ by: [to], as }));
    const most = lent.length && gone.apart(here, there) > APART ? bobs(start, usual) + NEEDLESS : -Infinity;
    // (from the shoulders to the feet there is no straight way for another to be longer than)
    const sits = rolls.goesDown(fk(body, start), fk(body, all[to] as Pose));
    const others = ways(start, to, sits).map((some): [Choice, number] => [
      { by: settingOff([...some.filter((i) => i >> 1 !== to >> 1), to]) },
      EACH * (some.length - 1),
    ]);
    const roundabout = (choice: Choice): number => (sits ? 0 : detour(here, choice));
    const round = roundabout(usual);
    let [best, least]: [Choice, number] = [straight, liked ? amiss - liked : Infinity];
    // (each with how much more than what is wrong with it is held against it: another than the usual is gone only if it is worth it)
    for (const [choice, more] of [
      ...lent.map((one): [Choice, number] => [one, bobs(start, one) < most ? -LENT : WORTH]),
      [usual, round] as [Choice, number],
      ...(round ? [[straight, WORTH] as [Choice, number]] : []),
      ...others.map(([one, each]): [Choice, number] => [one, each + WORTH + roundabout(one)]),
    ]) {
      const held = more + springs(start, isIn, choice);
      const wrong = wrongWith(choice, least - held) + held;
      if (wrong < least) [best, least] = [choice, wrong];
      if (least <= 0) break;
    }
    return best;
  }
  // (several ways between the same two poses, side by side, go by the same others)
  let last: { p: V; q: Float32Array; to: number; way: Choice } | null = null;
  const goesBy = (start: Pose, to: number): Choice => {
    const same =
      last?.to === to && last.p.every((x, i) => x === start.p[i]) && last.q.every((x, i) => x === start.q[i]);
    if (!last || !same) last = { p: [...start.p], q: start.q.slice(), to, way: soundest(start, to) };
    return last.way;
  };
  const choose = (start: Pose, entry: number, mirrored = false): Choice =>
    goesBy(start, 2 * entry + (mirrored ? 1 : 0));
  return {
    /** how to go to an entry, or to its other side: this is what takes long */
    choose,
    /** the way that was chosen; a seed makes it one of the many ways a person might go */
    by: shown,
    /** both at once */
    to: (start: Pose, entry: number, mirrored = false, seed?: number): Way =>
      shown(start, choose(start, entry, mirrored), seed),
  };
}
