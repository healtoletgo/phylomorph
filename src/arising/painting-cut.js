// @ts-check
// Where the scissors go: the land seen from the Eye as sheets, one behind another, each with the line of its upper edge at
// every bearing (meta/design/painting.md). The Eye only turns, so they are cut once, and again when the land or what grows on
// it changes.
import { PLANT } from './plant-looks.ts';
import { sea } from './radial.js';

/** bearings round */
export const ROUND = 4096;
/** the far edge of each sheet, metres; it wanders by a share of that, as no hand cuts a circle */
export const ENDS = [12, 26, 60, 140, 400, 1000, 2600, 5600, 11500, 22000, 58000];
export const SHEETS = ENDS.length;
const WANDERS = 0.22;
/** from one look outward to the next, times as far */
const FURTHER = 1.03;
const NEAREST = 2.5;
/** a slope, metres a metre, that is meadow, and one that is bare rock */
const STEEP = [0.45, 0.85];
/** bearings to each side: what a sheet is of changes over so many, and its edge is rounded over so many */
const [BROAD, SNIP] = [24, 2];
/** bearings to each side that trees standing on a sheet are rounded into one wood over */
const WOOD = 12;
/** ms of cutting before the page has a turn */
const SLICE = 8;
/** the picture of facings: its bearings, its rows, and the angles over the horizon these go from and to */
export const [FACE_ROUND, FACE_HIGH, FACE_LOW, FACE_TOP] = [512, 144, -1.4, 0.75];
/** an angle over the horizon as its rows go: closest together at the horizon, where the land is seen most aslant */
export const NARROWS = 0.35;
const rowOf = (/** @type {number} */ up) => up / (Math.abs(up) + NARROWS);
/** the row of the picture of facings that an angle over the horizon is in */
export const rowAt = (/** @type {number} */ up) =>
  ((rowOf(up) - rowOf(FACE_LOW)) / (rowOf(FACE_TOP) - rowOf(FACE_LOW))) * FACE_HIGH;
/** the angle that a row is at */
function upOf(/** @type {number} */ row) {
  const at = rowOf(FACE_LOW) + (row / FACE_HIGH) * (rowOf(FACE_TOP) - rowOf(FACE_LOW));
  return (at * NARROWS) / (1 - Math.abs(at));
}
/** no water at a bearing: a strip that ends under where it begins */
const DRY = -99;
/** how far past a sheet's end its water goes, a slope: so far that no bank seems near (painting-wgsl.js, riverAt) */
const ON = 0.5;

/** Whether a plant has a trunk, and so a crown over it: all others are too fine for paper. (Their table: plant-pieces.ts)
 * @param {Float32Array} plants @param {number} i */
export const isTree = (plants, i) => plants[i * PLANT + 8] > 0;

const smooth = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** the most it does: little for the first, which is the ground one sits on, and nothing for the last */
const wanders = (/** @type {number} */ k) => (k === 0 ? 0.06 : k < SHEETS - 1 ? WANDERS : 0);
/** how far a sheet's end wanders at a bearing, -1 to 1: whole waves round, so that it meets itself */
const wander = (/** @type {number} */ k, /** @type {number} */ turn) =>
  0.65 * Math.sin(turn * (5 + (k % 4)) + 1.7 * k) + 0.35 * Math.sin(turn * (11 + (k % 5)) + 4.1 * k);

/**
 * Cuts the land's sheets, a few milliseconds at a time.
 * @param {import('./ground.js').Ground} land
 * @param {{plants: Float32Array, behind: Uint8Array}} standing what grows there @param {Set<number>} apart those that are
 *   sheets of their own, by their numbers
 * @param {() => boolean} stale whether what it cuts has changed meanwhile
 * @returns {Promise<{edges: Float32Array<ArrayBuffer>, water: Float32Array<ArrayBuffer>} | null>} for each sheet and bearing: how high its
 *   edge is (metres up a metre out), how far off it ends, how much of it is woods, and how much is rock; and from where to
 *   where water shows on it, and how high that lies, from the Eye's height; null: it went stale
 */
