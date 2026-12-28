// @ts-check
// Turning apart from drawing, for a chip that can't draw a picture in the time of one. The Eye never moves, so a finished picture
// can be turned exactly to where one looks: that is done at the screen's own rate, while the next is made behind it in pieces
// (draw.js, drawing). Where a turn outruns the finished picture, a coarse one of every direction shows
// (meta/history/2026-12-28-android-baseline.md).
import { allocator, compileWGSL } from './gpu.js';
import { focal, lenses } from './lens.js';

// (the checker's own list of what a browser has lacks these two)
const { GPUBufferUsage, GPUTextureUsage } = /** @type {any} */ (globalThis);

/** ms of a screen's time that the pieces may take */
const ROOM = 7;
/** what a piece is taken to need at the least, ms, so that never too many are asked for at once */
const LIGHTEST = 0.5;
/** the most bands one full picture is cut into */
const MOST_BANDS = 32;
/** pixels across a half of every direction: 180° of it */
const HALF = 1024;
const HALVES = [0, 180];
/** what a piece of those is called after */
const ROUND = ', all round';

const TURN = /* wgsl */ `
struct Look { right: vec4f, up: vec4f, forward: vec4f, frame: vec4f, turned: vec4f } // frame: its size, the focal length, the lens
struct Both { now: Look, had: Look, how: vec4f } // how.x: 1, both are one view; how.y: 1, there is a picture of every direction
@group(0) @binding(0) var<uniform> both: Both;
@group(0) @binding(1) var had: texture_2d<f32>;
@group(0) @binding(2) var ahead: texture_2d<f32>;
@group(0) @binding(3) var behind: texture_2d<f32>;
@group(0) @binding(4) var smoothly: sampler;
const PI = 3.14159265;
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
/** the way a pixel looks (lens.js, direction) */
fn wayOf(look: Look, at: vec2f) -> vec3f {
  let off = vec2f(at.x - 0.5 * look.frame.x, 0.5 * look.frame.y - at.y) / look.frame.z;
  if look.frame.w == 3.0 {
    let turned = look.turned.xy + off;
    return vec3f(sin(turned.x) * cos(turned.y), sin(turned.y), cos(turned.x) * cos(turned.y));
  }
  let r = length(off);
  var angle = r;
  if look.frame.w == 0.0 { angle = atan(r); } else if look.frame.w == 1.0 { angle = 2.0 * atan(0.5 * r); }
  let k = select(1.0, sin(angle) / r, r > 1e-6);
  return look.right.xyz * off.x * k + look.up.xyz * off.y * k + look.forward.xyz * cos(angle);
}
/** the pixel that shows a way, and whether any does (lens.js, project) */
fn placeOf(look: Look, way: vec3f) -> vec3f {
  var off: vec2f;
  if look.frame.w == 3.0 {
    let round = atan2(way.x, way.z) - look.turned.x;
    off = vec2f(atan2(sin(round), cos(round)), atan2(way.y, length(way.xz)) - look.turned.y);
  } else {
    let p = vec3f(dot(way, look.right.xyz), dot(way, look.up.xyz), dot(way, look.forward.xyz));
    if look.frame.w == 0.0 {
      if p.z <= 0.05 { return vec3f(0.0); }
      off = p.xy / p.z;
    } else {
      let d = length(p.xy);
      let angle = atan2(d, p.z);
      off = p.xy * select(1.0, select(angle, 2.0 * tan(0.5 * angle), look.frame.w == 1.0) / d, d > 1e-6);
    }
  }
  let at = vec2f(0.5 * look.frame.x + off.x * look.frame.z, 0.5 * look.frame.y - off.y * look.frame.z);
  return vec3f(at, select(0.0, 1.0, all(at >= vec2f(0.0)) && all(at <= look.frame.xy)));
}
@fragment fn turn_fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  if both.how.x == 1.0 { return textureLoad(had, vec2i(p.xy), 0); }
  let way = wayOf(both.now, p.xy);
  let at = placeOf(both.had, way);
  if at.z == 1.0 { return textureSampleLevel(had, smoothly, at.xy / both.had.frame.xy, 0.0); }
  if both.how.y == 0.0 { return textureSampleLevel(had, smoothly, vec2f(0.5, clamp(0.5 - way.y, 0.0, 1.0)), 0.0); }
  let round = atan2(way.x, way.z);
  let up = 0.5 - asin(clamp(way.y, -1.0, 1.0)) / PI;
  if abs(round) <= 0.5 * PI { return textureSampleLevel(ahead, smoothly, vec2f(round / PI + 0.5, up), 0.0); }
  let back = round - PI * sign(round);
  return textureSampleLevel(behind, smoothly, vec2f(back / PI + 0.5, up), 0.0);
}`;

/** @typedef {{pan: number, tilt: number, fov: number, lens: string}} View */
/** @typedef {{texture: GPUTexture, view: any, key: string}} Picture */
/** @typedef {{label: string, ms: number[], bands: number}} Cost what a piece takes: the last few times, and how many bands it is cut into */

