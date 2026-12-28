// Which of the library's poses go well to which, found once for all: `movement.ts link`, after `index` and `learn`.
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import type { Pose } from '../../src/arising/body.ts';
import { atOnce } from './at-once.ts';
import { coster, type Links, poseOf } from './library.ts';
import { everyPose, wholeRules, write } from './library-files.ts';
import { body } from './rig.ts';

/** of the poses nearest to each, so many are tried, and so many of the best kept */
const TRIED = 48;
const KEPT = 16;
const textOf = (poses: readonly string[], links: Links['links']): string =>
  `{\n  "format": "links 1",\n  "poses": ${JSON.stringify(poses)},\n  "links": [\n${links.map((list) => `    ${JSON.stringify(list)}`).join(',\n')}\n  ]\n}\n`;
export async function linkAll(): Promise<void> {
  const began = performance.now();
  const entries = everyPose();
  const links = await atOnce<Links['links'][number]>(import.meta.url, [...entries.keys()], { link: true });
  const poses = entries.map((entry) => entry.name);
  write('links.json', textOf(poses, links));
  const seconds = ((performance.now() - began) / 1000).toFixed(1);
  process.stdout.write(`links.json: ${links.length} poses, the ${KEPT} best ways from each, in ${seconds} s\n`);
}
if (!isMainThread && (workerData as { link?: true }).link) {
  const { mine } = workerData as { mine: number[] };
  const cost = coster(body, wholeRules());
  const all = everyPose().flatMap((entry) => [poseOf(body, entry), poseOf(body, entry, true)]);
  const seen = all.map(cost.seen);
  const out: Links['links'] = [];
  for (const k of mine) {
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
