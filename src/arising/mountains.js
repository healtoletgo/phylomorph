// @ts-check

import { createAnswers } from './answers.js';
import { Mountains, setCover, Terrain, terrainLayout } from './arising.js';
import { createBodies } from './bodies.js';
import { createBreath, createLed } from './breath.js';
import { createBreathSound } from './breath-sound.js';
import { sunAngles } from './clock.js';
import { readCover } from './cover.js';
import { createDraw } from './draw.js';
import { flowersIn } from './flowers.js';
import { createHeart } from './heart.js';
import { createLayers } from './layers.js';
import { aboveGround, focal, lenses, project } from './lens.js';
import { message, waitFor } from './messages.js';
import { Mistake } from './mistake.ts';
import { NOISE } from './noise.js';
import { createOwners } from './owners.js';
import { clearance, columns, du, gridBytes, packGrid, r0, radial, rings, sea } from './radial.js';
import { ROCK_SKIN } from './rocks.js';
import { createRoom, wideOf } from './room.js';
import { createShape, estuary } from './shape.js';
import { createSounds } from './sounds.js';
import { createTouches } from './stirs.js';
import { holding, touched } from './touched.js';
import { validate } from './validation.js';
import { waterOf } from './water-store.js';
import { ask } from './worker.js';

export const snowDefaults = { snowLine: estuary.materials.snowAt[0], snow: true };
export const { views, scores, playing } = estuary;
export function framing(index, aspect) {
  const { pan, tilt, fov } = views[index];
  // Keep the reference's 50° landscape limit. In portrait give the
  // saddle room on both sides so the editable summit stays in frame.
  const rad = Math.PI / 180;
  const limit = (2 * Math.atan(Math.tan(25 * rad) / aspect)) / rad;
  const angle = (2 * Math.atan(Math.tan((fov * rad) / 2) / Math.min(1, aspect))) / rad;
  return { pan, tilt, fov: Math.min(angle, limit, 78) };
}

/** The name of a picture built with some switches off ('' for all on, the page's own). */
const pictureName = (grass) => (grass ? '' : '-grass');

