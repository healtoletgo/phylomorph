// @ts-check
// Turning apart from drawing, for a chip that can't draw a picture in the time of one. The Eye never moves, so a finished picture
// can be turned exactly to where one looks: that is done at the screen's own rate, while the next is made behind it in pieces
// (draw.js, drawing). Where a turn outruns the finished picture, a coarse one of every direction shows
// (meta/history/2026-12-28-android-baseline.md).
import { allocator, compileWGSL } from './gpu.js';
import { boundedTilt, focal, lenses, maxField, zoom } from './lens.js';

// (the checker's own list of what a browser has lacks these two)
const { GPUBufferUsage, GPUTextureUsage } = /** @type {any} */ (globalThis);

/** ms of a screen's time that the pieces may take */
const ROOM = 7;
/** what a piece is taken to need at the least, ms, so that never too many are asked for at once */
const LIGHTEST = 0.5;
/** the most bands one full picture is cut into */
const MOST_BANDS = 32;
/** and into how many while nobody knows what it takes */
const FIRST_BANDS = 16;
/** screens' worth of pieces the chip is given ahead: with more, turning would wait for them */
const AHEAD = 2;
/** while one turns, only one, or the turn would come late */
const AHEAD_TURNING = 1;
/** while one turns, a picture this many times as wide and high as the screen is made, ahead of where one is going */
const WIDE = 1.4;
/** ms without a turn until the view is at rest */
const RESTS = 150;
/** every so many screens one only turns, to time that */
const ALONE = 90;
/** pixels across a half of every direction: 180° of it */
const HALF = 2048;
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
/** @typedef {{label: string, each: number | null, bands: number}} Cost ms that one piece takes, once known, and how many bands it is cut into */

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

/**
 * What each kind of piece takes, and so how many bands it is cut into. A screen's pieces are timed together: a phone may say of
 * many at once that they are done, so that one seems to take all the time and the rest none (the A14, 2026-12-28).
 * @param {GPUDevice} device
 */
function createCosts(device) {
  /** @type {Map<string, Cost>} */
  const costs = new Map();
  /** what turning the finished picture takes, with the time the word needs to come @type {number | null} */
  let turning = null;
  let doneAt = 0;
  /** screens whose pieces the chip still has */
  let ahead = 0;
  /** @type {{from: number, labels: string[]}[]} */
  let ended = [];
  /** @param {string} label @returns {Cost} */
  function costOf(label) {
    const cost = costs.get(label) ?? { label, each: null, bands: 1 };
    costs.set(label, cost);
    return cost;
  }
  const expected = (/** @type {string} */ label) => costOf(label).each ?? ROOM;
  /** @param {string} label @param {number} [most] */
  function cut(label, most = MOST_BANDS) {
    const cost = costOf(label);
    if (cost.each === null) cost.bands = Math.min(FIRST_BANDS, most);
    else {
      const all = cost.each * cost.bands;
      const wanted = Math.min(most, Math.max(1, Math.ceil(all / ROOM)));
      // (fewer only when it is clearly so, or they would change with every picture)
      if (wanted > cost.bands || wanted < 0.7 * cost.bands) Object.assign(cost, { bands: wanted, each: all / wanted });
    }
    return cost.bands;
  }
  /** Learns from all that is said to be done at once. */
  function learn() {
    if (!ended.length) return;
    const groups = ended;
    ended = [];
    const now = performance.now();
    // (while the chip was still busy with what came before, the word's own delay is not in this)
    const idle = groups[0].from >= doneAt;
    const took = now - Math.max(groups[0].from, doneAt);
    doneAt = now;
    const labels = groups.flatMap((group) => group.labels);
    if (!labels.length) {
      if (!idle) return;
      const one = took / groups.length;
      turning = turning === null ? one : turning + 0.3 * (one - turning);
      return;
    }
    const rest = Math.max(LIGHTEST * labels.length, took - (idle ? (turning ?? 0) : 0));
    const off = rest / labels.reduce((sum, label) => sum + expected(label), 0);
    for (const label of new Set(labels)) {
      const cost = costOf(label);
      const seen = expected(label) * off;
      cost.each = Math.max(LIGHTEST, cost.each === null ? seen : cost.each + 0.4 * (seen - cost.each));
    }
  }
  /** One screen's work has been given to the chip. @param {string[]} labels its pieces */
  function given(labels) {
    const from = performance.now();
    const pieces = labels.length > 0;
    if (pieces) ahead++;
    device.queue.onSubmittedWorkDone().then(
      () => {
        if (pieces) ahead--;
        ended.push({ from, labels });
        setTimeout(learn);
      },
      (error) => {
        if (pieces) ahead--;
        reportError(new Error(`Timing pieces of the picture (${labels.join(', ')}) failed.`, { cause: error }));
      },
    );
  }
  return {
    ...{ expected, cut, given },
    ahead: () => ahead,
    turning: () => turning,
    /** for the report: those that take the longest in all */
    dearest: () =>
      [...costs.values()]
        .flatMap(({ label, each, bands }) => (each === null ? [] : [{ label, each, bands }]))
        .toSorted((a, b) => b.each * b.bands - a.each * a.bands)
        .slice(0, 20)
        .map(({ label, each, bands }) => `${label} ${each.toFixed(1)} ms${bands > 1 ? ` × ${bands}` : ''}`)
        .join(' · '),
  };
}

