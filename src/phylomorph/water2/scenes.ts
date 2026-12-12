// A handful of scenes to open with one tap, each built only from what the page has: courses (river beds), pools and water features. A scene is a list of parts and the camera that
// frames it (the heading is chosen so the water runs away from the eye: on a phone the picture is tall and narrow). Opening one replaces the scene; nothing else is kept.

import type { Course } from '../terrain/language.ts';
import { WATER_PRESETS, type WaterItem, type WaterPreset } from '../water/features.ts';
import { newScene, placeAt, type Scene, type SceneParts, type View } from './scene.ts';

export type SceneDef = { id: string; name: string; help: string; parts: () => SceneParts; view: View };

const course = (places: [number, number][], rest: Omit<Course, 'points'>): Course => ({
  points: places.map(([x, z]) => placeAt(x, z)),
  ...rest,
});
/** a water feature of a preset at (x, z), with some of its numbers changed */
const feature = (id: WaterPreset, x: number, z: number, own: Record<string, number | string | boolean> = {}) => {
  const p = placeAt(x, z);
  return { ...WATER_PRESETS[id].make(p.distance, p.angle), ...own } as WaterItem;
};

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
      water: [feature('ripple', -8, 0, { radius: 6 }), feature('turbulent', 8, 0, { radius: 4.5, amplitude: 1.2 })],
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
    id: 'harbour',
    name: 'Harbour',
    help: 'A basin behind a narrow mouth, with a swell coming in',
    view: { yaw: 90, pitch: 44, dist: 33, at: [14, 0] },
    parts: () => ({
      courses: [
        course([[4, 0]], { width: 20, depth: 1.5 }),
        course(
          [
            [40, 0],
            [26, 0],
            [14, 0],
            [4, 0],
          ],
          { width: [9, 5], depth: 1.5 },
        ),
      ],
      water: [feature('calm', 4, 0, { radius: 5, damping: 0.5 })],
      swell: { height: 0.3, period: 5, direction: 180 },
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
        feature('turbulent', 18, 3, { radius: 4.5 }),
        feature('ripple', -6, 11, { radius: 5 }),
        feature('ripple', 12, -14, { radius: 4 }),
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
