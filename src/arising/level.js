// A scene of level ground with a person on it, and nothing else: no river, meadow, rocks or trees are fetched, made or drawn
// (meta/design/library.md, step 1). A trial: the person is the estuary's, and so are the ground's own colours.
import init, { Mountains, setCover, terrainLayout } from './arising.js';
import { createBodies } from './bodies.js';
import { createDraw } from './draw.js';
import { flowersIn } from './flowers.js';
import { focal, lenses } from './lens.js';
import { NOISE } from './noise.js';
import { createPeople } from './people.js';
import { columns, gridBytes, packGrid, radial, readLayout, rings } from './radial.js';
import { ROCK_SKIN } from './rocks.js';
import { estuary } from './shape.js';

/** @param {string} name */
export async function bring(name) {
  const answer = await fetch(new URL(`./${name}?v=BUILD_ID`, import.meta.url));
  if (!answer.ok) throw new Error(`Could not load ${name}: HTTP ${answer.status}. Reload the page.`);
  return answer;
}
/** @param {string} name */
export const unpacked = async (name) =>
  new Response((await bring(name)).body?.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

/** the kernel, with the estuary's ground and grass @param {number} sea */
function kernel(sea) {
  const { rock, meadow, snow, soil, pebbles, rockAt, snowAt } = estuary.materials;
  const { height, transmission, wild, seed, flowers } = estuary.meadow;
  return new Mountains(
    new Float32Array([...rock, ...meadow, ...snow, ...soil, ...pebbles, ...rockAt, snowAt[1]]),
    sea,
    new Float32Array([...height, transmission, ...wild]),
    seed,
    flowersIn(flowers),
  );
}

/** @param {HTMLCanvasElement} canvas @param {{eyeHeight?: number, fail: (error: unknown, action?: string) => void}} given */
export async function openLevel(canvas, { eyeHeight: opensAt = 1.7, fail }) {
  let eyeHeight = opensAt;
  const times = { began: performance.now(), kernel: 0, renderer: 0, person: 0 };
  const coming = Promise.all([bring('things.json').then((answer) => answer.json()), unpacked('people.bin')]);
  // (one that fails is told of below, where it is waited for)
  coming.catch(() => {});
  await init();
  const layout = terrainLayout();
  const sea = layout[3];
  readLayout(layout);
  const model = kernel(sea);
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
      latitude: estuary.latitude,
    },
    ...estuary.opening,
    ...estuary.weather,
  };
  const started = performance.now();
  function observe(w, h) {
    const at = (performance.now() - started) / 1000;
    model.setWind(at, view.windSpeed, view.windFrom, view.windGust, view.windSpeed * at);
    model.setGrown(1);
    model.setMist(0);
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
  // (all of it level, at the sea's height and a metre, and no grass)
  const heights = new Float32Array(columns * (rings + 1)).fill(0);
  target.setGrid(packGrid(heights, eyeHeight));
  const levels = new Float32Array(heights.length).fill(sea);
  const land = target.setLevels(levels);
  const bare = new Uint8Array(4 * (rings + 1) * columns);
  for (let i = 3; i < bare.length; i += 4) bare[i] = 128;
  target.setCover({ map: bare, table: new Float32Array(4 * 512 * 512) });
  setCover(bare);
  times.renderer = performance.now();
  const [things, bin] = await coming;
  const bodies = createBodies(target.light, {
    people: things.people,
    bin,
    still: () => false,
    rocks: [],
    state: () => ({ poses: ['standing'] }),
  });
  const people = await createPeople(target.light, { things: { ...things, bodies: bin }, bodies });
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
    ...{ view, bodies, target, times },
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
