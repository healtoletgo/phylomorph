// What stands on the estuary: Landfall's own scene (src/landfall/scenes/bellstone-estuary.form), evaluated once at
// build time, in Landfall's coordinates (metres from the Eye: x east, z south). Positions keep the centimetre.
import { readFileSync } from 'node:fs';
import type { Ends, Grown, Look, Seed } from '../src/landfall/form/eval.ts';
import { leavesOf } from '../src/landfall/trees.ts';
import type { WhitewaterStroke } from '../src/landfall/waters.ts';
import { WAVE_TILES, wavesOf } from '../src/landfall/waves.ts';
import { type Cover, cover, heightOf } from './arising-cover.ts';
import { world as w } from './arising-land.ts';
import { forPage } from './arising-leaves.ts';
import { people, type Shown } from './arising-people.ts';
import { type Within, within } from './arising-within.ts';

const estuary = JSON.parse(readFileSync('src/arising/bellstone-estuary.json', 'utf8'));

const cm = (n: number): number => Math.round(n * 100) / 100;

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
  const rounded = (thing: object): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(thing).map(([key, value]) => [key, typeof value === 'number' ? cm(value) : value]),
    );
  if (!w.river) throw new Error('bellstone-estuary.form: the scene has no river.');
  const water = (m: { color: readonly number[]; roughness: number; transmission: number }): Matter => ({
    ...{ colour: [...m.color], roughness: m.roughness, clear: m.transmission },
  });
  const { shown, bin, motion, bodies } = people(w.people, await heightOf());
  const { runs, bin: inside } = await within(bodies);
  // each way of looking once, and each plant's number among them (src/arising/plant-looks.js)
  const looks = new Map<string, number>();
  const five = (ends: Ends) => ends.map((c) => c.map((x) => Number(x.toPrecision(5))));
  const numbered = ({ look, ...plant }: Grown): Record<string, unknown> => {
    const { leafFall, ...matters } = look;
    const said = JSON.stringify({
      ...{ leaves: leavesOf(plant), leafFall },
      ...Object.fromEntries(
        Object.entries(matters satisfies Omit<Look, 'leafFall'>).map(([name, { color, transmission }]) => [
          name,
          { color: five(color), transmission: five(transmission) },
        ]),
      ),
    });
    if (!looks.has(said)) looks.set(said, looks.size);
    return { ...rounded(plant), look: looks.get(said) };
  };
  const plants = [...w.plants.map((p) => ({ ...p, written: true })), ...w.populations.flatMap((p) => p.plants)].map(
    numbered,
  );
  const json = {
    seeds: w.seeds.map((one) => ({ ...one, leaves: one.leaves.map(forPage) })),
    ...{ people: shown.map((one, i) => ({ ...one, within: runs[i] as Within })) },
    water: {
      ...{ river: water(w.river), sea: water(w.ocean) },
      strokes: w.whitewater,
      waves: WAVE_TILES.map((_, tile) => wavesOf(tile, estuary.weather.windSpeed)),
    },
    // (those the scene places one by one stand whatever the ground: standing.ts)
    plants,
    looks: [...looks.keys()].map((said) => JSON.parse(said)),
    words: w.words.map(({ matter, ...one }) => ({
      ...{ ...rounded(one), colour: matter.color, roughness: matter.roughness },
    })),
    rocks: w.rocks.map(({ matter, ...rock }) => {
      // (its look is a rock's, which lets no light through: said here, and not left out without a word)
      if (matter.transmission > 0)
        throw new Error(
          `A ${rock.radii ? 'round thing' : 'rock'} ${rock.height} m high is made of matter that lets light through, ` +
            'and nothing draws that yet. Write 0 for its transmission: matter(color(...), 0.7, 0).',
        );
      return { ...rounded(rock), colour: matter.color, roughness: matter.roughness };
    }),
  };
  // (from the numbers as the page gets them)
  const covered = await cover({ ...json, strokes: json.water.strokes });
  return { json: { ...json, cover: covered.cover }, bins: { people: bin, motion, within: inside, cover: covered.bin } };
}
