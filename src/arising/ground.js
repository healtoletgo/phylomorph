// @ts-check
import { columns, du, r0, rings, sea } from './radial.js';
import { NO_WATER } from './water-store.js';

/** @typedef {{eye: number, height: (east: number, north: number) => number,
 *  water: (east: number, north: number) => number, surface: (east: number, north: number) => number,
 *  hides: (east: number, north: number, reach: number, top: number) => boolean, isLevel: () => boolean}} Ground */

// Landfall's horizon (src/landfall/scene.ts, horizonOf): the land's steepest rise from the Eye before each distance, in
// directions a quarter of a degree apart, to tell what nearer land hides from it.
const BINS = 1440;
const STEP = 2; // metres between its samples outward, as far as the grass goes
const REACH = 1024;
const FAR = 1.01; // past it, each so many times as far as the one before
const NEAR = Math.ceil(REACH / STEP);
const AT = Array.from({ length: NEAR + 140 }, (_, k) => (k < NEAR ? (k + 1) * STEP : REACH * FAR ** (k + 1 - NEAR)));
const MARGIN = 0.003; // the heights are coarser than the ground drawn

/**
 * The land as the page can ask about it: its height at a place, how high the water would stand there (the river's level
 * within its reach, else the sea's), and whether nearer land hides a round thing standing
 * there from the Eye, `reach` metres out from its middle and its top `top` metres over the Eye.
 * @param {Float32Array} heights the grid's (shape.js) @param {number} eye the Eye's height
 * @param {Float32Array} [levels] the river's, as the heights are laid (water-store.js); none: no river @returns {Ground}
 */
export function ground(heights, eye, levels) {
  /** each distance's place among the grid's rings (worked out here: a worker is told the grid after this file loads) */
  const rows = AT.map((d) => Math.min(Math.log1p(d / r0) / du, rings - 1e-6));
  function water(east, north) {
    if (!levels) return sea;
    const row = Math.min(Math.log1p(Math.hypot(east, north) / r0) / du, rings - 1e-6);
    const column = Math.atan2(-north, east) / du;
    // (it falls past the river's bed, so that the water's edge is the ground's: between its points it must go smoothly)
    const level = between(levels, row, column);
    return level > NO_WATER / 2 ? Math.max(sea, level) : sea;
  }
  /** @param {Float32Array} of laid as the heights are @param {number} row @param {number} column places among the rings and the columns,
   * whole or between */
  function between(of, row, column) {
    const [i, j] = [Math.floor(row), Math.floor(column)];
    const [u, w] = [row - i, column - j];
    const [j0, j1] = [((j % columns) + columns) % columns, (((j + 1) % columns) + columns) % columns];
    const at = (r) => of[r * columns + j0] * (1 - w) + of[r * columns + j1] * w;
    return at(i) * (1 - u) + at(i + 1) * u;
  }
  const heightAt = (/** @type {number} */ row, /** @type {number} */ column) => between(heights, row, column);
  function height(east, north) {
    const row = Math.min(Math.log1p(Math.hypot(east, north) / r0) / du, rings - 1e-6);
    return heightAt(row, Math.atan2(-north, east) / du);
  }
  /** the steepest rise in each direction, worked out when that direction is first asked for: most who ask about the land
   * ask for few, or none @type {(Float32Array | undefined)[]} */
  const steepest = [];
  function steepestToward(b) {
    const rises = new Float32Array(AT.length);
    const column = ((-(b + 0.5) / BINS) * (2 * Math.PI)) / du;
    let most = Number.NEGATIVE_INFINITY;
    for (let k = 0; k < AT.length; k++) {
      rises[k] = most;
      if (AT[k] >= 3) most = Math.max(most, (heightAt(rows[k], column) - eye) / AT[k]);
    }
    return rises;
  }
  function hides(east, north, reach, top) {
    const away = Math.hypot(east, north);
    const near = away - reach;
    const beyond = Math.floor(Math.log(near / REACH) / Math.log(FAR));
    const k = Math.min(AT.length - 1, near < REACH ? Math.floor(near / STEP) - 1 : NEAR - 1 + beyond);
    if (!(k >= 1)) return false;
    const rise = Math.max(top / Math.max(near, 1), top / (away + reach));
    const span = Math.ceil((reach / away / (2 * Math.PI)) * BINS) + 1;
    const b0 = Math.floor((Math.atan2(north, east) / (2 * Math.PI)) * BINS + BINS);
    for (let o = -span; o <= span; o++) {
      const b = (((b0 + o) % BINS) + BINS) % BINS;
      steepest[b] ??= steepestToward(b);
      if (rise >= steepest[b][k] - MARGIN) return false;
    }
    return true;
  }
  /** @type {boolean | undefined} */
  let flat;
  /** whether all of it is as high as where one stands, and dry (worked out when first asked for) */
  function isLevel() {
    flat ??=
      heights.every((high) => high === heights[0]) && sea < heights[0] && !levels?.some((high) => high > heights[0]);
    return flat;
  }
  /** what one sees there: the water, or the ground where that is higher */
  const surface = (/** @type {number} */ east, /** @type {number} */ north) =>
    Math.max(height(east, north), water(east, north));
  return { eye, height, water, surface, hides, isLevel };
}
