// Ways into the poses that nobody was recorded going to, and out of them: `movement.ts generate`. Kimodo makes each move a few times, on
// this computer. What it made is told as a recorded way is (went.ts), and goes into library/generated.json unless our own way there has
// much less wrong. The moves themselves are kept with the recordings, where git ignores them.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fk, type Pose } from '../../src/arising/body.ts';
import { about, less, plus, turned, type V } from '../../src/arising/turns.ts';
import { atOnce } from './at-once.ts';
import { fitted } from './fitted.ts';
import { jumping } from './jumps.ts';
import { kept } from './kept.ts';
import { jointsAs, MADE_OF, type Made, MODEL, moves, pointsMade, RATE, runMany, SEEDS, skeleton } from './kimodo.ts';
import { type Entry, LIKED, poseOf, traveller, UPWARD, type Way } from './library.ts';
import {
  digestOf,
  everyPose,
  type GeneratedWays,
  packNamed,
  recordedLinks,
  wholeRules,
  withGenerated,
  writeGenerated,
  writePackWays,
} from './library-files.ts';
import { IN_BETWEEN } from './names.ts';
import type { Pack } from './packs.ts';
import { faultsOf, measuringWays } from './review/measures.ts';
import { body } from './rig.ts';
import { beside, rollsOf, router } from './route.ts';
import { between as apart, facing, shaper } from './shape.ts';
import type { Between, Take } from './take.ts';
import { troubling } from './troubles.ts';
import { WAY_IN } from './ways-in.ts';
import { bonesOf, type Told } from './went.ts';
import { averaged, middleBy, type Once, told } from './went-from.ts';

/** The model is given so much longer than ours takes, and between so long and so long, seconds: it waits when it is done, and that is
 * cut off (`moves`). */
const [LONGER, LEAST, MOST] = [1.3, 1.6, 8];

type GeneratedWay = GeneratedWays['ways'][number];
/** two poses, by their places in the library, and what the files about them are called */
interface Pair {
  id: string;
  from: number;
  to: number;
  /** it goes to the second as the library has it, and never to its other side */
  asItIs?: true;
}
/** what the model was asked for, and how to bring what it made back to where our body was */
interface Asked {
  id: string;
  between: Between;
  frames: number;
  seeds: number[];
  start: V[];
  end: V[];
  yaw: number;
  origin: V;
  /** the last pose, where our way sets it down */
  last: { p: V; q: number[] };
}
const fileOf = (what: 'asked' | 'made', id: string): string => kept('kimodo', 'ways', what, `${id}.json`);
const readOf = <T>(what: 'asked' | 'made', id: string): T => JSON.parse(fs.readFileSync(fileOf(what, id), 'utf8')) as T;

/** Poses that stand for all the others, on the feet and near the floor: half of the library is within 50 degrees of one of them. (Picked as
 * those that the rest are nearest to; of some alike the one that is better known.) */
const ON_FEET = [
  ...['Standing at ease', 'Guard, hand beside the head', 'Tai chi, knee raised, hands at the chest', 'Forward fold'],
  ...['Arms overhead, leaning back', 'Triangle, arm up', 'Standing half lotus, arms wide', 'Bird of paradise'],
  ...['Tai chi, weight back, arms rounded', 'Dolphin', 'Wide-legged forward bend IV'],
];
const LOW = [
  ...['Staff', 'Lying on the back', 'Lying face down, hands by the shoulders', 'Table', 'Easy seat', 'Happy baby'],
  ...['Reverse warrior', 'Upward dog', 'Revolved easy seat', 'Crouching, face in the hands', 'Head to knee I'],
  ...['Camel', 'Uneven bridge'],
];
/** every pose is gone into and out of from so many of them, the nearest: then any two are joined by moves that the model made */
const NEAREST = 3;
/** Of some poses, the nearest to each of the others that has a name of its own: first the nearest of all to each, then the next. */
function nearest(entries: readonly Entry[], some: readonly number[]): (readonly [number, number])[][] {
  const shape = shaper(body);
  const looks = (i: number) => {
    const pose = poseOf(body, entries[i] as Entry);
    return { i, shape: shape(fk(body, pose)), high: pose.p[1] };
  };
  const stand = some.map(looks);
  const near = entries.flatMap((entry, i) => {
    if (entry.variantOf || IN_BETWEEN.has(entry.name) || some.includes(i)) return [];
    const one = looks(i);
    return [
      stand
        .map((to) => ({ to: to.i, far: Math.hypot(apart(one.shape, to.shape), UPWARD * (one.high - to.high)) }))
        .sort((a, b) => a.far - b.far)
        .map(({ to }) => [i, to] as const),
    ];
  });
  return Array.from({ length: NEAREST }, (_, k) => near.map((list) => list[k] as readonly [number, number]));
}
function pairOf(entries: readonly Entry[], from: number, to: number, ...more: string[]): Pair {
  // (of other poses, though they have the same names, or by another model, what was made is another's)
  const poses = [from, to].map((i) => [entries[i]?.name, digestOf(entries[i] as Entry)]);
  const said = JSON.stringify([MODEL, SEEDS, ...poses, ...more]);
  return { id: createHash('sha256').update(said).digest('hex').slice(0, 16), from, to };
}
/** What the model is to make, what matters most first: every pose from the one that it is taught from and back, down to the floor and up
 * from it, between those that stand for the others, and from every pose to those of them that are nearest and back. */