export async function cutLand(land, { plants, behind }, apart, stale) {
  const edges = new Float32Array(4 * ROUND * SHEETS);
  const water = new Float32Array(4 * ROUND * SHEETS).fill(DRY);
  // (level land has no line on it to cut along: it is one sheet, to the horizon)
  if (land.isLevel()) {
    for (let at = 1; at < edges.length; at += 4) edges[at] = ENDS[SHEETS - 1];
    return { edges, water };
  }
  // (water that goes on from one sheet to the next has no bank between them)
  const goesOn = new Float32Array(water.length);
  let began = performance.now();
  const breathe = async () => {
    if (performance.now() - began < SLICE) return;
    await new Promise((go) => setTimeout(go));
    began = performance.now();
  };
  for (let c = 0; c < ROUND; c++) {
    await breathe();
    if (stale()) return null;
    const turn = (c / ROUND) * 2 * Math.PI;
    const [east, north] = [Math.sin(turn), Math.cos(turn)];
    // (lip: how far off the highest is)
    let [r, highest, lip] = [NEAREST, -Infinity, NEAREST];
    let before = land.height(east * r, north * r);
    for (let k = 0; k < SHEETS; k++) {
      const end = ENDS[k] * (1 + wanders(k) * wander(k, turn));
      let [top, steep, looks, low, high, lies] = [-Infinity, 0, 0, Infinity, -Infinity, -Infinity];
      // whether it is water where it begins, and where it ends
      let [begins, ends] = [false, false];
      while (r < end) {
        const next = Math.min(end, r * FURTHER);
        const ground = land.height(east * next, north * next);
        const level = waterAt(land, east * next, north * next);
        const climb = (Math.max(ground, level) - land.eye) / next;
        const was = ends;
        ends = level > ground && climb >= highest;
        if (looks === 0) begins = ends;
        if (ends) {
          [low, high, lies] = [Math.min(low, climb), Math.max(high, climb), Math.max(lies, level - land.eye)];
          // (it begins at its bank, or where the lip of that lets it show)
          if (!was && looks > 0) {
            const bank = before < waterAt(land, east * r, north * r) ? null : bankAt(land, [east, north], r, next);
            const meets = bank ? (land.height(east * bank, north * bank) - land.eye) / bank : -Infinity;
            low = Math.min(low, Math.max(highest, meets, lipAt(land, [east, north], lip)));
          }
        } else if (was && ground >= level) high = Math.max(high, lies / bankAt(land, [east, north], r, next));
        steep += Math.abs(ground - before) / (next - r);
        looks++;
        top = Math.max(top, climb);
        if (climb > highest) [highest, lip] = [climb, next];
        [r, before] = [next, ground];
      }
      const at = k * ROUND + c;
      edges.set([top, end, 0, smooth(STEEP[0], STEEP[1], steep / Math.max(looks, 1))], 4 * at);
      if (high > low) water.set([low, high, lies, 0], 4 * at);
      goesOn.set([begins ? -ON : 0, ends ? ON : 0], 4 * at);
    }
  }
  // (and it lies as high: where a sheet ends at a bank, only the water's sloping edge is on it)
  for (let at = 4 * (SHEETS - 1) * ROUND - 4; at >= 0; at -= 4)
    if (goesOn[at + 1] > 0) water[at + 2] = Math.max(water[at + 2], water[at + 4 * ROUND + 2]);
  evened(water);
  tapered(water);
  for (const [at, more] of goesOn.entries()) if (water[at] !== DRY) water[at] += more;
  await broadened(edges, 3, BROAD, breathe);
  await ridged(edges, breathe);
  await planted(edges, { plants, behind }, apart, breathe);
  return stale() ? null : { edges, water };
}

/** The highest that dry land comes round a look outward, a slope: looked at closely, as the looks are the same circles at every bearing
 * and a bank that crosses them would have their steps. @param {import('./ground.js').Ground} land @param {number[]} way @param {number} r */
function lipAt(land, [east, north], r) {
  let most = -Infinity;
  for (let i = -LOOKS; i <= LOOKS; i++) {
    const at = r * FURTHER ** (i / LOOKS);
    const ground = land.height(east * at, north * at);
    if (ground >= waterAt(land, east * at, north * at)) most = Math.max(most, (ground - land.eye) / at);
  }
  return most;
}
/** and so many looks to each side of it */
const LOOKS = 12;

/** How far off the bank is, between two looks outward: where the ground is as high as the water, found by halves.
 * @param {import('./ground.js').Ground} land @param {number[]} way @param {number} from @param {number} to */
function bankAt(land, [east, north], from, to) {
  const dry = (/** @type {number} */ r) => land.height(east * r, north * r) >= waterAt(land, east * r, north * r);
  const first = dry(from);
  let [a, b] = [from, to];
  for (let i = 0; i < 12; i++) {
    const middle = (a + b) / 2;
    if (dry(middle) === first) a = middle;
    else b = middle;
  }
  return (a + b) / 2;
}

