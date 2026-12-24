// What stands on the V8 land: Landfall's own scene (src/landfall/scenes/v8.form), evaluated once at build time, in
// Landfall's coordinates (metres from the Eye: x east, z south). Positions keep the centimetre.
import { readFileSync } from 'node:fs';
import { resolveWeather } from '../src/landfall/sky/sky/weather.ts';
import type { WhitewaterStroke } from '../src/landfall/waters.ts';
import { WAVE_TILES, wavesOf } from '../src/landfall/waves.ts';
import { world } from '../src/landfall/world.ts';

const v8 = JSON.parse(readFileSync('src/arising/v8.json', 'utf8'));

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

/** The sky's weather as amounts, 0 to 1: each kind of cloud, how much of the sky they hide, the wind, the haze. */
export interface Sky {
  clouds: Record<string, number>;
  cover: number;
  wind: number;
  haze: number;
}
const skyOf = (weather: object): Sky => {
  const { clouds, cloudCover, wind, haze } = resolveWeather(weather);
  return { clouds, cover: cloudCover, wind, haze };
};

export function things(): { plants: unknown[]; rocks: unknown[]; water: Water; sky: Sky } {
  const w = world(
    readFileSync('src/landfall/scenes/v8.form', 'utf8'),
    readFileSync('src/landfall/prelude.form', 'utf8'),
    'v8.form',
  );
  const rounded = (thing: object): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(thing).map(([key, value]) => [key, typeof value === 'number' ? cm(value) : value]),
    );
  if (!w.river) throw new Error('v8.form: the scene has no river.');
  const water = (m: { color: readonly number[]; roughness: number; transmission: number }): Matter => ({
    ...{ colour: [...m.color], roughness: m.roughness, clear: m.transmission },
  });
  return {
    sky: skyOf(v8.weather),
    water: {
      ...{ river: water(w.river), sea: water(w.ocean) },
      strokes: w.whitewater,
      waves: WAVE_TILES.map((_, tile) => wavesOf(tile, v8.weather.windSpeed)),
    },
    // (those the scene places one by one stand whatever the ground: standing.ts)
    plants: [...w.plants.map((p) => ({ ...p, written: true })), ...w.populations.flatMap((p) => p.plants)].map(rounded),
    rocks: w.rocks.map(({ matter, ...rock }) => ({
      ...rounded(rock),
      colour: matter.color,
      roughness: matter.roughness,
    })),
  };
}
