// What people's moves teach, learned from three people in four and tried on the fourth: how long a move takes, when each part goes,
// and how a foot steps (meta/design/movement-library.md, "What people's movement teaches"). `movement.ts learn`.
import fs from 'node:fs';
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fk, type Pose, type Skeleton } from '../../src/arising/body.ts';
import { dot, less, long, type Q, type V } from '../../src/arising/turns.ts';
import { atOnce } from './at-once.ts';
import { moving } from './contacts.ts';
import { takeFiles } from './index.ts';
import { holdsIn, onWhat } from './index-poses.ts';
import { kept } from './kept.ts';
import { alike, type RulesOfSource, write } from './library-files.ts';
import { movesIn } from './moves.ts';
import { pointsOf, SIDES } from './points.ts';
import { body } from './rig.ts';
import { GROUPS, type Part, type Rules, router, STRAYS, trunkOf, type Way } from './route.ts';
import { LOOKS, mean, rulesFrom, type Seen, share } from './rules-from.ts';
import { between, facing, PARTS, type Shape, shaper } from './shape.ts';
import { believable, checked, type Take } from './take.ts';
import { type Shown, signer, told } from './tell.ts';
import { HARMONICS, harmonicsIn, NOWHERE, placesAside, turnsAside } from './variation.ts';

/** a move whose way is longer than this for its ends went by way of something else, and does not teach how one goes there */
const DIRECT = 1.6;
/** the most takes of one person that are learned from, and of one source that are tried */
const OF_ONE = 120;
const TRIES = 360;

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
  /** what ours showed of itself, to learn from again */
  again: Seen;
  theirs: Seen;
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
/** the middle size of what is drawn evenly to every side, in deviations: to the two sides of a way, and to three */
const SIDEWAYS = { two: 1.177, three: 1.538 };
/** How far each part strayed to the side of its way. A bone that was not seen (`unseen`) says nothing: it is not one that kept still. */
function asideOf(poses: readonly Pose[], places: readonly V[], unseen: ReadonlySet<string>): Seen['aside'] {
  const of = (part: Part, { gone, aside }: { gone: V; aside: V[] }, nowhere: number): Seen['aside'][number] => {
    const axes = ([0, 1, 2] as const).map((axis) => harmonicsIn(aside.map((v) => v[axis])));
    const size = long(gone) < nowhere ? SIDEWAYS.three : SIDEWAYS.two;
    const each = Array.from(
      { length: HARMONICS },
      (_, k) => Math.hypot(...axes.map((axis) => axis[k] as number)) / size,
    );
    return { part, gone: long(gone), each };
  };
  return [
    of('place', placesAside(places), NOWHERE.place),
    ...STRAYS.filter(([, [bone]]) => !unseen.has(bone as string)).map(([part, [bone]]) => {
      const i = body.h.bones.indexOf(bone as string);
      const turns = poses.map(({ q }) => [...q.subarray(4 * i, 4 * i + 4)] as unknown as Q);
      return of(part, turnsAside(turns), NOWHERE.turn);
    }),
  ];
}
type Job = { mine: string[]; rules?: Rules[] };
type Made = { seen: Seen[]; tried: Tried[]; shown: Shown[] };
async function inParts(files: readonly string[], rules?: Rules[]): Promise<Made> {
  const parts = await atOnce<Made>(import.meta.url, files, { ...(rules && { rules }) });
  return {
    seen: parts.flatMap((part) => part.seen),
    tried: parts.flatMap((part) => part.tried),
    shown: parts.flatMap((part) => part.shown),
  };
}
/** who a take is of or what its licence is, from its first words: the rest of it is long */
function saidOf(file: string, key: 'person' | 'licence'): string {
  const start = Buffer.alloc(4096);
  const open = fs.openSync(kept('takes', file), 'r');
  fs.readSync(open, start);
  fs.closeSync(open);
  const found = new RegExp(`"${key}":("(?:[^"\\\\]|\\\\.)*")`).exec(start.toString('utf8'))?.[1];
  if (!found) throw new Error(`${file} does not say near its start what its ${key} is. Read it again.`);
  return JSON.parse(found) as string;
}
/** a list of numbers to a line */
const lined = (rules: Rules | RulesOfSource): string =>
  `${JSON.stringify(rules, null, 1).replace(/\n\s+(?=[-\d\]])/g, ' ')}\n`;
