// @ts-check
import { Mountains, Terrain } from './arising.js';
import { sunAngles } from './clock.js';
import { createDraw } from './draw.js';
import { focal, lenses } from './lens.js';
import { gridBytes, horizonBytes, packGrid, radial } from './radial.js';
import { createShape, v8 } from './shape.js';
import { validate } from './validation.js';

// One surface occurrence, whether its inputs come from the V8 preset or an edit.
export const snowDefaults = { snowLine: v8.materials.snowAt[0], snowTint: null, snow: true };
/** @returns {[number,number,number,number,number,number]} */
export function paint(v) {
  const tint = v.snowTint
    ? v.snowTint
        .slice(1)
        .match(/../g)
        .map((c) => Number.parseInt(c, 16) / 255)
    : v8.materials.snow;
  const [r, g, b] = tint;
  return [v.snowLine, Number(v.snow), v.bandHeight ?? v.snowLine * 0.55, r, g, b];
}
export const views = v8.views;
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
const pictureName = (moving, waves, filtered) =>
  moving && waves && filtered ? '' : `${moving ? '' : '-wind'}${waves ? '' : '-waves'}${filtered ? '' : '-filtered'}`;

// biome-ignore lint/complexity/noExcessiveLinesPerFunction: Experimental scene orchestration
export async function createMountains(canvas, fail, { inverse = false, direct = false, view = {}, wind = false } = {}) {
  const { base, rock, meadow, rockAt, snowAt } = v8.materials;
  const model = new Mountains(
    new Float32Array([...base, ...rock, ...meadow, ...rockAt, snowAt[1]]),
    v8.sea,
    true,
    wind,
    new Float32Array(v8.meadow.height),
  );
  const opened = performance.now();
  // The wind's clock: seconds since the scene opened, until it is held still (a measurement, or a still picture).
  const windClock = { held: /** @type {number|null} */ (null) };
  const opening = {
    ...framing(0, canvas.clientWidth / canvas.clientHeight),
    ...snowDefaults,
    lens: 'perspective',
    date: '2026-06-21',
    latitude: 40,
    hour: 10,
    haze: 1,
    band: false,
    bandHeight: null,
    lift: 0,
    logarithmic: true,
    indexed: true,
    sun: null,
    ...view,
  };
  function observe(v, w, h) {
    const k = (v.haze * 3.912) / (1000 * v8.weather.visibility);
    const sun = sunAngles(v);
    /** @type {[width:number,height:number,yaw:number,pitch:number,focal:number,hour:number,haze:number,band:number,
     * ...ReturnType<typeof paint>,lens:number,days:number,lat:number,...typeof sun,
     * indexed:number,logarithmic:number]} */
    const args = [
      w,
      h,
      v.yaw,
      v.pitch,
      focal(v, w, h),
      v.hour,
      k,
      Number(v.band),
      ...paint(v),
      v.fov ? lenses.indexOf(v.lens) : 0,
      Date.parse(v.date) / 86400000,
      v.latitude,
      ...sun,
      Number(v.indexed),
      Number(v.logarithmic),
    ];
    if (wind) {
      const { windSpeed, windFrom, windGust } = v8.weather;
      model.setWind(windClock.held ?? (performance.now() - opened) / 1000, windSpeed, windFrom, windGust);
    }
    const values = model.observe(new Float64Array(args));
    return current ? model.variantUniforms(...current) : values;
  }
  /** The switches of the picture shown, or null for the page's own (bench only). */
  let current = /** @type {[boolean, boolean, boolean]|null} */ (null);
  validate(opening);
  const initial = observe(opening, 1, 1);
  const start = performance.now();
  function program(useBands, fused) {
    const geometry = radial(useBands);
    const shader = (fused ? geometry : '') + model.code(fused);
    const blades = model.bladeCode();
    const spec = {
      blades: blades ? geometry + blades : null,
      hits: fused ? null : geometry + model.hitsCode(),
      direct: fused,
      values: model.hits(),
      format: 'rgba32float',
      gridBytes: gridBytes(useBands),
    };
    return { shader, spec };
  }
  const { shader, spec } = program(inverse, direct);
  const target = await createDraw(canvas, shader, initial, fail, spec);
  async function variant(useBands, fused) {
    const alt = program(useBands, fused);
    const output = await target.offscreen(alt.shader, initial, alt.spec);
    return {
      target: output,
      load(heights) {
        output.setGrid(packGrid(heights, useBands));
      },
      prepare: (v, w, h) => prepare(v, w, h, output),
      draw(v) {
        return output.draw(prepare(v, canvas.width, canvas.height, output), canvas.width, canvas.height);
      },
      idle: output.idle,
      opening,
      destroy: output.destroy,
    };
  }
  const shape = await createShape(target.device);
  const stats = target.stats;
  stats.horizonBytes = horizonBytes(inverse);
  stats.direct = direct;
  stats.inverse = inverse;
  stats.setupMs = performance.now() - start;
  let footprint;
  let terrain;
  let log = true;
  async function rebuild(lift) {
    if (stats.lift === lift) return;
    const heights = await shape.bake(lift);
    const next = new Terrain(heights);
    const startPack = performance.now();
    target.setGrid(packGrid(heights, inverse));
    stats.packAndQueueMs = performance.now() - startPack;
    terrain?.free();
    terrain = next;
    stats.eye = heights[0] + v8.eyeClearance;
    model.setEyeHeight(stats.eye);
    stats.lift = lift;
    stats.revision = (stats.revision ?? 0) + 1;
    stats.shape = structuredClone(shape.stats);
  }
  await rebuild(0);
  stats.initialBakeMs = stats.shape.bakeMs;
  /** @param {{setHits:(values:Float32Array)=>void,setBlades?:((values:Float32Array,lengths:Uint32Array)=>void)|undefined}} output */
  function prepare(v, w, h, output = target) {
    const values = observe(v, w, h);
    const camera = model.hits();
    footprint = Math.hypot(...camera.slice(4, 7));
    log = v.logarithmic;
    output.setHits(camera);
    output.setBlades?.(model.bladeValues(), model.bladeLengths());
    return values;
  }
  function probe(x, y) {
    const sample = model.ray(x + 0.5, y + 0.5);
    const ray = sample.subarray(0, 3);
    const hit = terrain.hit(ray, log);
    const distance = Math.abs(hit[0]);
    const east = ray[0] * distance,
      north = ray[2] * distance;
    const h = (u, z) => terrain.height(u, z, log);
    const root = h(east, north);
    if (hit[0] < 0) {
      const w = Math.max(
        distance * (sample[3] ?? footprint) * 1.5,
        0.9 * (Math.hypot(east, north) + v8.grid.radialScale) * v8.grid.step,
      );
      hit[2] = (h(east + w, north) - h(east - w, north)) / (2 * w);
      hit[3] = (h(east, north + w) - h(east, north - w)) / (2 * w);
    }
    return {
      owner: hit[0] < 0 ? 'Land' : hit[0] > 0 ? 'Sea' : 'Sky',
      distance,
      root,
      height: hit[1] - v8.sea,
      elevation: hit[1],
      ray: Array.from(ray),
      rgb: model.shade(x + 0.5, y + 0.5, hit),
    };
  }
  return {
    model,
    opening,
    variant,
    samples: () => terrain.samples(),
    stats,
    moving: () => wind && windClock.held === null,
    windClock,
    /**
     * Bench only: build the picture again without the switches that are false (wind, waves, filtered), before any
     * timing. Nothing is shared but the terrain and the device. `showPicture` swaps to it (all true is the page's own).
     */
    async buildPicture(moving, waves, filtered) {
      const name = pictureName(moving, waves, filtered);
      if (name === '') return;
      model.addVariant(moving, waves, filtered);
      await target.addPicture(
        name,
        model.variantCode(direct, moving, waves, filtered),
        model.variantUniforms(moving, waves, filtered).length,
      );
    },
    showPicture(moving, waves, filtered) {
      target.usePicture(pictureName(moving, waves, filtered));
      current = pictureName(moving, waves, filtered) === '' ? null : [moving, waves, filtered];
    },
    diagnostics: () => ({ plan: [...model.stats()] }),
    target,
    prepare,
    probe,
    rebuild,
    idle: target.idle,
    draw(v) {
      return target.draw(prepare(v, canvas.width, canvas.height));
    },
    destroy() {
      terrain.free();
      model.free();
      shape.destroy();
      target.destroy();
    },
  };
}
