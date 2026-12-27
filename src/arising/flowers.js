// The meadow's flowers near enough to see (crates/arising/src/flower_shapes.wgsl): of the blocks of grass a view lists
// (blades.js), which may hold flowers, how many, and how finely they show there. picked.js finds the ones that do.

import { BEDS_MOST, mostOf, shareOf } from './beds.ts';
import { estuary } from './shape.js';

const TUFT = 3; // blades.wgsl's
/** A flower as flower_cs leaves it, and its corners by its size on screen (flower_shapes.wgsl): its stem, petals and middle;
 * a stem and a triangle a petal; a stem and a square. */
export const FLOWERS = { label: 'flowers', bytes: 32, corners: [84, 33, 9], most: [50000, 160000, 120000], binding: 5 };
/** @typedef {{color: number[][], transmission: number}} Matter
 * @typedef {{petalCount: number, petalWidth: number, cup: number, width: number, middleWidth: number, petals: Matter,
 *   middle: Matter}} Flower */
/** the scene's kinds of flower as the kernel reads them (meadow.rs, FIELDS) @param {Flower[]} flowers */
export const flowersIn = (flowers) =>
  Float32Array.from(
    flowers.flatMap(({ petals, middle, ...one }) => [
      ...[one.petalCount, one.petalWidth, (one.cup * Math.PI) / 180, one.width, one.middleWidth],
      ...[petals, middle].flatMap(({ color, transmission }) => [...color.flat(), transmission]),
    ]),
  );
/** numbers a row of populations is: a flower's 24, then a grass's 8 */
export const BED_ROW = 32;
const GRASS_AT = 24;
/** @typedef {{spacing: number, scale: number[], flower?: Flower, grass?: {height: number[], color: number[]}}} Bed a population of
 * one of them, or of a grass */
const { flowers: WILD, wild } = estuary.meadow;
const [WILD_SHARE, , WILD_LARGEST] = wild;
/** what the populations there now change of what is listed: the most of the tufts with a flower, the widest, and the tallest
 * blade of a sown grass (m) */
const now = { most: 0, widest: 0, tallest: 0 };
export const tallestSown = () => now.tallest;
/** The populations as the graphics programs read them (meadow.wgsl, bedKind and grassTexel); and from here on the listing is
 * of them. @param {Bed[]} all */
export function bedValues(all) {
  const beds = all.flatMap(({ flower, ...bed }) => (flower ? [{ ...bed, ...flower }] : []));
  const grasses = all.flatMap(({ grass, ...bed }) => (grass ? [{ ...bed, ...grass }] : []));
  const values = new Float32Array(BED_ROW * (BEDS_MOST + 1));
  for (const [i, one] of beds.entries()) {
    const [[from, to], [inFrom, inTo]] = [one.petals.color, one.middle.color];
    const [least, greatest] = one.scale;
    values.set(
      [
        ...[one.petalCount, one.petalWidth, (one.cup * Math.PI) / 180, one.width],
        ...[one.middleWidth, one.petals.transmission, one.middle.transmission, shareOf(one)],
        ...[...from, least, ...to, greatest],
        ...[...inFrom, 0, ...inTo, 0],
      ],
      i * BED_ROW,
    );
  }
  now.most = mostOf(beds, WILD_SHARE);
  now.widest = Math.max(
    ...WILD.map((one) => (one.width * WILD_LARGEST) / 1.2),
    ...beds.map((one) => (one.width * one.scale[1]) / 1.2),
    0,
  );
  values.set([beds.length, now.most], BEDS_MOST * BED_ROW);
  // (the last: how much of the ground a blade of it hides, of what one of the scene's own does)
  const own = estuary.meadow.height[0] + estuary.meadow.height[1];
  for (const [i, one] of grasses.entries())
    values.set(
      [...one.color, shareOf(one), ...one.height, (one.height[0] + one.height[1]) / own, 0],
      i * BED_ROW + GRASS_AT,
    );
  now.tallest = Math.max(0, ...grasses.map((one) => one.height[1]));
  values.set([grasses.length, now.tallest], BEDS_MOST * BED_ROW + GRASS_AT);
  return values;
}
/** Metres across: past which none is drawn at 2.1 pixels (half as wide again as the mean, as meadow.wgsl, flowerSeen, has
 * it), and the most one of the widest kind is, by which they are given their shape. */
const SEEN = 1.515 * (WILD.length ? WILD.reduce((all, one) => all + one.width, 0) / WILD.length : 0.0644);
/** The flowers a group of blocks may show at this view, as a job for picked.js, or null: none shows. */
export function flowersOf(group, { rings, px }) {
  const ring = rings[group.ring];
  const pixel = ring.near * px + 1e-9;
  if (now.most === 0 || SEEN / pixel < 2.1) return null; // (meadow.wgsl, flowerSeen: none is drawn)
  const tufts = Math.min(group.slots / TUFT, (now.most * ring.most * ring.sub ** 2) / TUFT + ring.sub ** 2);
  const size = (1.1223 * now.widest) / pixel;
  const shape = size > 40 ? 0 : size > 6 ? 1 : 2;
  return { first: group.first, count: group.count, many: Math.ceil(tufts), shape };
}