export function pairsOf(entries: readonly Entry[]): Pair[][] {
  const at = (name: string): number => {
    const i = entries.findIndex((entry) => entry.name === name);
    if (i < 0) throw new Error(`The library has no pose "${name}", which generate.ts or ways-in.ts names.`);
    return i;
  };
  const both = (some: (readonly [string, string])[]): (readonly [string, string])[] => [
    ...some,
    ...some.map(([a, b]) => [b, a] as const),
  ];
  const taught = both([...WAY_IN].map(([pose, before]) => [before, pose] as const));
  const between = (some: readonly string[]): (readonly [string, string])[] =>
    both(some.flatMap((a, i) => some.slice(i + 1).map((b) => [a, b] as const)));
  const upAndDown = both(ON_FEET.flatMap((a) => LOW.map((b) => [a, b] as const)));
  const known = new Set<string>();
  const placed = [taught, upAndDown, between(LOW), between(ON_FEET)].map((some) =>
    some.map(([a, b]) => [at(a), at(b)] as const),
  );
  const near = nearest(entries, [...ON_FEET, ...LOW].map(at)).map((some) => [
    ...some,
    ...some.map(([a, b]) => [b, a] as const),
  ]);
  return [...placed, ...near].map((some) =>
    some
      .map(([a, b]) => pairOf(entries, a, b))
      .filter(({ id }) => {
        const is = known.has(id);
        known.add(id);
        return !is;
      }),
  );
}

type Work = 'ask' | 'tell' | 'own' | 'check';
const working = <T>(work: Work, items: readonly unknown[], data: object = {}): Promise<T[]> =>
  atOnce<T>(import.meta.url, items, { ...data, generates: work });

