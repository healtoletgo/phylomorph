// Which of the library's poses go well to which, found once for all: `movement.ts link`, after `index` and `learn`.
import fs from 'node:fs';
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fk, type Pose } from '../../src/arising/body.ts';
import type { V } from '../../src/arising/turns.ts';
import { atOnce } from './at-once.ts';
import { moving } from './contacts.ts';
import { takeFiles } from './index.ts';
import { kept } from './kept.ts';
import { coster, type Links, poseOf } from './library.ts';
import { everyPose, packNamed, wholeRules, write } from './library-files.ts';
import { linkPack } from './passages.ts';
import { body } from './rig.ts';
import { shaper } from './shape.ts';
import { believable, checked, type Take } from './take.ts';
import { bonesOf } from './went.ts';
import { middleOf, type Once, onces } from './went-from.ts';

/** of the poses nearest to each, so many are tried, and so many of the best kept */
const TRIED = 48;
const KEPT = 16;
const textOf = ({ poses, links, went, bones }: Omit<Links, 'format'>): string => {
  const rows = (lists: readonly unknown[]): string => lists.map((list) => `    ${JSON.stringify(list)}`).join(',\n');
  return `{\n  "format": "links 2",\n  "poses": ${JSON.stringify(poses)},\n  "bones": ${JSON.stringify(bones)},\n  "links": [\n${rows(links)}\n  ],\n  "went": [\n${rows(went)}\n  ]\n}\n`;
};
/** the ways that two people or more were recorded going, for each entry */
async function wentAll(entries: number): Promise<Links['went']> {
  const every = (await atOnce<Once[]>(import.meta.url, takeFiles(), { went: true })).flat();
  const by = new Map<string, Once[]>();
  for (const one of every) {
    const key = `${one.from} ${one.to}`;
    by.set(key, [...(by.get(key) ?? []), one]);
  }
  const out: Links['went'] = Array.from({ length: entries }, () => []);
  for (const all of by.values()) {
    const { from, to } = all[0] as Once;
    const way = middleOf(all);
    if (way) out[from >> 1]?.push([to, way]);
  }
  process.stdout.write(`${every.length} times somebody went from pose to pose, ${by.size} different ways\n`);
  return out;
}
export async function linkAll(words: string[] = []): Promise<void> {
  if (words.length > 1) throw new Error(`link takes one pack or nothing, and was given "${words.join(' ')}".`);
  if (words[0]) return linkPack(packNamed(words[0]));
  const began = performance.now();
  const entries = everyPose();
  const links = await atOnce<Links['links'][number]>(import.meta.url, [...entries.keys()], { link: true });
  const poses = entries.map((entry) => entry.name);
  const went = await wentAll(entries.length);
  write('links.json', textOf({ poses, links, went, bones: bonesOf(body) }));
  const seen = went.reduce((sum, list) => sum + list.length, 0);
  process.stdout.write(`${seen} ways that two people or more went\n`);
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
    const chosen: Links['links'][number] = [];
    // (a link is used both ways)
    for (const one of best) {
      if (chosen.length === KEPT) break;
      const to = all[one[0]] as Pose;
      if (!cost.whips(from, to) && !cost.whips(to, from)) chosen.push(one);
    }
    out.push(chosen);
  }
  parentPort?.postMessage(out);
}
if (!isMainThread && (workerData as { went?: true }).went) {
  const shape = shaper(body);
  const root = body.h.parents.indexOf(-1);
  const known = everyPose().flatMap((entry) =>
    [false, true].map((other) => {
      const sk = fk(body, poseOf(body, entry, other));
      return { shape: shape(sk), high: (sk.wp[root] as V)[1] };
    }),
  );
  parentPort?.postMessage(
    (workerData as { mine: string[] }).mine.map((file): Once[] => {
      // (a camera's guess of a body, and signs made standing still, say little of how a whole body goes)
      if (/^(videos|signs)\//.test(file)) return [];
      const { take } = believable(checked(JSON.parse(fs.readFileSync(kept('takes', file), 'utf8')) as Take));
      const { poses, seen } = moving(body, take);
      return onces(body, known, take.person, take.times, seen, poses);
    }),
  );
}
