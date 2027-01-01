// A scene of level ground with people on it, and nothing else: no river, meadow, rocks or trees are fetched, made or drawn
// (meta/design/library.md, step 1). All that it is comes from the scene's own text and the language's library.

import { worldOf } from '../language/eval.ts';
import { sceneOf } from '../language/read.ts';
import init, { Mountains, setCover, terrainLayout } from './arising.js';
import { createBodies } from './bodies.js';
import { createClouds } from './clouds.js';
import { createDraw } from './draw.js';
import { flowersIn } from './flowers.js';
import { focal, lenses, project } from './lens.js';
import { createMoons } from './moons.js';
import { createNight } from './night.js';
import { NOISE } from './noise.js';
import { createPainting, NONE } from './painting.js';
import { createPeople } from './people.js';
import { columns, gridBytes, packGrid, radial, readLayout, rings, seenFrom } from './radial.js';
import { ROCK_SKIN } from './rocks.js';

/** @param {string} name */
export async function bring(name) {
  const answer = await fetch(new URL(`./${name}?v=BUILD_ID`, import.meta.url));
  if (!answer.ok) throw new Error(`Could not load ${name}: HTTP ${answer.status}. Reload the page.`);
  return answer;
}
/** @param {string} name */
export const unpacked = async (name) =>
  new Response((await bring(name)).body?.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

/** what a scene has that is not drawn on level ground yet @param {import('../language/eval.ts').World} world */
function undrawnHere({ height, people, meadow, ...world }) {
  const many = /** @type {const} */ ([
    ...['rocks', 'words', 'whitewater', 'stirs', 'plants', 'populations', 'beds', 'playing', 'notDrawn'],
  ]);
  const has = many.filter((name) => /** @type {any} */ (world)[name].length);
  const all = [...(height.kind === 'flat' ? [] : ['ground that is not level']), ...(meadow ? ['grass'] : []), ...has];
  const aged = people.find(({ age }) => age !== 30);
  return [...all, ...(aged ? [`a person of ${aged.age} years (30 is drawn)`] : [])];
}
/** a scene's text, as what is drawn here @param {string} text @param {string} library prelude.form's */
function readLevel(text, library) {
  const world = worldOf(sceneOf(text, library, 'The scene'));
  const not = undrawnHere(world);
  if (not.length)
    throw new Error(`The scene has what level ground is not drawn with yet: ${not.join(', ')}. Take it out.`);
  return world;
}
/** the kernel, with the scene's ground. (No grass stands, so what a blade of it is like is asked by nothing.)
 * @param {import('../language/eval.ts').World} world */
function kernel({ matter, soil, soilTo, pebbles, sea }) {
  const never = [matter.color, [Math.PI, 0.1]];
  const [rock, rockAt] = never;
  return new Mountains(
    new Float32Array([
      ...rock,
      ...matter.color,
      ...matter.color,
      ...soil.color,
      ...soilTo,
      ...pebbles.color,
      ...rockAt,
      0.1,
    ]),
    sea,
    new Float32Array([0.1, 0.2, matter.transmission, 0, 1, 1]),
    0,
    flowersIn([]),
  );
}

/** What lies in the sky and on the ground, and who stands there, in the order that they are laid.
 * @param {any} target @param {any} world @param {any} given */
async function layersOf(target, world, { all, bin, bodies, state, still, fail }) {
  const scene = { things: { people: all, bodies: bin }, bodies, state, still, load: unpacked, fail };
  const [people, ...sky] = await Promise.all(
    [createPeople, createMoons, createNight, createClouds].map((create) =>
      create(target.light, /** @type {any} */ (scene)),
    ),
  );
  const painting = createPainting(target.light, {
    things: { people: all, water: { river: { colour: world.ocean.color } } },
    materials: { rock: world.matter.color, meadow: world.matter.color, snow: world.matter.color },
    ...{ bodies, state, layer: (/** @type {string} */ name) => /** @type {any} */ ({ ...NONE, people })[name], fail },
  });
  for (const layer of [...sky, people, painting]) target.addLayer(layer);
}
/** refuse what a scene can't change, by its name @param {string} of @param {any} part @param {readonly string[]} known */
function checkPart(of, part, known) {
  for (const [name, value] of Object.entries(part)) {
    if (!known.includes(name)) throw new Error(`change: ${of} has no "${name}". It has ${known.join(', ')}.`);
    if (typeof value === 'number' && !Number.isFinite(value))
      throw new Error(`change: ${of}'s ${name} is ${value}. Give a finite number.`);
  }
}
/** the styles that a scene is drawn in */
const LOOKS = ['realistic', 'painted'];

/** A scene on a canvas, which it fills however large that is shown.
 * @param {HTMLCanvasElement} canvas @param {string} text the scene, in the language
 * @param {{fail: (error: unknown, action?: string) => void, still?: () => boolean}} given */
export async function openLevel(canvas, text, { fail, still = () => false }) {
  if (!navigator.gpu)
    throw new Error(
      isSecureContext
        ? 'This browser has no WebGPU, which draws the scene. Use a current Safari, Chrome or Edge.'
        : 'A browser gives WebGPU, which draws the scene, only to a page of https or of this computer. Open the page there.',
    );
  const times = { began: performance.now(), kernel: 0, renderer: 0, person: 0 };
  const coming = Promise.all([bring('body.json').then((answer) => answer.json()), unpacked('body.bin')]);
  // (one that fails is told of below, where it is waited for)
  coming.catch(() => {});
  const [library] = await Promise.all([bring('prelude.form').then((answer) => answer.text()), init()]);
  const world = readLevel(text, library);
  const { weather, opening, sea } = world;
  if (!weather || !opening)
    throw new Error("The scene has no weather or no opening, and the language's library gives both.");
  let { eyeHeight } = world;
  const [across, out, first] = terrainLayout();
  readLayout([across, out, first, sea]);
  const model = kernel(world);
  times.kernel = performance.now();
  const view = {
    ...{ pan: 0, tilt: -6, fov: 40, lens: 'perspective', look: 'painted', haze: 1 },
    ...{ snowLine: 3500, snow: false, latitude: world.latitude },
    ...opening,
    ...{ ...weather, visibility: weather.visibility / 1000 },
  };
  const started = performance.now();
  function observe(w, h) {
    const at = still() ? 0 : (performance.now() - started) / 1000;
    model.setWind(at, view.windSpeed, view.windFrom, view.windGust, view.windSpeed * at);
    model.setGrown(1);
    model.setMist(view.mist);
    model.setBreath(0);
    model.setMoon(false);
    model.setLeft(0, 0);
    model.setEyeHeight(eyeHeight);
    return model.observe(
      Float64Array.of(
        ...[w, h, view.pan, view.tilt, focal(view, w, h), view.hour],
        ...[3.912 / (1000 * view.visibility), view.snowLine, 0],
        ...[lenses.indexOf(view.lens), Date.parse(view.date) / 86400000, view.latitude],
      ),
    );
  }
  const geometry = radial();
  const target = await createDraw(canvas, geometry + NOISE + ROCK_SKIN + model.code(), observe(1, 1), fail, {
    blades: geometry + NOISE + model.bladeCode(),
    light: { code: geometry + model.lightCode(), lengths: model.lightLengths() },
    hits: geometry + model.hitsCode(),
    values: model.hits(),
    format: 'rgba32float',
    gridBytes: gridBytes(),
    beside: async () => null,
  });
  // (all of it level, and no grass)
  const heights = new Float32Array(columns * (rings + 1)).fill(world.height.k[0]);
  const grid = packGrid(heights, eyeHeight);
  target.setGrid(grid);
  const levels = new Float32Array(heights.length).fill(sea);
  const land = target.setLevels(levels);
  const bare = new Uint8Array(4 * (rings + 1) * columns);
  for (let i = 3; i < bare.length; i += 4) bare[i] = 128;
  target.setCover({ map: bare, table: new Float32Array(4 * 512 * 512) });
  setCover(bare);
  times.renderer = performance.now();
  const [body, bin] = await coming;
  // (where they are and how they are turned is given after: the body was made standing at the Eye's foot)
  const all = world.people.map(({ chance, skin, clothes }) => ({ ...body, chance, skin, clothes }));
  const bodies = createBodies(target.light, {
    ...{ people: all, bin, still, rocks: [] },
    state: () => ({ poses: all.map(() => 'standing') }),
  });
  await layersOf(target, world, { all, bin, bodies, state: () => view, still, fail });
  bodies.setLand(land);
  /** where each person is, and how they are turned, as last given @type {any[]} */
  const now = world.people.map(({ x, z, facing }) => ({ where: { x, z, up: 0 }, facing, pose: null }));
  times.person = performance.now();
  await target.ready;

  let [asked, next, closed] = [false, 0, false];
  function draw() {
    asked = false;
    if (closed || !canvas.width || !canvas.height) return;
    const values = observe(canvas.width, canvas.height);
    target.setHits(model.hits());
    target.setBlades?.(model.bladeValues(), model.bladeLengths());
    target.setLight?.(model.lightValues());
    target.setStirs?.([], 0, []);
    target.draw(values);
    // (till nothing in it changes by itself)
    if (!next && target.moving())
      next = requestAnimationFrame(() => {
        next = 0;
        target.redraw();
        safely();
      });
  }
  const safely = () => {
    try {
      draw();
    } catch (error) {
      fail(error, 'Drawing the scene');
    }
  };
  /** once all that is changed now has been: several changes are one picture */
  function ask() {
    if (!asked) queueMicrotask(safely);
    asked = true;
  }
  const fit = () => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight].map((x) => Math.round(x * devicePixelRatio));
    if (canvas.width === w && canvas.height === h) return;
    Object.assign(canvas, { width: w, height: h });
    // (at once, as a canvas of another size is empty until it is drawn on)
    safely();
  };
  const sized = new ResizeObserver(fit);
  sized.observe(canvas);
  return {
    ...{ view, target, times, people: world.people },
    /** Bring any of this to a new value; it shows at the end of the task. `people` is by their order in the scene; a `pose` is how each
     * joint is turned and where the hips are, `facing` a bearing, and `where` metres east and south of the Eye's foot, and up.
     * @param {{view?: Partial<typeof view>, eyeHeight?: number,
     *   people?: {pose?: {p: number[], q: Float32Array}, facing?: number, where?: {x: number, z: number, up: number}}[]}} part */
    change(part) {
      checkPart('a scene', part, ['view', 'eyeHeight', 'people']);
      if (part.view) {
        checkPart('a view', part.view, Object.keys(view));
        if (part.view.look !== undefined && !LOOKS.includes(part.view.look))
          throw new Error(`change: the look is "${part.view.look}". It is one of ${LOOKS.join(', ')}.`);
        Object.assign(view, part.view);
      }
      if (part.eyeHeight !== undefined && part.eyeHeight !== eyeHeight) {
        target.setGrid(seenFrom(grid, part.eyeHeight, true));
        eyeHeight = part.eyeHeight;
      }
      for (const [i, one] of (part.people ?? []).entries()) {
        const is = now[i];
        if (!is) throw new Error(`change: there is no person ${i}, of ${now.length}.`);
        checkPart('a person', one, ['pose', 'facing', 'where']);
        Object.assign(is, one);
        if (is.pose) bodies.give(i, { ...is.pose, facing: is.facing, where: is.where });
        else if (one.facing !== undefined || one.where)
          throw new Error(`change: person ${i} has no pose yet. Give one with where they are and how they are turned.`);
      }
      target.redraw();
      ask();
    },
    /** Where a place is on the canvas, CSS pixels from its top left, or null behind the Eye. @param {number[]} place metres east and south of
     * the Eye's foot, and up from it */
    project([x, up, z]) {
      return project(view, [x, up - eyeHeight, -z], canvas.clientWidth, canvas.clientHeight);
    },
    close() {
      closed = true;
      sized.disconnect();
      cancelAnimationFrame(next);
      target.destroy();
    },
  };
}