export async function generateAll(words: string[]): Promise<void> {
  if (words.length > 1) throw new Error(`generate takes one pack or nothing, and was given "${words.join(' ')}".`);
  if (words[0]) return generatePack(packNamed(words[0]));
  const parts = pairsOf(everyPose());
  await make(parts);
  writeGenerated(await waysFrom(parts.flat()));
}
/** the best that the model made for each link of a pack, however good our own way is: the body goes by nothing else there */
async function generatePack(pack: Pack): Promise<void> {
  const entries = everyPose();
  const at = (name: string): number => entries.findIndex((entry) => entry.name === name);
  const pairs = pack.links.map(([from, to]): Pair => {
    const pair = pairOf(entries, at(from), at(to));
    // (what was made for it already serves, if that is not to the other side of the second)
    const serves = !fs.existsSync(fileOf('asked', pair.id)) || !readOf<Asked>('asked', pair.id).between.to.otherSide;
    return serves ? { ...pair, asItIs: true } : { ...pairOf(entries, at(from), at(to), 'as it is'), asItIs: true };
  });
  await make([pairs]);
  const ways = await waysFrom(pairs, true);
  if (ways.ways.length < pairs.length) {
    const has = new Set(ways.ways.map(({ between }) => `${between.from.pose} → ${between.to.pose}`));
    const none = pack.links.map(([from, to]) => `${from} → ${to}`).filter((link) => !has.has(link));
    throw new Error(
      `The pack ${pack.name} is not written: none of what Kimodo made can be used for ${none.join(', ')}.`,
    );
  }
  writePackWays(pack, ways);
}
/** have the model make what there is not yet of some pairs, part after part */
async function make(parts: readonly Pair[][]): Promise<void> {
  const pairs = parts.flat();
  for (const what of ['asked', 'made']) fs.mkdirSync(kept('kimodo', 'ways', what), { recursive: true });
  const outdated = pairs.filter(isTurned());
  if (outdated.length)
    process.stdout.write(`${outdated.length} moves were asked for with another turn or place, and are made again\n`);
  // (what was made for it is kept beside, and no longer read)
  for (const { id } of outdated)
    for (const what of ['asked', 'made'] as const)
      if (fs.existsSync(fileOf(what, id))) fs.renameSync(fileOf(what, id), `${fileOf(what, id)}.turned`);
  await working<null>(
    'ask',
    pairs.filter(({ id }) => !fs.existsSync(fileOf('asked', id))),
  );
  for (const part of parts) {
    const missing = part.filter(({ id }) => !fs.existsSync(fileOf('made', id)));
    process.stdout.write(`${part.length} moves, ${missing.length} of them still to make\n`);
    if (!missing.length) continue;
    // (those as long as each other together, as they are made side by side)
    const jobs = missing.map(({ id }) => readOf<Asked>('asked', id)).sort((a, b) => a.frames - b.frames);
    await runMany(
      jobs.map(({ id, frames, seeds, start, end }) => ({ id, frames, seeds, start, end })),
      kept('kimodo', 'ways', 'made'),
    );
  }
}
/** what there is to say against a way as the page shows it */
interface Against {
  wrong: number;
  round: number;
  bobs: number;
  /** how far it jumps, metres a second (jumps.ts) */
  jump: number;
}
/** what a way jumps less than this is not seen, metres a second; each more is held against it as much as a fault */
const JUMPS = 2;
/** A way is round about where it goes this many times as far as our own does, and the hips go up and down this much more, metres: one
 * pushed itself up from the floor to lie down on it again. */
const ROUNDABOUT = { far: 1.5, bobs: 0.05 };
/** whether a way that was made is gone rather than our own */
const isGone = (made: Against, own: Against): boolean =>
  made.wrong <= own.wrong + LIKED &&
  (made.round < ROUNDABOUT.far * own.round || made.bobs < own.bobs + ROUNDABOUT.bobs);

