// @ts-check
// Where the scissors go: the land seen from the Eye as sheets, one behind another, each with the line of its upper edge at
// every bearing (meta/design/paper.md). The Eye only turns, so they are cut once, and again when the land or what grows on
// it changes.
import { PLANT } from './plant-looks.ts';
import { sea } from './radial.js';

/** bearings round */
export const ROUND = 4096;
/** the far edge of each sheet, metres; it wanders by a share of that, as no hand cuts a circle */
export const ENDS = [11, 17, 27, 42, 72, 125, 220, 400, 720, 1300, 2300, 3700, 5600, 8000, 11500, 17000, 27000, 58000];
export const SHEETS = ENDS.length;
const WANDERS = 0.22;
/** from one look outward to the next, times as far */
const FURTHER = 1.03;
const NEAREST = 2.5;
/** a slope, metres a metre, that is meadow, and one that is bare rock */
const STEEP = [0.45, 0.85];
/** bearings to each side: what a sheet is of changes over so many, and its edge is rounded over so many */
const [BROAD, SNIP] = [24, 3];
/** ms of cutting before the page has a turn */
const SLICE = 8;
/** the picture of facings: its bearings, its rows, and the angles over the horizon these go from and to */
export const [FACE_ROUND, FACE_HIGH, FACE_LOW, FACE_TOP] = [1024, 288, -1.4, 0.75];
/** no water at a bearing: a strip that ends under where it begins */
const DRY = -99;

const smooth = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** the most it does: little for the first, which is the ground one sits on, and nothing for the last */
const wanders = (/** @type {number} */ k) => (k === 0 ? 0.06 : k < SHEETS - 1 ? WANDERS : 0);
/** how far a sheet's end wanders at a bearing, -1 to 1: whole waves round, so that it meets itself */
const wander = (/** @type {number} */ k, /** @type {number} */ turn) =>
  0.5 * Math.sin(turn * (5 + (k % 4)) + 1.7 * k) +
  0.32 * Math.sin(turn * (13 + (k % 5)) + 4.1 * k) +
  0.18 * Math.sin(turn * (37 + 2 * k) + 2.3 * k);

/**
 * Cuts the land's sheets, a few milliseconds at a time.
 * @param {import('./ground.js').Ground} land
 * @param {{plants: Float32Array, behind: Uint8Array}} standing what grows there @param {Set<number>} apart those that are
 *   sheets of their own, by their numbers
 * @param {() => boolean} stale whether what it cuts has changed meanwhile
 * @returns {Promise<{edges: Float32Array<ArrayBuffer>, water: Float32Array<ArrayBuffer>} | null>} for each sheet and bearing: how high its
 *   edge is (metres up a metre out), how far off it ends, how much of it is woods, and how much is rock; and from where to
 *   where water shows on it; null: it went stale
 */
export async function cutLand(land, { plants, behind }, apart, stale) {
  const edges = new Float32Array(4 * ROUND * SHEETS);
  const water = new Float32Array(2 * ROUND * SHEETS).fill(DRY);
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
    let [r, highest] = [NEAREST, -Infinity];
    let before = land.height(east * r, north * r);
    for (let k = 0; k < SHEETS; k++) {
      const end = ENDS[k] * (1 + wanders(k) * wander(k, turn));
      let [top, steep, looks, low, high] = [-Infinity, 0, 0, Infinity, -Infinity];
      while (r < end) {
        const next = Math.min(end, r * FURTHER);
        const ground = land.height(east * next, north * next);
        const level = Math.max(sea, land.water(east * next, north * next));
        const climb = (Math.max(ground, level) - land.eye) / next;
        if (level > ground && climb >= highest) [low, high] = [Math.min(low, climb), Math.max(high, climb)];
        steep += Math.abs(ground - before) / (next - r);
        looks++;
        top = Math.max(top, climb);
        highest = Math.max(highest, climb);
        [r, before] = [next, ground];
      }
      const at = k * ROUND + c;
      edges.set([top, end, 0, smooth(STEEP[0], STEEP[1], steep / Math.max(looks, 1))], 4 * at);
      if (high > low) water.set([low, high], 2 * at);
    }
  }
  evened(water);
  tapered(water);
  await broadened(edges, 3, BROAD, breathe);
  await planted(edges, { plants, behind }, apart, breathe);
  return stale() ? null : { edges, water };
}

/** What a sheet is of changes over a stretch of bearings, not from one to the next: the mean of those round it.
 * @param {Float32Array} edges @param {number} which of an edge's numbers @param {number} wide bearings to each side
 * @param {() => Promise<void>} breathe */
