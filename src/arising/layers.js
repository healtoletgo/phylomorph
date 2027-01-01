// @ts-check
import { createAirborne } from './airborne.js';
import { createAttending } from './attending.js';
import { createAttention } from './attention.js';
import { createBecoming } from './becoming.js';
import { createBell } from './bell.js';
import { createBreathing } from './breathing.js';
import { createClouds } from './clouds.js';
import { createFalling } from './falling.js';
import { createHalos } from './halos.js';
import { createMenu, createWorn } from './menu.js';
import { createMist } from './mist.js';
import { createMoons } from './moons.js';
import { createNight } from './night.js';
import { createPainting } from './painting.js';
import { createPeople } from './people.js';
import { createPlants } from './plants.js';
import { createRocks } from './rocks.js';
import { createStones } from './stones.js';
import { createWalking } from './walking.js';
import { createWater } from './water.js';
import { createWithin } from './within.js';
import { createWords } from './words.js';

/**
 * What every layer is given of the scene, beside its context (light.js); each names what it uses. `things` is
 * things.json with its files; `river` the water's store and levels (water-store.js); `materials` the
 * ground's colours; `land` the grid as laid, for what is
 * laid by it; `state()` the scene as it is now, not where one looks; `clock()` seconds; `wind` the wind's own clock, which
 * a breathing adds to; `far` metres to the land or the sea along a way, 0 for the sky; `load` brings a file of the scene;
 * `layer` is another layer, to be asked for when it is used; `sendRings` sends a touch's rings out from a place (stirs.js).
 * @typedef {{things: any, river: {store: Float32Array<ArrayBuffer>, levels: Float32Array<ArrayBuffer>},
 *   materials: {rock: number[], meadow: number[], snow: number[]},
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
  [createRocks, createHalos],
  [createWords],
  [createStones],
  [createPeople],
];
/** What does not show as the scene opens, or hardly: a program the browser has not kept takes a phone seconds to build, and
 * all that shows comes first. The light of attention is told where to be before it is drawn; what hangs in the air is laid
 * over what stands on the land, the nearest the Eye last. */
const AFTER = [
  ...[createWithin, createAttending, createBell, createAttention, createWalking],
  ...[createFalling, createAirborne, createBecoming, createBreathing],
];

/**
 * Makes the layers and lays them in the picture.
 * @param {{light: import('./light.js').LayerContext, addLayer: (layer: import('./light.js').Layer) => void,
 *   removeLayer: (layer: import('./light.js').Layer) => void}} target
 * @param {() => boolean} gone whether the page has let the scene go: what is made then is taken away again
 */
export function createLayers(target, gone) {
  /** those laid, by name; not the menus, which are many
   * @type {{[name: string]: any, plants?: any, water?: any, light?: any, within?: any, becoming?: any}} */
  const made = {};
  /** when each layer that shows as the scene opens was made, ms from the page's start @type {Record<string, number>} */
  const came = {};
  /** @type {Awaited<ReturnType<typeof createMenu>>[]} */
  const menus = [];
  /** what each form opens into, and where, by the form @type {Map<any, {plant: Promise<typeof menus[number]>, x: number, z: number}>} */
  const opened = new Map();
  /** the broad leaves of the plants that stand, which are among the menus @type {typeof menus} */
  let worn = [];
  /** @param {any} form @param {any} thing what it grows before: a thing that stands there, or a place @param {Scene} scene */
  async function open({ touched }, thing, scene) {
    const { x, z } = thing;
    const far = Math.hypot(x, z);
    if (far < 0.5)
      throw new Error('It stands where you are, with no room for a plant before it. Place it 1 m away or more.');
    // (out of what is lower than its first leaf; before a trunk, not before its crown)
    const low = thing.height < Math.min(...touched.plant.shoots.map(({ at }) => at[1]));
    const out = low ? 0 : Math.min(0.6 * (thing.trunkWidth ? 0.1 * thing.height : (thing.width ?? 0)) + 0.3, far / 2);
    const foot = { x: x * (1 - out / far), z: z * (1 - out / far), touched };
    const plant = await createMenu(target.light, scene, foot);
    lay(plant);
    menus.push(plant);
    return plant;
  }
  /** @param {any} form */
  async function letGo(form) {
    const making = opened.get(form)?.plant;
    opened.delete(form);
    // (one that failed was told of at its touch)
    const plant = await making?.catch(() => null);
    if (!plant) return;
    menus.splice(menus.indexOf(plant), 1);
    target.removeLayer(plant);
  }
  /** @param {import('./light.js').Layer} layer */
  const lay = (layer) => (gone() ? layer.destroy() : target.addLayer(layer));
  /** What does not show at first is made in the time there is to spare, and laid after all that does.
   * @param {((context: any, scene: Scene) => any)[]} creates @param {Scene} scene @param {Promise<any>} [before] */
  async function group(creates, scene, before) {
    const making = creates.map(async (create) => {
      const layer = await create(target.light, scene);
      came[layer.name] = performance.now();
      return layer;
    });
    for (const layer of (await Promise.all([Promise.all(making), before]))[0]) {
      lay(layer);
      made[layer.name] = layer;
    }
  }
  return {
    made,
    came,
    menus,
    /** @param {string} name */
    layer(name) {
      if (!made[name])
        throw new Error(
          `No layer "${name}" is made yet. The layers made are ${Object.keys(made).join(', ') || 'none'}.`,
        );
      return made[name];
    },
    // Everything of a stage asks for its programs at once, for a browser builds many in about the time of one.
    /** `water` is given the water as soon as it is laid. @param {Scene} scene @param {(water: any) => void} water */
    shown: async (scene, water) => {
      const others = Promise.all(
        SHOWN.map(async (creates) => {
          await group(creates, scene);
          if (creates[0] === createWater) water(made.water);
        }),
      );
      // (laid at once, so that no other look shows before it)
      const painting = group([(context, of) => createPainting(context, of, others)], scene);
      await Promise.all([painting, others]);
    },
    /** What a form opens into, made the first time it is touched: it grows from the ground before what was touched. One that has
     * closed grows again where the form is touched next. @param {any} form @param {any} thing @param {Scene} scene */
    async opens(form, thing, scene) {
      const had = opened.get(form);
      if (had) {
        const plant = await had.plant;
        if (Math.hypot(had.x - thing.x, had.z - thing.z) < 1 || plant.growth.isOpen()) return plant;
        await letGo(form);
      }
      const plant = open(form, thing, scene);
      opened.set(form, { plant, x: thing.x, z: thing.z });
      // (one that could not be made is tried again at the next touch)
      plant.catch(() => opened.delete(form));
      return plant;
    },
    /** Hang the broad leaves of the plants that stand now, in place of those there were. @param {Scene} scene */
    async wear(scene) {
      const { plants } = made;
      const fresh = await Promise.all(
        plants.broad().map((/** @type {any} */ one) => createWorn(target.light, scene, one, plants.moves)),
      );
      for (const old of worn) {
        menus.splice(menus.indexOf(old), 1);
        target.removeLayer(old);
      }
      worn = fresh;
      for (const one of fresh) {
        lay(one);
        menus.push(one);
      }
    },
    /** Let go of what these opened into: they are no more. @param {(form: any) => boolean} stands */
    async close(stands) {
      for (const form of [...opened.keys()]) if (!stands(form)) await letGo(form);
    },
    /** @param {Scene} scene @param {Promise<any>} shown @param {() => Promise<void>} spare builds.js */
    after: async (scene, shown, spare) => {
      await spare();
      await group(AFTER, scene, shown);
    },
  };
}
