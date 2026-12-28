// The library as the body uses it: each entry a pose of our body, any of them found by words, and a way to it from wherever the
// body is. The page and the scene both read it.
import { type Body, fk, type Pose } from '../../src/arising/body.ts';
import { less, long, type V } from '../../src/arising/turns.ts';
import { hash3 } from '../../src/language/hash.ts';
import { beside, type Route, type Rules, router } from './route.ts';
import { between, type Shape, shaper } from './shape.ts';
import { weigher } from './weight.ts';

/** one pose of the library */
export interface Entry {
  name: string;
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
  format: 'poses 2';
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
  if (poses.format !== 'poses 2') wrong(`its format is ${JSON.stringify(poses.format)}, and this reads "poses 2"`);
  for (const one of poses.from)
    for (const key of ['source', 'url', 'licence', 'credit'] as const)
      if (!one[key]) wrong(`something it is from has no ${key}`);
  for (const { name: pose, takes, page, holds, sources } of poses.poses) {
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
/** an entry's pose on our body, or its other side: left for right */
export function poseOf(body: Body, entry: Entry, mirrored = false): Pose {
  const q = new Float32Array(body.h.bones.length * 4);
  for (let i = 3; i < q.length; i += 4) q[i] = 1;
  for (const [bone, turn] of Object.entries(entry.turns)) {
    const other = bone.replace(/\.([LR])$/, (_, side: string) => (side === 'L' ? '.R' : '.L'));
    const i = body.h.bones.indexOf(mirrored ? other : bone);
    if (i < 0) throw new Error(`The pose "${entry.name}" turns the bone "${bone}", which the body has not.`);
    const size = Math.hypot(...turn);
    // (in a mirror a turn about the axis that points across stays, and one about the others goes the other way)
    q.set(
      [turn[0] / size, ((mirrored ? -1 : 1) * turn[1]) / size, ((mirrored ? -1 : 1) * turn[2]) / size, turn[3] / size],
      4 * i,
    );
  }
  const [x, y, z] = entry.root;
  return { p: [mirrored ? -x : x, y, z], q };
}
/** how far, degrees, one goes in one move: past it people go by way of something, as from standing to lying */
const REACH = 60;
/** what each more pose on the way costs, beside one move as far as that */
const STOP = 0.25;
/** a metre up or down is as far as so many degrees */
const UPWARD = 60;

/** how far outside what bears it, metres, a body's weight may go on the way without cost: 95 of 100 moments of tai chi are nearer */
const LEANS = 0.11;
/** how much a further metre costs, squared: at 0.3 outside as much as a long move */
const FALLS = 60;

/** how fast a knee, a foot or an elbow may go, metres in the time of the whole move, and in how many looks that is seen */
const WHIPS = 8;
/** and in a way that is drawn: 99 of 100 usual ways are slower */
const DRAWN_WHIPS = 4;
const WHIP_LOOKS = 40;

/** Which poses each pose goes to well, found beforehand (link.ts), as every pair is too many to ask while someone waits: for
 * each entry, others by twice their place in the list, and one more for their other side, each with its cost. */
export interface Links {
  format: 'links 1';
  /** for those of a source that asks for its own terms */
  licence?: string;
  /** the names of the entries, in the order the numbers mean */
  poses: string[];
  links: [to: number, cost: number][][];
}
/** the other side of a pose, and of its other side the pose */
const across = (i: number): number => i ^ 1;

/** what it costs to go from one pose straight to another */
export function coster(body: Body, rules: Rules) {
  const shape = shaper(body);
  const route = router(body, rules);
  const weight = weigher(body);
  const root = body.h.parents.indexOf(-1);
  const bends = body.h.bones.flatMap((bone, k) => (/^(lower(leg|arm)01|foot)/.test(bone) ? [k] : []));
  return {
    seen(pose: Pose): { shape: Shape; high: number } {
      const sk = fk(body, pose);
      return { shape: shape(sk), high: (sk.wp[root] as V)[1] };
    },
    /** how hard it is by how far: further is worse than in proportion, and up or down is far as well */
    far: (a: { shape: Shape; high: number }, b: { shape: Shape; high: number }): number =>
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
/** how many ways are drawn for a move before it goes the usual one */
const DRAWS = 6;
/** how many of the nearest poses are asked for a first step from where the body is */
const NEAREST = 24;

/** Ways from where the body is to any pose, by way of others where that is better. */
export function traveller(body: Body, rules: Rules, entries: readonly Entry[], links: Links) {
  if (links.poses.length !== entries.length || entries.some((entry, i) => entry.name !== links.poses[i]))
    throw new Error('The links are of another library than these poses. Run movement.ts link.');
  const route = router(body, rules);
  const cost = coster(body, rules);
  const all = entries.flatMap((entry) => [poseOf(body, entry), poseOf(body, entry, true)]);
  const seen = all.map(cost.seen);
  // (each link goes both ways, and between the other sides of both as well)
  const from: [number, number][][] = all.map(() => []);
  links.links.forEach((list, k) => {
    for (const [to, c] of list)
      for (const [a, b] of [
        [2 * k, to],
        [across(2 * k), across(to)],
      ] as const) {
        from[a]?.push([b, c]);
        from[b]?.push([a, c]);
      }
  });

  /** which of the library's poses to go by, the last of them where it goes: the cheapest way */
  function by(start: Pose, to: number): number[] {
    const here = cost.seen(start);
    const near = seen.map((one, i) => [i, cost.far(here, one)] as const).sort((a, b) => a[1] - b[1]);
    const least = all.map(() => Infinity);
    const before = all.map(() => -1);
    for (const [i, c] of near.slice(0, NEAREST))
      least[i] = c + cost.falls(start, all[i] as Pose) + (i === to ? 0 : STOP);
    const done = new Set<number>();
    while (!done.has(to)) {
      let next = -1;
      for (let i = 0; i < least.length; i++)
        if (!done.has(i) && (next < 0 || (least[i] as number) < (least[next] as number))) next = i;
      if (least[next] === Infinity) break; // (nothing leads there: it goes straight)
      // (the links are known not to whip; a first step from where the body is has to be asked, and only once it is the best)
      if ((before[next] as number) < 0 && cost.whips(start, all[next] as Pose)) {
        least[next] = Infinity;
        continue;
      }
      done.add(next);
      for (const [i, c] of from[next] as [number, number][]) {
        const through = (least[next] as number) + c + (i === to ? 0 : STOP);
        if (through < (least[i] as number)) [least[i], before[i]] = [through, next];
      }
    }
    const way = [to];
    while ((before[way[0] as number] as number) >= 0) way.unshift(before[way[0] as number] as number);
    return way;
  }
  return {
    /** the way to an entry, or to its other side; a seed makes it one of the many ways a person might go */
    to(
      start: Pose,
      entry: number,
      mirrored = false,
      seed?: number,
    ): { seconds: number; by: string[]; at: (seconds: number) => Pose } {
      const way = by(start, 2 * entry + (mirrored ? 1 : 0));
      const legs: Route[] = [];
      let here = start;
      way.forEach((i, k) => {
        const there = beside(body, here, all[i] as Pose);
        const going = {
          passes: { from: k > 0, to: k < way.length - 1 },
          sources: (entries[i >> 1] as Entry).sources,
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
      return {
        seconds,
        by: way.map((i) => `${(entries[i >> 1] as Entry).name}${i % 2 ? ', other side' : ''}`),
        at(time) {
          let left = time;
          for (const leg of legs) {
            if (left <= leg.seconds || leg === legs.at(-1)) return leg.at(left / leg.seconds);
            left -= leg.seconds;
          }
          return here;
        },
      };
    },
  };
}