async function broadened(edges, which, wide, breathe) {
  for (let k = 0; k < SHEETS; k++) {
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

/** The banks as smooth as the scissors go. @param {Float32Array} water */
function evened(water) {
  const was = water.slice();
  for (let k = 0; k < SHEETS; k++)
    for (let c = 0; c < ROUND; c++) {
      const at = 2 * (k * ROUND + c);
      if (was[at] === DRY) continue;
      let [low, high, sum] = [0, 0, 0];
      for (let o = -8; o <= 8; o++) {
        const next = 2 * (k * ROUND + ((c + o + ROUND) % ROUND));
        if (was[next] === DRY) continue;
        const share = 9 - Math.abs(o);
        [low, high, sum] = [low + share * was[next], high + share * was[next + 1], sum + share];
      }
      water.set([low / sum, high / sum], at);
    }
}

/** What the land is where each direction meets it: which way it faces, broadly (east, up, north), and how far off it is
 * (its logarithm; 0: the sky). It says where a sheet's lit paper ends and its shaded paper begins.
 * @param {import('./ground.js').Ground} land @param {() => boolean} stale */
export async function facings(land, stale) {
  const map = new Float32Array(4 * FACE_ROUND * FACE_HIGH);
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
    for (let r = 0.4; r < ENDS[SHEETS - 1] && row < FACE_HIGH; r *= 1.025) {
      const up = Math.atan((land.height(east * r, north * r) - land.eye) / r);
      const top = Math.min(FACE_HIGH, Math.floor(((up - FACE_LOW) / (FACE_TOP - FACE_LOW)) * FACE_HIGH));
      if (top <= row) continue;
      const by = Math.max(0.5, 0.02 * r);
      const rise = (/** @type {number} */ e, /** @type {number} */ n) =>
        (land.height(east * r + e, north * r + n) - land.height(east * r - e, north * r - n)) / (2 * by);
      const [x, z] = [-rise(by, 0), -rise(0, by)];
      const long = Math.hypot(x, 1, z);
      for (; row < top; row++) map.set([x / long, 1 / long, z / long, Math.log(r + 1)], 4 * (row * FACE_ROUND + c));
    }
  }
  return rounded(map);
}

/** Its facings, each the mean of those round it. @param {Float32Array<ArrayBuffer>} map */
function rounded(map) {
  const out = map.slice();
  for (let y = 0; y < FACE_HIGH; y++)
    for (let c = 0; c < FACE_ROUND; c++) {
      const at = 4 * (y * FACE_ROUND + c);
      if (map[at + 3] === 0) continue;
      const sum = [0, 0, 0];
      for (let j = Math.max(0, y - 2); j <= Math.min(FACE_HIGH - 1, y + 2); j++)
        for (let o = -2; o <= 2; o++) {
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
      const at = 2 * (k * ROUND + c);
      if (was[at] !== DRY) continue;
      for (const side of [-1, 1]) {
        const next = 2 * (k * ROUND + ((c + side + ROUND) % ROUND));
        if (was[next] !== DRY) water.fill((was[next] + was[next + 1]) / 2, at, at + 2);
      }
    }
}

/** The trees too small to be sheets of their own are cut into the edge of the land they stand on. */
async function planted(edges, { plants, behind }, apart, breathe) {
  const cover = new Float32Array(ROUND * SHEETS);
  for (let i = 0; i < behind.length; i++) {
    if (i % 64 === 0) await breathe();
    const [x, y, z, height] = plants.subarray(i * PLANT, i * PLANT + 4);
    const tall = height * plants[i * PLANT + 11];
    if (behind[i] || apart.has(i) || tall < 3) continue;
    const far = Math.hypot(x, z);
    const middle = ((Math.atan2(x, -z) / (2 * Math.PI) + 1) % 1) * ROUND;
    const half = Math.max(0.9, ((0.24 * tall) / far / (2 * Math.PI)) * ROUND);
    const own = Math.round(middle) % ROUND;
    let k = 0;
    while (k < SHEETS - 1 && edges[4 * (k * ROUND + own) + 1] < far) k++;
    for (let c = Math.ceil(middle - half); c <= middle + half; c++) {
      const at = k * ROUND + ((c + ROUND) % ROUND);
      const up = 1 - Math.abs(c - middle) / half;
      edges[4 * at] = Math.max(edges[4 * at], (y + tall * up) / far);
    }
    // (how much of a sheet is woods is told over a wider stretch than one tree)
    const wide = Math.ceil(5 * half + 3);
    for (let o = -wide; o <= wide; o++)
      cover[k * ROUND + ((own + o + ROUND) % ROUND)] += (1 - Math.abs(o) / wide) * 0.45;
  }
  for (const [at, sum] of cover.entries()) edges[4 * at + 2] = 1 - Math.exp(-sum);
  await broadened(edges, 2, BROAD, breathe);
  // (scissors turn no tighter than this)
  for (let i = 0; i < 2; i++) await broadened(edges, 0, SNIP, breathe);
}
