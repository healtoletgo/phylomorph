// The populations of flowers (the language's `population { of = poppy }`): what the language, the compiler and the page
// must agree on. A flower stands by a tuft of the grass, so how thick they grow is a share of the tufts.

/** tufts a square metre (meadow.wgsl, DENSITY / 3) */
export const TUFTS = 208;
/** how many a scene may have: a number each at a point of the ground's map (ground-cover.ts) */
export const BEDS_MOST = 4;
/** the most of the tufts the wild flowers of the grass take, where they stand thickest */
const WILD = 0.6;

interface Spaced {
  spacing: number;
}
/** the share of the tufts one has a flower at, where it is whole */
export const shareOf = ({ spacing }: Spaced): number => 1 / (spacing * spacing * TUFTS);
/** the most of the tufts that may have a flower anywhere: the wild ones, if there are any, take what the populations leave */
export function mostOf(beds: Spaced[], wild = true): number {
  const all = Math.min(
    1,
    beds.reduce((sum, one) => sum + shareOf(one), 0),
  );
  return wild ? all + WILD * (1 - all) : all;
}
