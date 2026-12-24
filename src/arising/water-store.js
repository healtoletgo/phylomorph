// @ts-check
// Where the river is: at each point of the terrain's grid its level, its current and the whitewater painted on it.
// Landfall's water store (src/landfall/waters.ts, waterProgram; field.ts, the trench's TW and TF), worked out once a
// terrain. Metres and metres a second in Landfall's frame (x east, z south).
import { columns, du, r0, rings } from './radial.js';

/** the level where there is no river */
export const NO_WATER = -1e5;
/** a section of the river's course (bellstone-estuary.json): x, z, half the bed's width, the water's depth, the valley's radius
 * @typedef {number[]} Section */
/** @typedef {{from: number[], to: number[], width: number, bend: number, cover: number}} Stroke */
/** how far past its mouth the river's current is followed out to sea, metres: it is under 6 cm/s before that */
const PLUME = 3000;
const GRAVITY_FEED = 0.0005; // the least fall a river is given, metres a metre

const mix = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) => a + (b - a) * t;
const clamp01 = (/** @type {number} */ x) => Math.min(1, Math.max(0, x));
const smooth = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Every point of the grid within `reach` metres of a place, by its ring and column.
 * @param {number} x @param {number} z @param {number} reach @param {(ring: number, column: number) => void} each */
function near(x, z, reach, each) {
  const away = Math.hypot(x, z);
  const row = (/** @type {number} */ r) => Math.log1p(Math.max(r, 0) / r0) / du;
  const first = Math.floor(row(away - reach));
  const last = Math.min(rings, Math.ceil(row(away + reach)));
  const half = away <= reach ? Math.PI : Math.asin(reach / away);
  const middle = Math.atan2(z, x);
  const from = Math.floor((middle - half) / du);
  const count = Math.min(columns, Math.ceil((2 * half) / du) + 2);
  for (let ring = first; ring <= last; ring++)
    for (let k = 0; k < count; k++) each(ring, (((from + k) % columns) + columns) % columns);
}

/**
 * @param {{sections: Section[], levels: number[], strokes: Stroke[]}} river its course, the water's level at each of its
 *   sections (shape.js, courseLevels) and the strokes of whitewater
 * @returns {{store: Float32Array<ArrayBuffer>, levels: Float32Array<ArrayBuffer>}} `store`: a texture's texels, rings + 1
 *   wide and columns high: the level, the current's x and z, the whitewater's cover. `levels`: the level alone, as the
 *   heights are laid
 */
export function waterOf({ sections, levels, strokes }) {
  if (levels.length !== sections.length)
    throw new Error(`The river: ${sections.length} sections of its course, but ${levels.length} levels.`);
  const wide = rings + 1;
  const store = new Float32Array(4 * wide * columns);
  const nearest = new Float32Array(wide * columns).fill(Number.POSITIVE_INFINITY);
  for (let at = 0; at < store.length; at += 4) store[at] = NO_WATER;
  const radius = Float64Array.from({ length: wide }, (_, i) => r0 * Math.expm1(i * du));
  const turn = Array.from({ length: columns }, (_, j) => [Math.cos(j * du), Math.sin(j * du)]);

  // the speed continuity gives: the discharge Manning's at the head, gathered as the bed widens
  const [head, next] = sections;
  const [wide0, deep0] = [Math.max(head[2], 1e-3), Math.max(head[3], 0.2)];
  const fall = (levels[0] - levels[1]) / Math.max(Math.hypot(next[0] - head[0], next[1] - head[1]), 1);
  const discharge = ((2 / 3) * 2 * wide0 * deep0 * deep0 ** (2 / 3) * Math.sqrt(Math.max(fall, GRAVITY_FEED))) / 0.04;

  const segments = sections.length - 1;
  for (let s = 0; s < segments; s++) {
    const [a, b] = [sections[s], sections[s + 1]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const long = Math.max(Math.hypot(dx, dz), 1e-3);
    const mouth = s === segments - 1;
    const reach = mouth ? PLUME : long / 2 + Math.max(a[4], b[4]);
    near(a[0] + dx / 2, a[1] + dz / 2, reach, (ring, column) => {
      const [x, z] = [radius[ring] * turn[column][0], radius[ring] * turn[column][1]];
      const along = ((x - a[0]) * dx + (z - a[1]) * dz) / (long * long);
      const t = clamp01(along);
      const off = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
      const texel = column * wide + ring;
      if (off >= nearest[texel]) return;
      nearest[texel] = off;
      const half = mix(a[2], b[2], t);
      const deep = mix(a[3], b[3], t);
      const inValley = off < mix(a[4], b[4], t);
      // the level falls by a metre a metre past the bed's edge, so the store is smooth and the water's edge is the ground's
      store[4 * texel] = inValley ? mix(levels[s], levels[s + 1], t) - Math.max(off - half, 0) : NO_WATER;
      let speed = Math.min((discharge * (half / wide0)) / Math.max((2 / 3) * 2 * half * deep, 1e-3), 4);
      if (mouth && along > 1) {
        // past the last section the current carries on as a plane jet, spreading as it slows
        const aside = Math.abs((dx * (z - b[1]) - dz * (x - b[0])) / long);
        const spread = Math.max(half, 1e-3) + 0.2 * (along - 1) * long;
        speed *= Math.sqrt(half / spread) * Math.exp(-((aside / spread) ** 2));
      } else speed *= inValley && off < half ? 1 - (off / half) ** 2 : 0;
      store[4 * texel + 1] = (dx / long) * speed;
      store[4 * texel + 2] = (dz / long) * speed;
    });
  }
  for (const stroke of strokes) paint(stroke, store, radius, turn);
  const flat = new Float32Array(wide * columns);
  for (let ring = 0; ring < wide; ring++)
    for (let column = 0; column < columns; column++) flat[ring * columns + column] = store[4 * (column * wide + ring)];
  return { store, levels: flat };
}

/** One stroke of whitewater laid on the store's last channel (waters.ts, paintedWater).
 * @param {Stroke} stroke @param {Float32Array} store @param {Float64Array} radius @param {number[][]} turn */
function paint({ from, to, width, bend, cover }, store, radius, turn) {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const span = Math.hypot(dx, dz);
  const [ax, az] = [dx / span, dz / span];
  const texelAt = (/** @type {number} */ r) => (r + r0) * du;
  const reach = span + Math.abs(bend) + width;
  const texel = texelAt(Math.hypot(...from) + reach);
  near(from[0], from[1], reach + texel, (ring, column) => {
    const size = texelAt(radius[ring]);
    const [qx, qz] = [radius[ring] * turn[column][0] - from[0], radius[ring] * turn[column][1] - from[1]];
    const u = qx * ax + qz * az;
    const t = clamp01(u / span);
    const aside = qz * ax - qx * az - 4 * bend * t * (1 - t);
    const off = Math.hypot(u - span * t, aside);
    const half = 0.5 * width * mix(1, 0.48, t);
    const soft = Math.max(0.14, 0.56 * size);
    const ink = (1 - smooth(Math.max(half - soft, 0), half + soft, off)) * Math.min(half / soft, 1) * mix(1, 0.66, t);
    const at = 4 * (column * (rings + 1) + ring) + 3;
    store[at] = Math.max(store[at], cover * ink);
  });
}
