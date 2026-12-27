// What people's moves teach, learned from three people in four and tried on the fourth: how long a move takes, when each part goes,
// and how a foot steps (meta/design/movement-library.md, "What people's movement teaches"). `movement.ts learn`.
import fs from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { fk, type Pose, type Skeleton } from '../../src/arising/body.ts';
import { dot, less, long, type V } from '../../src/arising/turns.ts';
import { moving } from './contacts.ts';
import { takeFiles } from './index.ts';
import { holdsIn, onWhat } from './index-poses.ts';
import { kept } from './kept.ts';
import { movesIn } from './moves.ts';
import { pointsOf, SIDES } from './points.ts';
import { body } from './rig.ts';
import { GROUPS, type Part, type Rules, router } from './route.ts';
import { between, facing, PARTS, type Shape, shaper } from './shape.ts';
import { believable, checked, type Take } from './take.ts';
import { type Shown, signer, told } from './tell.ts';

const AT_ONCE = 6;
/** the times through a move at which it is looked at */
const LOOKS = 21;
/** a move whose way is longer than this for its ends went by way of something else, and does not teach how one goes there */
const DIRECT = 1.6;
/** the most takes of one source that are tried */
const TRIES = 360;
const RULES = new URL('library/rules.json', import.meta.url);

interface Seen {
  person: string;
  source: string;
  seconds: number;
  far: number;
  /** how far each part was on its way at each look; none: it hardly moved */
  order: Partial<Record<Part, number[]>>;
  /** each foot that stepped: when it left and came down, how high its toes went and how far */
  steps: { when: [number, number]; high: number; far: number }[];
  feet: string;
}
/** a made move beside a person's, degrees apart at each look, by way of making it */
interface Tried {
  person: string;
  source: string;
  far: number;
  seconds: number;
  /** what the rules say it takes */
  said: number;
  apart: Record<string, number>;
  /** of the way the hips went, m: how far ours are off */
  hips: Record<string, number>;
  /** what the feet do: stay, one steps, both step, one goes up or comes down */
  feet: string;
  /** the person's own way */
  shape: Shape[];
}
/** People are left out a quarter at a time, so that everybody is tried by rules learned without them. */
const FOLDS = 4;
const foldOf = (person: string): number => {
  let sum = 7;
  for (const letter of person) sum = (sum * 31 + letter.charCodeAt(0)) % 9973;
  return sum % FOLDS;
};
const share = (list: readonly number[], at: number): number => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(at * sorted.length))] ?? NaN;
};
/** which part of the body each of a shape's ways tells of */
const TELLS: Part[] = PARTS.map(([from, to]) => {
  if (from === 'root') return 'trunk';
  if (from.startsWith('neck')) return 'head';
  if (from.startsWith('upperleg01') && to.startsWith('upperleg01')) return 'hips';
  if (from.startsWith('upperleg')) return 'thigh';
  if (from.startsWith('lowerleg') || from.startsWith('foot')) return 'shin';
  if (from.startsWith('upperarm01') && to.startsWith('upperarm01')) return 'trunk';
  if (from.startsWith('upperarm')) return 'arm';
  return from.startsWith('lowerarm') ? 'forearm' : 'hand';
});
const wayOf = (shape: Shape, k: number): V => [shape[3 * k], shape[3 * k + 1], shape[3 * k + 2]] as V;
const angle = (a: V, b: V): number => (Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * 180) / Math.PI;