/** What stands on the estuary, in Landfall's coordinates (scripts/arising.ts writes it from Landfall's scene). */
/** @template T @param {string} name @param {(response: Response) => Promise<T>} read */
async function load(name, read) {
  const controller = new AbortController();
  const request = fetch(new URL(`./${name}?v=BUILD_ID`, import.meta.url), { signal: controller.signal });
  try {
    return await waitFor(
      name,
      request.then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return read(response);
      }),
    );
  } catch (cause) {
    controller.abort();
    throw new Error(`Could not load ${name}: ${cause}. Reload the scene.`, { cause });
  }
}
/** A .bin's bytes: it is stored gzipped, for the site sends it as it is. */
async function unpacked(name) {
  const packed = await load(name, (answer) => answer.blob());
  try {
    return await new Response(packed.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  } catch (cause) {
    throw new Error(`${name} could not be unpacked: ${cause}. Reload the page.`, { cause });
  }
}
async function loadThings() {
  const [things, bodies, cover] = await Promise.all([
    load('things.json', (answer) => answer.json()),
    ...['people.bin', 'cover.bin'].map(unpacked),
  ]);
  return { ...things, bodies, cover: readCover(things.cover, cover) };
}

/** @typedef {typeof estuary.weather & {date: string, hour: number, latitude: number, moons: number, snowLine: number,
 *   snow: boolean, look: string, layers: string[], poses: string[]}} State */
/** a chip whose last so many pictures each took over so many ms can't turn smoothly by drawing them */
const SLOW = { pictures: 5, ms: 60 };
const STATE = [
  ...['cumulus', 'windSpeed', 'windFrom', 'windGust', 'visibility', 'aurora', 'mist'],
  ...['date', 'hour', 'latitude', 'moons', 'snowLine', 'snow', 'look', 'layers', 'poses'],
];
/** The scene's state: what of a view is not where one looks. It refuses a name that is not its own, for most layers' files
 * are not type checked. @param {State} view @returns {State} */
const stateOf = (view) =>
  new Proxy(view, {
    get(of, name) {
      if (!STATE.includes(String(name)) || !(name in of))
        throw new Error(`The scene's state has no "${String(name)}". It has ${STATE.join(', ')}.`);
      return Reflect.get(of, name);
    },
  });

// biome-ignore lint/complexity/noExcessiveLinesPerFunction: Experimental scene orchestration
export async function createMountains(canvas, fail, { view = {}, still = () => Boolean(false) } = {}) {
  if (estuary.eyeHeight !== clearance)
    throw new Error(
      `bellstone-estuary.form says eyeHeight = ${estuary.eyeHeight}m; the kernel has CLEARANCE = ${clearance} (radial.rs). Make them one.`,
    );
  // Downloads overlap compilation. Observe rejection immediately even if the land is still being made.
  const coming = loadThings().then(
    (things) => ({ things }),
    (error) => ({ error }),
  );
  const { rock, meadow, snow, soil, pebbles, rockAt, snowAt } = estuary.materials;
  const model = new Mountains(
    new Float32Array([...rock, ...meadow, ...snow, ...soil, ...pebbles, ...rockAt, snowAt[1]]),
    estuary.sea,
    new Float32Array([...estuary.meadow.height, estuary.meadow.transmission, ...estuary.meadow.wild]),
    estuary.meadow.seed,
    flowersIn(estuary.meadow.flowers),
  );
  const opened = performance.now();
  // The wind's clock: seconds since the scene opened, until it is held still (a measurement, or a still picture).
  // `breath` is what someone's breathing adds to its speed (m/s), and `gone` how far it has blown (m): it blows on from
  // where it is when its speed changes.
  const windClock = { held: /** @type {number|null} */ (null), breath: 0, gone: 0, at: 0 };
  /** what the picture's own clock has missed (s) while nothing was to move by itself (Reduce motion), and whether it rests: the
   * wind, the waves and the clouds go on from where they were. What someone begins keeps the scene's clock. */
  const rest = { missed: 0, on: still() };
  /** who has the light, the breath and the rest that there is one of */
  const owners = createOwners();
  /** the layer by which one thing becomes another, once it is made (becoming.js) @type {any} */
  let becoming = null;
  const touches = createTouches(() => windClock.at, still);
  const clock = () => windClock.held ?? (performance.now() - opened) / 1000;
  const breath = createBreath(clock, still);
  const opening = {
    ...framing(0, canvas.clientWidth / canvas.clientHeight),
    ...snowDefaults,
    lens: 'perspective',
    ...estuary.opening,
    ...estuary.weather,
    /** what the people's bodies show of what is within them (within.js) */
    layers: /** @type {string[]} */ ([]),
    /** the pose each of the people is given */
    poses: estuary.poses,
    /** how the whole picture is drawn (looks.js) */
    look: 'realistic',
    moons: estuary.moons,
    latitude: estuary.latitude,
    haze: 1,
    grown: estuary.growth.grown,
    lift: 0,
    sun: null,
    ...view,
  };
  /** the view last observed */
  let observed = opening;
  function observe(v, w, h) {
    const k = (v.haze * 3.912) / (1000 * v.visibility);
    const sun = sunAngles(v);
    /** @type {[width:number,height:number,pan:number,tilt:number,focal:number,hour:number,haze:number,
     * snowLine:number,snow:number,lens:number,days:number,lat:number,...typeof sun]} */
    const args = [
      w,
      h,
      v.pan,
      v.tilt,
      focal(v, w, h),
      v.hour,
      k,
      v.snowLine,
      Number(v.snow),
      v.fov ? lenses.indexOf(v.lens) : 0,
      Date.parse(v.date) / 86400000,
      v.latitude,
      ...sun,
    ];
    const { windSpeed, windFrom, windGust } = v;
    observed = v;
    const at = clock() - rest.missed;
    // (all the time since the last picture was rest, if it was drawn at rest)
    if (rest.on && windClock.held === null) rest.missed += Math.max(0, at - windClock.at);
    rest.on = still();
    const now = windClock.held ?? clock() - rest.missed;
    // (a breath in draws the air back, and in still air there is none to draw)
    const speed = Math.max(0, windSpeed + windClock.breath);
    if (windClock.held === null) windClock.gone += speed * Math.max(0, now - windClock.at);
    windClock.at = now;
    model.setWind(now, speed, windFrom, windGust, windClock.held === null ? windClock.gone : speed * now);
    model.setGrown(v.grown);
    model.setMist(v.mist);
    model.setBreath(breath.now(windClock.held));
    model.setMoon(v.moons > 0);
    model.setLeft(becoming?.left('sun') ?? 0, becoming?.left('moon') ?? 0);
    const values = model.observe(new Float64Array(args));
    return current ? model.variantUniforms(...current) : values;
  }
  /** The switches of the picture shown, or null for the page's own (bench only). */
  let current = /** @type {[boolean]|null} */ (null);
  validate(opening);
  const initial = observe(opening, 1, 1);
  const start = performance.now();
  const geometry = radial();
  // the Eye's ground is made from Landfall's noise, and its rock has the boulders' skin (land.wgsl)
  const picture = (code) => geometry + NOISE + ROCK_SKIN + code;
  const shader = picture(model.code());
  const spec = {
    blades: geometry + NOISE + model.bladeCode(),
    light: { code: geometry + model.lightCode(), lengths: model.lightLengths() },
    hits: geometry + model.hitsCode(),
    values: model.hits(),
    format: 'rgba32float',
    gridBytes: gridBytes(),
    // (the land's shape needs none of the picture's programs)
    beside: createShape,
  };
  const target = await createDraw(canvas, shader, initial, fail, spec);
  const shape = /** @type {Awaited<ReturnType<typeof createShape>>} */ (await target.beside);
  const stats = target.stats;
  stats.setupMs = performance.now() - start;
  let footprint;
  let terrain;
  /** the land's heights at the grid's nodes (shape.js) */
  let landHeights;
  // The highest angle above the horizontal at which the terrain is seen from the Eye (radians), never under the sea's own
  // horizon (0, and a margin): a view whose every ray is above it shows no land and no sea, so the wind moves nothing in it.
  let ceiling = Math.PI;
  /** the same for what stands on the land */
  let standing = 0;
  /** @param {Float32Array} heights */
  function terrainCeiling(heights, eye) {
    let top = 0;
    for (let i = 0; i < rings; i++) {
      const radius = Math.max(r0 * Math.expm1(i * du), 0.01);
      let high = -Infinity;
      for (let c = 0; c < columns; c++) high = Math.max(high, heights[i * columns + c], heights[(i + 1) * columns + c]);
      if (high > sea) top = Math.max(top, Math.atan2(high - eye, radius));
    }
    return top + 0.02;
  }
  async function rebuild(lift) {
    if (stats.lift === lift) return;
    const heights = await shape.bake(lift);
    const next = new Terrain(heights);
    const startPack = performance.now();
    target.setGrid(packGrid(heights));
    stats.packAndQueueMs = performance.now() - startPack;
    terrain?.free();
    terrain = next;
    stats.eye = heights[0] + estuary.eyeHeight;
    ceiling = terrainCeiling(heights, stats.eye);
    model.setEyeHeight(stats.eye);
    landHeights = heights;
    stats.lift = lift;
    stats.revision = (stats.revision ?? 0) + 1;
    stats.shape = structuredClone(shape.stats);
  }
  await rebuild(0);
  let gone = false;
  const layers = createLayers(target, () => gone);
  const { made } = layers;
  /** what plays each kind of practice, once all are made: every layer that can begin, and the heart @type {Record<string, any> | null} */
  let kinds = null;
  /** when the page had drawn all that shows as the scene opens, ms from its start @type {number|null} */
  let shownAt = null;
  /** how far along a way it meets a leaf, once there are plants @type {(way: number[]) => number} */
  let leafAlong = () => Infinity;
  let selected = 0; // each selection's own number, so that a late answer is known
  /** the populations in the meadow now: the scene's own, then those lines have added @type {any[]} */
  let sown = estuary.meadow.beds;
  /** Lays the populations in the meadow, if they are others than there are now, and gives what shows them.
   * @param {any[]} added */
  async function sow(added) {
    const beds = [...estuary.meadow.beds, ...added];
    if (beds.length === sown.length && beds.every((one, i) => one === sown[i])) return () => {};
    const { map, mistake } = await ask('flower-beds', 'Sowing the meadow', {
      ...{ beds, heights: landHeights, map: world.cover.map, rockAt: estuary.materials.rockAt[0] },
      layout: terrainLayout(),
    });
    if (mistake) throw new Mistake(mistake);
    return () => {
      sown = beds;
      target.setBeds(beds, map);
    };
  }
  /** what stands there, things.json's, once it has come */
  let world = /** @type {any} */ (null);
  /** what answers a touch, once what stands is there @type {ReturnType<typeof createAnswers>} */
  let answers;
  /** the trunks near by, until others stand @type {import('./room.js').Body[] | null} */
  let near = null;
  /** The trees that are placed one by one: a trunk is in the way, and its leaves are looked through (room.js, leafAlong). */
  const trunks = () => {
    const all =
      near ??
      world.plants
        .filter((of, i) => of.trunkWidth > 0 && (of.written || i >= (authored?.plants ?? Infinity)))
        .filter(({ x, z }) => Math.hypot(x, z) < 100)
        .map((of) => ({ x: of.x, z: of.z, height: of.height, width: 0.05 * of.height, is: 'a tree', of }));
    near = all;
    return all;
  };
  /** how many of each the scene's file has, once a line has added more @type {{words: number, rocks: number, plants: number, forms: number, stirs: number}} */
  let authored;
  /** the land with its water, once both are there @type {import('./ground.js').Ground | null} */
  let landNow = null;
  /** the people's bodies as they are now, once they are made @type {ReturnType<typeof createBodies>|null} */
  let bodies = null;
  /** what the layers are made in, once it is there @type {import('./layers.js').Scene|null} */
  let sceneNow = null;
  const volume = /** @type {HTMLInputElement} */ (document.getElementById('volume'));
  const sounds = createSounds(volume);
  const breathSound = createBreathSound(sounds, breath);
  const heart = createHeart({ sounds, volume, air: breath.air });
  /** the scene as it is now, whichever way one looks */
  const state = () => stateOf(observed);
  /** What stands on the land comes when it is made, seconds after the land itself. */
  async function furnish() {
    const result = await coming;
    if ('error' in result) throw result.error;
    const { things } = result;
    world = things;
    answers = createAnswers({ world, land: () => landNow, people: () => peopleNow() });
    const river = waterOf({
      ...{ sections: estuary.river.sections, levels: stats.shape.courseLevels, strokes: things.water.strokes },
    });
    bodies = createBodies(target.light, {
      people: things.people,
      bin: things.bodies,
      still,
      state,
      rocks: things.rocks,
    });
    landNow = target.setLevels(river.levels);
    bodies.setLand(landNow);
    if (gone) return;
    // (only the pose each person opens in comes with what shows first)
    unpacked('motion.bin')
      .then(
        (motion) => bodies?.play(motion),
        (error) => message(`The people stay in the pose they open in: their motion did not come. ${error.message}`),
      )
      .catch((error) => fail(error, 'Playing the people’s motion'));
    target.setCover(things.cover);
    setCover(things.cover.map);
    target.setBeds(sown, things.cover.beds);
    /** @type {import('./layers.js').Scene} */
    const scene = {
      ...{ things, river, bodies, state, clock, wind: windClock, still, sounds, breathSound, volume, fail },
      land: { layout: terrainLayout(), heights: landHeights, eye: stats.eye },
      far: (way) => Math.abs(terrain.hit(Float32Array.from(way))[0]),
      // (as wide to its height as the page's own, so that it shows what a person will see)
      async picture(v) {
        const least = 512 / Math.max(canvas.width, canvas.height);
        const [width, height] = [canvas.width, canvas.height].map((x) => Math.max(1, Math.round(x * least)));
        return { width, height, ...(await target.seen(prepare(v, width, height), width, height)) };
      },
      ...{ load: unpacked, layer: layers.layer, sendRings: touches.send },
    };
    sceneNow = scene;
    /** the land in the water, once it is made @type {Promise<void>} */
    let mirrored = Promise.resolve();
    const shown = layers.shown(scene, (water) => {
      mirrored = target.turns
        .spare()
        .then(() =>
          water.mirrorLand({
            land: NOISE + ROCK_SKIN + model.landCode(),
            snow: () => [observed.snowLine, Number(observed.snow)],
          }),
        )
        .then(() => target.redraw())
        .catch((error) => fail(error, 'Making the land in the water, which goes on showing only the sky and the sun'));
    });
    const after = layers.after(scene, shown, target.turns.spare);
    // (with the picture's own programs built beside them)
    await waitFor('the visible layers', shown, 90);
    stats.plants = made.plants.stats;
    standing = made.plants.ceiling;
    leafAlong = made.plants.leafAlong;
    shownAt = performance.now();
    if (gone) return;
    const trees = picturedTrees();
    // (made before they are asked for, so that a first touch doesn't wait for their programs)
    const menus = world.forms.filter((/** @type {any} */ one) => one.touched.plant && answers.oneOf(one));
    const grown = menus.map((/** @type {any} */ one) => layers.opens(one, answers.oneOf(one), scene));
    await waitFor(
      'the leaves with words, the practice layers and the menus',
      Promise.all([layers.wear(scene), after, ...grown]),
      90,
    );
    becoming = made.becoming;
    // (a heart draws nothing, so it is no layer)
    kinds = {
      ...Object.fromEntries(Object.entries(made).filter(([, layer]) => layer.begin)),
      heart,
      breath: createLed({ breathSound, volume }),
    };
    await waitFor('reflections', Promise.all([mirrored, trees]), 60);
  }
  /** Pictures the trees the water can show, again whenever others stand. */
  const picturedTrees = () =>
    made.plants
      .mirror()
      .then((pictured) => {
        if (!pictured || gone) return;
        made.water.mirrorTrees(pictured);
        target.redraw();
      })
      .catch((error) => fail(error, 'Picturing the trees in the water, which goes on showing the land without them'));
  stats.initialBakeMs = stats.shape.bakeMs;
  /** the people where they are now, and which of them each is */
  const peopleNow = () => bodies?.stand().map((at, i) => ({ ...at, of: world.people[i] })) ?? [];
  function prepare(v, w, h) {
    const values = observe(v, w, h);
    const camera = model.hits();
    footprint = Math.hypot(...camera.slice(4, 7));
    target.setHits(camera);
    // (paper has no grass)
    if (!target.asPainted()) target.setBlades?.(model.bladeValues(), model.bladeLengths());
    target.setLight?.(model.lightValues());
    target.setStirs?.(world?.stirs ?? [], windClock.at, touches.now());
    return values;
  }
  /** This moment's wind and light for what is kept: the state is `v`'s, and so is where it looks. */
  function moveOn(v, w, h) {
    const before = observed;
    observe(v, w, h);
    observed = before;
    return { light: model.lightValues(), stirs: world?.stirs ?? [], at: windClock.at, touches: touches.now() };
  }
  function probe(x, y) {
    const sample = model.ray(x + 0.5, y + 0.5);
    const ray = sample.subarray(0, 3);
    const hit = terrain.hit(ray);
    const distance = Math.abs(hit[0]);
    const east = ray[0] * distance,
      north = ray[2] * distance;
    const h = (u, z) => terrain.height(u, z);
    const root = h(east, north);
    if (hit[0] < 0) {
      const w = Math.max(
        distance * (sample[3] ?? footprint) * 1.5,
        0.9 * (Math.hypot(east, north) + estuary.grid.radialScale) * estuary.grid.step,
      );
      hit[2] = (h(east + w, north) - h(east - w, north)) / (2 * w);
      hit[3] = (h(east, north + w) - h(east, north - w)) / (2 * w);
    }
    return {
      owner: hit[0] < 0 ? 'Land' : hit[0] > 0 ? 'Sea' : 'Sky',
      distance,
      root,
      height: hit[1] - estuary.sea,
      elevation: hit[1],
      ray: Array.from(ray),
      rgb: model.shade(x + 0.5, y + 0.5, hit),
    };
  }
  /** what turns a finished picture while the next is made (turning.js), once drawing is found too slow for the screen, and whether
   * it is used now @type {Awaited<ReturnType<typeof target.makeApart>> | null} */
  let apart = null;
  let together = false;
  let going = false;
  /** ms the last whole pictures took */
  const took = /** @type {number[]} */ ([]);
  let doneAt = 0;
  /** @type {ReturnType<typeof target.makeApart> | null} */
  let making = null;
  const makeApart = () => {
    making ??= target.makeApart({ prepare, moveOn, placed: project, plants: () => made.plants.table() });
    return making;
  };
  function goApart(why) {
    if (going) return;
    going = true;
    makeApart().then(
      (turning) => {
        apart = turning;
        message(
          `${why} From now on the finished picture is turned at the screen's rate, and the next is made behind it.`,
        );
      },
      (error) => fail(error, 'Turning apart from drawing, so each picture goes on waiting for the last'),
    );
  }
  /** Watches what whole pictures take, once all there is to draw is there. */
  function watched() {
    if (going || !kinds || together || document.hidden) return;
    if (asked) return goApart('The address asks for it (apart).');
    const from = performance.now();
    target.idle().then(
      () => {
        const now = performance.now();
        took.push(now - Math.max(from, doneAt));
        doneAt = now;
        if (took.length > SLOW.pictures) took.shift();
        const least = Math.min(...took);
        if (took.length === SLOW.pictures && least > SLOW.ms && !together)
          goApart(`A picture takes ${Math.round(least)} ms or more here.`);
      },
      (error) => fail(error, 'Timing a picture'),
    );
  }
  const asked = new URLSearchParams(location.search).has('apart');
  /** The bench's variant pictures already added to the target: a second run reuses them. */
  const built = new Set();
  const furnished = furnish();
  try {
    await target.ready;
  } catch (error) {
    gone = true;
    target.destroy();
    throw error;
  }
  return {
    model,
    menus: layers.menus,
    /** the layers' names */
    layerNames: () => [...Object.keys(made), ...(layers.menus.length ? ['menu'] : [])],
    /** What is selected answers in itself: water, and the grass on the land, with rings that run out through both; the land, a tree, a rock and a person with a ring of light
     * over them, and a light where they were touched. It says what is there, where that is more than the land's probe can
     * tell, or null when it was unselected or another was selected meanwhile.
     * @param {number[]} way there, east, up and north @param {number} distance metres to the land or the sea, 0 for the sky
     * @param {number} x @param {number} y the pixel */
    async select(way, distance, x, y) {
      selected++;
      const own = selected;
      owners.act('light');
      const met_ = target.reach ? await target.reach(x, y, way) : distance;
      if (met_ === null || own !== selected) return null;
      // (on paper the picture's depth is the order of the sheets)
      const { painting } = made;
      const solid = target.asPainted() ? (painting.reached(way, met_, distance) ?? distance) : met_;
      // (a leaf has no depth in the picture)
      const leaf = leafAlong(way);
      const shows = leaf < (solid || Infinity) ? leaf : solid;
      // (a blade of grass is as good as the land it stands on)
      if (world && bodies && shows > 0 && (distance === 0 || shows < distance - 0.02)) {
        const [east, up, north] = way.map((n) => n * shows);
        const land = terrain.height(east, north) - terrain.height(0, 0) - clearance;
        const met = touched({ ...world, people: peopleNow() }, [east, up - land, north]);
        if (met) {
          made.light?.feel(way, shows, met.size, met.person);
          return { owner: met.name, distance: shows, form: answers.formOf(met.thing), at: [east, up, north] };
        }
      }
      const wet = made.water?.meets(way, distance) ?? null;
      // (real water answers with rings of its own; painted water with light, as all else there does)
      made.light?.rest(way, wet?.distance || distance, wet === null || target.asPainted());
      const there = wet ?? { owner: distance ? 'Land' : 'Sky', distance };
      if (!there.distance) return there;
      const at = way.map((n) => n * there.distance);
      touches.send(at);
      if (!landNow) return there;
      return { ...there, form: holding(world.forms, landNow, at), at };
    },
    /** what answers a touch, and where (answers.js) */
    answers: () => (shownAt === null ? [] : answers.all()),
    /** what a form opens into, where it was touched @param {any} form @param {number[]} at */
    opens: async (form, at) =>
      layers.opens(form, answers.before(form, at), /** @type {import('./layers.js').Scene} */ (sceneNow)),
    /** Nothing is selected now. */
    unselect: () => {
      selected++;
      made.light?.clear();
    },
    /** where there is room for a thing a line adds, and how it is seen (room.js) */
    room: createRoom({
      ...{ canvas, leafAlong: (way) => leafAlong(way) },
      land: () => (shownAt === null ? null : landNow),
      bodies: () => [
        ...world.words.map((of) => ({ ...of, width: wideOf(of.text, of.height), is: 'other words', of })),
        ...world.rocks.map((of) => ({ ...of, is: of.radii ? 'something round' : 'a rock', of })),
        ...trunks(),
        ...world.people.map((of) => ({ x: of.x, z: of.z, width: 0.8, height: 1, is: 'a person', of })),
      ],
    }),
    /** Draws what lines have added, beside the scene's own (added.js). @param {import('./added.js').Added} added */
    async show(added) {
      authored ??= {
        words: world.words.length,
        rocks: world.rocks.length,
        plants: world.plants.length,
        forms: world.forms.length,
        stirs: world.stirs.length,
      };
      // (the meadow and the plants first: they are laid out before anything changes)
      const sowing = await sow(added.beds);
      const others = added.plants.length > 0 || world.plants.length > authored.plants;
      const shows = others && (await made.plants.add(added.plants));
      if (others) await layers.wear(/** @type {import('./layers.js').Scene} */ (sceneNow));
      await made['words'].add(added.words);
      await made['rocks'].add(added.rocks);
      await made['halos'].add(added.rocks);
      await becoming?.learn(added.rocks);
      for (const kind of /** @type {const} */ (['words', 'rocks', 'plants', 'forms', 'stirs']))
        world[kind].splice(authored[kind], Infinity, ...added[kind]);
      sowing();
      near = null;
      standing = made.plants.ceiling;
      const stands = new Set(world.forms);
      answers.forget();
      await layers.close((form) => stands.has(form));
      target.redraw();
      if (shows) picturedTrees();
    },
    /** what plays each kind of practice, or null until it is made */
    kinds: () => kinds,
    owners,
    /** the scene's one clock, seconds */
    clock,
    /** what is within the people, or null until it is made */
    within: () => made.within ?? null,
    opening,
    stats,
    /** Resolves when everything that stands on the land is drawn; a failure goes to whoever waits on it. */
    furnished,
    shownAt: () => shownAt,
    came: layers.came,
    /** The wind moves the grass and the waves: a view that shows neither land nor sea needs a frame for it only while
     * something is in the air. With Reduce motion it moves nothing, and only what someone began does. */
    moving: (v) =>
      (v && apart && !together && apart.due(v)) ||
      (windClock.held === null &&
        ((!still() && !(v && aboveGround(v, canvas.width, canvas.height, Math.max(ceiling, standing)))) ||
          target.moving())),
    windClock,
    /**
     * Bench only: build the picture again without the grass and wind (grass false), before any timing. Nothing is shared
     * but the terrain and the device. `showPicture` swaps to it (true is the page's own).
     */
    async buildPicture(grass) {
      const name = pictureName(grass);
      if (name === '' || built.has(name)) return;
      let code;
      if (grass) code = shader;
      else {
        model.addVariant(grass);
        code = picture(model.variantCode(grass));
      }
      const length = grass ? initial.length : model.variantUniforms(grass).length;
      await target.addPicture(name, code, length);
      built.add(name);
    },
    /** Bench only: the WGSL line counts of the picture as shipped, without its grass code, and of the blades' stage. */
    pictureLines() {
      const lines = (code) => code.split('\n').length;
      model.addVariant(false);
      return {
        shipped: lines(shader),
        noGrass: lines(picture(model.variantCode(false))),
        blades: lines(spec.blades),
      };
    },
    /** Bench only: the picture of `buildPicture(grass)`'s switches. */
    showPicture(grass) {
      target.usePicture(pictureName(grass));
      current = grass ? null : [grass];
    },
    diagnostics: () => ({ plan: [...model.stats()] }),
    /** the scene as its author wrote it, comments and all (scripts/arising.ts publishes it) */
    written: {
      file: estuary.provenance.source,
      read: () => load('scene.form', (answer) => answer.text()),
      library: () => load('prelude.form', (answer) => answer.text()),
    },
    target,
    prepare,
    probe,
    rebuild,
    idle: target.idle,
    /** Bench only: draw each picture whole, as fast as the chip can. */
    drawTogether(on) {
      together = on;
      target.redraw();
    },
    /** Bench only: what turns and moves a finished picture, though this device may draw fast enough without: `tooSlow` says whether
     * the page would draw so where a whole picture takes so many ms. `end` lets its
     * pictures go. */
    async turned() {
      const one = await makeApart();
      return {
        ...one,
        tooSlow: (/** @type {number} */ ms) => !!apart || ms > SLOW.ms,
        end: () => (apart ? apart.drop() : one.empty()),
      };
    },
    /** whether the screen's picture is turned while the next is made, and what the pieces take */
    apart: () => (together ? null : apart),
    draw(v) {
      // (paper costs so little that it needs no picture kept)
      const paper = target.asPainted();
      if (apart && !together && !paper) {
        if (still() && !apart.due(v)) target.redraw();
        return apart.draw(v, canvas.width, canvas.height);
      }
      if (!paper) watched();
      // (at rest the clock no longer tells two pictures apart, and one is asked for only when something has changed)
      if (still()) target.redraw();
      return target.draw(prepare(v, canvas.width, canvas.height));
    },
    destroy() {
      gone = true;
      sounds.destroy();
      terrain.free();
      model.free();
      shape.destroy();
      target.destroy();
    },
  };
}
