// A handful of scenes to open with one tap, each built only from what the page has: courses (river beds), pools and water features. A scene is a list of parts and the camera that
// frames it (the heading is chosen so the water runs away from the eye: on a phone the picture is tall and narrow). Opening one replaces the scene; nothing else is kept.

import type { Course } from '../terrain/language.ts';
import { WATER_PRESETS, type WaterItemR as WaterItem, type WaterPreset } from '../water/features.ts';
import { aboutOf, type Ranged } from '../water/ranges.ts';
import { newScene, newSea, placeAt, type Scene, type SceneParts, type Sea, type View } from './scene.ts';

export type SceneDef = { id: string; name: string; help: string; parts: () => SceneParts; view: View };

/** a number as the scenes give it: a range of a fifth either side (the default of every number of time; drag a range's thumbs together for the rigid look), 0 stays 0 */
const wide = (x: number): Ranged => (x === 0 ? 0 : aboutOf(x));
const course = (places: [number, number][], rest: Omit<Course, 'points'>): Course => ({
  points: places.map(([x, z]) => placeAt(x, z)),
  ...rest,
  ...(typeof rest.flow === 'number' && rest.flow > 0 ? { flow: wide(rest.flow) } : {}),
});
const RANGED = ['period', 'height', 'amplitude', 'frequency'];
/** a water feature of a preset at (x, z), with some of its numbers changed */
const feature = (id: WaterPreset, x: number, z: number, own: Record<string, Ranged | string | boolean> = {}) => {
  const p = placeAt(x, z);
  const made: Record<string, unknown> = { ...WATER_PRESETS[id].make(p.distance, p.angle), ...own };
  for (const k of RANGED) if (typeof made[k] === 'number') made[k] = wide(made[k]);
  return made as unknown as WaterItem;
};

/** a sea whose coast runs through these places (the sea is to its right), the swell coming toward the land */
const sea = (places: [number, number][], own: Partial<Sea> = {}): Sea => {
  const s = newSea(
    places.map(([x, z]) => placeAt(x, z)),
    own,
  );
  for (const k of ['tideRange', 'tidePeriod', 'swellHeight', 'swellPeriod', 'swellDirection'] as const)
    if (typeof s[k] === 'number') s[k] = wide(s[k]);
  return s;
};
/** a breakwater: a curve with a width that raises the land */
const breakwater = (places: [number, number][]): Course => course(places, { width: 3, depth: -4, slope: 70 });
/** the beach scenes' coast: across the world, a little curved; the sea is on the side of smaller z, the swell travels toward larger z */
const BEACH: [number, number][] = [
  [-40, 6],
  [-14, 9],
  [12, 5],
  [40, 8],
];
const SWELLING = { tideRange: 0.9, tidePeriod: 30, swellHeight: 0.35, swellPeriod: 2.5, swellDirection: 90 };

