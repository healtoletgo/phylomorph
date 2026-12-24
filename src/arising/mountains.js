// @ts-check

import { createAirborne } from './airborne.js';
import { Mountains, setCover, Terrain, terrainLayout } from './arising.js';
import { createAttending } from './attending.js';
import { createAttention } from './attention.js';
import { createBecoming } from './becoming.js';
import { createBell } from './bell.js';
import { createBodies } from './bodies.js';
import { createBreathSound } from './breath-sound.js';
import { createBreathing } from './breathing.js';
import { sunAngles } from './clock.js';
import { createClouds } from './clouds.js';
import { readCover } from './cover.js';
import { createDraw } from './draw.js';
import { createFalling } from './falling.js';
import { createHeart } from './heart.js';
import { aboveGround, focal, lenses } from './lens.js';
import { createLook } from './look.js';
import { createMirror } from './mirror.js';
import { createMist } from './mist.js';
import { createMoons } from './moons.js';
import { createNight } from './night.js';
import { NOISE } from './noise.js';
import { createOwners } from './owners.js';
import { createPeople } from './people.js';
import { createPlants } from './plants.js';
import { clearance, columns, du, gridBytes, packGrid, r0, radial, rings, sea } from './radial.js';
import { createRocks, ROCK_SKIN } from './rocks.js';
import { createSeed } from './seed.js';
import { createShape, estuary } from './shape.js';
// biome-ignore lint/correctness/useImportExtensions: the page is served the bundled .js (scripts/arising.ts)
import { amountsOf } from './sky-amounts.js';
import { createSounds } from './sounds.js';
import { createStones } from './stones.js';
import { touched } from './touched.js';
import { validate } from './validation.js';
import { createWalking } from './walking.js';
import { createWater } from './water.js';
import { waterOf } from './water-store.js';
import { createWithin } from './within.js';

export const snowDefaults = { snowLine: estuary.materials.snowAt[0], snow: true };
export const views = estuary.views;
export function framing(index, aspect) {
  const { pan: yaw, tilt: pitch, fov } = views[index];
  // Keep the reference's 50° landscape limit. In portrait give the
  // saddle room on both sides so the editable summit stays in frame.
  const rad = Math.PI / 180;
  const limit = (2 * Math.atan(Math.tan(25 * rad) / aspect)) / rad;
  const angle = (2 * Math.atan(Math.tan((fov * rad) / 2) / Math.min(1, aspect))) / rad;
  return { yaw, pitch, fov: Math.min(angle, limit, 78) };
}

/** The name of a picture built with some switches off ('' for all on, the page's own). */
const pictureName = (grass) => (grass ? '' : '-grass');

/** The name of the blades' shader built with some switches off. */
const bladesName = (shade, bend) => (shade && bend ? '' : `${shade ? '' : '-shade'}${bend ? '' : '-bend'}`);

/**
 * The blades' stage with parts left out, made from the shipped WGSL by replacing the text of a call: the shipped source
 * is untouched. A call stays behind a constant false so the bindings it reads stay in the shader's layout.
 */
function bladeVariant(code, shade, bend) {
  const swap = (source, from, to) => {
    if (!source.includes(from))
      throw new Error(
        `bladeVariant: blades.wgsl no longer holds \`${from}\`. Update the bench's replacement in mountains.js.`,
      );
    return source.replace(from, to);
  };
  let out = swap(code, '@vertex fn blade_vs(', 'const NEVER = false;\n@vertex fn blade_vs(');
  if (!bend)
    out = swap(
      out,
      'let bend = bend_evaluate(vec3f(0.0), root).xz;',
      'var bend = vec2f(0.0);\n    if NEVER { bend = bend_evaluate(vec3f(0.0), root).xz; }',
    );
  if (!shade) {
    out = swap(
      out,
      'meadowLit(&out, k % 3u == 0u, up, n, root, p.y - root.y, normal);',
      'if NEVER { meadowLit(&out, k % 3u == 0u, up, n, root, p.y - root.y, normal); }',
    );
    const lit = 'return vec4f(display(expose_evaluate(unpackLight(in.light.z) + byNight(tip * colour * light))), 1.0);';
    out = swap(out, lit, `if NEVER { ${lit} }\n    return vec4f(0.12, 0.2, 0.05, 1.0);`);
  }
  return out;
}

