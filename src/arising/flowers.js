// The meadow's flowers near enough to see (crates/arising/src/flower_shapes.wgsl): of the blocks of grass a view lists
// (blades.js), which may hold flowers, how many, and how finely they show there. picked.js finds the ones that do.

const TUFT = 3; // blades.wgsl's
const FLOWER_SHARE = 0.6; // meadow.wgsl's
/** A flower as flower_cs leaves it, and its corners by its size on screen (flower_shapes.wgsl): its stem, petals and middle;
 * a stem and a triangle a petal; a stem and a square. */
export const FLOWERS = { label: 'flowers', bytes: 24, corners: [84, 33, 9], most: [50000, 160000, 120000], binding: 5 };
/** The flowers a group of blocks may show at this view, as a job for picked.js, or null: none shows. */
export function flowersOf(group, { rings, px }) {
  const ring = rings[group.ring];
  const size = 0.1 / (ring.near * px + 1e-9); // pixels across, at the most
  if (size < 2.1) return null; // (meadow.wgsl, flowerSeen: none is drawn)
  const tufts = Math.min(group.slots / TUFT, (FLOWER_SHARE * ring.most * ring.sub ** 2) / TUFT + ring.sub ** 2);
  const shape = size > 40 ? 0 : size > 6 ? 1 : 2;
  return { first: group.first, count: group.count, many: Math.ceil(tufts), shape };
}