/** the hips are asked for turned this much otherwise than the pose is set down now, degrees: another move */
const TURNED = 30;
/** or to have it so far along the floor from there, metres, where one of the two is on the shoulders */
const SLID = 0.2;
/** whether a pair was asked for with the second pose turned another way than it is set down now */
function isTurned(): (pair: Pair) => boolean {
  const entries = everyPose();
  const root = 4 * body.h.parents.indexOf(-1);
  return ({ id, from, to }) => {
    if (!fs.existsSync(fileOf('asked', id))) return false;
    const { between, last } = readOf<Asked>('asked', id);
    const first = poseOf(body, entries[from] as Entry);
    const next = poseOf(body, entries[to] as Entry, between.to.otherSide);
    const { p, q } = beside(body, first, next);
    const near = [0, 1, 2, 3].reduce((sum, k) => sum + (q[root + k] as number) * (last.q[root + k] as number), 0);
    if (2 * Math.acos(Math.min(1, Math.abs(near))) * (180 / Math.PI) > TURNED) return true;
    // (onto the shoulders the back stays where it is: asked for by where the feet are, the whole body slid over the floor)
    const rolls = [first, next].some((pose) => rollsOf(body).isOn(fk(body, pose)));
    return rolls && Math.hypot(p[0] - last.p[0], p[2] - last.p[2]) > SLID;
  };
}
/** of what was made for each pair, the way with the least wrong, if it is to be gone rather than our own */
export async function waysFrom(pairs: readonly Pair[], ofPack = false): Promise<GeneratedWays> {
  const every = await working<{ ways: GeneratedWay[]; failed: string[] }>('tell', pairs);
  for (const line of every.flatMap(({ failed }) => failed)) process.stderr.write(`generate: left out: ${line}\n`);
  const all: GeneratedWays = { format: 'generated 1', model: MODEL, bones: bonesOf(body), ways: [] };
  const pairsMade = every.flatMap(({ ways }) => (ways[0] ? [{ first: ways[0], ways }] : []));
  const own = await working<Against>(
    'own',
    pairsMade.map(({ first }) => first),
  );
  // (each is judged as the body goes by it, with all that is done to a way as it is shown; a pair has one way at a time in the links)
  const best: { way: GeneratedWay; wrong: number; jump: number }[] = [];
  for (let turn = 0; pairsMade.some(({ ways }) => ways[turn]); turn++) {
    const some = pairsMade.flatMap(({ ways }, k) => ways.slice(turn, turn + 1).map((way) => ({ k, way })));
    const tried = some.map(({ way }) => way);
    const found = await working<Against | null>('check', tried, { all: { ...all, ways: tried }, itself: ofPack });
    some.forEach(({ k, way }, n) => {
      const is = found[n];
      if (is && (ofPack || isGone(is, own[k] as Against)) && is.wrong < (best[k]?.wrong ?? Infinity))
        best[k] = { way, wrong: is.wrong, jump: is.jump };
    });
  }
  const chosen = pairsMade.flatMap((_, k) => (best[k] ? [best[k].way] : []));
  for (const { way, jump } of best.filter((one) => one && one.jump > JUMPS))
    process.stderr.write(
      `generate: jumps ${jump.toFixed(1)} m/s in every making: ${way.between.from.pose} → ${way.between.to.pose}\n`,
    );
  process.stdout.write(`generated.json: ${chosen.length} of ${pairs.length} are gone rather than our own\n`);
  return { ...all, ways: chosen };
}

/** write down what the model is asked for between two poses: to the side of the second that our own way is quicker to */
function asking(): (pair: Pair) => null {
  const entries = everyPose();
  const { to: goes } = traveller(body, wholeRules(), entries, recordedLinks());
  const kin = skeleton();
  return ({ id, from, to, asItIs }) => {
    const first = poseOf(body, entries[from] as Entry);
    const [one, other] = [false, true].map((side) => goes(first, to, side)) as [
      ReturnType<typeof goes>,
      ReturnType<typeof goes>,
    ];
    const otherSide = !asItIs && other.seconds < one.seconds;
    const way = otherSide ? other : one;
    // (set down as the straight way would, which is where this one is used: by way of other poses ours may end turned)
    const last = beside(body, first, poseOf(body, entries[to] as Entry, otherSide));
    const yaw = facing(body, fk(body, first));
    const start = jointsAs(kin, first);
    const origin: V = [(start[0] as V)[0], 0, (start[0] as V)[2]];
    const put = (joints: V[]): V[] => joints.map((p) => turned(about(-yaw), less(p, origin)));
    const seconds = Math.min(MOST, Math.max(LEAST, way.seconds * LONGER));
    const asked: Asked = {
      id,
      between: {
        from: { pose: (entries[from] as Entry).name, otherSide: false },
        to: { pose: (entries[to] as Entry).name, otherSide },
      },
      ...{ frames: Math.round(seconds * RATE) + 1, seeds: SEEDS, start: put(start), end: put(jointsAs(kin, last)) },
      ...{ yaw, origin, last: { p: [...last.p] as V, q: [...last.q] } },
    };
    // (whole or not at all)
    fs.writeFileSync(`${fileOf('asked', id)}.part`, JSON.stringify(asked));
    fs.renameSync(`${fileOf('asked', id)}.part`, fileOf('asked', id));
    return null;
  };
}
/** the ways that were made for a pair, the middle of them and each, those with the fewest faults first: a limb in the body is no reason to
 * leave one out yet, as limbs are carried round it when the way is shown */
