// @ts-check
// Turning apart from drawing, for a chip that can't draw a picture in the time of one. The Eye never moves, so a finished picture
// can be turned exactly to where one looks: that is done at the screen's own rate, while the next is made behind it in pieces
// (draw.js, drawing). Where a turn outruns the finished picture, a coarse one of every direction shows
// (meta/history/2026-12-28-android-baseline.md).
import { FORMAT } from './depth.js';
import { allocator, compileWGSL } from './gpu.js';
import { boundedTilt, focal, lenses, maxField, zoom } from './lens.js';
import { message } from './messages.js';
import { NOISE } from './noise.js';
import { EVERY } from './swayed.js';
import { MOST_BANDS, movingLayout, noWater } from './water-kept.js';
import { EVERY as ANSWERED, SLOPE_AT, SLOPES } from './water-wgsl.js';

// (the checker's own list of what a browser has lacks these two)
const { GPUBufferUsage, GPUTextureUsage, GPUShaderStage } = /** @type {any} */ (globalThis);

/** ms of a screen's time that the pieces may take */
const ROOM = 7;
/** what a piece is taken to need at the least, ms, so that never too many are asked for at once */
const LIGHTEST = 0.5;
/** what the work of one label is taken to need at the least, ms, without its pass */
const SLIGHT = 0.1;
/** how fast what a pass takes by itself is let rise again, after the least that was seen */
const RISES = 0.02;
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
const ALONE = 45;
/** pixels across a half of every direction, 180° of it: coarse, so that there is soon something to show, and then sharp */
const [COARSE, SHARP] = [1024, 2048];
const HALVES = [0, 180];
/** what a piece of those is called after */
const ROUND = { [COARSE]: ', all round, coarse', [SHARP]: ', all round' };
/** What work is taken to need until it has been timed: so many times what the same work needs in a picture made before it. Half of
 * every direction has more standing in it than a view; the sharp one has four times the pixels of the coarse, and as many corners.
 * @param {string} label @returns {[string, number]} */
function likeOf(label) {
  if (label.endsWith(ROUND[COARSE])) return [label.slice(0, -ROUND[COARSE].length), 2];
  if (label.endsWith(ROUND[SHARP])) return [label.slice(0, -ROUND[SHARP].length) + ROUND[COARSE], 3];
  return ['', 1];
}
/** how far apart two directions are, degrees */
const between = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

