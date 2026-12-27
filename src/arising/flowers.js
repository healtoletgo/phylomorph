// The meadow's flowers near enough to see (crates/arising/src/flower_shapes.wgsl): of the blocks of grass a view lists
// (blades.js), which may hold flowers, how many, and how finely they show there. picked.js finds the ones that do.

import { mostOf, shareOf } from './beds.ts';
import { estuary } from './shape.js';

const TUFT = 3; // blades.wgsl's
/** A flower as flower_cs leaves it, and its corners by its size on screen (flower_shapes.wgsl): its stem, petals and middle;
 * a stem and a triangle a petal; a stem and a square. */
export const FLOWERS = { label: 'flowers', bytes: 24, corners: [84, 33, 9], most: [50000, 160000, 120000], binding: 5 };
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
/** @typedef {Flower & {spacing: number, scale: number[]}} Bed a population of them */
/** the populations of flowers, as the kernel reads them: the most of the tufts that may have a flower, then for each its
 * flower, its share of the tufts and its least and greatest scale (meadow.rs) @param {Bed[]} beds */
export const bedsIn = (beds) =>
  Float32Array.from([mostOf(beds), ...beds.flatMap((one) => [...flowersIn([one]), shareOf(one), ...one.scale])]);
const { flowers: WILD, beds: BEDS } = estuary.meadow;
/** (they are handed on to the grass's colour by the wild ones' size, where there are any: meadow.rs) */
const KINDS = WILD.length ? WILD : BEDS;
const MOST = mostOf(BEDS);
/** Metres across: past which none is drawn at 2.1 pixels (half as wide again as the mean, as meadow.wgsl, flowerSeen, has
 * it), and the most one of the widest kind is, by which they are given their shape. */
const SEEN = (1.515 * KINDS.reduce((all, one) => all + one.width, 0)) / Math.max(KINDS.length, 1);
const WIDEST =
  1.1223 * Math.max(0, ...WILD.map((one) => one.width), ...BEDS.map((one) => (one.width * one.scale[1]) / 1.2));
/** The flowers a group of blocks may show at this view, as a job for picked.js, or null: none shows. */
export function flowersOf(group, { rings, px }) {
  const ring = rings[group.ring];
  const pixel = ring.near * px + 1e-9;
  if (SEEN / pixel < 2.1) return null; // (meadow.wgsl, flowerSeen: none is drawn; nor where the meadow has no flowers)
  const tufts = Math.min(group.slots / TUFT, (MOST * ring.most * ring.sub ** 2) / TUFT + ring.sub ** 2);
  const size = WIDEST / pixel;
  const shape = size > 40 ? 0 : size > 6 ? 1 : 2;
  return { first: group.first, count: group.count, many: Math.ceil(tufts), shape };
}
