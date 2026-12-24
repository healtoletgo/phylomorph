// The plants' shapes, made by Landfall's own code (src/landfall/trees.ts): every plant is a list of pieces that face the
// Eye, sorted once, the farthest first. This is a worker: a forest takes seconds. plants.js sends it the plants and the
// land's heights; it answers with the pieces laid out for the shader, and the leaves' pictures.
import {
  crownOf,
  drawPicture,
  leavesOf,
  PICTURES,
  PIECE,
  type Plant,
  piecesOf,
  SIDE,
  sizeAt,
  startsOf,
  tallEnough,
  trunkOf,
} from '../landfall/trees.ts';
// @ts-expect-error (Arising's own modules are JavaScript, checked by tsconfig.arising.json)
import { ground } from './ground.js';
// @ts-expect-error (the same)
import { NOBODY } from './plants-wgsl.js';
// @ts-expect-error (the same)
import { readLayout } from './radial.js';
import { type Ground, standing } from './standing.ts';

/** what each piece is drawn from: 3 + 3 + 4 + 2 + 3 + 1 numbers */
const PIECE_FLOATS = 16;
/** steps in the time of a plant's growth, 0 to 1, that a piece's birth is kept in */
const AGES = 8191;
export interface Laid {
  /** the farthest plant first, and in it the farthest piece first; the solid wood among them again on its own */
  pieces: Float32Array<ArrayBuffer>;
  first: Uint32Array;
  wood: Float32Array<ArrayBuffer>;
  firstWood: Uint32Array;
  /** 4 numbers a limb: its base; 64 x how many limbs back what it grows from is, plus its length */
  limbs: Float32Array<ArrayBuffer>;
  /** the plant each limb is of */
  owners: Uint32Array<ArrayBuffer>;
  /** each plant's foot and height; its crown's middle over the foot, radii and leaves; its trunk's radius, whether it is
   * drawn, the share of its leaves that are out, how tall it has grown */
  plants: Float32Array<ArrayBuffer>;
  /** how far each plant comes: out from its foot, and up */
  reach: Float32Array;
  /** how far behind the first each plant starts to grow, as a share of the time one takes, and the most of them */
  starts: Float32Array;
  late: number;
  /** how tall a plant is at each step of its growth, from none to all, as a share of its height */
  sizes: Float32Array;
  hidden: number;
}

/** a plant's pieces without what a grown one has shed, as plants.js reads them */
function packed(from: Float32Array, first: Uint32Array): { data: Float32Array<ArrayBuffer>; first: Uint32Array } {
  const kept = new Uint32Array(first.length);
  const data = new Float32Array((from.length / PIECE) * PIECE_FLOATS);
  // (the picture's number, and when the piece starts and is done, share one word: plants-wgsl.js, bornAt)
  const words = new Uint32Array(data.buffer);
  const age = (at: number): number => Math.round(Math.min(1, Math.max(0, from[at] as number)) * AGES);
  let n = 0;
  for (let plant = 0; plant + 1 < first.length; plant++) {
    for (let i = first[plant] as number; i < (first[plant + 1] as number); i++) {
      const at = i * PIECE;
      if ((from[at + 17] as number) < 2) continue;
      data.set(from.subarray(at, at + 15), n * PIECE_FLOATS);
      data[n * PIECE_FLOATS + 15] = from[at + 19] as number;
      words[n * PIECE_FLOATS + 8] =
        ((from[at + 8] as number) + 2 + 32 * age(at + 15) + 32 * (AGES + 1) * age(at + 16)) >>> 0;
      n++;
    }
    kept[plant + 1] = n;
  }
  return { data: data.slice(0, n * PIECE_FLOATS), first: kept };
}

/** Each limb's plant, from the pieces on it and on the limbs that grow from it (NOBODY: none are left). */
function ownersOf(limbs: ArrayLike<number>, pieces: Float32Array): Uint32Array<ArrayBuffer> {
  const owners = new Uint32Array(Math.max(1, limbs.length / 4)).fill(NOBODY);
  for (let at = 0; at < pieces.length; at += PIECE_FLOATS) {
    const limb = pieces[at + 11] as number;
    if (limb >= 0) owners[limb] = pieces[at + 10] as number;
  }
  // (what a limb grows from comes before it)
  for (let limb = owners.length - 1; limb > 0; limb--) {
    const back = Math.floor((limbs[4 * limb + 3] ?? 0) / 64);
    if (back > 0 && owners[limb] !== NOBODY) owners[limb - back] = owners[limb] as number;
  }
  return owners;
}

/** Every plant that stands on this land. */
function layPlants(plants: readonly Plant[], land: Ground): Laid {
  let hidden = 0;
  const made = piecesOf(standing(plants, land), (t) => {
    const wide = 0.6 * (t.kind === 'tree' ? t.crownWidth : t.width) + 0.15 * t.height;
    const gone = !tallEnough(t) && land.hides(t.foot[0], -t.foot[2], wide, t.foot[1] + 1.1 * t.height);
    if (gone) hidden++;
    return gone;
  });
  const pieces = packed(made.pieces, made.first);
  const wood = packed(made.wood, made.firstWood);
  const starts = startsOf(made.order);
  return {
    pieces: pieces.data,
    first: pieces.first,
    wood: wood.data,
    firstWood: wood.first,
    limbs: made.limbs.length ? new Float32Array(made.limbs) : new Float32Array(4),
    owners: ownersOf(made.limbs, pieces.data),
    plants: Float32Array.from(
      made.order.flatMap((t, i) => {
        const drawn = made.first[i] === made.first[i + 1] ? 0 : 1;
        return [...t.foot, t.height, ...crownOf(t), leavesOf(t), trunkOf(t), drawn, 1, 1];
      }),
    ),
    reach: made.reach,
    starts,
    late: starts.reduce((most, x) => Math.max(most, x), 0),
    sizes: Float32Array.from({ length: 4097 }, (_, i) => sizeAt(i / 4096)),
    hidden,
  };
}

/** The leaves' pictures, each a shoot that grows up from the middle of its bottom edge (trees.ts, drawPicture). */
function foliage(): ImageBitmap[] {
  return Array.from({ length: PICTURES }, (_, i) => {
    const canvas = new OffscreenCanvas(SIDE, SIDE);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error("The leaves' pictures: the browser gave no 2D canvas. Reload the page.");
    drawPicture(context, i);
    return canvas.transferToImageBitmap();
  });
}

/** what plants.js asks for: the plants as the scene has them, and the land they stand on (radial.js, shape.js) */
interface Asked {
  plants: Plant[];
  layout: Float64Array;
  heights: Float32Array;
  eye: number;
  /** the river's level at each point of the grid (water-store.js) */
  water: Float32Array;
}
export interface Answer {
  laid: Laid;
  leaves: ImageBitmap[];
  ms: number;
}
self.onmessage = (event: MessageEvent<Asked>) => {
  const start = performance.now();
  const { plants, layout, heights, eye, water } = event.data;
  readLayout(layout);
  const laid = layPlants(plants, ground(heights, eye, water));
  const leaves = foliage();
  const answer: Answer = { laid, leaves, ms: performance.now() - start };
  const arrays = [
    laid.pieces,
    laid.first,
    laid.wood,
    laid.firstWood,
    laid.limbs,
    laid.owners,
    laid.plants,
    laid.reach,
    laid.starts,
    laid.sizes,
  ];
  self.postMessage(answer, { transfer: [...arrays.map((a) => a.buffer as ArrayBuffer), ...leaves] });
};