// (a function: the grid is known only once the kernel has loaded)
const TURN = () => /* wgsl */ `
${NOISE}
${SLOPES()}
${SLOPE_AT()}
struct Look { right: vec4f, up: vec4f, forward: vec4f, frame: vec4f, turned: vec4f } // frame: its size, the focal length, the lens
struct Both { now: Look, had: Look, how: vec4f } // how.x: 1, both are one view; .y: the halves of every direction there are, 1 the north, 2 the south; .z: 1, it is kept in three;
// .w: 1, its water is to be moved: time has passed since it was drawn
@group(0) @binding(0) var<uniform> both: Both;
@group(0) @binding(1) var had: texture_2d<f32>;
@group(0) @binding(2) var ahead: texture_2d<f32>;
@group(0) @binding(3) var behind: texture_2d<f32>;
@group(0) @binding(4) var softly: sampler;
@group(0) @binding(5) var grass: texture_2d<f32>;
@group(0) @binding(6) var leaves: texture_2d<f32>;
@group(0) @binding(7) var push: texture_2d<f32>;
@group(0) @binding(8) var far: texture_depth_2d;
// what moves the water (water-kept.js): at each pixel the slope it was drawn with (xy), how far it is (z; 0: no water) and
// the wind's share (w); and how its colour answers to a tilt each way
@group(0) @binding(9) var wet: texture_2d<f32>;
@group(0) @binding(10) var answers: texture_2d_array<f32>;
/** with how far what shows is (light.wgsl, clipOf), for what is drawn over it: 1, the farthest, where nobody knows */
struct Turned { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }
const PI = 3.14159265;
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
/** the way a pixel looks (lens.js, direction); through the usual lens not of length 1, for nothing here needs it */
fn wayOf(look: Look, at: vec2f) -> vec3f {
  let off = vec2f(at.x - 0.5 * look.frame.x, 0.5 * look.frame.y - at.y) / look.frame.z;
  if look.frame.w == 3.0 {
    let turned = look.turned.xy + off;
    return vec3f(sin(turned.x) * cos(turned.y), sin(turned.y), cos(turned.x) * cos(turned.y));
  }
  if look.frame.w == 0.0 { return look.right.xyz * off.x + look.up.xyz * off.y + look.forward.xyz; }
  let r = length(off);
  var angle = r;
  if look.frame.w == 1.0 { angle = 2.0 * atan(0.5 * r); }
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
/** the colour there as the water under it now lies: the same wave pictures at the clock of now */
fn movedWater(at: vec2f, colour: vec3f) -> vec3f {
  let size = both.had.frame.xy;
  // the slope it was drawn with, read as the colour is, smoothly between pixels: from the nearest alone it jumped wherever a
  // turned picture passes from one pixel to the next, and lines ran over the sea
  // (the wind's share is over 0 on all water)
  if textureSampleLevel(wet, softly, at, 0.0).w <= 0.0 { return colour; }
  let p = at * size - 0.5;
  let first = floor(p);
  let f = p - first;
  var drawn = vec4f(0.0);   // the slope; the surface's height under the Eye; the wind's share
  var all = 0.0;
  for (var k = 0; k < 4; k++) {
    let q = clamp(vec2i(first) + vec2i(k & 1, k >> 1u), vec2i(0), vec2i(size) - 1);
    let one = textureLoad(wet, q, 0);
    let share = select(1.0 - f.x, f.x, (k & 1) == 1) * select(1.0 - f.y, f.y, k > 1);
    if one.z <= 0.0 || share <= 0.0 { continue; }
    let level = one.z * normalize(wayOf(both.had, vec2f(q) + 0.5)).y;
    drawn += share * vec4f(one.xy, level, one.w);
    all += share;
  }
  if all <= 0.0 { return colour; }
  drawn /= all;
  let ray = north(normalize(wayOf(both.had, at * size)));
  let far = drawn.z / min(ray.y, -1e-4);
  let tilt = slopeAt(ray, far, drawn.w, 1.0 / both.had.frame.z) - drawn.xy;
  let uv = at * size / (${ANSWERED}.0 * vec2f(textureDimensions(answers)));
  let a = textureSampleLevel(answers, softly, uv, 0, 0.0);
  let b = textureSampleLevel(answers, softly, uv, 1, 0.0);
  // (alpha: how much of what was read is water)
  if a.a <= 0.0 { return colour; }
  return clamp(colour + all * (a.rgb * tilt.x + b.rgb * tilt.y) / a.a, vec3f(0.0), vec3f(1.0));
}
/** what the finished picture shows at a place in it, 0 to 1, each of its three from where the wind has pushed it from */
fn shownAt(at: vec2f) -> vec4f {
  var land = textureSampleLevel(had, softly, at, 0.0);
  if both.how.z == 0.0 { return land; }
  let size = both.had.frame.xy;
  // where what is here now was (swayed.js, FROM)
  let to_map = size / (${EVERY}.0 * vec2f(textureDimensions(push)));
  let pushed = textureSampleLevel(push, softly, at * to_map, 0.0) / size.xyxy;
  let g = at - pushed.xy;
  let t = at - pushed.zw;
  // (alpha: how much of what is behind comes through, depth.js LAID)
  let blades = textureSampleLevel(grass, softly, g, 0.0);
  let over = textureSampleLevel(leaves, softly, t, 0.0);
  if both.how.w == 1.0 && blades.a * over.a > 0.0 { land = vec4f(movedWater(at, land.rgb), land.a); }
  return vec4f((land.rgb * blades.a + blades.rgb) * over.a + over.rgb, 1.0);
}
fn beyond(way: vec3f) -> vec4f {
  let round = atan2(way.x, way.z);
  let north = abs(round) <= 0.5 * PI;
  // (that half is not made yet: the picture there is, at about this height)
  if (u32(both.how.y) & select(2u, 1u, north)) == 0u {
    return textureSampleLevel(had, softly, vec2f(0.5, clamp(0.5 - way.y, 0.0, 1.0)), 0.0);
  }
  let up = 0.5 - asin(clamp(way.y, -1.0, 1.0)) / PI;
  if north { return textureSampleLevel(ahead, softly, vec2f(round / PI + 0.5, up), 0.0); }
  let back = round - PI * sign(round);
  return textureSampleLevel(behind, softly, vec2f(back / PI + 0.5, up), 0.0);
}
@fragment fn turn_fs(@builtin(position) p: vec4f) -> Turned {
  let way = wayOf(both.now, p.xy);
  let at = select(placeOf(both.had, way), vec3f(p.xy, 1.0), both.how.x == 1.0);
  if at.z == 0.0 { return Turned(beyond(normalize(way)), 1.0); }
  let depth = textureLoad(far, min(vec2i(at.xy), vec2i(both.had.frame.xy) - 1), 0);
  return Turned(shownAt(at.xy / both.had.frame.xy), select(1.0, depth, both.how.z == 1.0));
}`;