const rad = Math.PI / 180;
/** @param {View} view @param {number} w @param {number} h */
function lookOf(view, w, h) {
  const [pan, tilt] = [view.pan * rad, view.tilt * rad];
  return [
    ...[Math.cos(pan), 0, -Math.sin(pan), 0],
    ...[-Math.sin(tilt) * Math.sin(pan), Math.cos(tilt), -Math.sin(tilt) * Math.cos(pan), 0],
    ...[Math.cos(tilt) * Math.sin(pan), Math.sin(tilt), Math.cos(tilt) * Math.cos(pan), 0],
    ...[w, h, focal(view, w, h), lenses.indexOf(view.lens)],
    ...[pan, tilt, 0, 0],
  ];
}
/** @param {any} view what of it decides where each thing is in the picture */
const whereOf = ({ pan, tilt, fov, lens }) => [pan, tilt, fov, lens].join();
/** @param {any} view the rest, less what goes on by itself */
const stateIn = ({ pan: _, tilt: __, fov: ___, lens: ____, poses: _____, ...state }) => JSON.stringify(state);

/** What each kind of piece takes, and so how many bands it is cut into. @param {GPUDevice} device */
function createCosts(device) {
  /** @type {Map<string, Cost>} */
  const costs = new Map();
  let doneAt = 0;
  /** @param {string} label @returns {Cost} */
  function costOf(label) {
    const cost = costs.get(label) ?? { label, ms: [], bands: 1 };
    costs.set(label, cost);
    return cost;
  }
  // (the least of the last few: the word that work is done comes late, and never early)
  const told = (/** @type {Cost} */ { ms }) => Math.min(...ms);
  /** how late that word is at the least: what the lightest piece of all seems to take */
  const late = () => Math.min(...[...costs.values()].filter(({ ms }) => ms.length).map(told));
  const least = (/** @type {Cost} */ cost) => (cost.ms.length ? Math.max(LIGHTEST, told(cost) - late()) : ROOM);
  /** @param {string} label */
  function cut(label) {
    const cost = costOf(label);
    const wanted = Math.min(MOST_BANDS, Math.max(1, Math.ceil((least(cost) * cost.bands) / ROOM)));
    if (wanted !== cost.bands) Object.assign(cost, { ms: [], bands: wanted });
    return cost.bands;
  }
  /** @param {string} label */
  function timed(label) {
    const from = performance.now();
    device.queue.onSubmittedWorkDone().then(
      () => {
        const now = performance.now();
        const cost = costOf(label);
        cost.ms.push(now - Math.max(from, doneAt));
        if (cost.ms.length > 4) cost.ms.shift();
        doneAt = now;
      },
      (error) => reportError(new Error(`Timing a piece of the picture (${label}) failed.`, { cause: error })),
    );
  }
  return {
    least: (/** @type {string} */ label) => least(costOf(label)),
    ...{ late, cut, timed },
    /** for the report: those that take the longest in all */
    dearest: () =>
      [...costs.values()]
        .filter(({ ms }) => ms.length)
        .toSorted((a, b) => least(b) * b.bands - least(a) * a.bands)
        .slice(0, 14)
        .map((one) => `${one.label} ${least(one).toFixed(1)} ms${one.bands > 1 ? ` × ${one.bands}` : ''}`)
        .join(' · '),
  };
}

/**
 * @param {GPUDevice} device @param {GPUCanvasContext} context @param {GPUTextureFormat} format @param {any} stats
 * @param {{begin: (view: any, to: GPUTextureView, width: number, height: number, cut: (label: string) => number,
 *   open: () => GPUCommandEncoder) => Generator<string> | null, stale: () => boolean}} drawing what makes a picture: nothing, if it
 *   would be as the last one was
 */
