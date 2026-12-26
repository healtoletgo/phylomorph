// The eye grid (design, "One store grid"): log-polar about the eye, radius coordinate u = log(1 + r/r0), angle wrapped.
// Linear near the eye, logarithmic far, one chart and no seam. One grid serves the store (a texel per node)
// and the mesh (every
// second node). Past the grid's edge (u > uMax) the field is evaluated directly;
// the grid reaches the mesh's end, so only a far field would.
// (The name "frame" is kept for the drawn frame: this coordinate system is the grid.)
export const R0 = 2; // metres: where the chart turns from linear to logarithmic
// metres: the store's outer radius; it reaches the mesh's, so no fragment evaluates the field directly (the range's
// scatter and blur cost ~12 ms a frame when 12 km was the reach)
export const REACH = 60_000;
export const NT = 556; // nodes round the eye (even: the mesh takes every second)
export const DU = (2 * Math.PI) / NT; // one step in u and in angle: texels are square at every radius
export const NU = 2 * Math.round(Math.log(1 + REACH / R0) / DU / 2); // radial steps in the store (even)

/** metres from the eye to the last of the small stones (stones.ts); they grow smaller over the last 8 */
export const STONE_REACH = 44;
