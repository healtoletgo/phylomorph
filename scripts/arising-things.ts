// What stands on the estuary: Landfall's own scene (src/landfall/scenes/bellstone-estuary.form), evaluated once at
// build time, in Landfall's coordinates (metres from the Eye: x east, z south). Positions keep the centimetre.

import { readFileSync } from 'node:fs';
import { plantDrawn, rockDrawn, wordsDrawn } from '../src/arising/drawn.ts';
// @ts-expect-error -- plain JS, no types: all that stands, whatever kind
import { standing } from '../src/arising/touched.js';
import type { Grown, Leaf, Person, Seed } from '../src/landfall/form/eval.ts';
import type { WhitewaterStroke } from '../src/landfall/waters.ts';
import { WAVE_TILES, wavesOf } from '../src/landfall/waves.ts';
import { type Cover, cover, heightOf } from './arising-cover.ts';
import { world as w } from './arising-land.ts';
import { forPage, rehearse } from './arising-leaves.ts';
import { meetings, type Things } from './arising-meetings.ts';
import { people, type Shown } from './arising-people.ts';
import { type Within, within } from './arising-within.ts';

const estuary = JSON.parse(readFileSync('src/arising/bellstone-estuary.json', 'utf8'));

/** What the water is made of: the river's and the sea's own colours (sRGB) and feel, its painted whitewater, and the
 * wind's waves in each of the wave picture's tiles (waves.ts). */
export interface Water {
  river: Matter;
  sea: Matter;
  strokes: WhitewaterStroke[];
  waves: ReturnType<typeof wavesOf>[];
}
interface Matter {
  colour: number[];
  roughness: number;
  clear: number;
}

export async function things(): Promise<{
  json: {
    seeds: Seed[];
    plants: unknown[];
    looks: unknown[];
    rocks: unknown[];
    words: unknown[];
    people: Shown[];
    water: Water;
    cover: Cover;
  };
  /** by the name of the file each is */
  bins: Record<'people' | 'within' | 'cover' | 'motion', Uint8Array>;
}> {
  if (!w.river) throw new Error('bellstone-estuary.form: the scene has no river.');
  const water = (m: { color: readonly number[]; roughness: number; transmission: number }): Matter => ({
    ...{ colour: [...m.color], roughness: m.roughness, clear: m.transmission },
  });
  const begun = [
    ...w.scores.here,
    ...w.playing,
    ...standing(w).flatMap((one: { touched?: Leaf }) => (one.touched ? [one.touched] : [])),
  ];
  begun.forEach(forPage);
  const { shown, bin, motion, bodies } = people(w.people, await heightOf(), (i, moves) =>
    rehearse(begun, i, (w.people[i] as Person).round, moves.stretches),
  );
  const { runs, bin: inside } = await within(bodies);
  // each way of looking once, and each plant's number among them (src/arising/plant-looks.js)
  const looks = new Map<string, number>();
  const numbered = (plant: Grown): Record<string, unknown> => {
    const { look, ...drawn } = plantDrawn(plant);
    const said = JSON.stringify(look);
    if (!looks.has(said)) looks.set(said, looks.size);
    return { ...drawn, look: looks.get(said) };
  };
  const plants = [...w.plants.map((p) => ({ ...p, written: true })), ...w.populations.flatMap((p) => p.plants)].map(
    numbered,
  );
  const json = {
    seeds: w.seeds,
    ...{
      people: shown.map((one, i) => ({
        ...{ ...one, within: runs[i] as Within, touched: (w.people[i] as Person).touched },
      })),
    },
    water: {
      ...{ river: water(w.river), sea: water(w.ocean) },
      strokes: w.whitewater,
      waves: WAVE_TILES.map((_, tile) => wavesOf(tile, estuary.weather.windSpeed)),
    },
    // (those the scene places one by one stand whatever the ground: standing.ts)
    plants,
    looks: [...looks.keys()].map((said) => JSON.parse(said)),
    words: w.words.map(wordsDrawn),
    rocks: w.rocks.map(rockDrawn),
  };
  // (from the numbers as the page gets them)
  const covered = await cover({ ...json, strokes: json.water.strokes });
  const stand = { ...json, plants: json.plants.map((one) => ({ ...one, look: json.looks[one['look'] as number] })) };
  for (const met of meetings(stand as unknown as Things, covered.land))
    process.stderr.write(`bellstone-estuary.form: ${met}\n`);
  return { json: { ...json, cover: covered.cover }, bins: { people: bin, motion, within: inside, cover: covered.bin } };
}
