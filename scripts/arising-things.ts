// What stands on the V8 land: Landfall's own scene (src/landfall/scenes/v8.form), evaluated once at build time, in
// Landfall's coordinates (metres from the Eye: x east, z south). Positions keep the centimetre.
import { readFileSync } from 'node:fs';
import { world } from '../src/landfall/world.ts';

const cm = (n: number): number => Math.round(n * 100) / 100;

export function things(): { plants: unknown[]; rocks: unknown[] } {
  const w = world(
    readFileSync('src/landfall/scenes/v8.form', 'utf8'),
    readFileSync('src/landfall/prelude.form', 'utf8'),
    'v8.form',
  );
  const rounded = (thing: object): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(thing).map(([key, value]) => [key, typeof value === 'number' ? cm(value) : value]),
    );
  return {
    plants: [...w.plants, ...w.populations.flatMap((p) => p.plants)].map(rounded),
    rocks: w.rocks.map(({ matter, ...rock }) => ({
      ...rounded(rock),
      colour: matter.color,
      roughness: matter.roughness,
    })),
  };
}