/** How the screen keeps up while one turns or zooms: for the report. */
function createPace() {
  /** ms between two screens, and what the page itself did in them, of the last few hundred @type {{gap: number, busy: number}[]} */
  const turns = [];
  let before = { at: 0, where: '' };
  return {
    /** @param {number} at when this screen was begun @param {string} where */
    screen(at, where) {
      // (the first of a turn has waited for the finger)
      const gap = at - before.at;
      const turned = where !== before.where;
      before = { at, where };
      if (!turned || gap > 1500) return;
      turns.push({ gap, busy: performance.now() - at });
      if (turns.length > 400) turns.shift();
    },
    told() {
      if (turns.length < 10) return 'not turned enough to say how smoothly';
      const gaps = turns.map(({ gap }) => gap).toSorted((a, b) => a - b);
      const at = (/** @type {number} */ part) => gaps[Math.floor(part * (gaps.length - 1))].toFixed(0);
      const busiest = Math.max(...turns.map(({ busy }) => busy)).toFixed(0);
      return `while turning, ${gaps.length} screens: median ${at(0.5)} ms apart, one in ten over ${at(0.9)}, the longest ${at(1)}; the page's own work at most ${busiest} ms`;
    },
  };
}

/** Where one is turning to. */
function createWay() {
  let before = /** @type {{at: number, view: any} | null} */ (null);
  let turnedAt = -Infinity;
  /** degrees a ms */
  let speed = [0, 0];
  const turning = (/** @type {number} */ now) => now - turnedAt < RESTS;
  return {
    turning,
    /** @param {number} at @param {any} view what this screen shows @returns {boolean} whether a turn begins with it */
    screen(at, view) {
      const rested = !turning(at);
      if (before && whereOf(view) !== whereOf(before.view)) {
        const gap = Math.max(1, at - before.at);
        const pan = ((((view.pan - before.view.pan + 180) % 360) + 360) % 360) - 180;
        const now = [pan / gap, (view.tilt - before.view.tilt) / gap];
        speed = turning(at) ? speed.map((had, i) => had + 0.4 * (now[i] - had)) : now;
        turnedAt = at;
      }
      before = { at, view };
      return rested && turning(at);
    },
    /** The picture to make next: the screen's own at rest; while one turns a wider one, as sharp, and as far ahead as leaves
     * what shows now in it. @param {any} view @param {number} width @param {number} height @param {number} ms it will take */
    wide(view, width, height, ms) {
      const fov = zoom(view, 1 / WIDE);
      if (!turning(performance.now()) || fov > maxField(view.lens, width, height)) return { view, width, height };
      const most = [width, height].map((size) => ((WIDE - 1) * size) / 2 / focal(view, width, height) / rad);
      const [pan, tilt] = speed.map((one, i) => Math.max(-most[i], Math.min(most[i], one * ms)));
      const wide = [width, height].map((size) => Math.round(size * WIDE));
      const ahead = { ...view, fov, pan: view.pan + pan, tilt: view.tilt + tilt };
      ahead.tilt = boundedTilt(ahead, wide[0], wide[1]);
      return { view: ahead, width: wide[0], height: wide[1] };
    },
  };
}