/** @typedef {{pan: number, tilt: number, fov: number, lens: string}} View */
/** One picture, or one kept in three (swayed.js, Kept).
 * `live`: what is live was left out of it, to be drawn over it.
 * @typedef {({land: GPUTextureView, all: GPUTexture[]} | import('./swayed.js').Kept) & {live?: boolean}} Room */
/** @typedef {{of: Room, view: any, key: string}} Picture */
/** @typedef {(view: any, width: number, height: number) => {prepare: (encoder: GPUCommandEncoder) => void,
 * paint: (pass: GPURenderPassEncoder) => void, asked: () => boolean, answer: (encoder: GPUCommandEncoder, depth: GPUTextureView) => void}} Over what is live, over a screen that shows `view` */
/** @typedef {{label: string, each: number | null, bands: number}} Cost ms that the work of one band takes, without its pass,
 * once known, and how many bands it is cut into */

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
 * What the work of each label takes, and so how many bands it is cut into and how many of them a piece holds. A screen's pieces
 * are timed together: a phone may say of many at once that they are done, so that one seems to take all the time and the rest
 * none (the A14, 2026-12-28).
 * @param {GPUDevice} device
 */
export function createCosts(device) {
  /** @type {Map<string, Cost>} */
  const costs = new Map();
  /** what turning the finished picture takes, with the time the word needs to come @type {number | null} */
  let turning = null;
  /** and without that time: while the chip goes from one screen to the next @type {number | null} */
  let screen = null;
  let doneAt = 0;
  /** screens whose pieces the chip still has */
  let ahead = 0;
  /** @type {{from: number, labels: string[], passes: number}[]} */
  let ended = [];
  /** what a pass takes however little is drawn in it, for its whole target is fetched and put back @type {number | null} */
  let fixed = null;
  /** @param {string} label @returns {Cost} */
  function costOf(label) {
    const known = costs.get(label);
    if (known) return known;
    const [like, times] = likeOf(label);
    const other = costs.get(like);
    const cost = { label, each: other?.each ? times * other.each * other.bands : null, bands: 1 };
    costs.set(label, cost);
    return cost;
  }
  const expected = (/** @type {string} */ label) => costOf(label).each ?? ROOM;
  /** (no more than half the room, or where none is cut fine none ever would be) */
  const base = () => Math.min(ROOM / 2, fixed ?? 0);
  /** ms a piece is taken to need: its passes, and the work of all it holds. @param {string[]} labels @param {number} passes */
  const taken = (labels, passes) => labels.reduce((sum, label) => sum + expected(label), passes * base());
  /** whether a piece has room for more: one whose cost is not known takes a piece to itself.
   * @param {string[]} labels what it holds @param {number} passes @param {string} next */
  const fits = (labels, passes, next) => taken(labels, passes) + expected(next) <= ROOM;
  /** @param {string} label @param {number} [most] */
  function cut(label, most = MOST_BANDS) {
    const cost = costOf(label);
    if (cost.each === null) cost.bands = Math.min(FIRST_BANDS, most);
    else {
      const all = cost.each * cost.bands;
      const wanted = Math.min(most, Math.max(1, Math.ceil(all / (ROOM - base()))));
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
    const passes = groups.reduce((sum, group) => sum + group.passes, 0);
    if (!labels.length) {
      const one = took / groups.length;
      if (!idle) {
        screen = screen === null ? one : screen + 0.3 * (one - screen);
        return;
      }
      turning = turning === null ? one : turning + 0.3 * (one - turning);
      return;
    }
    // (each of these screens was turned as well, and that is no piece's doing)
    const turned = (idle ? turning : (screen ?? turning)) ?? 0;
    const rest = Math.max(LIGHTEST * labels.length, took - turned - (groups.length - 1) * (screen ?? turned));
    const work = Math.max(SLIGHT * labels.length, rest - passes * base());
    const off = work / labels.reduce((sum, label) => sum + expected(label), 0);
    for (const label of new Set(labels)) {
      const cost = costOf(label);
      const seen = expected(label) * off;
      cost.each = Math.max(SLIGHT, cost.each === null ? seen : cost.each + 0.4 * (seen - cost.each));
    }
    // (a pass can't have taken longer than an even share of all: the least such share is near what a pass takes by itself)
    if (passes) {
      const share = rest / passes;
      fixed = fixed === null || share < fixed ? share : fixed + RISES * (share - fixed);
    }
  }
  /** One screen's work has been given to the chip. @param {string[]} labels all its pieces hold
   * @param {number} [passes] the passes they begin */
  function given(labels, passes = 0) {
    const from = performance.now();
    const pieces = labels.length > 0;
    if (pieces) ahead++;
    device.queue.onSubmittedWorkDone().then(
      () => {
        if (pieces) ahead--;
        ended.push({ from, labels, passes });
        setTimeout(learn);
      },
      (error) => {
        if (pieces) ahead--;
        reportError(new Error(`Timing pieces of the picture (${labels.join(', ')}) failed.`, { cause: error }));
      },
    );
  }
  return {
    ...{ cut, fits, taken, given },
    ahead: () => ahead,
    turning: () => turning,
    screen: () => screen,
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
  let before = { at: 0, where: '', turned: false };
  return {
    /** @param {number} at when this screen was begun @param {string} where */
    screen(at, where) {
      // (the first of a turn has waited for the finger)
      const gap = at - before.at;
      const turned = where !== before.where;
      const goesOn = turned && before.turned;
      before = { at, where, turned };
      if (!goesOn) return;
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

const sizeOf = (/** @type {Room} */ { all: [land] }) => /** @type {GPUTexture} */ (land);
const inThree = (/** @type {Room} */ one) => ('stands' in one ? one : null);
/** What the turning pass reads, in the order of its bindings. @param {GPUDevice} device @param {GPUBindGroupLayout} layout
 * @param {GPUBuffer} uniform @param {GPUTextureView} none the depth of a picture that has none
 * @param {{wet: GPUTextureView, answers: GPUTextureView}} still the water of one that has none */
function binder(device, layout, uniform, none, still) {
  const smoothly = device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
  return (/** @type {Room} */ of, /** @type {(Picture | null)[]} */ halves) => {
    const [{ land }, kept] = [of, inThree(of)];
    const others = halves.map((one) => one?.of.land ?? land);
    const three = kept ? [kept.grass, kept.leaves, kept.push] : [land, land, land];
    const water = kept
      ? [kept.wet.createView(), kept.answers.createView({ dimension: '2d-array' })]
      : [still.wet, still.answers];
    const depth = kept?.depth.createView() ?? none;
    const resources = [{ buffer: uniform }, land, ...others, smoothly, ...three, depth, ...water];
    return device.createBindGroup({ layout, entries: resources.map((resource, binding) => ({ binding, resource })) });
  };
}
/** Room for pictures, used again. @param {ReturnType<typeof allocator>} gpu @param {GPUTextureFormat} format
 * @param {Awaited<ReturnType<typeof import('./swayed.js').createSwayed>>} swayed */
function createRooms(gpu, format, swayed) {
  /** those nothing shows now @type {Room[]} */
  const spare = [];
  function flat(/** @type {number} */ width, /** @type {number} */ height) {
    const { RENDER_ATTACHMENT, TEXTURE_BINDING } = GPUTextureUsage;
    const usage = RENDER_ATTACHMENT | TEXTURE_BINDING;
    const one = gpu.texture({ label: 'Arising finished picture', size: [width, height], format, usage });
    return { land: one.createView(), all: [one] };
  }
  const free = (/** @type {Room} */ one) => {
    for (const each of one.all) gpu.free(each);
  };
  return {
    ...{ spare, free },
    /** @param {number} width @param {number} height @param {boolean} three whether for a picture kept in three @returns {Room} */
    room(width, height, three) {
      const i = spare.findIndex(
        (one) => sizeOf(one).width === width && sizeOf(one).height === height && !!inThree(one) === three,
      );
      if (i >= 0) return /** @type {Room} */ (spare.splice(i, 1)[0]);
      // (of another size than any that is wanted now)
      for (const old of spare.splice(0)) free(old);
      return three ? swayed.room(width, height) : flat(width, height);
    },
  };
}

/** Puts on the screen what is kept, turned to where one looks, and over it what is live. @param {GPUDevice} device
 * @param {ReturnType<typeof allocator>} gpu @param {GPUTextureFormat} format @param {any} stats @param {Over} over
 * @param {() => import('./light.js').Layer['kept']} waterNow what moves the water of a kept picture, where there is any */
async function createTurned(device, gpu, format, stats, over, waterNow) {
  const module = await compileWGSL(device, 'Arising turning', TURN());
  const { FRAGMENT } = GPUShaderStage;
  const seen = { visibility: FRAGMENT, texture: {} };
  const own = device.createBindGroupLayout({
    label: 'Arising turning',
    entries: [
      { visibility: FRAGMENT, buffer: {} },
      ...[seen, seen, seen],
      { visibility: FRAGMENT, sampler: {} },
      ...[seen, seen, seen],
      { visibility: FRAGMENT, texture: { sampleType: /** @type {const} */ ('depth') } },
      seen,
      { visibility: FRAGMENT, texture: { viewDimension: /** @type {const} */ ('2d-array') } },
    ].map((entry, binding) => ({ binding, ...entry })),
  });
  const pipeline = await device.createRenderPipelineAsync({
    label: 'Arising turning',
    layout: device.createPipelineLayout({ bindGroupLayouts: [own, movingLayout(device)] }),
    vertex: { module, entryPoint: 'whole' },
    fragment: { module, entryPoint: 'turn_fs', targets: [{ format }] },
    depthStencil: { format: FORMAT, depthWriteEnabled: true, depthCompare: 'always' },
  });
  stats.pipelineBuilds++;
  const values = new Float32Array(44);
  const { UNIFORM, COPY_DST } = GPUBufferUsage;
  const uniform = gpu.buffer({ label: 'Arising turning', size: values.byteLength, usage: UNIFORM | COPY_DST });
  const { RENDER_ATTACHMENT, TEXTURE_BINDING } = GPUTextureUsage;
  const deep = (/** @type {string} */ what, /** @type {number} */ width, /** @type {number} */ height) =>
    gpu.texture({
      ...{ label: `Arising depth, ${what}`, size: [width, height], format: FORMAT },
      usage: RENDER_ATTACHMENT | TEXTURE_BINDING,
    });
  /** how far what the screen shows is */
  let depth = deep('screen', 1, 1);
  const usage = TEXTURE_BINDING;
  const blank = gpu.texture({ label: 'Arising no kept water', size: [1, 1, 2], format: 'rgba16float', usage });
  const still = {
    wet: gpu.texture({ label: 'Arising no kept water', size: [1, 1], format: 'rgba16float', usage }).createView(),
    answers: blank.createView({ dimension: '2d-array' }),
  };
  const boundTo = binder(device, own, uniform, deep('none', 1, 1).createView(), still);
  const dry = noWater(device, gpu);
  let bound = /** @type {GPUBindGroup | null} */ (null);
  return {
    /** other pictures are kept now */
    renew() {
      bound = null;
    },
    /** @param {GPUCommandEncoder} encoder @param {{had: Picture, halves: (Picture | null)[], view: any, width: number, height: number, to: GPUTextureView}} what */
    draw(encoder, { had, halves, view, width, height, to }) {
      const { of } = had;
      const [{ width: wide, height: high }, kept] = [sizeOf(of), inThree(of)];
      const there = halves.reduce((sum, half, i) => sum + (half ? 1 << i : 0), 0);
      const same = whereOf(view) === whereOf(had.view) && wide === width && high === height;
      values.set([...lookOf(view, width, height), ...lookOf(had.view, wide, high)]);
      // (with no time passed since it was drawn, the picture is left as it is, to the bit)
      const water = waterNow();
      const at = water?.time() ?? null;
      const moved = !!kept?.watered && at !== null && at !== kept.clock;
      values.set([Number(same), there, Number(!!kept), Number(moved)], 40);
      device.queue.writeBuffer(uniform, 0, values);
      bound ??= boundTo(of, halves);
      if (depth.width !== width || depth.height !== height) {
        gpu.free(depth);
        depth = deep('screen', width, height);
      }
      const live = of.live ? over(view, width, height) : null;
      live?.prepare(encoder);
      const asked = live?.asked();
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: to, loadOp: 'clear', storeOp: 'store' }],
        depthStencilAttachment: {
          ...{ view: depth.createView(), depthClearValue: 1, depthLoadOp: 'clear' },
          depthStoreOp: asked ? 'store' : 'discard',
        },
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bound);
      pass.setBindGroup(1, water?.group() ?? dry);
      pass.draw(3);
      live?.paint(pass);
      pass.end();
      if (asked) live?.answer(encoder, depth.createView());
    },
    destroy() {
      gpu.free(uniform);
      gpu.free(depth);
    },
  };
}

/** Which half of every direction to make next, and how sharp: what is nowhere first, and coarse; then what has another light, once
 * that has settled, and at rest what is only coarse. Of two alike, the one that is looked into.
 * @param {(Picture | null)[]} halves @param {string} state @param {number} pan @param {boolean} settled @param {boolean} rests */
function wanting(halves, state, pan, settled, rests) {
  const lacks = (/** @type {Picture | null} */ one) => {
    if (!one) return COARSE;
    if (one.key !== state) return settled ? SHARP : 0;
    return rests && sizeOf(one.of).width < SHARP ? SHARP : 0;
  };
  const [first] = halves
    .map((one, i) => ({ i, size: lacks(one), off: between(HALVES[i], pan) }))
    .filter(({ size }) => size > 0)
    .sort((a, b) => a.size - b.size || a.off - b.off);
  return first ?? null;
}

/**
 * @param {GPUDevice} device @param {GPUCanvasContext} context @param {GPUTextureFormat} format @param {any} stats
 * @param {Awaited<ReturnType<typeof import('./swayed.js').createSwayed>>} swayed
 * @param {{begin: (view: any, roomFor: (three: boolean) => Room, width: number, height: number, how: import('./piece.js').Cutting,
 *   open: () => GPUCommandEncoder) => {steps: Generator<import('./piece.js').Piece>, of: Room} | null, stale: () => boolean, forget: () => void,
 *   moves: (view: any, width: number, height: number, encoder: GPUCommandEncoder | null) => GPUBindGroup,
 *   over: Over, water: () => import('./light.js').Layer['kept']}} drawing what makes a picture: nothing, if it
 *   would be as the last one was
 */
export async function createApart(device, context, format, stats, swayed, drawing) {
  const { begin, stale, forget, moves, over, water } = drawing;
  const gpu = allocator(device, stats);
  const screen = await createTurned(device, gpu, format, stats, over, water);
  const { room, spare, free } = createRooms(gpu, format, swayed);
  let had = /** @type {Picture | null} */ (null);
  /** every direction, in two halves: north, and south */
  const halves = /** @type {(Picture | null)[]} */ ([null, null]);
  let making =
    /** @type {(Picture & {steps: Generator<import('./piece.js').Piece>, half: number, began: number, pieces: number}) | null} */ (
      null
    );
  const { cut, fits, taken, given, ahead, turning, screen: turned, dearest } = createCosts(device);
  const pace = createPace();
  const way = createWay();
  let screens = 0;
  let last = { ms: 0, pieces: 0 };
  let steady = '';

  /** what the pieces of what is being made are called after */
  const after = () => (making && making.half >= 0 ? ROUND[sizeOf(making.of).width] : '');
  /** what is being made is let go: something it was made of has changed */
  function drop() {
    if (!making) return;
    making.steps.return(undefined);
    spare.push(making.of);
    making = null;
  }
  const start = (
    /** @type {any} */ of,
    /** @type {number} */ w,
    /** @type {number} */ h,
    /** @type {number} */ half,
  ) => {
    const named = (/** @type {string} */ label) => (half < 0 ? label : `${label}${ROUND[w]}`);
    const begun = begin(
      of,
      (three) => room(w, h, three && half < 0),
      w,
      h,
      {
        cut: (label, most) => cut(named(label), most),
        fits: (held, passes, then) => fits(held.map(named), passes, named(then)),
      },
      open,
    );
    // (nothing: it would be as the last one was)
    if (begun) making = { ...begun, view: of, key: stateIn(of), half, began: performance.now(), pieces: 0 };
  };
  /** @param {any} view @param {number} width @param {number} height */
  function next(view, width, height) {
    const state = stateIn(view);
    const old = wanting(halves, state, view.pan, steady === state, !way.turning(performance.now()));
    if (had && old && !making) {
      const { i, size } = old;
      start({ ...view, lens: 'canvas', fov: 180, tilt: 0, pan: HALVES[i] }, size, size, i);
    } else {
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
    const { of: made, view, key, half, began, pieces } = making;
    making = null;
    const old = half < 0 ? had : halves[half];
    if (old) spare.push(old.of);
    if (half < 0) {
      had = { of: made, view, key };
      last = { ms: performance.now() - began, pieces };
      stats.picturesApart = (stats.picturesApart ?? 0) + 1;
    } else halves[half] = { of: made, view, key };
    const kept = inThree(made);
    const look = kept?.look;
    if (kept && look) {
      kept.look = null;
      look().catch((error) =>
        message(`Asking whether a kept picture has water failed, so it is taken to have some: ${error}`, {
          wrong: true,
          more: error?.stack,
        }),
      );
    }
    screen.renew();
  }
  /** As many pieces as there is room for. @returns {{labels: string[], passes: number}} all that they hold */
  function work() {
    const all = { labels: /** @type {string[]} */ ([]), passes: 0 };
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
      const { labels, passes } = step.value;
      const names = labels.map((label) => `${label}${after()}`);
      all.labels.push(...names);
      all.passes += passes;
      left -= Math.max(LIGHTEST, taken(names, passes));
      if (left <= 0) break;
    }
    return all;
  }
  /** @param {any} view @param {number} width @param {number} height @param {() => GPUTextureView} to @param {boolean} [wind]
   * whether the wind of this moment is asked for: else it stays as it was */
  function turn(view, width, height, to, wind = true) {
    if (!had) return false;
    const kept = inThree(had.of);
    if (kept && wind) {
      const { pan, tilt, fov, lens } = had.view;
      const { width: wide, height: high } = sizeOf(had.of);
      swayed.push(open(), kept, moves({ ...view, pan, tilt, fov, lens }, wide, high, kept.watered ? open() : null));
    }
    screen.draw(open(), { had, halves, view, width, height, to: to() });
    return submit();
  }
  /** lets all go that is kept */
  function empty() {
    drop();
    for (const one of [...spare.splice(0), had?.of, ...halves.map((half) => half?.of)]) if (one) free(one);
    had = null;
    halves.fill(null);
    screen.renew();
  }
  const onScreen = () => context.getCurrentTexture().createView();
  return {
    /** One picture for the screen, and some of the next. @param {any} view @param {number} width @param {number} height */
    draw(view, width, height) {
      const at = performance.now();
      const shown = turn(view, width, height, onScreen);
      const alone = shown && (turning() === null || ++screens % ALONE === 0);
      let pieces = { labels: /** @type {string[]} */ ([]), passes: 0 };
      // (what was being made for the place one has just left is let go, for what one is turning to)
      if (way.screen(at, view) && had && making && making.half < 0) {
        drop();
        forget();
      }
      if (!alone && ahead() < (way.turning(at) ? AHEAD_TURNING : AHEAD)) {
        if (!making) next(view, width, height);
        pieces = work();
      }
      if (shown || pieces.labels.length) given(pieces.labels, pieces.passes);
      pace.screen(at, whereOf(view));
      // (all that waits is asked for again: the chip is busy, not done)
      return shown || pieces.labels.length > 0 || making !== null;
    },
    /** whether there is still something to make for this view @param {any} view */
    due: (view) =>
      making !== null ||
      !had ||
      stale() ||
      whereOf(view) !== whereOf(had.view) ||
      halves.some((one) => one?.key !== stateIn(view) || sizeOf(one.of).width < SHARP),
    drop,
    /** whether there is a picture of every direction, for what a turn uncovers */
    round: () => halves.every(Boolean),
    /** The benchmark's: makes a view's picture at once. @param {any} view @param {number} width @param {number} height */
    make(view, width, height) {
      drop();
      forget();
      start(view, width, height, -1);
      if (!making) throw new Error('The benchmark asked for a picture to keep, and none was begun.');
      while (!making.steps.next().done) submit();
      submit();
      finish();
    },
    /** The benchmark's: shows a view from the picture there is. @param {any} view @param {number} width @param {number} height
     * @param {GPUTextureView} [to] else the screen @param {boolean} [wind] false: it stays as it was */
    show: (view, width, height, to, wind) => turn(view, width, height, to ? () => to : onScreen, wind),
    empty,
    /** the picture being made, where one looks in it, and its size; for what is asked of a pixel */
    seen: () => making && { view: making.view, width: sizeOf(making.of).width, height: sizeOf(making.of).height },
    report() {
      return `${stats.picturesApart ?? 0} pictures, the last in ${(last.ms / 1000).toFixed(2)} s and ${last.pieces} pieces · ${pace.told()} · turning ${turning()?.toFixed(1) ?? '?'} ms, ${turned()?.toFixed(1) ?? '?'} while busy · ${dearest()}`;
    },
    destroy() {
      empty();
      swayed.destroy();
      screen.destroy();
    },
  };
}
