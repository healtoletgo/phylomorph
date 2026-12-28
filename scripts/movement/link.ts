// Which of the library's poses go well to which, found once for all: `movement.ts link`, after `index` and `learn`.
import fs from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { Pose } from '../../src/arising/body.ts';
import { checkedPoses, coster, type Entry, type Links, type Poses, poseOf } from './library.ts';
import { body } from './rig.ts';
import type { Rules } from './route.ts';

const AT_ONCE = 6;
/** of the poses nearest to each, so many are tried, and so many of the best kept */
const TRIED = 48;
const KEPT = 16;
const HERE = new URL('library/', import.meta.url);

/** every pose of the library and all it is from, its files in the order of their names */
export function wholeLibrary(): Poses {
  const files = fs.readdirSync(HERE).filter((name) => /^poses.*\.json$/.test(name));
  if (!files.length) throw new Error('There is no library. Run movement.ts index.');
  const all = files
    .sort()
    .map((name) => checkedPoses(JSON.parse(fs.readFileSync(new URL(name, HERE), 'utf8')) as Poses, `library/${name}`));
  return { format: 'poses 2', from: all.flatMap(({ from }) => from), poses: all.flatMap(({ poses }) => poses) };
}
export const everyPose = (): Entry[] => wholeLibrary().poses;
export async function linkAll(): Promise<void> {
  const began = performance.now();
  const entries = everyPose();
  const parts = await Promise.all(
    Array.from(
      { length: AT_ONCE },
      (_, part) =>
        new Promise<Links['links']>((done, fail) => {
          const run = new Worker(new URL(import.meta.url), { workerData: { link: part } });
          run.on('message', done);
          run.on('error', fail);
          run.on('exit', (code) => code && fail(new Error(`A worker that links ended with ${code}.`)));
        }),
    ),
  );
  const links = entries.map((_, i) => (parts[i % AT_ONCE] as Links['links'])[Math.floor(i / AT_ONCE)]);
  const poses = entries.map((entry) => entry.name);
  const text = `{\n  "format": "links 1",\n  "poses": ${JSON.stringify(poses)},\n  "links": [\n${links.map((list) => `    ${JSON.stringify(list)}`).join(',\n')}\n  ]\n}\n`;
  fs.writeFileSync(new URL('links.json', HERE), text);
  const seconds = ((performance.now() - began) / 1000).toFixed(1);
  process.stdout.write(`links.json: ${links.length} poses, the ${KEPT} best ways from each, in ${seconds} s\n`);
}
if (!isMainThread && (workerData as { link?: number }).link !== undefined) {
  const { link } = workerData as { link: number };
  const cost = coster(body, JSON.parse(fs.readFileSync(new URL('rules.json', HERE), 'utf8')) as Rules);
  const all = everyPose().flatMap((entry) => [poseOf(body, entry), poseOf(body, entry, true)]);
  const seen = all.map(cost.seen);
  const out: Links['links'] = [];
  for (let k = link; k < all.length / 2; k += AT_ONCE) {
    const [from, here] = [all[2 * k] as Pose, seen[2 * k] as (typeof seen)[number]];
    const near = seen
      .map((one, i): [number, number] => [i, cost.far(here, one)])
      .filter(([i]) => i !== 2 * k)
      .sort((a, b) => a[1] - b[1]);
    // (the nearest are much alike: past the first half, every few are asked, so that some lead away)
    const some = [...near.slice(0, TRIED / 2), ...near.slice(TRIED / 2, TRIED * 5).filter((_, i) => i % 9 === 0)];
    const best = some
      .map(([i, c]): [number, number] => [i, Math.round((c + cost.falls(from, all[i] as Pose)) * 1e3) / 1e3])
      .sort((a, b) => a[1] - b[1]);
    const kept: Links['links'][number] = [];
    // (a link is used both ways)
    for (const one of best) {
      if (kept.length === KEPT) break;
      const to = all[one[0]] as Pose;
      if (!cost.whips(from, to) && !cost.whips(to, from)) kept.push(one);
    }
    out.push(kept);
  }
  parentPort?.postMessage(out);
}
