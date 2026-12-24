// @ts-check
import { columns, du, r0, rings, sea } from './radial.js';

/** @typedef {{eye: number, height: (east: number, north: number) => number,
 *  water: (east: number, north: number) => number,
 *  hides: (east: number, north: number, reach: number, top: number) => boolean}} Ground */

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
  function water(east, north) {
    if (!levels) return sea;
    const row = Math.min(rings, Math.round(Math.log1p(Math.hypot(east, north) / r0) / du));
    const column = ((Math.round(Math.atan2(-north, east) / du) % columns) + columns) % columns;
    return Math.max(sea, levels[row * columns + column]);
  }
  function height(east, north) {
    const row = Math.min(Math.log1p(Math.hypot(east, north) / r0) / du, rings - 1e-6);
    const column = Math.atan2(-north, east) / du;
    const [i, j] = [Math.floor(row), Math.floor(column)];
    const [u, w] = [row - i, column - j];
    const [j0, j1] = [((j % columns) + columns) % columns, (((j + 1) % columns) + columns) % columns];
    const at = (r) => heights[r * columns + j0] * (1 - w) + heights[r * columns + j1] * w;
    return at(i) * (1 - u) + at(i + 1) * u;
  }
  /** worked out when it is first asked for: most who ask about the land never do */
  let steepest = /** @type {Float32Array|null} */ (null);
  function horizonNow() {
    const horizon = new Float32Array(BINS * AT.length);
    for (let b = 0; b < BINS; b++) {
      const a = ((b + 0.5) / BINS) * 2 * Math.PI;
      let most = Number.NEGATIVE_INFINITY;
      for (const [k, d] of AT.entries()) {
        horizon[b * AT.length + k] = most;
        if (d >= 3) most = Math.max(most, (height(Math.cos(a) * d, Math.sin(a) * d) - eye) / d);
      }
    }
    return horizon;
  }
  function hides(east, north, reach, top) {
    steepest ??= horizonNow();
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
      if (rise >= steepest[b * AT.length + k] - MARGIN) return false;
    }
    return true;
  }
  return { eye, height, water, hides };
}
