// @ts-check
// The outline of a crown, and a rock as a few planes, each with straight sides and turned one way. They are cut once, when what they
// are of changes.
import { chances } from './painting-tooth.js';

/** @typedef {{x: number, y: number, by: number}} Corner a corner, and which piece is beside the side that starts there (-1: none) */
/** @typedef {{at: [number, number], corners: Corner[], chance: number}} Cut */
/** @typedef {number[]} Piece which way it faces (east, up, north), and how warm a colour it is of, 0 to 1 */

/** numbers for each triangle, from the middle of a piece to one of its sides */
export const FACET = 20;

/** what of a piece is nearer to `a` than to `b` @param {Corner[]} corners @param {number[]} a @param {number[]} b
 * @param {number} by @returns {Corner[]} */
function halved(corners, [ax, ay], [bx, by_], by) {
  const [nx, ny] = [bx - ax, by_ - ay];
  const most = (nx * (ax + bx) + ny * (ay + by_)) / 2;
  const out = [];
  for (let i = 0; i < corners.length; i++) {
    const [p, q] = [corners[i], corners[(i + 1) % corners.length]];
    const [dp, dq] = [nx * p.x + ny * p.y - most, nx * q.x + ny * q.y - most];
    if (dp <= 0) out.push(p);
    if (dp <= 0 === dq <= 0) continue;
    const t = dp / (dp - dq);
    out.push({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y), by: dp <= 0 ? by : p.by });
  }
  return out;
}
const areaOf = (/** @type {Corner[]} */ c) =>
  Math.abs(c.reduce((sum, p, i) => sum + p.x * c[(i + 1) % c.length].y - c[(i + 1) % c.length].x * p.y, 0)) / 2;

/** Cuts a sheet into pieces, one round each seed. Those that would be slivers go to the ones beside them.
 * @param {[number, number][]} seeds @param {(seed: [number, number]) => Corner[]} sheet what there is to cut, round this one
 * @param {() => number} next @param {number} least the smallest piece, a share of the mean
 * @returns {Cut[]} */
function pieced(seeds, sheet, next, least) {
  const cut = (/** @type {[number, number][]} */ of) =>
    of.map((at, i) => {
      let corners = sheet(at);
      for (let j = 0; j < of.length && corners.length > 2; j++) if (j !== i) corners = halved(corners, at, of[j], j);
      return { at, corners, chance: next() };
    });
  const first = cut(seeds);
  const areas = first.map(({ corners }) => (corners.length > 2 ? areaOf(corners) : 0));
  const real = areas.filter((a) => a > 0);
  const mean = real.reduce((sum, a) => sum + a, 0) / Math.max(1, real.length);
  return cut(seeds.filter((_, i) => areas[i] > least * mean));
}

/** The triangles of these pieces. @param {Cut[]} cuts @param {Piece[]} pieces @param {(x: number, y: number) => number[]} laid
 * where a place of the sheet is @returns {number[]} */
function trianglesOf(cuts, pieces, laid) {
  // where planes meet, the corner is of all of them
  /** @type {Map<string, number[][]>} */
  const meet = new Map();
  const keyOf = (/** @type {Corner} */ { x, y }) => [x, y].map((v) => Math.round(v * 1000)).join();
  for (const [i, { corners }] of cuts.entries())
    for (const key of new Set(corners.map(keyOf))) meet.set(key, [...(meet.get(key) ?? []), pieces[i]]);
  const shared = (/** @type {Corner} */ corner) => {
    const all = /** @type {number[][]} */ (meet.get(keyOf(corner)));
    return [0, 1, 2, 3].map((k) => all.reduce((sum, one) => sum + one[k], 0) / all.length);
  };
  const out = [];
  for (const [i, { corners }] of cuts.entries()) {
    if (corners.length < 3) continue;
    const at = corners.map(({ x, y }) => laid(x, y));
    const middle = [0, 1].map((k) => at.reduce((sum, p) => sum + p[k], 0) / at.length);
    for (const [c, corner] of corners.entries()) {
      const [n, a] = [(c + 1) % at.length, at[c]];
      const b = at[n];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (long < 1e-6) continue;
      const deep = Math.abs((b[0] - a[0]) * (a[1] - middle[1]) - (b[1] - a[1]) * (a[0] - middle[0])) / long;
      // (-1: nothing is beside it)
      out.push(...a, ...b, ...middle, deep, corner.by < 0 ? -1 : 0);
      out.push(...pieces[i], ...shared(corner), ...shared(corners[n]));
    }
  }
  return out;
}
const box = (/** @type {number[][]} */ places) => places.map(([x, y]) => ({ x, y, by: -1 }));
/** seeds over a stretch, one to a unit, none quite where its square's middle is */
function strewn(/** @type {number[]} */ [x0, x1], /** @type {number[]} */ [y0, y1], /** @type {() => number} */ next) {
  /** @type {[number, number][]} */
  const out = [];
  for (let y = Math.floor(y0); y < y1; y++)
    for (let x = Math.floor(x0); x < x1; x++) out.push([x + 0.14 + 0.72 * next(), y + 0.14 + 0.72 * next()]);
  return out;
}

