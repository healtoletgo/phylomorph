// @ts-check
// Where a form of the scene is in the world, and whether a point one sees belongs to it. The build works the regions out from
// what the form says of itself (regionsOf in src/landfall/form/eval.ts); a becoming finds its drops with them (becoming.js).

/** @typedef {{x: number, z: number, r: number, on: 'water' | 'sea' | 'land' | number}} Region (src/landfall/form/eval.ts) */
/** Whether what one sees at a height there is the region's own.
 * @param {Region} region @param {number} up its height @param {number} ground the land's there
 * @param {number} level the water's there @param {number} sea the sea's @param {number} slack how far off it may be */
export function isOf({ on }, up, ground, level, sea, slack) {
  if (on === 'land') return Math.abs(up - ground) < slack;
  if (typeof on === 'number') return up > ground + 0.1 && up < ground + 1.15 * on;
  return level > ground && Math.abs(up - level) < slack && (on !== 'sea' || level === sea);
}
const CELL = 16; // metres
/** Which regions are near a place. It is asked for every pixel and a wood has ten thousand, so only a cell's are looked at.
 * @param {Region[]} regions @returns {(x: number, z: number) => Region[]} */
export function nearIn(regions) {
  /** @type {Map<string, Region[]>} */
  const cells = new Map();
  const wide = regions.filter((one) => one.r > 8 * CELL);
  for (const one of regions) {
    if (one.r > 8 * CELL) continue;
    const ends = [one.x - one.r, one.x + one.r, one.z - one.r, one.z + one.r];
    const [x0, x1, z0, z1] = ends.map((n) => Math.floor(n / CELL));
    for (let i = x0; i <= x1; i++)
      for (let j = z0; j <= z1; j++) {
        const key = `${i} ${j}`;
        const cell = cells.get(key);
        if (cell) cell.push(one);
        else cells.set(key, [...wide, one]);
      }
  }
  return (x, z) => {
    const cell = cells.get(`${Math.floor(x / CELL)} ${Math.floor(z / CELL)}`) ?? wide;
    return cell.filter((one) => (x - one.x) ** 2 + (z - one.z) ** 2 < one.r ** 2);
  };
}
