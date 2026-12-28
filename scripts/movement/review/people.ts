// What the measures (measures.ts) come to in ways that people were recorded going: from this, `people.json`.
// node scripts/movement/review/people.ts
import fs from 'node:fs';
import { fk } from '../../../src/arising/body.ts';
import { moving } from '../contacts.ts';
import { takeFiles } from '../index.ts';
import { holdsIn, onWhat } from '../index-poses.ts';
import { kept } from '../kept.ts';
import { movesIn } from '../moves.ts';
import { pointsOf } from '../points.ts';
import { body } from '../rig.ts';
import { shaper } from '../shape.ts';
import { believable, checked, type Take } from '../take.ts';
import { evenly, type Measures, measuring, NAMES } from './measures.ts';

/** moves of fewer degrees than this are small beside those between two poses of the library picked by chance */
const FAR = 35;
/** milliseconds, all told: enough for a few hundred moves */
const SPENDS = 50_000;
const measure = measuring(body);
const shape = shaper(body);
const by = new Map<string, string[]>();
for (const file of takeFiles()) {
  const source = file.split('/')[0] as string;
  if (/^(videos|signs|still|beat)$/.test(source)) continue;
  by.set(source, [...(by.get(source) ?? []), file]);
}
const began = performance.now();
const found: Measures[] = [];
const people = new Set<string>();
let takes = 0;
for (let n = 0; performance.now() - began < SPENDS; n++)
  for (const files of by.values()) {
    const file = files[(n * 37 + 11) % files.length] as string;
    if (n >= files.length || performance.now() - began > SPENDS) continue;
    const { take } = believable(checked(JSON.parse(fs.readFileSync(kept('takes', file), 'utf8')) as Take));
    if ((take.times.at(-1) as number) > 90) continue;
    takes++;
    const { poses, seen, together } = moving(body, take);
    const sks = poses.map((pose) => fk(body, pose));
    const shapes = sks.map(shape);
    const on = sks.map((sk, i) => onWhat(pointsOf(body, sk), Boolean(together[i])));
    const about = { take: take.name, source: file.split('/')[0] as string, person: take.person, says: take.says };
    for (const move of movesIn(holdsIn(about, take.times, seen, shapes, on), take.times, seen, shapes)) {
      if (move.far < FAR) continue;
      people.add(take.person);
      found.push(measure(evenly(poses.slice(move.from, move.to + 1), take.times.slice(move.from, move.to + 1))));
    }
  }
const at = (name: keyof Measures, share: number): number => {
  const list = found.map((one) => one[name]).sort((a, b) => a - b);
  return Number((list[Math.floor((list.length - 1) * share)] as number).toFixed(3));
};
const said = Object.fromEntries(NAMES.map((name) => [name, [at(name, 0.5), at(name, 0.9), at(name, 0.97)]]));
fs.writeFileSync(
  new URL('people.json', import.meta.url),
  `${JSON.stringify({ moves: found.length, people: people.size, takes, 'half, nine tenths and 97 in 100 have less than': said }, null, 1).replace(/\n\s+(?=[-\d\]])/g, ' ')}\n`,
);
process.stdout.write(`${found.length} moves of ${people.size} people in ${takes} takes\n${JSON.stringify(said)}\n`);
