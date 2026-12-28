// Go through every take: put it on our body, find its holds, group them into the poses recordings share, and write the library.
// What one person did stays on this machine (refs/mocap/index); the library, the middle of what people hold, is committed.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { type Body, fk, type Pose, type Skeleton } from '../../src/arising/body.ts';
import { plus, times, type V } from '../../src/arising/turns.ts';
import { moving } from './contacts.ts';
import { type Group, grouped, type Hold, holdsIn, onWhat } from './index-poses.ts';
import { kept } from './kept.ts';
import { checkedPoses, type Entry, type From, poseOf } from './library.ts';
import { middle, type Point, type Points, pointsOf } from './points.ts';
import { yogaEntries } from './read-yoga.ts';
import { body } from './rig.ts';
import { facing, shaper } from './shape.ts';
import { DATABASES, type Database } from './sources.ts';
import { believable, checked, type Take } from './take.ts';
import { told } from './told.ts';
import { weigher } from './weight.ts';

const AT_ONCE = 6;
/** a licence that asks for the same terms on what is made of it. Such poses are found by themselves, and are a file of their own
 * for each source, so that no other pose comes under its terms */
const ALIKE = /-SA\b/;
/** one person's pose is kept if they held it this long, seconds, or came back to it */
const HELD = 0.5;

/** a hold with where our body's points were in it, facing +z, its hips over the middle */
export type Placed = Hold & { points: [Point, V][] };
interface Known {
  name: string;
  source: string;
  person: string;
  licence: string;
  credit: string;
  url: string;
}

/** a skeleton's points, turned to face +z, with the hips over the middle */
export function faced(of: Body, sk: Skeleton): [Point, V][] {
  const points = pointsOf(of, sk);
  const yaw = facing(of, sk);
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const mid = middle(points, 'hip') as V;
  return (Object.entries(points) as [Point, V][]).map(([name, [x, y, z]]) => {
    const [dx, dz] = [x - mid[0], z - mid[2]];
    return [name, [dx * c - dz * s, y, dx * s + dz * c]];
  });
}
/** the pose of our body whose points are nearest these: solved as a recording is, after a moment of standing that gives the floor */
export function solved(points: [Point, V][], name: string): Pose {
  const still = new Float32Array(body.h.bones.length * 4);
  for (let i = 3; i < still.length; i += 4) still[i] = 1;
  const stood = pointsOf(body, fk(body, { p: [body.rest[0] ?? 0, body.rest[1] ?? 0, body.rest[2] ?? 0], q: still }));
  const names = points.map(([point]) => point);
  const frames = [names.map((point) => stood[point] as V), points.map(([, at]) => at)];
  const take = checked({
    ...{ format: 'take 1', name, person: 'the middle of many', says: '' },
    source: { url: 'made here', licence: 'made here', credit: 'made here', sha256: '0'.repeat(64) },
    ...{ sizes: 'measured', worked: [], points: names },
    // (each still for half a second, and far apart in time, so that neither counts as moving)
    times: Array.from({ length: 32 }, (_, i) => (i < 16 ? i / 30 : 10 + i / 30)),
    frames: Array.from({ length: 32 }, (_, i) => frames[i < 16 ? 0 : 1] as V[]),
  });
  return moving(body, take).poses[26] as Pose;
}
/** the middle of a group's holds: each person's own middle first, so that nobody counts twice */
function centre(group: Group): [Point, V][] {
  const by = new Map<string, Placed[]>();
  for (const hold of group.holds as Placed[]) by.set(hold.person, [...(by.get(hold.person) ?? []), hold]);
  // (what a camera's model guesses counts a third of what was measured)
  const people = [...by.values()].map((holds) => ({ holds, counts: holds[0]?.source === 'videos' ? 1 / 3 : 1 }));
  const all = people.reduce((sum, { counts }) => sum + counts, 0);
  return (group.example as Placed).points.map(([name], k) => {
    let sum: V = [0, 0, 0];
    for (const { holds, counts } of people)
      for (const { points } of holds) sum = plus(sum, (points[k] as [Point, V])[1], counts / holds.length / all);
    return [name, sum];
  });
}
const round = (x: number, to: number): number => Math.round(x * to) / to;