export const SCENE_DEFS: SceneDef[] = [
  {
    id: 'straight',
    name: 'Straight river',
    help: 'One course across the world, with ripples and rough water',
    view: { yaw: 90, pitch: 42, dist: 29, at: [0, 0] },
    parts: () => ({
      courses: [
        course(
          [
            [-40, 0],
            [-14, 0],
            [14, 0],
            [40, 0],
          ],
          { width: 8, depth: 1.5, flow: 6 },
        ),
      ],
      water: [
        feature('ripple', -8, 0, { radius: 9, amplitude: 0.4, frequency: 1.2 }),
        feature('turbulent', 8, 0, { radius: 6, amplitude: 2.2, churn: 0.7 }),
      ],
    }),
  },
  {
    id: 'confluence',
    name: 'Y confluence',
    help: 'Two rivers meet and run on as one',
    view: { yaw: 90, pitch: 38, dist: 25, at: [-4, 0] },
    parts: () => ({
      courses: [
        course(
          [
            [-36, -20],
            [-18, -11],
            [0, 0],
          ],
          { width: 5, depth: 1.5, flow: 3 },
        ),
        course(
          [
            [-36, 20],
            [-18, 11],
            [0, 0],
          ],
          { width: 5, depth: 1.5, flow: 3 },
        ),
        course(
          [
            [0, 0],
            [14, 0],
            [40, 0],
          ],
          { width: 8, depth: 1.5 },
        ),
      ],
      water: [feature('turbulent', 3, 0, { radius: 3.5 }), feature('ripple', 14, 0, { radius: 4 })],
    }),
  },
  {
    id: 'bend',
    name: 'L bend',
    help: 'A river that turns a corner, rough at the outside',
    view: { yaw: 50, pitch: 42, dist: 29, at: [0, 0] },
    parts: () => ({
      courses: [
        course(
          [
            [-40, -8],
            [-10, -8],
            [2, -6],
            [8, 6],
            [8, 40],
          ],
          { width: 6, depth: 1.5, flow: 5 },
        ),
      ],
      water: [feature('turbulent', 7, -9, { radius: 3 }), feature('ripple', -14, -8, { radius: 4 })],
    }),
  },
  {
    id: 'pool',
    name: 'Pool',
    help: 'Still water with one source of rings',
    view: { yaw: 20, pitch: 46, dist: 27, at: [0, 0] },
    parts: () => ({
      courses: [course([[0, 0]], { width: 20, depth: 1.5 })],
      water: [feature('point', -3, 3)],
    }),
  },
  {
    id: 'coast',
    name: 'Coast',
    help: 'A beach with a swell coming in and the tide wetting and drying it',
    view: { yaw: 180, pitch: 30, dist: 18, at: [0, -3] },
    parts: () => ({ courses: [], sea: sea(BEACH, { ...SWELLING }) }),
  },
  {
    id: 'sets',
    name: 'Sets',
    help: 'A beach where the swell arrives in groups, from a spread of directions, and the tide comes and goes',
    view: { yaw: 180, pitch: 30, dist: 18, at: [0, -3] },
    parts: () => ({
      courses: [],
      sea: sea(BEACH, {
        tideRange: 0.6,
        tidePeriod: [26, 38],
        swellHeight: [0.15, 0.6],
        swellPeriod: [2, 3.4],
        swellDirection: [60, 120],
      }),
    }),
  },
  {
    id: 'mouth',
    name: 'River mouth',
    help: 'A river runs out across a beach into the sea, the swell meeting its current',
    view: { yaw: 180, pitch: 32, dist: 24, at: [0, -2] },
    parts: () => ({
      courses: [
        course(
          [
            [-6, 40],
            [-4, 22],
            [0, 10],
            [2, -6],
          ],
          { width: [5, 9], depth: 1.5, flow: 5 },
        ),
      ],
      sea: sea(BEACH, { ...SWELLING }),
      water: [feature('ripple', -3, 16, { radius: 7, amplitude: 0.4, frequency: 1.2 })],
    }),
  },
  {
    id: 'harbour',
    name: 'Harbour',
    help: 'A basin in the coast behind two breakwaters, with a swell coming in at its mouth',
    view: { yaw: 180, pitch: 34, dist: 26, at: [0, -2] },
    parts: () => ({
      courses: [
        breakwater([
          [-14, 8],
          [-13, -4],
          [-6, -15],
        ]),
        breakwater([
          [14, 8],
          [13, -4],
          [6, -15],
        ]),
      ],
      sea: sea(
        [
          [-40, 6],
          [-14, 6],
          [-9, 14],
          [9, 14],
          [14, 6],
          [40, 6],
        ],
        { ...SWELLING, tideRange: 0.5, swellHeight: 0.3 },
      ),
      water: [feature('calm', 0, 10, { radius: 5, damping: 0.5 })],
    }),
  },
  {
    id: 'delta',
    name: 'Delta',
    help: 'A river splits in three that narrow as they go; ripples and a whirlpool',
    view: { yaw: 90, pitch: 56, dist: 34, at: [6, 0] },
    parts: () => ({
      courses: [
        course(
          [
            [-40, 0],
            [-24, 0],
            [-8, 0],
          ],
          { width: 7, depth: 1.5, flow: 9 },
        ),
        course(
          [
            [-8, 0],
            [6, -9],
            [22, -19],
            [40, -28],
          ],
          { width: [4, 2.5], depth: [1.5, 1], amplitude: 1.2, scale: 14, seed: 1 },
        ),
        course(
          [
            [-8, 0],
            [12, 0],
            [40, 0],
          ],
          { width: [4, 2.5], depth: [1.5, 1], amplitude: 1.2, scale: 14, seed: 2 },
        ),
        course(
          [
            [-8, 0],
            [6, 9],
            [22, 19],
            [40, 28],
          ],
          { width: [4, 2.5], depth: [1.5, 1], amplitude: 1.2, scale: 14, seed: 3 },
        ),
      ],
      water: [
        feature('whirlpool', -16, 0, { radius: 1, circulation: 5 }),
        feature('ripple', 14, -5, { radius: 3.5 }),
        feature('ripple', 16, 5, { radius: 3.5 }),
      ],
    }),
  },
  {
    id: 'springs',
    name: 'Two springs',
    help: 'Two springs each add their flow where they rise; the streams join and the river, carrying both, runs off the world’s edge',
    view: { yaw: 90, pitch: 52, dist: 32, at: [2, 0] },
    parts: () => ({
      courses: [
        course(
          [
            [-18, -13],
            [-12, -9],
            [-4, 0],
          ],
          { width: 4, depth: 1.2, flow: 3, amplitude: 0.6, scale: 12, seed: 5 },
        ),
        course(
          [
            [-18, 13],
            [-12, 9],
            [-4, 0],
          ],
          { width: 4, depth: 1.2, flow: 5, amplitude: 0.6, scale: 12, seed: 6 },
        ),
        course(
          [
            [-4, 0],
            [14, 0],
            [40, 0],
          ],
          { width: [6, 8], depth: 1.5 },
        ),
      ],
      water: [feature('ripple', 10, 0, { radius: 5, amplitude: 0.3, frequency: 1.2 })],
    }),
  },
  {
    id: 'meander',
    name: 'Wide bend',
    help: 'A wide, slow river with rough water at the outside bank',
    view: { yaw: 70, pitch: 46, dist: 33, at: [4, 2] },
    parts: () => ({
      courses: [
        course(
          [
            [-40, 15],
            [-14, 12],
            [6, 6],
            [14, -8],
            [10, -40],
          ],
          { width: [14, 12], depth: 1.5, flow: 3, amplitude: 1, scale: 18, seed: 4 },
        ),
      ],
      water: [
        feature('turbulent', 18, 3, { radius: 7, amplitude: 2.2, churn: 0.7 }),
        feature('ripple', -6, 11, { radius: 9, amplitude: 0.4, frequency: 1.2 }),
        feature('ripple', 12, -14, { radius: 8, amplitude: 0.4, frequency: 1.2 }),
      ],
    }),
  },
  {
    id: 'boiling',
    name: 'Boiling pool',
    help: 'A round pool with a line of waves, two boils and a whirlpool',
    view: { yaw: 0, pitch: 46, dist: 30, at: [0, 0] },
    parts: () => ({
      courses: [course([[0, 0]], { width: 24, depth: 1.5 })],
      water: [
        feature('line', 0, -8, { length: 10, along: 0, period: 1.2 }),
        feature('boil', -4, 3, { radius: 1.4 }),
        feature('boil', 5, 5, { radius: 1.1 }),
        feature('whirlpool', 3, -1, { radius: 1.2, circulation: -9 }),
      ],
    }),
  },
];
export const DEFAULT_SCENE = 'straight';
export const defOf = (id: string): SceneDef => {
  const d = SCENE_DEFS.find((s) => s.id === id);
  if (!d) throw new Error(`no scene named ${id}`);
  return d;
};
/** a scene of a definition: new objects each time, so editing it never changes the definition */
export function sceneOf(def: SceneDef): { scene: Scene; notes: string[] } {
  return newScene(def.parts());
}