/** What the moves teach. Those whose licence asks for the same terms teach how the people of their own source go, and nothing of how
 * everybody does, as that would put it under their terms. */
function learned(own: readonly Seen[], apart: readonly Seen[]): { rules: Rules; ofSource: Record<string, Way> } {
  const ofSource: Record<string, Way> = {};
  for (const source of new Set(apart.map((move) => move.source))) {
    const way = rulesFrom([...own, ...apart.filter((move) => move.source === source)]).sources[source];
    if (way) ofSource[source] = way;
  }
  return { rules: rulesFrom(own), ofSource };
}

/** at most so many of each group, evenly through it */
function someOf(list: readonly string[], of: (file: string) => string, most: number): string[] {
  const groups = new Map<string, string[]>();
  for (const file of list) groups.set(of(file), [...(groups.get(of(file)) ?? []), file]);
  return [...groups.values()].flatMap((same) => same.filter((_, i) => i % Math.ceil(same.length / most) === 0));
}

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
  // (each person counts once however many they are, so that more than this of one of them teach little)
  const files = someOf(takeFiles(), (file) => saidOf(file, 'person'), OF_ONE);
  const licences = new Map(files.map((file) => [file, saidOf(file, 'licence')]));
  const asks = (file: string): boolean => alike(licences.get(file) as string);
  const { seen: own } = await inParts(files.filter((file) => !asks(file)));
  const { seen: apart } = await inParts(files.filter(asks));
  const seen = [...own, ...apart];
  const people = new Set(seen.map(({ person }) => person));
  const say = (words: string): void => void process.stdout.write(`${words}\n`);
  say(`${seen.length} direct moves by ${people.size} people`);
  const rules = Array.from({ length: FOLDS }, (_, fold) => {
    const others = ({ person }: Seen): boolean => foldOf(person) !== fold;
    const made = learned(own.filter(others), apart.filter(others));
    return { ...made.rules, sources: { ...made.rules.sources, ...made.ofSource } };
  });
  // (so many takes of each source say as much as all of them)
  const some = someOf(files, (file) => file.split('/')[0] as string, TRIES);
  const { tried, shown } = await inParts(some, rules);
  say('each tried by rules learned without its person. Degrees from the person, all through the move:');
  const by = new Map<string, Tried[]>();
  for (const one of tried) by.set(one.source, [...(by.get(one.source) ?? []), one]);
  for (const one of tried) by.set(one.feet, [...(by.get(one.feet) ?? []), one]);
  for (const [name, list] of [['all', tried] as const, ...by]) {
    if (list.length < 10) continue;
    const ways = Object.keys((list[0] as Tried).apart);
    const { apart: others, pairs } = yardstick(list);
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
        `another person ${others.toFixed(1)} (${pairs} pairs); time off by ×${(2 ** off).toFixed(2)}; hips ${ways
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
  // (a rule that is drawn as it was learned is learned again from what was drawn)
  const [drawn, first] = [rulesFrom(tried.map(({ again }) => again)), rulesFrom(tried.map(({ theirs }) => theirs))];
  const beside = (of: (way: Way) => number[]): string => {
    const [a, b] = [of(first), of(drawn)];
    return share(
      a.flatMap((x, i) => (x > 0 ? [(b[i] as number) / x] : [])),
      0.5,
    ).toFixed(2);
  };
  say(
    `learned again from ours, for what was learned from people (1 is the same): timing ${beside(({ variation }) =>
      Object.values(variation.timing),
    )}, aside ${beside(({ variation }) => Object.entries(variation.aside).map(([part, { least, slope }]) => least + slope * (part === 'place' ? 0.1 : 30)))}, ` +
      `finer harmonics ${beside(({ variation }) => [...variation.harmonics.timing.slice(1), ...variation.harmonics.aside.slice(1)])}, ` +
      `unevenness ${beside(({ variation }) => Object.values(variation.spread))}`,
  );
  // (what is kept is learned from everybody, now that it has been tried)
  const { rules: whole, ofSource } = learned(own, apart);
  write('rules.json', lined(whole));
  for (const [source, way] of Object.entries(ofSource)) {
    const file = files.find((name) => name.startsWith(`${source}/`) && asks(name)) as string;
    const licence = licences.get(file) as string;
    write(`rules-${source}.json`, lined({ format: 'rules of a source 1', licence, sources: { [source]: way } }));
    say(`library/rules-${source}.json: ${licence}`);
  }
  say(
    `library/rules.json: ${JSON.stringify({ time: whole.time, step: whole.step, variation: whole.variation, sources: Object.keys(whole.sources) })}`,
  );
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
  const { mine, rules } = workerData as Job;
  const shape = shaper(body);
  const trunk = trunkOf(body);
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
  /** what a move shows, a person's or ours, from the body at even times through it */
  const seenIn = (
    looks: readonly Pose[],
    about: Pick<Seen, 'person' | 'source' | 'seconds' | 'far'>,
    unseen: ReadonlySet<string>,
  ): Seen => {
    const at = looks.map((pose) => fk(body, pose));
    let last = facing(body, at[0] as Skeleton);
    let sum = 0;
    const turns = at.map((sk) => {
      const yaw = facing(body, sk);
      sum += Math.atan2(Math.sin(yaw - last), Math.cos(yaw - last));
      last = yaw;
      return sum;
    });
    const places = at.map((sk) => sk.wp[root] as V);
    return {
      ...about,
      order: orderOf(at.map(shape), turns, places),
      steps: stepsOf(at),
      aside: asideOf(looks, at.map(trunk), unseen),
      feet: feetIn(at),
    };
  };
  const sign = signer(body);
  const all = mine.map((file): Made => {
    const out: Made = { seen: [], tried: [], shown: [] };
    const named = [...file].reduce((sum, c) => (Math.imul(sum, 31) + c.charCodeAt(0)) >>> 0, 7);
    const { take } = believable(checked(JSON.parse(fs.readFileSync(kept('takes', file), 'utf8')) as Take));
    const go = routes?.[foldOf(take.person)];
    // (a wrist alone does not say how the hand is turned)
    const unseen = new Set(
      SIDES.filter((side) => !take.points.includes(`knuckle.index.${side}`)).map((side) => `wrist.${side}`),
    );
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
        while (i < move.to - 1 && (take.times[i + 1] as number) < t) i++;
        const [a, b] = [take.times[i], take.times[i + 1]] as [number, number];
        return plain(poses[i] as Pose, poses[i + 1] as Pose, Math.max(0, Math.min(1, (t - a) / (b - a))));
      });
      const about = { person: take.person, source, seconds: move.seconds, far: move.far };
      const at = looks.map((pose) => fk(body, pose));
      const now = at.map(shape);
      if (!go) {
        out.seen.push(seenIn(looks, about, unseen));
        continue;
      }
      const [from, to] = [poses[move.from], poses[move.to]] as [Pose, Pose];
      const route = go.ours(from, to, { sources: [source] });
      // (one of the many ways, picked by the take's name and the number of the move in it)
      const varying = go.ours(from, to, { sources: [source], seed: named + out.tried.length });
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
        ours: signed(varying.at, varying.seconds),
        'ours, in their time': signed(varying.at, move.seconds),
        'ours, the usual way': signed(route.at, move.seconds),
        'all together': signed(ways['all together'] as (x: number) => Pose, move.seconds),
        'one speed': signed(ways['one speed'] as (x: number) => Pose, move.seconds),
      };
      // (a move too short to say anything of, theirs or ours, is asked of nobody)
      if (theirs && Object.values(made).every(Boolean))
        out.shown.push({ person: take.person, source, take: take.name, theirs, made: made as Shown['made'] });
      out.tried.push({
        ...about,
        said: route.seconds,
        theirs: seenIn(looks, about, unseen),
        again: seenIn(
          Array.from({ length: LOOKS }, (_, k) => varying.at(k / (LOOKS - 1))),
          { ...about, seconds: varying.seconds },
          unseen,
        ),
        apart,
        hips,
        feet: feetIn(at),
        shape: now,
      });
    }
    return out;
  });
  parentPort?.postMessage(all);
}
