// @ts-check
// The plants' pieces, worked out by several workers at once and joined: each lays every n-th plant (plant-pieces.ts).

import { ground } from './ground.js';
import { PLANT } from './plant-looks.ts';
import { NOBODY } from './plants-wgsl.js';
import { ask } from './worker.js';

const PIECE = 16; // numbers a piece (plants-wgsl.js, Piece); the twelfth: its limb, or less than none
/** workers at most: past it each gains less than its own start costs */
const MOST = 4;

/** Each plant's numbers from the one worker that laid it. @param {Float32Array[]} parts @param {number} each */
function dealt(parts, each) {
  const out = Float32Array.from(parts[0]);
  const count = out.length / each;
  for (let i = 0; i < count; i++) {
    const part = parts[i % parts.length];
    for (let k = i * each; k < (i + 1) * each; k++) out[k] = part[k];
  }
  return out;
}

/** The pieces of the plants that some view can show, a plant after another: the others would only fill the GPU.
 * @param {{data: Float32Array, first: Uint32Array}[]} parts one a worker @param {Uint8Array} behind
 * @param {number[]} limbs where each worker's limbs start among them all */
function shownOnes(parts, behind, limbs) {
  const count = behind.length;
  const first = new Uint32Array(count + 1);
  for (let i = 0; i < count; i++) {
    const own = parts[i % parts.length].first;
    first[i + 1] = first[i] + (behind[i] ? 0 : own[i + 1] - own[i]);
  }
  const data = new Float32Array(PIECE * first[count]);
  for (let i = 0; i < count; i++) {
    if (first[i + 1] === first[i]) continue;
    const part = parts[i % parts.length];
    data.set(part.data.subarray(PIECE * part.first[i], PIECE * part.first[i + 1]), PIECE * first[i]);
    const base = limbs[i % parts.length];
    if (base === 0) continue;
    for (let limb = PIECE * first[i] + 11; limb < PIECE * first[i + 1]; limb += PIECE)
      if (data[limb] >= 0) data[limb] += base;
  }
  return { data, first };
}

/** Which of the shown pieces are wood, a plant after another, by their numbers among them all.
 * @param {{wood: Uint32Array, firstWood: Uint32Array, first: Uint32Array}[]} parts one a worker @param {Uint8Array} behind
 * @param {Uint32Array} shown where each plant's shown pieces start */
function woodOf(parts, behind, shown) {
  const first = new Uint32Array(behind.length + 1);
  for (let i = 0; i < behind.length; i++) {
    const own = parts[i % parts.length].firstWood;
    first[i + 1] = first[i] + (behind[i] ? 0 : own[i + 1] - own[i]);
  }
  const numbers = new Uint32Array(first[behind.length]);
  for (let i = 0; i < behind.length; i++) {
    const part = parts[i % parts.length];
    const from = part.firstWood[i];
    for (let k = first[i]; k < first[i + 1]; k++)
      numbers[k] = part.wood[from + k - first[i]] - part.first[i] + shown[i];
  }
  return { numbers, first };
}

/** Which plants nearer land hides whole, from the fixed Eye and so in every view, and the highest the others stand (radians).
 * @param {{plants: Float32Array, reach: Float32Array}} laid @param {import('./ground.js').Ground} land */
function hiding({ plants, reach }, land) {
  const behind = new Uint8Array(plants.length / PLANT);
  let ceiling = 0;
  for (let i = 0; i < behind.length; i++) {
    const [x, y, z, height] = plants.subarray(i * PLANT, i * PLANT + 4);
    if (plants[i * PLANT + 9] === 0) continue;
    const [out, up] = reach.subarray(2 * i, 2 * i + 2);
    // (with room for the wind)
    const sway = 0.02 * height;
    behind[i] = land.hides(x, -z, out + sway, y + up + sway) ? 1 : 0;
    if (behind[i]) continue;
    ceiling = Math.max(ceiling, Math.atan2(y + 1.05 * up, Math.max(Math.hypot(x, z) - out, 0.01)));
  }
  return { behind, ceiling };
}

/**
 * Every plant that stands on this land, the farthest first.
 * @param {{plants: any[], looks: import('../language/eval.ts').Look[], layout: ArrayLike<number>, heights: Float32Array, eye: number, water: Float32Array}} asked
 * @param {{few?: boolean}} [how] `few`: one worker does, and the leaves' pictures are there already
 */
export async function layPlants(asked, { few = false } = {}) {
  const of = few ? 1 : Math.max(1, Math.min(MOST, navigator.hardwareConcurrency - 1));
  const answers = await Promise.all(
    Array.from({ length: of }, (_, at) =>
      ask('plant-pieces', 'Laying out the plants', {
        ...asked,
        share: { at, of },
        pictures: at === 0 && !few,
      }),
    ),
  );
  const parts = answers.map(({ laid }) => laid);
  const plants = dealt(
    parts.map((part) => part.plants),
    PLANT,
  );
  const reach = dealt(
    parts.map((part) => part.reach),
    2,
  );
  const { behind, ceiling } = hiding({ plants, reach }, ground(asked.heights, asked.eye));
  let held = 0;
  const bases = parts.map((part) => {
    held += part.owners.length;
    return held - part.owners.length;
  });
  const limbs = new Float32Array(4 * held);
  // (a limb out of sight need not swing)
  const owners = new Uint32Array(held);
  for (const [k, part] of parts.entries()) {
    limbs.set(part.limbs, 4 * bases[k]);
    for (const [i, plant] of part.owners.entries()) owners[bases[k] + i] = behind[plant] ? NOBODY : plant;
  }
  const { starts, late, sizes } = parts[0];
  const all = shownOnes(
    parts.map(({ pieces: data, first }) => ({ data, first })),
    behind,
    bases,
  );
  return {
    ...{ plants, reach, starts, late, sizes, limbs, owners, behind, ceiling },
    broad: parts.flatMap((part, k) =>
      part.broad.filter(({ plant }) => !behind[plant]).map((one) => ({ ...one, limb: one.limb + bases[k] })),
    ),
    all,
    wood: woodOf(parts, behind, all.first),
    hidden: parts.reduce((sum, part) => sum + part.hidden, 0),
    ...answers[0].foliage,
    ms: Math.max(...answers.map((answer) => answer.ms)),
  };
}
