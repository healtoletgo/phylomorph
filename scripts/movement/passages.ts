// Who was recorded going the links of a pack: `movement.ts link Core`. Of every recording that comes near the one pose and then the other,
// the one that comes nearest to both and soonest. It is one person's own, so it stays on this machine (library-files.ts, `Recorded`).
import fs from 'node:fs';
import path from 'node:path';
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fk, type Pose } from '../../src/arising/body.ts';
import type { V } from '../../src/arising/turns.ts';
import { atOnce } from './at-once.ts';
import { moving } from './contacts.ts';
import { takeFiles } from './index.ts';
import { kept } from './kept.ts';
import { type Entry, poseOf } from './library.ts';
import { digestOf, everyPose, type Recorded, recordedFile } from './library-files.ts';
import type { Pack } from './packs.ts';
import { body } from './rig.ts';
import { between, type Shape, shaper } from './shape.ts';
import { believable, checked, type Take } from './take.ts';
import type { Went } from './went.ts';
import { averaged, told } from './went-from.ts';

/** the recordings by markers in which whole bodies go to the floor and up: a camera's guess of a body says little of how it goes */
const SOURCES = /^(cmu|accad)\//;
/** how near it comes to each pose, degrees, and how near in height, metres */
const [NEAR, LEVEL] = [26, 0.3];
const LASTS = [0.4, 7] as const;
/** a second longer is as much as so many degrees further off */
const SECOND = 4;
/** looks a second: a way is told at nine moments */
const RATE = 15;
/** it is nearest of all within so many looks */
const AROUND = 7;

interface Found {
  link: number;
  cost: number;
  take: string;
  went: Went;
}
export async function linkPack(pack: Pack): Promise<void> {
  const files = takeFiles().filter((file) => SOURCES.test(file));
  const found = (await atOnce<Found[]>(import.meta.url, files, { passages: pack.links })).flat();
  const poses = new Map(everyPose().map((entry) => [entry.name, digestOf(entry)]));
  const ways = pack.links.flatMap(([from, to], link): Recorded['ways'] => {
    const [best] = found.filter((one) => one.link === link).sort((a, b) => a.cost - b.cost);
    const of: [string, string] = [poses.get(from) as string, poses.get(to) as string];
    return best ? [{ from, to, of, take: best.take, went: best.went }] : [];
  });
  const at = recordedFile(pack);
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.writeFileSync(at, JSON.stringify({ format: 'recorded 1', ways } satisfies Recorded));
  for (const { from, to, take, went } of ways)
    process.stdout.write(`${from} → ${to}: ${take}, ${went.seconds.toFixed(1)} s\n`);
  process.stdout.write(`${ways.length} of the ${pack.links.length} links of ${pack.name} were recorded: ${at}\n`);
}
function finding(links: Pack['links']): (file: string) => Found[] {
  const entries = everyPose();
  const shape = shaper(body);
  const root = body.h.parents.indexOf(-1);
  const looks = (pose: Pose): { shape: Shape; high: number } => {
    const sk = fk(body, pose);
    return { shape: shape(sk), high: (sk.wp[root] as V)[1] };
  };
  const names = [...new Set(links.flat())];
  // (each pose, and after it its other side)
  const known = names.flatMap((name) => {
    const entry = entries.find((one) => one.name === name) as Entry;
    return [looks(poseOf(body, entry)), looks(poseOf(body, entry, true))];
  });
  return (file) => {
    const { take } = believable(checked(JSON.parse(fs.readFileSync(kept('takes', file), 'utf8')) as Take));
    const step = Math.max(1, Math.round(take.times.length / ((take.times.at(-1) as number) * RATE)));
    const every = <T>(list: readonly T[]): T[] => list.filter((_, i) => i % step === 0);
    const times = every(take.times);
    const { poses, seen } = moving(body, { ...take, times, frames: every(take.frames) });
    const far = poses.map((pose, f) => {
      if (!seen[f]) return known.map(() => Infinity);
      const now = looks(pose);
      return known.map((one) => (Math.abs(one.high - now.high) > LEVEL ? Infinity : between(now.shape, one.shape)));
    });
    const nearest = known.map((_, k) =>
      far.flatMap((all, f) => {
        const around = far.slice(Math.max(0, f - AROUND), f + AROUND + 1).map((one) => one[k] as number);
        return (all[k] as number) < NEAR && (all[k] as number) <= Math.min(...around) ? [f] : [];
      }),
    );
    return links.flatMap(([from, to], link): Found[] => {
      let best: { cost: number; a: number; b: number; side: number } | null = null;
      for (const side of [0, 1]) {
        const [i, j] = [2 * names.indexOf(from) + side, 2 * names.indexOf(to) + side];
        for (const a of nearest[i] as number[])
          for (const b of nearest[j] as number[]) {
            const seconds = (times[b] as number) - (times[a] as number);
            if (seconds < LASTS[0] || seconds > LASTS[1] || seen.slice(a, b + 1).includes(false)) continue;
            const cost = (far[a]?.[i] as number) + (far[b]?.[j] as number) + SECOND * seconds;
            if (!best || cost < best.cost) best = { cost, a, b, side };
          }
      }
      if (!best) return [];
      const ends = [best.a, best.b].map((frame) => ({ pose: best.side, frame })) as [
        { pose: number; frame: number },
        { pose: number; frame: number },
      ];
      const seconds = (times[best.b] as number) - (times[best.a] as number);
      const one = told(body, (f) => fk(body, poses[f] as Pose), poses, ...ends, take.person, seconds);
      const went: Went = { people: 1, ...averaged([one], one, new Map([[one.person, 1]])) };
      return [{ link, cost: best.cost, take: file, went }];
    });
  };
}
if (!isMainThread) {
  const { passages, mine } = workerData as { passages?: Pack['links']; mine: string[] };
  if (passages) parentPort?.postMessage(mine.map(finding(passages)));
}