function entryOf(group: Group): Entry {
  const { example, holds, people } = group;
  const pose = solved(centre(group), example.take);
  const sk = fk(body, pose);
  const says = new Map<string, number>();
  for (const hold of holds) says.set(hold.says, (says.get(hold.says) ?? 0) + 1);
  const takes: Record<string, number[]> = {};
  for (const { take, at } of holds) takes[take] = [...(takes[take] ?? []), round(at, 10)];
  const turns: Entry['turns'] = {};
  body.h.bones.forEach((bone, i) => {
    const q = [...pose.q.subarray(4 * i, 4 * i + 4)].map((x) => Math.round(x * 1e4)) as Entry['turns'][string];
    if (q[0] || q[1] || q[2]) turns[bone] = q;
  });
  const long = holds.map((hold) => hold.long).sort((a, b) => a - b)[holds.length >> 1] as number;
  return {
    name: told(Object.fromEntries(faced(body, sk)) as Required<Points>, example.on),
    ...{ on: example.on, people, holds: holds.length, long: round(long, 100) },
    seen: [...says]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([words]) => words)
      .filter(Boolean),
    sources: [...new Set(holds.map((hold) => hold.source))].sort(),
    takes,
    root: times(pose.p, 1).map((x) => round(x, 1e4)) as Entry['root'],
    turns,
  };
}
/** a pose with its weight further than this outside what bears it is a moment of a leap or a fall, metres: of a hundred moments of
 * tai chi, one is */
const FALLS = 0.2;
const weight = weigher(body);
const stays = (entry: Entry): boolean => (weight(fk(body, poseOf(body, entry))) ?? Infinity) < FALLS;
/** what may stand in the library: what two people or more hold, or one held or came back to, if it was measured */
const stands = ({ holds, people }: Group): boolean =>
  people > 1 || ((holds.length > 1 || (holds[0] as Hold).long >= HELD) && holds[0]?.source !== 'videos');