/**
 * @param {GPUDevice} device @param {GPUCanvasContext} context @param {GPUTextureFormat} format @param {any} stats
 * @param {{begin: (view: any, to: GPUTextureView, width: number, height: number, cut: (label: string, most?: number) => number,
 *   open: () => GPUCommandEncoder) => Generator<string> | null, stale: () => boolean, forget: () => void}} drawing what makes a picture: nothing, if it
 *   would be as the last one was
 */
export async function createApart(device, context, format, stats, { begin, stale, forget }) {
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
  const { expected, cut, given, ahead, turning, dearest } = createCosts(device);
  const pace = createPace();
  const way = createWay();
  let screens = 0;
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
      const steps = begin(
        of,
        into.createView(),
        w,
        h,
        (label, most) => cut(half < 0 ? label : `${label}${ROUND}`, most),
        open,
      );
      if (steps)
        making = { texture: into, view: of, key: stateIn(of), steps, half, began: performance.now(), pieces: 0 };
      else spare.push(into);
    };
    // (every direction once there is a picture, and again when the light has changed and rests)
    const state = stateIn(view);
    const old = halves.findIndex((one) => one?.key !== state);
    if (had && old >= 0 && (halves[old] === null || steady === state) && !making)
      start({ ...view, lens: 'canvas', fov: 180, tilt: 0, pan: HALVES[old] }, HALF, HALF, old);
    else {
      const wide = way.wide(view, width, height, last.ms);
      start(wide.view, wide.width, wide.height, -1);
    }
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
  /** As many pieces as there is room for. @returns {string[]} */
  function work() {
    const pieces = [];
    let left = ROOM;
    while (making) {
      const step = making.steps.next();
      if (step.done) {
        submit();
        finish();
        break;
      }
      if (!submit()) continue;
      making.pieces++;
      const name = making.half < 0 ? step.value : `${step.value}${ROUND}`;
      pieces.push(name);
      left -= expected(name);
      if (left <= 0) break;
    }
    return pieces;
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
      const at = performance.now();
      const shown = turn(view, width, height);
      const alone = shown && (turning() === null || ++screens % ALONE === 0);
      let pieces = /** @type {string[]} */ ([]);
      // (what was being made for the place one has just left is let go, for what one is turning to)
      if (way.screen(at, view) && had && making && making.half < 0) {
        drop();
        forget();
      }
      if (!alone && ahead() < (way.turning(at) ? AHEAD_TURNING : AHEAD)) {
        if (!making) next(view, width, height);
        pieces = work();
      }
      if (shown || pieces.length) given(pieces);
      pace.screen(at, whereOf(view));
      // (all that waits is asked for again: the chip is busy, not done)
      return shown || pieces.length > 0 || making !== null;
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
      return `${stats.picturesApart ?? 0} pictures, the last in ${(last.ms / 1000).toFixed(2)} s and ${last.pieces} pieces · ${pace.told()} · turning ${turning()?.toFixed(1) ?? '?'} ms · ${dearest()}`;
    },
    destroy() {
      drop();
      for (const one of [...spare, had?.texture, ...halves.map((half) => half?.texture)]) if (one) gpu.free(one);
      gpu.free(uniform);
    },
  };
}
