// @ts-check
import { createAirborne } from './airborne.js';
import { createAttending } from './attending.js';
import { createAttention } from './attention.js';
import { createBecoming } from './becoming.js';
import { createBell } from './bell.js';
import { createBreathing } from './breathing.js';
import { createClouds } from './clouds.js';
import { createFalling } from './falling.js';
import { createLook } from './look.js';
import { createMist } from './mist.js';
import { createMoons } from './moons.js';
import { createNight } from './night.js';
import { createPeople } from './people.js';
import { createPlants } from './plants.js';
import { createRocks } from './rocks.js';
import { createSeed } from './seed.js';
import { createStones } from './stones.js';
import { createWalking } from './walking.js';
import { createWater } from './water.js';
import { createWithin } from './within.js';
import { createWords } from './words.js';

/**
 * What every layer is given of the scene, beside its context (light.js); each names what it uses. `things` is
 * things.json with its files; `river` the water's store and levels (water-store.js); `land` the grid as laid, for what is
 * laid by it; `state()` the scene as it is now, not where one looks; `clock()` seconds; `wind` the wind's own clock, which
 * a breathing adds to; `far` metres to the land or the sea along a way, 0 for the sky; `load` brings a file of the scene;
 * `layer` is another layer, to be asked for when it is used; `sendRings` sends a touch's rings out from a place (stirs.js).
 * @typedef {{things: any, river: {store: Float32Array<ArrayBuffer>, levels: Float32Array<ArrayBuffer>},
 *   land: {layout: ArrayLike<number>, heights: Float32Array, eye: number},
 *   bodies: ReturnType<typeof import('./bodies.js').createBodies>, state: () => import('./mountains.js').State, clock: () => number,
 *   wind: {held: number | null, breath: number, gone: number, at: number}, still: () => boolean,
 *   sounds: ReturnType<typeof import('./sounds.js').createSounds>,
 *   breathSound: ReturnType<typeof import('./breath-sound.js').createBreathSound>, volume: HTMLInputElement,
 *   picture: (v: any) => Promise<{width: number, height: number, colours: Uint8Array, far: Float32Array}>,
 *   far: (way: number[]) => number, load: (name: string) => Promise<ArrayBuffer>,
 *   fail: (error: unknown, action: string) => void, layer: (name: string) => any,
 *   sendRings: (place: number[], long?: number) => void}} Scene
 */

// The layers, the first underneath. Those of a group are laid in order, when all of it is made; the groups in any.
/** what shows as the scene opens */
const SHOWN = [
  // (the mist lies behind the leaves, which mix in what is before them)
  [createMist, createPlants],
  [createWater],
  // (the lights of the upper air are nearer than the moon, and the clouds than they)
  [createMoons, createNight, createClouds],
  [createRocks],
  [createWords],
  [createStones],
  [createPeople],
];
/** What does not show as the scene opens, or hardly: a program the browser has not kept takes a phone seconds to build, and
 * all that shows comes first. The light of attention is told where to be before it is drawn; what hangs in the air is laid
 * over what stands on the land, the nearest the Eye last. */
const AFTER = [
  ...[createWithin, createAttending, createBell, createAttention, createWalking],
  ...[createFalling, createAirborne, createBecoming, createBreathing, createLook],
];

/**
 * Makes the layers and lays them in the picture.
 * @param {{light: import('./light.js').LayerContext, addLayer: (layer: import('./light.js').Layer) => void,
 *   removeLayer: (layer: import('./light.js').Layer) => void}} target
 * @param {() => boolean} gone whether the page has let the scene go: what is made then is taken away again
 */
export function createLayers(target, gone) {
  /** those laid, by name; not the seeds, which are many
   * @type {{[name: string]: any, plants?: any, water?: any, attention?: any, within?: any, becoming?: any}} */
  const made = {};
  /** when each layer that shows as the scene opens was made, ms from the page's start @type {Record<string, number>} */
  const came = {};
  /** @type {Awaited<ReturnType<typeof createSeed>>[]} */
  const seeds = [];
  /** what each form opens into, and where, by the form @type {Map<any, {seed: Promise<typeof seeds[number]>, x: number, z: number}>} */
  const opened = new Map();
  /** @param {any} form @param {any} thing what it grows before: a thing that stands there, or a place @param {Scene} scene */
  async function open({ touched }, thing, scene) {
    const { x, z } = thing;
    const far = Math.hypot(x, z);
    if (far < 0.5)
      throw new Error('It stands where you are, with no room for a plant before it. Place it 1 m away or more.');
    // (before a trunk, not before its crown)
    const out = Math.min(0.6 * (thing.trunkWidth ? 0.1 * thing.height : (thing.width ?? 0)) + 0.3, far / 2);
    const foot = { x: x * (1 - out / far), z: z * (1 - out / far), touched };
    const seed = await createSeed(target.light, scene, foot, false);
    lay(seed);
    seeds.push(seed);
    return seed;
  }
  /** @param {any} form */
  async function letGo(form) {
    const making = opened.get(form)?.seed;
    opened.delete(form);
    // (one that failed was told of at its touch)
    const seed = await making?.catch(() => null);
    if (!seed) return;
    seeds.splice(seeds.indexOf(seed), 1);
    target.removeLayer(seed);
  }
  /** @param {import('./light.js').Layer} layer */
  const lay = (layer) => (gone() ? layer.destroy() : target.addLayer(layer));
  /** @param {((context: any, scene: Scene) => any)[]} creates @param {Scene} scene */
  async function group(creates, scene) {
    const making = creates.map(async (create) => {
      const layer = await create(target.light, scene);
      came[layer.name] = performance.now();
      return layer;
    });
    for (const layer of await Promise.all(making)) {
      lay(layer);
      made[layer.name] = layer;
    }
  }
  return {
    made,
    came,
    seeds,
    /** @param {string} name */
    layer(name) {
      if (!made[name])
        throw new Error(
          `No layer "${name}" is made yet. The layers made are ${Object.keys(made).join(', ') || 'none'}.`,
        );
      return made[name];
    },
    // Everything of a stage asks for its programs at once, for a browser builds many in about the time of one.
    /** @param {Scene} scene */
    shown: (scene) =>
      Promise.all([
        ...SHOWN.map((creates) => group(creates, scene)),
        ...scene.things.seeds.map(async (/** @type {any} */ stone) => {
          const form = scene.things.forms.find((/** @type {any} */ one) => one.path === stone.form);
          const seed = await createSeed(target.light, scene, { ...stone, touched: form.touched });
          lay(seed);
          seeds.push(seed);
          opened.set(form, { seed: Promise.resolve(seed), x: stone.x, z: stone.z });
        }),
      ]),
    /** What a form opens into, made the first time it is touched: it grows from the ground before what was touched. One that has
     * closed grows again where the form is touched next. @param {any} form @param {any} thing @param {Scene} scene */
    async opens(form, thing, scene) {
      const had = opened.get(form);
      if (had) {
        const seed = await had.seed;
        if (Math.hypot(had.x - thing.x, had.z - thing.z) < 1 || seed.growth.isOpen()) return seed;
        await letGo(form);
      }
      const seed = open(form, thing, scene);
      opened.set(form, { seed, x: thing.x, z: thing.z });
      // (one that could not be made is tried again at the next touch)
      seed.catch(() => opened.delete(form));
      return seed;
    },
    /** Let go of what these opened into: they are no more. @param {(form: any) => boolean} stands */
    async close(stands) {
      for (const form of [...opened.keys()]) if (!stands(form)) await letGo(form);
    },
    /** @param {Scene} scene */
    after: (scene) => group(AFTER, scene),
  };
}
