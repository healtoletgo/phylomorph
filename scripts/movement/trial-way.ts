// One way of the Core pack, for the trial of meta/design/library.md: `node scripts/movement/trial-way.ts`, after `npm run arising`.
// [how many moments, numbers of turns in each, seconds], then for each moment, 30 a second, where the hips are and the turns.
import { writeFileSync } from 'node:fs';
import { poseOf, traveller } from './library.ts';
import { everyPose, wholeLinks, wholePacks, wholeRules } from './library-files.ts';
import { packing } from './packs.ts';
import { body } from './rig.ts';

const OUT = 'docs/phylomorph/arising/trial-way.bin';
const [FROM, TO] = ['Arms overhead, leaning back', 'Staff'];
const entries = everyPose();
const core = wholePacks().find(({ name }) => name === 'Core');
const [from, to] = [FROM, TO].map((name) => entries.findIndex((entry) => entry.name === name));
if (!core || from === undefined || to === undefined || from < 0 || to < 0)
  throw new Error(`The library has no pack Core, or not both of ${FROM} and ${TO}.`);
const way = traveller(body, wholeRules(), entries, wholeLinks()).by(
  poseOf(body, entries[from] as (typeof entries)[number]),
  packing(core, entries).choose(from, to),
);
const count = Math.ceil(30 * way.seconds) + 1;
const turns = 4 * body.h.bones.length;
const all = new Float32Array(3 + count * (3 + turns));
all.set([count, turns, way.seconds]);
for (let i = 0; i < count; i++) {
  const { p, q } = way.at(Math.min(way.seconds, i / 30));
  all.set([...p, ...q], 3 + i * (3 + turns));
}
writeFileSync(OUT, new Uint8Array(all.buffer));
process.stdout.write(`${OUT}: ${FROM} → ${TO}, ${way.seconds.toFixed(1)} s, by ${way.by.length} moves\n`);