export async function createApart(device, context, format, stats, { begin, stale }) {
  const gpu = allocator(device, stats);
  const module = await compileWGSL(device, 'Arising turning', TURN);
  const pipeline = await device.createRenderPipelineAsync({
    label: 'Arising turning',
    layout: 'auto',
    vertex: { module, entryPoint: 'whole' },
    fragment: { module, entryPoint: 'turn_fs', targets: [{ format }] },
  });
  stats.pipelineBuilds++;
  const values = new Float32Array(44);
  const { UNIFORM, COPY_DST } = GPUBufferUsage;
  const uniform = gpu.buffer({ label: 'Arising turning', size: values.byteLength, usage: UNIFORM | COPY_DST });
  const smoothly = device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
  const texture = (/** @type {number} */ width, /** @type {number} */ height) =>
    gpu.texture({
      ...{ label: 'Arising finished picture', size: [width, height], format },
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
  let had = /** @type {Picture | null} */ (null);
  /** textures nothing shows now @type {GPUTexture[]} */
  const spare = [];
  /** every direction, in two halves: north, and south */
  const halves = /** @type {(Picture | null)[]} */ ([null, null]);
  let making =
    /** @type {(Picture & {steps: Generator<string>, half: number, began: number, pieces: number}) | null} */ (null);
  let bound = /** @type {GPUBindGroup | null} */ (null);
  const { least, late, cut, timed, dearest } = createCosts(device);
  let last = { ms: 0, pieces: 0 };
  let steady = '';

  /** @param {number} width @param {number} height */
  function room(width, height) {
    const i = spare.findIndex((one) => one.width === width && one.height === height);
    if (i >= 0) return /** @type {GPUTexture} */ (spare.splice(i, 1)[0]);
    // (of another size than any that is wanted now)
    for (const old of spare.splice(0)) gpu.free(old);
    return texture(width, height);
  }
  /** what is being made is let go: something it was made of has changed */
  function drop() {
    if (!making) return;
    making.steps.return(undefined);
    spare.push(making.texture);
    making = null;
  }
  /** @param {any} view @param {number} width @param {number} height */
  function next(view, width, height) {
    const start = (
      /** @type {any} */ of,
      /** @type {number} */ w,
      /** @type {number} */ h,
      /** @type {number} */ half,
    ) => {
      const into = room(w, h);
      const steps = begin(of, into.createView(), w, h, (label) => cut(half < 0 ? label : `${label}${ROUND}`), open);
      if (steps)
        making = { texture: into, view: of, key: stateIn(of), steps, half, began: performance.now(), pieces: 0 };
      else spare.push(into);
    };
    // (every direction once there is a picture, and again when the light has changed and rests)
    const state = stateIn(view);
    const old = halves.findIndex((one) => one?.key !== state);
    if (had && old >= 0 && (halves[old] === null || steady === state) && !making)
      start({ ...view, lens: 'canvas', fov: 180, tilt: 0, pan: HALVES[old] }, HALF, HALF, old);
    else start(view, width, height, -1);
    steady = state;
  }
  let encoder = /** @type {GPUCommandEncoder | null} */ (null);
  const open = () => (encoder ??= device.createCommandEncoder({ label: 'Arising piece' }));
  function submit() {
    if (!encoder) return false;
    device.queue.submit([encoder.finish()]);
    encoder = null;
    stats.submissions++;
    return true;
  }
  function finish() {
    if (!making) return;
    const { texture: made, view, key, half, began, pieces } = making;
    making = null;
    const old = half < 0 ? had : halves[half];
    if (old) spare.push(old.texture);
    if (half < 0) {
      had = { texture: made, view, key };
      last = { ms: performance.now() - began, pieces };
      stats.picturesApart = (stats.picturesApart ?? 0) + 1;
    } else halves[half] = { texture: made, view, key };
    bound = null;
  }
  /** as many pieces as there is room for */
  function work() {
    let left = ROOM;
    while (making) {
      const step = making.steps.next();
      if (step.done) {
        submit();
        return finish();
      }
      if (!submit()) continue;
      making.pieces++;
      const name = making.half < 0 ? step.value : `${step.value}${ROUND}`;
      timed(name);
      left -= least(name);
      if (left <= 0) return;
    }
  }
  /** @param {any} view @param {number} width @param {number} height */
  function turn(view, width, height) {
    if (!had) return false;
    const { texture: of } = had;
    const all = halves.every(Boolean);
    const same = whereOf(view) === whereOf(had.view) && of.width === width && of.height === height;
    values.set([...lookOf(view, width, height), ...lookOf(had.view, of.width, of.height), Number(same), Number(all)]);
    device.queue.writeBuffer(uniform, 0, values);
    bound ??= device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: uniform } },
        ...[of, ...halves.map((one) => one?.texture ?? of)].map((one, i) => ({
          ...{ binding: i + 1, resource: one.createView() },
        })),
        { binding: 4, resource: smoothly },
      ],
    });
    const pass = open().beginRenderPass({
      colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }],
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bound);
    pass.draw(3);
    pass.end();
    return submit();
  }
  return {
    /** One picture for the screen, and some of the next. @param {any} view @param {number} width @param {number} height */
    draw(view, width, height) {
      const shown = turn(view, width, height);
      if (!making) next(view, width, height);
      const works = making !== null;
      work();
      return shown || works;
    },
    /** whether there is still something to make for this view @param {any} view */
    due: (view) =>
      making !== null ||
      !had ||
      stale() ||
      whereOf(view) !== whereOf(had.view) ||
      halves.some((one) => one?.key !== stateIn(view)),
    drop,
    /** the picture being made, where one looks in it, and its size; for what is asked of a pixel */
    seen: () => making && { view: making.view, width: making.texture.width, height: making.texture.height },
    report() {
      return `${stats.picturesApart ?? 0} pictures, the last in ${(last.ms / 1000).toFixed(2)} s and ${last.pieces} pieces · word comes ${late().toFixed(1)} ms late · ${dearest()}`;
    },
    destroy() {
      drop();
      for (const one of [...spare, had?.texture, ...halves.map((half) => half?.texture)]) if (one) gpu.free(one);
      gpu.free(uniform);
    },
  };
}
