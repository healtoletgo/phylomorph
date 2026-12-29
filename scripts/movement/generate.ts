// Ways into the poses that nobody was recorded going to, and out of them: `movement.ts generate`. Kimodo makes each move a few times, on
// this computer. What it made is told as a recorded way is (went.ts), and only a way with nothing wrong with it goes into
// library/generated.json. The moves themselves are kept with the recordings, where git ignores them.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fk, type Pose } from '../../src/arising/body.ts';
import { about, less, plus, turned, type V } from '../../src/arising/turns.ts';
import { atOnce } from './at-once.ts';
import { fitted } from './fitted.ts';
import { kept } from './kept.ts';
import { jointsAs, MADE_OF, type Made, MODEL, moves, pointsMade, RATE, runMany, SEEDS, skeleton } from './kimodo.ts';
import { type Entry, poseOf, traveller } from './library.ts';
import {
  digestOf,
  everyPose,
  type GeneratedWays,
  recordedLinks,
  wholeRules,
  withGenerated,
  writeGenerated,
} from './library-files.ts';
import { faultsOf, measuringWays } from './review/measures.ts';
import { body } from './rig.ts';
import { router } from './route.ts';
import { facing } from './shape.ts';
import type { Between, Take } from './take.ts';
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

/** every pose that has a way it is taught, from the pose before it and back */
export function pairsTaught(entries: readonly Entry[]): Pair[] {
  const at = (name: string): number => {
    const i = entries.findIndex((entry) => entry.name === name);
    if (i < 0) throw new Error(`The library has no pose "${name}", which ways-in.ts names.`);
    return i;
  };
  const pair = (from: number, to: number): Pair => {
    // (of other poses, though they have the same names, or by another model, what was made is another's)
    const poses = [from, to].map((i) => [entries[i]?.name, digestOf(entries[i] as Entry)]);
    const said = JSON.stringify([MODEL, SEEDS, ...poses]);
    return { id: createHash('sha256').update(said).digest('hex').slice(0, 16), from, to };
  };
  const all = [...WAY_IN].map(([pose, before]) => [at(before), at(pose)] as const);
  return [...all.map(([a, b]) => pair(a, b)), ...all.map(([a, b]) => pair(b, a))];
}

type Work = 'ask' | 'tell' | 'check';
const working = <T>(work: Work, items: readonly unknown[], data: object = {}): Promise<T[]> =>
  atOnce<T>(import.meta.url, items, { ...data, generates: work });

export async function generateAll(words: string[]): Promise<void> {
  if (words.length) throw new Error(`generate takes no words, and was given "${words.join(' ')}".`);
  const pairs = pairsTaught(everyPose());
  for (const what of ['asked', 'made']) fs.mkdirSync(kept('kimodo', 'ways', what), { recursive: true });
  await working<null>(
    'ask',
    pairs.filter(({ id }) => !fs.existsSync(fileOf('asked', id))),
  );
  const missing = pairs.filter(({ id }) => !fs.existsSync(fileOf('made', id)));
  process.stdout.write(`${pairs.length} moves, ${missing.length} of them still to make\n`);
  if (missing.length) {
    // (those as long as each other together, as they are made side by side)
    const jobs = missing.map(({ id }) => readOf<Asked>('asked', id)).sort((a, b) => a.frames - b.frames);
    await runMany(
      jobs.map(({ id, frames, seeds, start, end }) => ({ id, frames, seeds, start, end })),
      kept('kimodo', 'ways', 'made'),
    );
  }
  writeGenerated(await waysFrom(pairs));
}
/** the ways with nothing wrong with them, from what was made for each pair */
export async function waysFrom(pairs: readonly Pair[]): Promise<GeneratedWays> {
  const every = await working<{ ways: GeneratedWay[]; failed: string[] }>('tell', pairs);
  for (const line of every.flatMap(({ failed }) => failed)) process.stderr.write(`generate: left out: ${line}\n`);
  const all: GeneratedWays = { format: 'generated 1', model: MODEL, bones: bonesOf(body), ways: [] };
  // (each is judged as the body goes by it, with all that is done to a way as it is shown; where one has a fault, the next is tried)
  const sure: (GeneratedWay | undefined)[] = every.map(() => undefined);
  let left = [...every.keys()];
  for (let turn = 0; left.length; turn++) {
    left = left.filter((i) => every[i]?.ways[turn]);
    const some = left.map((i) => every[i]?.ways[turn] as GeneratedWay);
    const sound = some.length ? await working<boolean>('check', some, { all: { ...all, ways: some } }) : [];
    left.forEach((i, k) => {
      if (sound[k]) sure[i] = some[k];
    });
    left = left.filter((i) => !sure[i]);
  }
  const ways = sure.flatMap((way) => (way ? [way] : []));
  process.stdout.write(`generated.json: ${ways.length} of ${pairs.length} have nothing wrong\n`);
  return { ...all, ways };
}

/** write down what the model is asked for between two poses: to the side of the second that our own way is quicker to */
function asking(): (pair: Pair) => null {
  const entries = everyPose();
  const { to: goes } = traveller(body, wholeRules(), entries, recordedLinks());
  const kin = skeleton();
  return ({ id, from, to }) => {
    const first = poseOf(body, entries[from] as Entry);
    const [one, other] = [false, true].map((side) => goes(first, to, side)) as [
      ReturnType<typeof goes>,
      ReturnType<typeof goes>,
    ];
    const otherSide = other.seconds < one.seconds;
    const way = otherSide ? other : one;
    const last = way.at(way.seconds);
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
      { p: last.p, q: Float32Array.from(last.q) },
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
/** A way is round about where it goes this many times as far as our own does, and the hips go up and down this much more, metres: one
 * pushed itself up from the floor to lie down on it again. */
const ROUNDABOUT = { far: 1.5, bobs: 0.05 };
/** whether the body, going by a way as the page shows it, has nothing wrong, and does not go round about */
function checking(all: GeneratedWays): (way: GeneratedWay) => boolean {
  const entries = everyPose();
  const measure = measuringWays(body);
  const [own, goes] = [recordedLinks(), withGenerated(recordedLinks(), all)].map(
    (links) => traveller(body, wholeRules(), entries, links).to,
  ) as [ReturnType<typeof traveller>['to'], ReturnType<typeof traveller>['to']];
  const at = (name: string): number => entries.findIndex((entry) => entry.name === name);
  return ({ between: { from, to } }) => {
    const ends = [poseOf(body, entries[at(from.pose)] as Entry), at(to.pose), to.otherSide] as const;
    const way = goes(...ends);
    // (it goes straight there, and so by this way)
    if (!way.models.length || way.by.length > 1) return false;
    const is = measure(way.at, way.seconds);
    if (faultsOf(is).length) return false;
    const ours = own(...ends);
    const was = measure(ours.at, ours.seconds);
    return is.round < ROUNDABOUT.far * was.round || is.bobs < was.bobs + ROUNDABOUT.bobs;
  };
}
if (!isMainThread) {
  const { generates, mine, all } = workerData as { generates?: Work; mine: never[]; all: GeneratedWays };
  const works: Record<Work, () => (item: never) => unknown> = {
    ask: asking,
    tell: telling,
    check: () => checking(all),
  };
  if (generates) parentPort?.postMessage(mine.length ? mine.map(works[generates]()) : []);
}