/** how far each part is on its way at each look, where it goes far enough to say */
function orderOf(shapes: readonly Shape[], turns: readonly number[], places: readonly V[]): Seen['order'] {
  const [first, last] = [shapes[0] as Shape, shapes.at(-1) as Shape];
  const sums = new Map<Part, { all: number; way: number[] }>();
  TELLS.forEach((part, k) => {
    const [a, b] = [wayOf(first, k), wayOf(last, k)];
    const whole = angle(a, b);
    if (whole < 12) return;
    const sum = sums.get(part) ?? { all: 0, way: Array.from({ length: LOOKS }, () => 0) };
    sum.all += whole;
    shapes.forEach((shape, i) => {
      // (between both ends: 0 at the one and 1 at the other, however far to the side it goes)
      const [p, q] = [angle(wayOf(shape, k), a), angle(wayOf(shape, k), b)];
      sum.way[i] = (sum.way[i] as number) + (whole * (p + whole - q)) / (2 * whole);
    });
    sums.set(part, sum);
  });
  const out: Seen['order'] = {};
  for (const [part, { all, way }] of sums) out[part] = way.map((x) => x / all);
  const turn = turns.at(-1) as number;
  const [here, there] = [places[0], places.at(-1)] as [V, V];
  const gone = less(there, here);
  if (long(gone) > 0.05) out.place = places.map((at) => dot(less(at, here), gone) / dot(gone, gone));
  if (Math.abs(turn) > 0.25) out.turn = turns.map((yaw) => yaw / turn);
  return out;
}
const flat = (v: V): V => [v[0], 0, v[2]];
/** what the feet do in a move, by its ends */
function feetIn(sks: readonly Skeleton[]): string {
  const ends = SIDES.map((side) => {
    const toe = body.h.bones.indexOf(`toe2-1.${side}`);
    const [a, b] = [sks[0]?.wp[toe], sks.at(-1)?.wp[toe]] as [V, V];
    if (a[1] < 0.06 !== b[1] < 0.06) return b[1] < 0.06 ? 'down' : 'up';
    if (a[1] >= 0.06) return 'air';
    return long(flat(less(b, a))) > 0.05 ? 'step' : 'stay';
  });
  return ends.sort().join('+');
}
/** the steps in a move, by when each foot was off its place */
function stepsOf(sks: readonly Skeleton[]): Seen['steps'] {
  return SIDES.flatMap((side) => {
    const [toe, _other] = [`toe2-1.${side}`, `foot.${side === 'L' ? 'R' : 'L'}`].map((name) =>
      body.h.bones.indexOf(name),
    ) as [number, number];
    const at = sks.map((sk) => sk.wp[toe] as V);
    const [a, b] = [at[0] as V, at.at(-1) as V];
    const far = long(flat(less(b, a)));
    if (far < 0.12 || a[1] > 0.06 || b[1] > 0.06) return [];
    const left = at.findIndex((v) => long(flat(less(v, a))) > 0.1 * far);
    const came = at.findLastIndex((v) => long(flat(less(v, b))) > 0.1 * far);
    if (left < 0 || came <= left) return [];
    const high = Math.max(...at.map((v) => v[1])) - Math.max(a[1], b[1]);
    // (it was seen between a tenth and nine tenths of its way, which `ease` goes in the middle six tenths of its time)
    const [s, e] = [left / (LOOKS - 1), came / (LOOKS - 1)];
    const [mid, half] = [(s + e) / 2, (e - s) / 2 / 0.608];
    return [{ when: [Math.max(0, mid - half), Math.min(1, mid + half)] as [number, number], high, far }];
  });
}
/** learn the rules from what was seen: every person counts the same, however much of them there is */
function rulesFrom(list: readonly Seen[]): Rules {
  const counts = new Map<string, number>();
  for (const { person } of list) counts.set(person, (counts.get(person) ?? 0) + 1);
  // (every source counts the same, and in it every person: no art outweighs another by how many people it had recorded)
  const crowd = new Map<string, Set<string>>();
  for (const { source, person } of list) crowd.set(source, (crowd.get(source) ?? new Set()).add(person));
  const weigh = ({ person, source }: Seen): number =>
    1 / (counts.get(person) as number) / (crowd.get(source) as Set<string>).size;
  /** the value that so much of the weight is below */
  const middle = (values: readonly (readonly [value: number, weight: number])[], below = 0.5): number => {
    const sorted = [...values].sort((a, b) => a[0] - b[0]);
    let left = sorted.reduce((sum, [, w]) => sum + w, 0) * below;
    for (const [value, w] of sorted) {
      left -= w;
      if (left <= 0) return value;
    }
    throw new Error('Nothing was seen that a rule could be learned from.');
  };
  // time: how it grows with the way, each person beside themself only, as people and arts differ in how fast they go
  const own = new Map<string, { x: number; y: number }>();
  for (const move of list) {
    const sum = own.get(move.person) ?? { x: 0, y: 0 };
    const part = 1 / (counts.get(move.person) as number);
    sum.x += Math.log(move.far / 30) * part;
    sum.y += Math.log(move.seconds) * part;
    own.set(move.person, sum);
  }
  let [sxx, sxy] = [0, 0];
  for (const move of list) {
    const { x, y } = own.get(move.person) as { x: number; y: number };
    const [dx, dy] = [Math.log(move.far / 30) - x, Math.log(move.seconds) - y];
    [sxx, sxy] = [sxx + weigh(move) * dx * dx, sxy + weigh(move) * dx * dy];
  }
  const grows = sxy / sxx;
  const one = middle(list.map((move) => [move.seconds / (move.far / 30) ** grows, weigh(move)] as const));
  const off = list.map((move) => [move.seconds / (one * (move.far / 30) ** grows), weigh(move)] as const);
  const orderIn = (feet: 'still' | 'going') =>
    Object.fromEntries(
      GROUPS.map((part) => {
        const those = list.filter((move) => (move.feet === 'stay+stay') === (feet === 'still') && move.order[part]);
        // (too few to say: then by all of them)
        const having = those.length < 12 ? list.filter((move) => move.order[part]) : those;
        if (having.length < 12)
          throw new Error(`Only ${having.length} moves show when the ${part} goes. Read more takes.`);
        const curve = Array.from({ length: LOOKS }, (_, i) =>
          middle(having.map((move) => [(move.order[part] as number[])[i] as number, weigh(move)] as const)),
        );
        // (each number leans on those beside it: a middle of few people is rough, and no body moves so)
        for (let pass = 0; pass < 3; pass++)
          curve.splice(
            0,
            LOOKS,
            ...curve.map((x, k) =>
              k && k < LOOKS - 1 ? ((curve[k - 1] as number) + 2 * x + (curve[k + 1] as number)) / 4 : x,
            ),
          );
        const [low, high] = [curve[0] as number, curve.at(-1) as number];
        let most = 0;
        // (a middle of many can step back a little where they differ; no part does)
        return [part, curve.map((x) => (most = Math.max(most, Math.round(((x - low) / (high - low)) * 1e3) / 1e3)))];
      }),
    ) as Record<Part, number[]>;
  const order: Rules['order'] = { still: orderIn('still'), going: orderIn('going') };
  const lone = list.filter((move) => move.steps.length === 1);
  const both = list.filter((move) => move.steps.length === 2);
  const when = (moves: readonly Seen[], of: (move: Seen) => Seen['steps'][number]): [number, number] =>
    [0, 1].map((k) => middle(moves.map((move) => [of(move).when[k] as number, weigh(move)] as const))) as [
      number,
      number,
    ];
  const sorted = (move: Seen) => [...move.steps].sort((a, b) => a.when[0] + a.when[1] - b.when[0] - b.when[1]);
  const all = list.flatMap((move) => move.steps.map((step) => [step, weigh(move)] as const));
  const fine = (x: number): number => Math.round(x * 1e3) / 1e3;
  return {
    format: 'rules 1',
    time: { one: fine(one), grows: fine(grows), quick: fine(middle(off, 0.1)), slow: fine(middle(off, 0.9)) },
    order,
    step: {
      only: when(lone, (move) => move.steps[0] as Seen['steps'][number]).map(fine) as [number, number],
      first: when(both, (move) => sorted(move)[0] as Seen['steps'][number]).map(fine) as [number, number],
      second: when(both, (move) => sorted(move)[1] as Seen['steps'][number]).map(fine) as [number, number],
      high: [
        fine(middle(all.map(([step, w]) => [step.high / step.far, w] as const))),
        fine(
          share(
            all.map(([step]) => step.high),
            0.15,
          ),
        ),
        fine(
          share(
            all.map(([step]) => step.high),
            0.85,
          ),
        ),
      ],
    },
  };
}
type Job = { files: string[]; rules?: Rules[] };
type Made = { seen: Seen[]; tried: Tried[]; shown: Shown[] };
async function inParts(files: readonly string[], rules?: Rules[]): Promise<Made> {
  const parts = await Promise.all(
    Array.from(
      { length: AT_ONCE },
      (_, part) =>
        new Promise<Made>((done, fail) => {
          const job: Job = { files: files.filter((_name, i) => i % AT_ONCE === part), ...(rules && { rules }) };
          const run = new Worker(new URL(import.meta.url), { workerData: job });
          run.on('message', done);
          run.on('error', fail);
          run.on('exit', (code) => code && fail(new Error(`A worker that learns ended with ${code}.`)));
        }),
    ),
  );
  return {
    seen: parts.flatMap((part) => part.seen),
    tried: parts.flatMap((part) => part.tried),
    shown: parts.flatMap((part) => part.shown),
  };
}
const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / list.length;

