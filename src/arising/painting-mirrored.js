// @ts-check
// What stands on the land, upside down as still water shows it, in one small picture of every direction: laid once, when the painting
// is, for the Eye stays where it is. The water breaks it into strokes (painting-wgsl.js, mirroredAt), and that asks for nothing new here.
import { ROUND, rowAt, SHEETS } from './painting-cut.js';
import { SEEN } from './plant-looks.ts';

/** bearings round, and rows down from the horizon to MIRROR_LOW under it, as the facings' rows go */
export const [MIRROR_ROUND, MIRROR_HIGH, MIRROR_LOW] = [2048, 128, -1.2];
const [LOW, LEVEL] = [rowAt(MIRROR_LOW), rowAt(0)];
/** the angle over the horizon of each row, found by halves: rowAt only rises */
const ANGLES = Array.from({ length: MIRROR_HIGH }, (_, j) => {
  const row = LOW + ((j + 0.5) / MIRROR_HIGH) * (LEVEL - LOW);
  let [a, b] = [MIRROR_LOW, 0];
  for (let i = 0; i < 30; i++) [a, b] = rowAt((a + b) / 2) < row ? [(a + b) / 2, b] : [a, (a + b) / 2];
  return Math.tan(a);
});

/** How high the water lies that is before a place, from the Eye's height, metres; null: there is none.
 * @param {Float32Array} water (painting-cut.js) @param {number} bearing 0 to 1 @param {number} sheet the one the place is on */
function levelBefore(water, bearing, sheet) {
  for (let k = Math.min(sheet, SHEETS - 1); k >= 0; k--) {
    const at = 4 * (k * ROUND + (Math.floor(bearing * ROUND) % ROUND));
    if (water[at + 1] > water[at]) return water[at + 2];
  }
  return null;
}

/** @typedef {{foot: number[], before: number, box: number[], colourAt: (aside: number, up: number) => number[] | null}} Stands what
 * stands somewhere, laid flat there: its foot from the Eye (east, up, north), how many sheets are before it, and its colour at a place, metres
 * from its foot */

/** @param {Stands[]} all the farthest first @param {Float32Array} water @returns {Uint8Array<ArrayBuffer>} four numbers a place, the lowest row first:
 * the root of its colour, and whether anything is there */
export function mirrored(all, water) {
  const out = new Uint8Array(4 * MIRROR_ROUND * MIRROR_HIGH);
  for (const { foot, before, box, colourAt } of all) {
    const far = Math.hypot(foot[0], foot[2]);
    const middle = Math.atan2(foot[0], foot[2]) / (2 * Math.PI) + 1;
    const columnOf = (/** @type {number} */ aside) =>
      (middle + Math.atan(aside / far) / (2 * Math.PI)) * MIRROR_ROUND - 0.5;
    for (let c = Math.ceil(columnOf(box[0])); c <= columnOf(box[2]); c++) {
      const bearing = ((c + 0.5) / MIRROR_ROUND) % 1;
      const level = levelBefore(water, bearing, before);
      if (level === null) continue;
      const off = ((c + 0.5) / MIRROR_ROUND - middle) * 2 * Math.PI;
      const aside = far * Math.tan(off);
      for (let j = 0; j < MIRROR_HIGH; j++) {
        const up = 2 * level - (ANGLES[j] * far) / Math.cos(off) - foot[1];
        if (up < box[1] || up > box[3]) continue;
        const colour = colourAt(aside, up);
        if (!colour) continue;
        const at = 4 * (j * MIRROR_ROUND + (c % MIRROR_ROUND));
        out.set([...colour.map((x) => Math.round(255 * Math.sqrt(Math.min(1, x)))), 255], at);
      }
    }
  }
  return out;
}

/** A tree's leaves or its wood, as they are mirrored. @param {any} card (painting.js, treeOf) @returns {Stands[]} */
export function treeMirrored({ foot, before, masses, leaf }) {
  const own = { foot, before };
  return masses.flatMap((/** @type {any} */ { crowns, wood }) => {
    const [back, front] = crowns.map((/** @type {any} */ { seen, row }) => {
      const box = row(0, 0).slice(-4);
      const colourAt = (/** @type {number} */ aside, /** @type {number} */ up) => {
        const i = Math.floor(((aside - box[0]) / (box[2] - box[0])) * SEEN[0]);
        const j = Math.floor(((up - box[1]) / (box[3] - box[1])) * SEEN[1]);
        const at = 4 * (Math.min(j, SEEN[1] - 1) * SEEN[0] + Math.min(i, SEEN[0] - 1));
        if (!(seen[at] > 128)) return null;
        // (light where it is open, and cool where it is not)
        const open = Math.min(1, Math.max(0, (seen[at + 3] / 255 - 0.3) / 0.5));
        return leaf.map((/** @type {number} */ c, /** @type {number} */ k) => c * (0.35 + [0.95, 0.85, 0.5][k] * open));
      };
      return { ...own, box, colourAt };
    });
    const lines = wood.map((/** @type {any} */ row) => {
      const numbers = row(0);
      const line = Array.from({ length: (numbers.length - 12) / 4 }, (_, k) => numbers.slice(12 + 4 * k, 15 + 4 * k));
      const wide = Math.max(...line.map(([, , half]) => half));
      const box = [0, 1, 0, 1].map((k, n) => {
        const all = line.map((at) => at[k]);
        return n < 2 ? Math.min(...all) - wide * (1 - k) : Math.max(...all) + wide * (1 - k);
      });
      const colourAt = (/** @type {number} */ aside, /** @type {number} */ up) => {
        for (let k = 1; k < line.length; k++) {
          const [[ax, ay, half], [bx, by]] = [line[k - 1], line[k]];
          const t = (up - ay) / (by - ay);
          if (t >= 0 && t <= 1 && Math.abs(ax + t * (bx - ax) - aside) < half) return numbers.slice(4, 7);
        }
        return null;
      };
      return { ...own, box, colourAt };
    });
    return [back, ...lines, front];
  });
}

/** A rock, by its picture from the Eye. @param {any} card @param {Uint8Array} picture its first row the top @param {number} side
 * @returns {Stands} */
export function rockMirrored({ foot, before, half, tall, clothes }, picture, side) {
  const colourAt = (/** @type {number} */ aside, /** @type {number} */ up) => {
    const i = Math.min(side - 1, Math.floor((aside / half / 2 + 0.5) * side));
    const j = Math.min(side - 1, Math.floor((1 - up / tall) * side));
    return picture[4 * (Math.max(j, 0) * side + Math.max(i, 0)) + 3] > 128 ? clothes.slice(0, 3) : null;
  };
  return { foot, before, box: [-half, 0, half, tall], colourAt };
}