function telling(): (pair: Pair) => { ways: GeneratedWay[]; failed: string[] } {
  const entries = everyPose();
  const kin = skeleton();
  const measure = measuringWays(body);
  const route = router(body, wholeRules());
  const toldBy = bonesOf(body);
  return ({ id, from, to }) => {
    const { between, yaw, origin, last } = readOf<Asked>('asked', id);
    const [first, end]: [Pose, Pose] = [
      poseOf(body, entries[from] as Entry),
      // (as high as the pose is now: how it rests on the floor may have been put right since it was asked for)
      { p: [last.p[0], poseOf(body, entries[to] as Entry).p[1], last.p[2]], q: Float32Array.from(last.q) },
    ];
    const failed: string[] = [];
    const once = (one: Made): Once[] => {
      try {
        const frames = pointsMade(kin, moves(one), (p) => plus(turned(about(yaw), p), origin));
        const take = { name: id, points: MADE_OF, times: frames.map((_, i) => i / RATE), frames } as unknown as Take;
        const poses = fitted(body, take, first, end);
        const at = (pose: number, frame: number) => ({ pose, frame });
        const ends = [at(0, 0), at(2, poses.length - 1)] as const;
        const seconds = (poses.length - 1) / RATE;
        return [told(body, (i) => fk(body, poses[i] as Pose), poses, ...ends, `seed ${one.seed}`, seconds)];
      } catch (error) {
        // (some moves cannot be put on our body: the others of the pair still can)
        failed.push(`${between.from.pose} → ${between.to.pose}, seed ${one.seed}: ${(error as Error).message}`);
        return [];
      }
    };
    const all = readOf<Made[]>('made', id).flatMap(once);
    const alone = all.map((one) => averaged([one], one, new Map([[one.person, 1]])));
    const middle = middleBy(all)?.told;
    const { sources } = entries[to] as Entry;
    const wrong = (went: Told): number => {
      const passes = { from: false, to: false };
      const way = route(first, end, { went: { model: MODEL, ...went }, toldBy, passes, sources });
      return faultsOf(measure((time) => way.at(time / way.seconds), way.seconds)).length;
    };
    const sorted = [...(middle ? [middle] : []), ...alone]
      .map((one) => ({ one, faults: wrong(one) }))
      .sort((a, b) => a.faults - b.faults);
    const of: GeneratedWay['of'] = [digestOf(entries[from] as Entry), digestOf(entries[to] as Entry)];
    return { ways: sorted.map(({ one }) => ({ between, of, went: one })), failed };
  };
}
/** what there is to say against our own way between the poses of one that was made, or with `all` against that one itself; null where the
 * links have another way there, as people were recorded going it */
function against(all?: GeneratedWays, itself = false): (way: GeneratedWay) => Against | null {
  const entries = everyPose();
  const [measure, trouble, jumps] = [measuringWays(body), troubling(body), jumping(body)];
  const { by, to: goes } = traveller(
    body,
    wholeRules(),
    entries,
    all ? withGenerated(recordedLinks(), all) : recordedLinks(),
  );
  const at = (name: string): number => entries.findIndex((entry) => entry.name === name);
  return ({ between: { from, to }, went }) => {
    const first = poseOf(body, entries[at(from.pose)] as Entry);
    // (in a pack it is that one which is gone, whoever else went there, or between two poses like these)
    const each = itself && all ? { each: [{ model: all.model, ...went }] } : {};
    const way: Way = all
      ? by(first, { by: [2 * at(to.pose) + (to.otherSide ? 1 : 0)], ...each })
      : goes(first, at(to.pose), to.otherSide);
    if (all && !itself && !way.models.length) return null;
    const { round, bobs } = measure(way.at, way.seconds);
    // (only a pack's: the others are not chosen again, and theirs were chosen by what is wrong alone)
    const jump = itself ? jumps(way.at, way.seconds) : 0;
    return { wrong: trouble(way.at, way.seconds) + Math.max(0, jump - JUMPS), round, bobs, jump };
  };
}
if (!isMainThread) {
  const { generates, mine, all, itself } = workerData as {
    generates?: Work;
    mine: never[];
    all: GeneratedWays;
    itself?: boolean;
  };
  const works: Record<Work, () => (item: never) => unknown> = {
    ask: asking,
    tell: telling,
    own: () => against(),
    check: () => against(all, itself),
  };
  if (generates) parentPort?.postMessage(mine.length ? mine.map(works[generates]()) : []);
}