/** the first sheet that is hills and mountains */
export const HILLS = 5;
/** bearings to each side that a ridge is evened over: no spikes, but every shoulder of it stays */
const SPIKE = 3;
/** a sheet that comes less than this (a slope) over those before it is not seen over them: nothing shows as a thread */
const THREAD = 0.008;
/** The ridges of hills and mountains, as a brush goes along them. @param {Float32Array} edges @param {() => Promise<void>} breathe */
async function ridged(edges, breathe) {
  for (let i = 0; i < 2; i++) await broadened(edges, 0, SPIKE, breathe, SHEETS, HILLS);
  for (let c = 0; c < ROUND; c++) {
    let before = -Infinity;
    for (let k = 0; k < SHEETS; k++) {
      const at = 4 * (k * ROUND + c);
      const over = edges[at] - before;
      if (k >= HILLS && over > 0 && over < 2 * THREAD) edges[at] = before + 2 * (over - THREAD);
      before = Math.max(before, edges[at]);
    }
  }
}

/** What a sheet is of changes over a stretch of bearings, not from one to the next: the mean of those round it.
 * @param {Float32Array} edges @param {number} which of an edge's numbers @param {number} wide bearings to each side
 * @param {() => Promise<void>} breathe */
async function broadened(edges, which, wide, breathe, to = SHEETS, from = 0) {
  for (let k = from; k < to; k++) {
    await breathe();
    const own = Float32Array.from({ length: ROUND }, (_, c) => edges[4 * (k * ROUND + c) + which]);
    let sum = 0;
    for (let c = -wide; c <= wide; c++) sum += own[(c + ROUND) % ROUND];
    for (let c = 0; c < ROUND; c++) {
      edges[4 * (k * ROUND + c) + which] = sum / (2 * wide + 1);
      sum += own[(c + wide + 1) % ROUND] - own[(c - wide + ROUND) % ROUND];
    }
  }
}

/** bearings to each side that a bank is evened over */
const EVEN = 3;
/** The banks as smooth as the scissors go. @param {Float32Array} water */
function evened(water) {
  const was = water.slice();
  for (let k = 0; k < SHEETS; k++)
    for (let c = 0; c < ROUND; c++) {
      const at = 4 * (k * ROUND + c);
      if (was[at] === DRY) continue;
      let [low, high, sum] = [0, 0, 0];
      for (let o = -EVEN; o <= EVEN; o++) {
        const next = 4 * (k * ROUND + ((c + o + ROUND) % ROUND));
        if (was[next] === DRY) continue;
        const share = EVEN + 1 - Math.abs(o);
        [low, high, sum] = [low + share * was[next], high + share * was[next + 1], sum + share];
      }
      water.set([low / sum, high / sum], at);
    }
}

/** how high the water lies at a place, or the sea where there is none @param {import('./ground.js').Ground} land */
const waterAt = (land, /** @type {number} */ east, /** @type {number} */ north) =>
  Math.max(sea, land.water(east, north));
/** What the land is where each direction meets it: which way it faces, broadly (east, up, north), and how far off it is
 * (its logarithm; 0: the sky). It says where a sheet's lit paper ends and its shaded paper begins.
 * @param {import('./ground.js').Ground} land @param {() => boolean} stale */
export async function facings(land, stale) {
  const map = new Float32Array(4 * FACE_ROUND * FACE_HIGH);
  // (which way level land faces, and how far off it is, need no map: painting-wgsl.js, levelAt)
  if (land.isLevel()) return map;
  let began = performance.now();
  for (let c = 0; c < FACE_ROUND; c++) {
    if (performance.now() - began > SLICE) {
      await new Promise((go) => setTimeout(go));
      if (stale()) return null;
      began = performance.now();
    }
    const turn = ((c + 0.5) / FACE_ROUND) * 2 * Math.PI;
    const [east, north] = [Math.sin(turn), Math.cos(turn)];
    let row = 0;
    let before = { r: 0.4, up: -Math.PI / 2 };
    for (let r = 0.4; r < ENDS[SHEETS - 1] && row < FACE_HIGH; r *= 1.025) {
      // (one sees the water, and not its bed)
      const surface = Math.max(land.height(east * r, north * r), waterAt(land, east * r, north * r));
      const up = Math.atan((surface - land.eye) / r);
      const top = Math.min(FACE_HIGH, Math.floor(rowAt(up)));
      const last = before;
      before = { r, up };
      if (top <= row) continue;
      const by = Math.max(1.2, (r > ENDS[HILLS - 1] ? 0.026 : 0.04) * r);
      const rise = (/** @type {number} */ e, /** @type {number} */ n) =>
        (land.height(east * r + e, north * r + n) - land.height(east * r - e, north * r - n)) / (2 * by);
      const [x, z] = [-rise(by, 0), -rise(0, by)];
      const long = Math.hypot(x, 1, z);
      for (; row < top; row++) {
        // (between this step and the one before it: a shadow lies on the ground by how far off that is)
        const on = Math.min(1, Math.max(0, (upOf(row + 0.5) - last.up) / Math.max(1e-6, up - last.up)));
        const far = last.r * (r / last.r) ** on;
        map.set([x / long, 1 / long, z / long, Math.log(far + 1)], 4 * (row * FACE_ROUND + c));
      }
    }
  }
  return rounded(map);
}

