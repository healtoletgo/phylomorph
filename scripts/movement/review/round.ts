// Watch the body go between two poses of the library picked by chance, and say what is wrong with how it went (meta/reviews/transitions.md).
//   node scripts/movement/review/round.ts 3 out.png        the pair of round 3: a strip of pictures, and its measures beside people's
//   node scripts/movement/review/round.ts every 60         pairs that no round looks at: what goes wrong how often
//   node scripts/movement/review/round.ts every 60 2000    and others, to try a change on
//   … --of /a/copy/scripts/movement                        the same with another copy of the library and its code
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { fk, type Pose } from '../../../src/arising/body.ts';
import { hash3 } from '../../../src/language/hash.ts';
import { body } from '../rig.ts';
import { facing } from '../shape.ts';
import { filming } from './film.ts';
import { type Measures, measuring, NAMES, RATE } from './measures.ts';

const words = process.argv.slice(2);
const other = words.indexOf('--of');
const of = other < 0 ? new URL('../', import.meta.url).href : `${pathToFileURL(words[other + 1] as string).href}/`;
if (other >= 0) words.splice(other, 2);
const { traveller, poseOf } = (await import(`${of}library.ts`)) as typeof import('../library.ts');
const files = (await import(`${of}library-files.ts`)) as typeof import('../library-files.ts');
const people = JSON.parse(fs.readFileSync(new URL('people.json', import.meta.url), 'utf8')) as Record<string, unknown>;
const theirs = people['half, nine tenths and 97 in 100 have less than'] as Record<
  keyof Measures,
  [number, number, number]
>;

const poses = files.everyPose();
const { to } = traveller(body, files.wholeRules(), poses, files.wholeLinks());
const measure = measuring(body);
/** pairs that no round looks at are from here on */
const KEPT_BACK = 1000;
function went(pair: number) {
  const [a, b] = [1, 2].map((k) => Math.floor((hash3(pair, k, 77) / 2 ** 32) * poses.length)) as [number, number];
  const mirrored = hash3(pair, 3, 77) < 2 ** 31;
  const [from, there] = [poses[a], poses[b]] as [(typeof poses)[number], (typeof poses)[number]];
  const way = to(poseOf(body, from), b, mirrored);
  const count = Math.max(4, Math.round(way.seconds * RATE) + 1);
  const all: Pose[] = Array.from({ length: count }, (_, i) => way.at((way.seconds * i) / (count - 1)));
  return { from, there, way, all, is: measure(all) };
}
const over = (is: Measures): (keyof Measures)[] => NAMES.filter((name) => is[name] > theirs[name][2] + 1e-6);
if (words[0] === 'every') {
  const count = Number(words[1] ?? 60);
  if (!Number.isInteger(count) || count < 1) throw new Error(`"${words[1]}" is no number of pairs.`);
  const first = Number(words[2] ?? KEPT_BACK);
  const all = Array.from({ length: count }, (_, i) => went(first + i));
  const middle = (list: number[]): string =>
    (list.sort((a, b) => a - b)[Math.floor(list.length / 2)] as number).toFixed(2);
  for (const name of NAMES) {
    const list = all.map(({ is }) => is[name]);
    const past = list.filter((x) => x > theirs[name][2]).length;
    const line = [name.padEnd(8), `past people's 97th in ${String(Math.round((100 * past) / count)).padStart(3)}%`];
    process.stdout.write(
      `${line.join(' ')}   middle ${middle(list)}, people's ${theirs[name][0]}, their 97th ${theirs[name][2]}\n`,
    );
  }
  const flags = all.map(({ is }) => over(is).length);
  const sum = flags.reduce((a, b) => a + b, 0);
  process.stdout.write(
    `${count} ways: ${(sum / count).toFixed(2)} things wrong with each, ${flags.filter((x) => !x).length} with none; ${middle(all.map(({ way }) => way.seconds))} s, by ${middle(all.map(({ way }) => way.by.length))} poses\n`,
  );
} else {
  const pair = Number(words[0]);
  if (!Number.isInteger(pair) || !words[1])
    throw new Error('Write a round, 1 or more, and the file its pictures go to.');
  const { from, there, way, all, is } = went(pair);
  process.stdout.write(
    `${from.name} [${from.sources}] → ${there.name} [${there.sources}], ${way.seconds.toFixed(1)} s\n`,
  );
  process.stdout.write(`by ${way.by.join(' → ')}\n`);
  for (const name of NAMES)
    process.stdout.write(
      `${over(is).includes(name) ? '!!' : '  '} ${name.padEnd(8)} ${is[name].toFixed(2).padStart(7)}   people ${theirs[name].join(' / ')}\n`,
    );
  filming(body)(words[1], all, facing(body, fk(body, all[0] as Pose)));
}