/** the takes there are, as source/name.json, without what was recorded at this machine's own camera */
export function takeFiles(): string[] {
  const files = fs
    .readdirSync(kept('takes'))
    .filter((source) => source !== 'webcam')
    .flatMap((source) => fs.readdirSync(kept('takes', source)).map((name) => `${source}/${name}`))
    .filter((name) => name.endsWith('.json'));
  if (!files.length) throw new Error('There are no takes. Run movement.ts fetch, then movement.ts read.');
  return files;
}
/** what these takes are from: their source, but for those that have a page of their own there */
function fromsOf(known: readonly Known[]): From[] {
  const all = known.map(({ name, source, url, licence, credit }): From => {
    const database = (DATABASES as Record<string, Database>)[source];
    if (!database) throw new Error(`${name} is of "${source}", which sources.ts does not have.`);
    return { source, ...(url === database.page ? {} : { take: name }), url, licence, credit };
  });
  return [...new Map(all.map((one) => [one.take ?? one.source, one])).values()].sort((a, b) =>
    `${a.source} ${a.take ?? ''}`.localeCompare(`${b.source} ${b.take ?? ''}`),
  );
}
function written(file: string, from: From[], entries: Entry[]): void {
  // (no two of one name)
  const nth = new Map<string, number>();
  for (const entry of entries) {
    const n = (nth.get(entry.name) ?? 0) + 1;
    nth.set(entry.name, n);
    if (n > 1) entry.name += ` (${n})`;
  }
  checkedPoses({ format: 'poses 2', from, poses: entries }, `library/${file}`);
  const lines = entries.map((entry) => `    ${JSON.stringify(entry)}`).join(',\n');
  fs.writeFileSync(
    new URL(`library/${file}`, import.meta.url),
    `{\n  "format": "poses 2",\n  "from": [\n${from.map((one) => `    ${JSON.stringify(one)}`).join(',\n')}\n  ],\n  "poses": [\n${lines}\n  ]\n}\n`,
  );
}
export async function indexAll(): Promise<void> {
  const began = performance.now();
  const files = takeFiles();
  const parts = await Promise.all(
    Array.from(
      { length: AT_ONCE },
      (_, part) =>
        new Promise<{ holds: Placed[]; known: Known[] }>((done, fail) => {
          const mine = files.filter((_name, i) => i % AT_ONCE === part);
          const run = new Worker(new URL(import.meta.url), { workerData: { index: true, files: mine } });
          run.on('message', done);
          run.on('error', fail);
          run.on('exit', (code) => code && fail(new Error(`A worker of the index ended with ${code}.`)));
        }),
    ),
  );
  const holds = parts.flatMap((part) => part.holds).sort((a, b) => a.take.localeCompare(b.take) || a.at - b.at);
  const known = parts.flatMap((part) => part.known);
  fs.mkdirSync(kept('index'), { recursive: true });
  const short = (_: string, x: unknown) =>
    x instanceof Float32Array ? [...x].map((v) => round(v, 1e4)) : typeof x === 'number' ? round(x, 1e5) : x;
  fs.writeFileSync(kept('index', 'holds.json'), JSON.stringify(holds, short));
  const folder = fileURLToPath(new URL('library/', import.meta.url));
  fs.mkdirSync(folder, { recursive: true });
  const licences = new Map(known.map(({ name, licence }) => [name, licence]));
  const apart = new Map<string, Placed[]>();
  for (const hold of holds) {
    const licence = licences.get(hold.take);
    if (!licence)
      throw new Error(`${hold.take} has no licence, so it is not known on which terms its poses are. Read it again.`);
    const file = ALIKE.test(licence) ? `poses-${hold.source}.json` : 'poses.json';
    apart.set(file, [...(apart.get(file) ?? []), hold]);
  }
  for (const [file, mine] of [...apart].sort(([a], [b]) => a.localeCompare(b))) {
    const groups = grouped(mine);
    const entries = groups.filter(stands).map(entryOf).filter(stays);
    const used = new Set(groups.filter(stands).flatMap((group) => group.holds.map((hold) => hold.take)));
    const from = fromsOf(known.filter((one) => used.has(one.name)));
    if (entries.length) written(file, from, entries);
    // (nor one left from before, whose poses are no longer found)
    else fs.rmSync(new URL(`library/${file}`, import.meta.url), { force: true });
    const many = entries.filter((entry) => entry.people > 1).length;
    process.stdout.write(
      `${file}: ${entries.length} poses, ${many} of them held by two people or more, out of ${mine.length} holds\n`,
    );
  }
  if (fs.existsSync(kept('yoga', 'catalog.json'))) {
    const { page, licence, credit } = DATABASES.yoga;
    const entries = yogaEntries(body);
    written('poses-yoga.json', [{ source: 'yoga', url: page, licence, credit }], entries);
    process.stdout.write(`poses-yoga.json: ${entries.length} poses, made by hand\n`);
  } else process.stdout.write('poses-yoga.json is left as it was: movement.ts fetch yoga has not been run here.\n');
  process.stdout.write(`${files.length} takes in ${((performance.now() - began) / 1000).toFixed(1)} s\n`);
}
if (!isMainThread && (workerData as { index?: true }).index) {
  const shape = shaper(body);
  const out: { holds: Placed[]; known: Known[] } = { holds: [], known: [] };
  for (const file of (workerData as { files: string[] }).files) {
    const { take } = believable(checked(JSON.parse(fs.readFileSync(kept('takes', file), 'utf8')) as Take));
    const { poses, seen, together } = moving(body, take);
    const { name, person, says, source } = take;
    const { licence, credit, url } = source;
    const from = file.split('/')[0] as string;
    if (name.split(' ')[0] !== from) throw new Error(`${file} calls itself "${name}", which is not of "${from}".`);
    out.known.push({ name, source: from, person, licence, credit, url });
    const holds = holdsIn(
      { take: name, source: from, person, says },
      take.times,
      seen,
      poses.map((pose) => shape(fk(body, pose))),
      poses.map((pose, i) => onWhat(pointsOf(body, fk(body, pose)), Boolean(together[i]))),
    );
    for (const hold of holds) out.holds.push({ ...hold, points: faced(body, fk(body, poses[hold.frame] as Pose)) });
  }
  parentPort?.postMessage(out);
}