/** how far two different people are apart in the same move: the yardstick */
function yardstick(tried: readonly Tried[]): { apart: number; pairs: number } {
  const found: number[] = [];
  for (let i = 0; i < tried.length; i++)
    for (let j = i + 1; j < tried.length; j++) {
      const [a, b] = [tried[i] as Tried, tried[j] as Tried];
      if (a.person === b.person) continue;
      if (between(a.shape[0] as Shape, b.shape[0] as Shape) > 14) continue;
      if (between(a.shape.at(-1) as Shape, b.shape.at(-1) as Shape) > 14) continue;
      found.push(mean(a.shape.slice(1, -1).map((shape, k) => between(shape, b.shape[k + 1] as Shape))));
    }
  return { apart: found.length ? share(found, 0.5) : NaN, pairs: found.length };
}
export async function learnAll(): Promise<void> {
  const began = performance.now();
  const files = takeFiles();
  const { seen } = await inParts(files);
  const people = new Set(seen.map(({ person }) => person));
  const say = (words: string): void => void process.stdout.write(`${words}\n`);
  say(`${seen.length} direct moves by ${people.size} people`);
  const rules = Array.from({ length: FOLDS }, (_, fold) =>
    rulesFrom(seen.filter(({ person }) => foldOf(person) !== fold)),
  );
  // (so many takes of each source, evenly through it, say as much as all of them and take a third of the time)
  const some = files.filter((file, i) => {
    const same = files.filter((other) => other.split('/')[0] === file.split('/')[0]);
    return (i - files.indexOf(same[0] as string)) % Math.ceil(same.length / TRIES) === 0;
  });
  const { tried, shown } = await inParts(some, rules);
  say('each tried by rules learned without its person. Degrees from the person, all through the move:');
  const by = new Map<string, Tried[]>();
  for (const one of tried) by.set(one.source, [...(by.get(one.source) ?? []), one]);
  for (const one of tried) by.set(one.feet, [...(by.get(one.feet) ?? []), one]);
  for (const [name, list] of [['all', tried] as const, ...by]) {
    if (list.length < 10) continue;
    const ways = Object.keys((list[0] as Tried).apart);
    const { apart, pairs } = yardstick(list);
    const off = share(
      list.map((one) => Math.abs(Math.log2(one.seconds / one.said))),
      0.5,
    );
    say(
      `  ${`${name} (${list.length})`.padEnd(17)}${ways
        .map(
          (way) =>
            `${way} ${share(
              list.map((one) => one.apart[way] as number),
              0.5,
            ).toFixed(1)}`,
        )
        .join(', ')}; ` +
        `another person ${apart.toFixed(1)} (${pairs} pairs); time off by ×${(2 ** off).toFixed(2)}; hips ${ways
          .map((way) =>
            (
              100 *
              share(
                list.map((one) => one.hips[way] as number),
                0.5,
              )
            ).toFixed(1),
          )
          .join(', ')} cm`,
    );
  }
  say((await told(shown)).trimEnd());
  // (what is kept is learned from everybody, now that it has been tried)
  const whole = rulesFrom(seen);
  // (a list of numbers to a line)
  fs.writeFileSync(RULES, `${JSON.stringify(whole, null, 1).replace(/\n\s+(?=[-\d\]])/g, ' ')}\n`);
  say(`library/rules.json: ${JSON.stringify({ time: whole.time, step: whole.step })}`);
  say(`${((performance.now() - began) / 1000).toFixed(1)} s`);
}
/** a plain way there, to compare with: every part together, at one speed or as a hand reaches (`smooth`) */
function plain(from: Pose, to: Pose, at: number): Pose {
  const q = new Float32Array(from.q.length);
  for (let i = 0; i < q.length; i += 4) {
    const [a, b] = [from.q.subarray(i, i + 4), to.q.subarray(i, i + 4)];
    const sign = [0, 1, 2, 3].reduce((sum, k) => sum + (a[k] as number) * (b[k] as number), 0) < 0 ? -1 : 1;
    const mixed = [0, 1, 2, 3].map((k) => (a[k] as number) * (1 - at) + sign * (b[k] as number) * at);
    const size = Math.hypot(...mixed);
    for (let k = 0; k < 4; k++) q[i + k] = (mixed[k] as number) / size;
  }
  return { p: [0, 1, 2].map((k) => (from.p[k] as number) * (1 - at) + (to.p[k] as number) * at) as V, q };
}
if (!isMainThread) {
  const { files, rules } = workerData as Job;
  const shape = shaper(body);
  const root = body.h.parents.indexOf(-1);
  const smooth = (x: number): number => x * x * x * (10 - 15 * x + 6 * x * x);
  const even = Array.from({ length: LOOKS }, (_, i) => smooth(i / (LOOKS - 1)));
  const evenly = Object.fromEntries(GROUPS.map((part) => [part, even])) as Record<Part, number[]>;
  // (ours, and ours with one thing learned left out, to see what each is worth)
  const routes = rules?.map((one) => ({
    ours: router(body, one),
    'without order': router(body, {
      ...one,
      order: { still: evenly, going: evenly },
    }),
  }));
  const out: Made = { seen: [], tried: [], shown: [] };
  const sign = signer(body);
  for (const file of files) {
    const { take } = believable(checked(JSON.parse(fs.readFileSync(kept('takes', file), 'utf8')) as Take));
    const go = routes?.[foldOf(take.person)];
    const { poses, seen, together } = moving(body, take);
    const sks = poses.map((pose) => fk(body, pose));
    const shapes = sks.map(shape);
    const source = file.split('/')[0] as string;
    const on = sks.map((sk, i) => onWhat(pointsOf(body, sk), Boolean(together[i])));
    const holds = holdsIn(
      { take: take.name, source, person: take.person, says: take.says },
      take.times,
      seen,
      shapes,
      on,
    );
    for (const move of movesIn(holds, take.times, seen, shapes)) {
      if (move.round > DIRECT) continue;
      const start = take.times[move.from] as number;
      const looks = Array.from({ length: LOOKS }, (_, k) => {
        const t = start + (move.seconds * k) / (LOOKS - 1);
        let i = move.from;
        while (i < move.to && Math.abs((take.times[i + 1] as number) - t) <= Math.abs((take.times[i] as number) - t))
          i++;
        return i;
      });
      const about = { person: take.person, source, seconds: move.seconds, far: move.far };
      const at = looks.map((i) => sks[i] as Skeleton);
      const now = looks.map((i) => shapes[i] as Shape);
      if (!go) {
        let last = facing(body, at[0] as Skeleton);
        let sum = 0;
        const turns = at.map((sk) => {
          const yaw = facing(body, sk);
          sum += Math.atan2(Math.sin(yaw - last), Math.cos(yaw - last));
          last = yaw;
          return sum;
        });
        out.seen.push({
          ...about,
          order: orderOf(
            now,
            turns,
            at.map((sk) => sk.wp[root] as V),
          ),
          steps: stepsOf(at),
          feet: feetIn(at),
        });
        continue;
      }
      const [from, to] = [poses[move.from], poses[move.to]] as [Pose, Pose];
      const route = go.ours(from, to);
      const ways: Record<string, (x: number) => Pose> = {
        ours: route.at,
        'without order': go['without order'](from, to).at,
        'all together': (x) => plain(from, to, smooth(x)),
        'one speed': (x) => plain(from, to, x),
      };
      const apart: Tried['apart'] = {};
      const hips: Tried['hips'] = {};
      for (const [name, way] of Object.entries(ways)) {
        const made = at.map((_, k) => fk(body, way(k / (LOOKS - 1))));
        apart[name] = mean(made.slice(1, -1).map((sk, k) => between(shape(sk), now[k + 1] as Shape)));
        hips[name] = mean(made.slice(1, -1).map((sk, k) => long(less(sk.wp[root] as V, at[k + 1]?.wp[root] as V))));
      }
      const theirs = sign(take.times.slice(move.from, move.to + 1), sks.slice(move.from, move.to + 1));
      /** the same move as it is made, in so many seconds */
      const signed = (way: (x: number) => Pose, seconds: number) => {
        const times = Array.from({ length: Math.max(3, Math.ceil(seconds * 30) + 1) }, (_, i) => i / 30);
        return sign(
          times,
          times.map((t) => fk(body, way(Math.min(1, t / seconds)))),
        );
      };
      const made = {
        ours: signed(route.at, route.seconds),
        'ours, in their time': signed(route.at, move.seconds),
        'all together': signed(ways['all together'] as (x: number) => Pose, move.seconds),
        'one speed': signed(ways['one speed'] as (x: number) => Pose, move.seconds),
      };
      // (a move too short to say anything of, theirs or ours, is asked of nobody)
      if (theirs && Object.values(made).every(Boolean))
        out.shown.push({ person: take.person, source, take: take.name, theirs, made: made as Shown['made'] });
      out.tried.push({ ...about, said: route.seconds, apart, hips, feet: feetIn(at), shape: now });
    }
  }
  parentPort?.postMessage(out);
}