/** places up a crown's outline, closest together at its ends, which are round */
export const ROWS = 56;
/** A crown's outline, as the program's Crown has it: aside, up, half its width, and how far up it that is.
 * @param {{low: number, high: number, sides: (up: number) => number[]}} crown */
export function crownLine({ low, high, sides }) {
  return Array.from({ length: ROWS }, (_, i) => {
    const up = 0.5 - 0.5 * Math.cos((Math.PI * i) / (ROWS - 1));
    const [l, r] = sides(up);
    return [(l + r) / 2, low + (high - low) * up, (r - l) / 2, up];
  }).flat();
}

/** the corners of the tightest outline round these places, in turn @param {number[][]} places */
function hullOf(places) {
  const sorted = places.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (/** @type {number[][]} */ of) => {
    const out = [];
    for (const p of of) {
      for (; out.length > 1; out.pop()) {
        const [a, b] = out.slice(-2);
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}
/** a rock's outline has so many corners at most, and so many pieces go across it */
const [CORNERS, BROKEN] = [8, 1.9];
/** each corner is cut off so far along its sides, and what that leaves again: no stone is sharp */
const WORN = [0.15, 0.25];
/** @param {number[][]} outline @param {number} share */
const worn = (outline, share) =>
  outline.flatMap((p, i) => {
    const q = outline[(i + 1) % outline.length];
    return [share, 1 - share].map((t) => [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
  });
/** A rock, from its own picture: which way it faces at each pixel, and whether it is there.
 * @param {{half: number, tall: number, chance: number}} card @param {Uint8Array} picture @param {number} side */
export function rockPieces({ half, tall, chance }, picture, side) {
  const next = chances(Math.floor(chance * 4294967296));
  const unit = Math.max(2 * half, tall) / BROKEN;
  const placeOf = (/** @type {number} */ x, /** @type {number} */ y) => [
    ((x / side - 0.5) * 2 * half) / unit,
    ((1 - y / side) * tall) / unit,
  ];
  const there = [];
  for (let y = 0; y < side; y++) {
    const row = Array.from({ length: side }, (_, x) => x).filter((x) => picture[4 * (y * side + x) + 3] > 127);
    if (row.length > 0) there.push(placeOf(row[0], y + 0.5), placeOf(row[row.length - 1] + 1, y + 0.5));
  }
  if (there.length < 6) return [];
  const outline = hullOf(there);
  // the corners that matter least are cut off
  while (outline.length > 7) {
    const own = outline.map((p, i) => {
      const [a, b] = [outline[(i + outline.length - 1) % outline.length], outline[(i + 1) % outline.length]];
      return areaOf(box([a, p, b]));
    });
    const least = Math.min(...own);
    if (outline.length <= CORNERS && least > 0.02) break;
    outline.splice(own.indexOf(least), 1);
  }
  const [xs, ys] = [0, 1].map((k) => outline.map((p) => p[k]));
  const span = (/** @type {number[]} */ of) => [Math.min(...of) - 0.5, Math.max(...of) + 0.5];
  const cuts = pieced(strewn(span(xs), span(ys), next), () => box(WORN.reduce(worn, outline)), next, 0.45);
  const pieces = cuts.map(({ corners, chance: own }) => {
    const sum = [0, 0, 0];
    for (const c of corners) {
      // (looked at a little inside each of its corners)
      const on = [0.5 + (c.x * unit) / (2 * half), 1 - (c.y * unit) / tall];
      const [x, y] = on.map((v) => Math.min(side - 1, Math.max(0, Math.floor((0.5 + 0.82 * (v - 0.5)) * side))));
      const at = 4 * (y * side + x);
      if (picture[at + 3] > 127) for (let k = 0; k < 3; k++) sum[k] += picture[at + k] / 127.5 - 1;
    }
    const long = Math.hypot(...sum) || 1;
    // (each plane is turned a little its own way, and is of its own colour)
    const turned = sum.map((n, k) => n / long + 0.3 * (((own * [17, 61, 139][k]) % 1) - 0.5));
    const all = Math.hypot(...turned);
    return [...(all > 1e-3 ? turned.map((n) => n / all) : [0, 1, 0]), (own * 5) % 1];
  });
  return trianglesOf(cuts, pieces, (x, y) => [x * unit, y * unit]);
}
