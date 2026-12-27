// @ts-check
// Plants that lines add to those of the scene's file (reader.js). The file's are laid out once and never again: the added ones
// are laid by themselves, come after them in every list, and are drawn among them by how far they are.
import { PLANT } from './plant-looks.ts';
import { NOBODY } from './plants-wgsl.js';

const PIECE = 16; // numbers a piece; the eleventh is its plant, the twelfth its limb, or less than none

/** @typedef {Awaited<ReturnType<typeof import('./plants-laid.js').layPlants>>} Laid */

/** @template {Float32Array | Uint32Array | Uint8Array} T @param {T} a @param {T} b @returns {T} */
function joined(a, b) {
  const out = /** @type {T} */ (new /** @type {any} */ (a.constructor)(a.length + b.length));
  out.set(a);
  out.set(b, a.length);
  return out;
}
/** Where each plant's own start, with those of the added after the file's. @param {Uint32Array} a @param {Uint32Array} b */
const firsts = (a, b) =>
  joined(
    a,
    b.subarray(1).map((x) => x + a[a.length - 1]),
  );
const farOf = (/** @type {Float32Array} */ plants, /** @type {number} */ i) =>
  Math.hypot(...plants.subarray(i * PLANT, i * PLANT + 3));

/** Both together: what each plant is, and the added ones' pieces, wood and limbs, to go after the file's on the card.
 * @param {Laid} file its own `plants` are as they were laid @param {Laid} more */
export function together(file, more) {
  const [count, limbs, start] = [file.behind.length, file.limbs.length / 4, file.all.first[file.behind.length]];
  const data = more.all.data.slice();
  for (let at = 0; at < data.length; at += PIECE) {
    data[at + 10] += count;
    if (data[at + 11] >= 0) data[at + 11] += limbs;
  }
  return {
    ...{ count, late: file.late, sizes: file.sizes },
    plants: joined(file.plants, more.plants),
    reach: joined(file.reach, more.reach),
    starts: joined(file.starts, more.starts),
    behind: joined(file.behind, more.behind),
    first: firsts(file.all.first, more.all.first),
    firstWood: firsts(file.wood.first, more.wood.first),
    owners: joined(
      file.owners,
      more.owners.map((plant) => (plant === NOBODY ? NOBODY : plant + count)),
    ),
    broad: [...file.broad, ...more.broad.map((one) => ({ ...one, plant: one.plant + count, limb: one.limb + limbs }))],
    ceiling: Math.max(file.ceiling, more.ceiling),
    /** the first of the file's plants that is nearer than each added one: it is drawn before that */
    before: Array.from({ length: more.behind.length }, (_, i) => {
      const far = farOf(more.plants, i);
      let [low, high] = [0, count];
      while (low < high) {
        const middle = (low + high) >> 1;
        if (farOf(file.plants, middle) > far) low = middle + 1;
        else high = middle;
      }
      return low;
    }),
    more: { pieces: data, wood: more.wood.numbers.map((n) => n + start), limbs: more.limbs },
  };
}

/** The runs of plants in view with the added ones, which come last, moved to where they stand in the order.
 * @param {number[][]} runs [from, to) @param {number} count how many are the file's @param {number[]} before */
export function inOrder(runs, count, before) {
  /** @type {number[][]} */
  const own = [];
  /** @type {number[]} */
  const added = [];
  for (const [a, b] of runs) {
    if (a < count) own.push([a, Math.min(b, count)]);
    for (let i = Math.max(a, count); i < b; i++) added.push(i);
  }
  /** @type {number[][]} */
  const out = [];
  // (the added are the farthest first too)
  for (let [a, b] of own) {
    while (added.length > 0 && before[added[0] - count] < b) {
      const at = Math.max(a, before[added[0] - count]);
      if (at > a) out.push([a, at]);
      const i = /** @type {number} */ (added.shift());
      out.push([i, i + 1]);
      a = at;
    }
    if (b > a) out.push([a, b]);
  }
  return [...out, ...added.map((i) => [i, i + 1])];
}