/** how far off a place is a mountain's, as its distance is kept (its logarithm) */
const FAR = Math.log(ENDS[HILLS - 1]);
/** Its facings, each the mean of those round it. @param {Float32Array<ArrayBuffer>} map */
function rounded(map) {
  const out = map.slice();
  for (let y = 0; y < FACE_HIGH; y++)
    for (let c = 0; c < FACE_ROUND; c++) {
      const at = 4 * (y * FACE_ROUND + c);
      if (map[at + 3] === 0) continue;
      const sum = [0, 0, 0];
      // (a mountain keeps its own faces: it is far, and a little of it is much)
      const wide = map[at + 3] > FAR ? 1 : 2;
      for (let j = Math.max(0, y - wide); j <= Math.min(FACE_HIGH - 1, y + wide); j++)
        for (let o = -wide; o <= wide; o++) {
          const next = 4 * (j * FACE_ROUND + ((c + o + FACE_ROUND) % FACE_ROUND));
          // (not of another mountain, behind or before it)
          if (Math.abs(map[next + 3] - map[at + 3]) > 0.4) continue;
          for (let n = 0; n < 3; n++) sum[n] += map[next + n];
        }
      const long = Math.hypot(...sum);
      out.set(
        sum.map((n) => n / long),
        at,
      );
    }
  return out;
}

/** Water that ends at a bearing runs to a point there. @param {Float32Array} water */
function tapered(water) {
  const was = water.slice();
  for (let k = 0; k < SHEETS; k++)
    for (let c = 0; c < ROUND; c++) {
      const at = 4 * (k * ROUND + c);
      if (was[at] !== DRY) continue;
      for (const side of [-1, 1]) {
        const next = 4 * (k * ROUND + ((c + side + ROUND) % ROUND));
        if (was[next] === DRY) continue;
        water.fill((was[next] + was[next + 1]) / 2, at, at + 2);
        water[at + 2] = was[next + 2];
      }
    }
}

/** The trees too small to be sheets of their own are cut into the edge of the land they stand on. */
async function planted(edges, { plants, behind }, apart, breathe) {
  const cover = new Float32Array(ROUND * SHEETS);
  // how much higher they make each edge, in the place of an edge's height
  const rises = new Float32Array(edges.length);
  for (let i = 0; i < behind.length; i++) {
    if (i % 64 === 0) await breathe();
    const [x, y, z, height] = plants.subarray(i * PLANT, i * PLANT + 4);
    const tall = height * plants[i * PLANT + 11];
    if (behind[i] || apart.has(i) || tall < 3 || !isTree(plants, i)) continue;
    const far = Math.hypot(x, z);
    const middle = ((Math.atan2(x, -z) / (2 * Math.PI) + 1) % 1) * ROUND;
    const half = Math.max(0.9, ((0.24 * tall) / far / (2 * Math.PI)) * ROUND);
    const own = Math.round(middle) % ROUND;
    let k = 0;
    while (k < SHEETS - 1 && edges[4 * (k * ROUND + own) + 1] < far) k++;
    for (let c = Math.ceil(middle - half); c <= middle + half; c++) {
      const at = k * ROUND + ((c + ROUND) % ROUND);
      const up = 1 - Math.abs(c - middle) / half;
      rises[4 * at] = Math.max(rises[4 * at], (y + tall * up) / far - edges[4 * at]);
    }
    // (how much of a sheet is woods is told over a wider stretch than one tree)
    const wide = Math.ceil(5 * half + 3);
    for (let o = -wide; o <= wide; o++)
      cover[k * ROUND + ((own + o + ROUND) % ROUND)] += (1 - Math.abs(o) / wide) * 0.45;
  }
  for (const [at, sum] of cover.entries()) edges[4 * at + 2] = 1 - Math.exp(-sum);
  await broadened(edges, 2, BROAD, breathe);
  // (a wood is one outline, and no tree of it by itself)
  for (let i = 0; i < 2; i++) await broadened(rises, 0, WOOD, breathe);
  for (let i = 0; i < 2; i++) await broadened(edges, 0, SNIP, breathe, HILLS);
  for (let at = 0; at < edges.length; at += 4) edges[at] += rises[at];
}
