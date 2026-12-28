// Can the usual way of our body be told from a person's? The quick form of the test that `learn` ends with, for trying one change at a
// time: every recorded move that was kept by `learn` is made again, from the same start to the same end, and a classifier is asked.
//   node scripts/movement/review/judge.ts                    on half of the people
//   node scripts/movement/review/judge.ts kept-back          on the other half, which only the end of a review looks at
//   … drawn                                              with a way drawn for each move, as people vary, in place of the usual one
//   … --of /a/copy/scripts/movement                          the same with another copy of the code
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fk, type Pose } from '../../../src/arising/body.ts';
import { less, long, type V } from '../../../src/arising/turns.ts';
import { atOnce } from '../at-once.ts';
import { kept } from '../kept.ts';
import type { Judged } from '../learn.ts';
import { body } from '../rig.ts';
import type { Rules } from '../route.ts';
import { mean, share } from '../rules-from.ts';
import { between, shaper } from '../shape.ts';
import { type Signs, signer, told } from '../tell.ts';

interface Kept {
  rules: Rules[];
  moves: Judged[];
}
/** a move made again: what it shows, and how far its hips and its limbs were from the person's */
interface Again {
  shows: Signs | null;
  hips: number;
  apart: number;
}
type Job = { mine: number[]; of: string; drawn: boolean };
const read = (): Kept => {
  const file = kept('index', 'judged.json');
  if (!fs.existsSync(file)) throw new Error(`There is no ${file}. Run movement.ts learn, which keeps it.`);
  return JSON.parse(fs.readFileSync(file, 'utf8')) as Kept;
};

if (isMainThread) {
  const words = process.argv.slice(2);
  const other = words.indexOf('--of');
  const of = other < 0 ? new URL('../', import.meta.url).href : `${pathToFileURL(words[other + 1] as string).href}/`;
  if (other >= 0) words.splice(other, 2);
  const strange = words.find((word) => !['kept-back', 'drawn'].includes(word));
  if (strange) throw new Error(`What is "${strange}"? Say kept-back, drawn, both or nothing.`);
  const [keptBack, drawn] = ['kept-back', 'drawn'].map((word) => words.includes(word)) as [boolean, boolean];
  const { moves } = read();
  const half = (person: string): number => {
    let sum = 7;
    for (const letter of person) sum = (Math.imul(sum, 33) + letter.charCodeAt(0)) >>> 0;
    return (sum >>> 4) % 2;
  };
  const mine = moves.flatMap(({ person }, i) => (half(person) === (keptBack ? 1 : 0) ? [i] : []));
  const made = await atOnce<Again>(import.meta.url, mine, { of, drawn });
  const both = mine.map((i, k) => ({ move: moves[i] as Judged, again: made[k] as Again }));
  const rows = both.flatMap(({ move: { person, source, take, theirs }, again: { shows } }) =>
    shows ? [{ person, source, take, theirs, made: { ours: shows } }] : [],
  );
  const say = (line: string): void => void process.stdout.write(`${line}\n`);
  say((await told(rows, true)).trimEnd());
  for (const feet of ['all', ...new Set(both.map(({ move }) => move.feet))]) {
    const list = both.filter(({ move }) => feet === 'all' || move.feet === feet);
    if (list.length < 20) continue;
    const middle = (which: (again: Again) => number): string =>
      share(
        list.map(({ again }) => which(again)),
        0.5,
      ).toFixed(2);
    say(
      `  ${`${feet} (${list.length})`.padEnd(18)}hips ${middle(({ hips }) => 100 * hips)} cm and limbs ${middle(({ apart }) => apart)}° from the person's`,
    );
  }
} else {
  const { mine, of, drawn } = workerData as Job;
  const { router } = (await import(`${of}route.ts`)) as typeof import('../route.ts');
  const { rules, moves } = read();
  const routes = rules.map((one) => router(body, one));
  const shape = shaper(body);
  const sign = signer(body);
  const root = body.h.parents.indexOf(-1);
  const all = mine.map((i): Again => {
    const { fold, source, seconds, ends, hips, shape: theirs } = moves[i] as Judged;
    const [from, to] = ends.map(({ p, q }) => ({ p, q: Float32Array.from(q) })) as [Pose, Pose];
    const { at } = (routes[fold] as (typeof routes)[number])(from, to, {
      sources: [source],
      ...(drawn && { seed: i + 1 }),
    });
    const times = Array.from({ length: Math.max(3, Math.ceil(seconds * 30) + 1) }, (_, k) => k / 30);
    const looks = hips.slice(1, -1).map((_, k) => fk(body, at((k + 1) / (hips.length - 1))));
    return {
      shows: sign(
        times,
        times.map((t) => fk(body, at(Math.min(1, t / seconds)))),
      ),
      hips: mean(looks.map((sk, k) => long(less(sk.wp[root] as V, hips[k + 1] as V)))),
      apart: mean(looks.map((sk, k) => between(shape(sk), theirs[k + 1] as unknown as Parameters<typeof between>[1]))),
    };
  });
  parentPort?.postMessage(all);
}
