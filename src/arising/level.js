// A scene of level ground with people on it, and nothing else: no river, meadow, rocks or trees are fetched, made or drawn
// (meta/design/library.md, step 1). All that it is comes from the scene's own text and the language's library.

import { worldOf } from '../language/eval.ts';
import { sceneOf } from '../language/read.ts';
import init, { Mountains, setCover, terrainLayout } from './arising.js';
import { createBodies } from './bodies.js';
import { createDraw } from './draw.js';
import { flowersIn } from './flowers.js';
import { focal, lenses } from './lens.js';
import { NOISE } from './noise.js';
import { createPeople } from './people.js';
import { columns, gridBytes, packGrid, radial, readLayout, rings } from './radial.js';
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

/** @param {HTMLCanvasElement} canvas @param {string} text the scene, in the language
 * @param {{fail: (error: unknown, action?: string) => void}} given */
export async function openLevel(canvas, text, { fail }) {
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
    ...{
      pan: 0,
      tilt: -6,
      fov: 40,
      lens: 'perspective',
      haze: 1,
      snowLine: 3500,
      snow: false,
      latitude: world.latitude,
    },
    ...opening,
    ...{ ...weather, visibility: weather.visibility / 1000 },
  };
  const started = performance.now();
  function observe(w, h) {
    const at = (performance.now() - started) / 1000;
    model.setWind(at, view.windSpeed, view.windFrom, view.windGust, view.windSpeed * at);
    model.setGrown(1);
    model.setMist(view.mist);
    model.setBreath(0);
    model.setMoon(false);
    model.setLeft(0, 0);
    model.setEyeHeight(eyeHeight);
    return model.observe(
      Float64Array.of(
        ...[
          w,
          h,
          view.pan,
          view.tilt,
          focal(view, w, h),
          view.hour,
          3.912 / (1000 * view.visibility),
          view.snowLine,
          0,
        ],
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
  target.setGrid(packGrid(heights, eyeHeight));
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
    people: all,
    bin,
    still: () => false,
    rocks: [],
    state: () => ({ poses: all.map(() => 'standing') }),
  });
  const people = await createPeople(target.light, { things: { people: all, bodies: bin }, bodies });
  target.addLayer(people);
  bodies.setLand(land);
  times.person = performance.now();
  await target.ready;
  let next = 0;
  function draw() {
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
        draw();
      });
  }
  return {
    ...{ view, bodies, target, times, people: world.people },
    /** Have the Eye stand so many metres over the ground. (All of the grid is made again, 12 ms on a Mac: too slow for every picture
     * on a phone.) @param {number} metres */
    stand(metres) {
      if (metres === eyeHeight) return;
      target.setGrid(packGrid(heights, metres));
      eyeHeight = metres;
    },
    draw,
  };
}