/** What stands on the estuary, in Landfall's coordinates (scripts/arising.ts writes it from Landfall's scene). */
async function load(name) {
  const response = await fetch(new URL(`./${name}?v=BUILD_ID`, import.meta.url));
  if (!response.ok) throw new Error(`${name}: the server answered ${response.status}. Reload the page.`);
  return response;
}
/** A .bin's bytes: it is stored gzipped, for the site sends it as it is. */
async function unpacked(name) {
  const packed = await (await load(name)).blob();
  try {
    return await new Response(packed.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  } catch (cause) {
    throw new Error(`${name} could not be unpacked: ${cause}. Reload the page.`, { cause });
  }
}
async function loadThings() {
  const [things, bodies, cover] = await Promise.all([
    load('things.json').then((answer) => answer.json()),
    ...['people.bin', 'cover.bin'].map(unpacked),
  ]);
  return { ...things, bodies, cover: readCover(things.cover, cover) };
}

// biome-ignore lint/complexity/noExcessiveLinesPerFunction: Experimental scene orchestration
export async function createMountains(canvas, fail, { view = {}, wind = false, still = () => Boolean(false) } = {}) {
  if (estuary.eyeHeight !== clearance)
    throw new Error(
      `bellstone-estuary.form says eyeHeight = ${estuary.eyeHeight}m; the kernel has CLEARANCE = ${clearance} (radial.rs). Make them one.`,
    );
  const coming = wind ? loadThings() : null; // (asked for first, and used once the land stands)
  const { base, rock, meadow, snow, rockAt, snowAt } = estuary.materials;
  const model = new Mountains(
    new Float32Array([...base, ...rock, ...meadow, ...snow, ...rockAt, snowAt[1]]),
    estuary.sea,
    wind,
    new Float32Array(estuary.meadow.height),
    estuary.meadow.seed,
  );
  const opened = performance.now();
  // The wind's clock: seconds since the scene opened, until it is held still (a measurement, or a still picture).
  // `breath` is what someone's breathing adds to its speed (m/s), and `gone` how far it has blown (m): it blows on from
  // where it is when its speed changes.
  const windClock = { held: /** @type {number|null} */ (null), breath: 0, gone: 0, at: 0 };
  /** who has the light, the breath and the rest that there is one of */
  const owners = createOwners();
  const clock = () => windClock.held ?? (performance.now() - opened) / 1000;
  let becoming = /** @type {Awaited<ReturnType<typeof createBecoming>>|null} */ (null);
  /** the view last observed */
  let observed = {
    ...estuary.weather,
    ...snowDefaults,
    layers: /** @type {string[]} */ ([]),
    look: 'none',
    moons: estuary.moons,
  };
  const opening = {
    ...framing(0, canvas.clientWidth / canvas.clientHeight),
    ...snowDefaults,
    lens: 'perspective',
    ...estuary.opening,
    ...estuary.weather,
    /** what the people's bodies show of what is within them (within.js) */
    layers: /** @type {string[]} */ ([]),
    /** how the whole picture is drawn (look.js) */
    look: 'none',
    moons: estuary.moons,
    latitude: estuary.latitude,
    haze: 1,
    grown: estuary.growth.grown,
    lift: 0,
    sun: null,
    ...view,
  };
  function observe(v, w, h) {
    const k = (v.haze * 3.912) / (1000 * v.visibility);
    const sun = sunAngles(v);
    /** @type {[width:number,height:number,yaw:number,pitch:number,focal:number,hour:number,haze:number,
     * snowLine:number,snow:number,lens:number,days:number,lat:number,...typeof sun]} */
    const args = [
      w,
      h,
      v.yaw,
      v.pitch,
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
    if (wind) {
      const { windSpeed, windFrom, windGust } = v;
      observed = v;
      const now = clock();
      const speed = windSpeed + windClock.breath;
      if (windClock.held === null) windClock.gone += speed * Math.max(0, now - windClock.at);
      windClock.at = now;
      model.setWind(now, speed, windFrom, windGust, windClock.held === null ? windClock.gone : speed * now);
    }
    model.setGrown(v.grown);
    if (wind) {
      model.setMist(v.mist);
      model.setMoon(v.moons > 0);
    }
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
  const picture = (code) => (wind ? geometry + NOISE + ROCK_SKIN + code : code);
  const shader = picture(model.code());
  const blades = model.bladeCode();
  const spec = {
    blades: blades ? geometry + NOISE + blades : null,
    light: blades ? { code: geometry + model.lightCode(), lengths: model.lightLengths() } : null,
    hits: geometry + model.hitsCode(),
    values: model.hits(),
    format: 'rgba32float',
    gridBytes: gridBytes(),
  };
  const target = await createDraw(canvas, shader, initial, fail, spec);
  const shape = await createShape(target.device);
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
  /** when the page had drawn all that shows as the scene opens, ms from its start @type {number|null} */
  let shownAt = null;
  let attending = /** @type {ReturnType<typeof createAttending>|null} */ (null);
  /** how far along a way it meets a leaf, once there are plants @type {(way: number[]) => number} */
  let leafAlong = () => Infinity;
  let selected = 0; // each selection's own number, so that a late answer is known
  let bell = /** @type {ReturnType<typeof createBell>|null} */ (null);
  let walking = /** @type {Awaited<ReturnType<typeof createWalking>>|null} */ (null);
  let water = /** @type {Awaited<ReturnType<typeof createWater>>|null} */ (null);
  /** what stands there, things.json's, once it has come */
  let world = /** @type {any} */ (null);
  let attention = /** @type {Awaited<ReturnType<typeof createAttention>>|null} */ (null);
  /** the people's bodies as they are now, once they are made @type {ReturnType<typeof createBodies>|null} */
  let bodies = null;
  /** tells the people's layer how much of one of them has left, once it is made @type {(person: number, share: number) => void} */
  let leave = () => {
    throw new Error('A person cannot leave before the people are made.');
  };
  let within = /** @type {Awaited<ReturnType<typeof createWithin>>|null} */ (null);
  let breathing = /** @type {Awaited<ReturnType<typeof createBreathing>>|null} */ (null);
  /** the stones that open into leaves (seed.js), once they lie there */
  const seeds = /** @type {Awaited<ReturnType<typeof createSeed>>[]} */ ([]);
  const volume = /** @type {HTMLInputElement} */ (document.getElementById('volume'));
  const sounds = createSounds(volume);
  const breathSound = createBreathSound(sounds);
  const heart = createHeart({ sounds, volume, air: breathSound.air });
  /** What stands on the land comes when it is made, seconds after the land itself. */
  async function furnish() {
    const things = await coming;
    world = things;
    const { store, levels } = waterOf({
      ...{ sections: estuary.river.sections, levels: stats.shape.courseLevels, strokes: things.water.strokes },
    });
    const land = { layout: terrainLayout(), heights: landHeights, eye: stats.eye, water: levels };
    const people = createBodies(target.light, {
      ...{ people: things.people, bin: things.bodies, still },
      stopped: (person) => becoming?.stops(person) ?? false,
    });
    people.setLand(target.setLevels(levels));
    bodies = people;
    if (gone) return;
    target.setCover(things.cover);
    setCover(things.cover.map);
    /** Each layer is drawn as soon as it is made, whichever comes first. */
    const add = async (making) => {
      const layer = await making;
      if (gone) layer.destroy();
      else target.addLayer(layer);
      return layer;
    };
    /** Layers made side by side and laid one over the other, the first underneath. */
    const inOrder = async (...making) => {
      const laid = [];
      for (const layer of await Promise.all(making)) laid.push(await add(layer));
      return laid;
    };
    // Everything asks for its programs at once, for a browser builds many in about the time of one; the order in which the
    // layers are laid is kept.
    const amounts = () => ({ aurora: observed.aurora, cover: amountsOf(observed).cover });
    const [plants, , , , , glass] = await Promise.all([
      // (the mist lies behind the leaves, which mix in what is before them)
      inOrder(
        createMist(target.light, () => observed.mist),
        createPlants(target.light, { plants: things.plants, ...land }),
      ).then(([, made]) => made),
      add(
        createWater(target.light, {
          ...{ water: things.water, rocks: things.rocks, store },
          ...{ seed: estuary.meadow.seed, wind: () => observed, still },
        }),
      ).then((made) => {
        water = made;
      }),
      // (the clouds are nearer than the lights of the upper air)
      inOrder(
        createNight(target.light, { amounts, still }),
        createMoons(target.light, () => observed),
        createClouds(target.light, { weather: () => amountsOf(observed) }),
      ),
      add(createRocks(target.light, { rocks: things.rocks, seed: estuary.meadow.seed, water: levels })),
      add(createStones(target.light, { stones: things.cover.stones, seed: estuary.meadow.seed })),
      add(createPeople(target.light, { people: things.people, bin: things.bodies, bodies: people })).then((made) => {
        leave = made.leave;
        return made.glass;
      }),
      ...things.seeds.map(async (seed) => {
        seeds.push(await add(createSeed(target.light, { seed, still: () => still() || windClock.held !== null })));
      }),
    ]);
    stats.plants = plants.stats;
    standing = plants.ceiling;
    leafAlong = plants.leafAlong;
    shownAt = performance.now();
    // From here on, what does not show as the scene opens, or hardly: a program the browser has not kept takes a phone
    // seconds to build, and all that shows comes first.
    // (the water shows the sky alone until this is made, and if it cannot be)
    const mirrored = createMirror(target.light, {
      land: NOISE + ROCK_SKIN + model.landCode(),
      snow: () => [observed.snowLine, Number(observed.snow)],
    })
      .then((made) => {
        if (gone) return;
        water?.setMirror(made);
        target.redraw();
      })
      .catch((error) => fail(error, 'Making what the water mirrors of the land'));
    // What hangs in the air is laid over what stands on the land, the nearest the Eye last.
    const air = Promise.all([
      createFalling(target.light, { plants: things.plants, seed: estuary.meadow.seed, weather: () => observed }),
      createAirborne(target.light, { seed: estuary.meadow.seed }),
      createBreathing(target.light, { still, wind: windClock, sound: breathSound.begin, volume }),
      createBecoming(target.light, {
        ...{ people: things.people, bodies: people, still },
        leave: (person, share) => leave(person, share),
      }),
    ]);
    const light = createAttention(target.light, { still, clock });
    const steps = createWalking(target.light, { rocks: things.rocks, still });
    const looking = createLook(target.light, () => observed.look);
    within = await add(
      createWithin(target.light, {
        ...{ people: things.people, bodies: people, still, fail, glass, layers: () => observed.layers },
        left: (person) => becoming?.left(person) ?? 0,
        load: async () => unpacked('within.bin'),
      }),
    );
    // (the light is told where to be before it is drawn)
    const far = (way) => Math.abs(terrain.hit(Float32Array.from(way))[0]);
    attending = await add(
      light.then((made) =>
        createAttending({
          attention: made,
          people: things.people,
          bodies: people,
          still,
          far,
          sound: breathSound.begin,
          volume,
        }),
      ),
    );
    const touch = (way, distance) => (still() ? null : water?.touch(way, distance));
    bell = await add(light.then((made) => createBell({ attention: made, clock, still, touch, sounds, volume })));
    attention = await add(light);
    walking = await add(steps);
    const [falling, airborne, breath, become] = await air;
    for (const layer of [falling, airborne, become, breath]) await add(layer);
    await add(looking);
    breathing = breath;
    becoming = become;
    await mirrored;
  }
  stats.initialBakeMs = stats.shape.bakeMs;
  function prepare(v, w, h) {
    const values = observe(v, w, h);
    const camera = model.hits();
    footprint = Math.hypot(...camera.slice(4, 7));
    target.setHits(camera);
    target.setBlades?.(model.bladeValues(), model.bladeLengths());
    target.setLight?.(model.lightValues());
    return values;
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
  /** The bench's variant pictures already added to the target: a second run reuses them. */
  const built = new Set();
  return {
    model,
    seeds,
    /** What is selected answers in itself: water with rings; the land, a tree, a rock and a person with a ring of light
     * over them, and a light where they were touched. It says what is there, where that is more than the land's probe can
     * tell, or null when it was unselected or another was selected meanwhile.
     * @param {number[]} way there, east, up and north @param {number} distance metres to the land or the sea, 0 for the sky
     * @param {number} x @param {number} y the pixel */
    async select(way, distance, x, y) {
      selected++;
      const own = selected;
      owners.act('light');
      const solid = target.reach ? await target.reach(x, y) : distance;
      if (solid === null || own !== selected) return null;
      // (a leaf has no depth in the picture)
      const leaf = leafAlong(way);
      const shows = leaf < (solid || Infinity) ? leaf : solid;
      // (a blade of grass is as good as the land it stands on)
      if (world && bodies && shows > 0 && (distance === 0 || shows < distance - 0.02)) {
        const [east, up, north] = way.map((n) => n * shows);
        const land = terrain.height(east, north) - terrain.height(0, 0) - clearance;
        const met = touched({ ...world, people: bodies.stand() }, [east, up - land, north]);
        if (met) {
          attention?.feel(way, shows, met.size, met.person);
          return { owner: met.name, distance: shows };
        }
      }
      const wet = water?.touch(way, distance) ?? null;
      attention?.rest(way, distance, wet === null);
      return wet ?? { owner: distance ? 'Land' : 'Sky', distance };
    },
    /** Nothing is selected now. */
    unselect: () => {
      selected++;
      attention?.clear();
    },
    /** what plays each kind of practice, or null until it is made */
    kinds: () =>
      breathing && walking && attending && bell && becoming
        ? { breathing, walking, attending, bell, becoming, heart }
        : null,
    owners,
    /** the scene's one clock, seconds */
    clock,
    /** what is within the people, or null until it is made */
    within: () => within,
    opening,
    stats,
    /** Resolves when everything that stands on the land is drawn; a failure goes to whoever waits on it. */
    furnished: wind ? furnish() : Promise.resolve(),
    shownAt: () => shownAt,
    /** The wind moves the grass and the waves: a view that shows neither land nor sea needs a frame for it only while
     * something is in the air. */
    moving: (v) =>
      wind &&
      windClock.held === null &&
      (!(v && aboveGround(v, canvas.width, canvas.height, Math.max(ceiling, standing))) || target.moving()),
    windClock,
    /**
     * Bench only: build the picture again without the grass, wind and waves (grass false), and the blades' shader without its
     * shading or bend, before any timing. Nothing is shared but the terrain and the device. `showPicture` and
     * `showBladeShader` swap to them (all true is the page's own).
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
        blades: lines(spec.blades ?? ''),
      };
    },
    /** Bench only: the picture of `buildPicture(grass)`'s switches. */
    showPicture(grass) {
      target.usePicture(pictureName(grass));
      current = grass ? null : [grass];
    },
    async buildBlades(shade, bend) {
      const name = bladesName(shade, bend);
      if (name !== '') await target.addBlades(name, bladeVariant(spec.blades, shade, bend));
    },
    showBladeShader(shade, bend) {
      target.useBlades(bladesName(shade, bend));
    },
    diagnostics: () => ({ plan: [...model.stats()] }),
    /** the scene as its author wrote it, comments and all (scripts/arising.ts publishes it) */
    written: { file: estuary.provenance.source, read: async () => (await load('scene.form')).text() },
    target,
    prepare,
    probe,
    rebuild,
    idle: target.idle,
    draw(v) {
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
