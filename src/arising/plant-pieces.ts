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
  type Standing,
  tallEnough,
} from '../landfall/trees.ts';
// @ts-expect-error (Arising's own modules are JavaScript, checked by tsconfig.arising.json; Ground below is what is used)
import { ground } from './ground.js';
// @ts-expect-error (the same)
import { readLayout, sea } from './radial.js';

/** The land's own rules for where a plant stands (src/landfall/scene.ts, plantTrees). */
const TREE_LINE = 1386; // metres over the sea
interface Ground {
  eye: number;
  height: (east: number, north: number) => number;
  hides: (east: number, north: number, reach: number, top: number) => boolean;
}
/** what each piece is drawn from: 3 + 3 + 4 + 2 + 3 + 1 numbers */
const PIECE_FLOATS = 16;
export interface Laid {
  /** the farthest plant first, and in it the farthest piece first; the solid wood among them again on its own */
  pieces: Float32Array<ArrayBuffer>;
  first: Uint32Array;
  wood: Float32Array<ArrayBuffer>;
  firstWood: Uint32Array;
  /** 4 numbers a limb: its base; 64 x how many limbs back what it grows from is, plus its length */
  limbs: Float32Array<ArrayBuffer>;
  /** each plant's foot and height; its crown's middle over the foot, radii and leaves */
  plants: Float32Array<ArrayBuffer>;
  /** how far each plant comes: out from its foot, and up */
  reach: Float32Array;
  hidden: number;
}

function standing(plants: readonly Plant[], land: Ground): Standing[] {
  // (Landfall's z runs south)
  const height = (x: number, z: number): number => land.height(x, -z);
  const out: Standing[] = [];
  for (const p of plants) {
    const { x, z } = p;
    const s = Math.max(1, 0.02 * Math.hypot(x, z));
    const steep = Math.hypot(height(x + s, z) - height(x - s, z), height(x, z + s) - height(x, z - s));
    if (steep >= 2 * s) continue; // (45 degrees)
    const h = height(x, z);
    const over = h - sea;
    if (p.kind === 'tree' ? over <= 0.5 || over >= TREE_LINE : over <= 0.1) continue;
    out.push({
      ...p,
      foot: [x, h - land.eye, z],
      slope: [(height(x + 1, z) - height(x - 1, z)) / 2, (height(x, z + 1) - height(x, z - 1)) / 2],
    });
  }
  return out;
}

/** a plant's pieces without what a grown one has shed, as plants.js reads them */
function packed(from: Float32Array, first: Uint32Array): { data: Float32Array<ArrayBuffer>; first: Uint32Array } {
  const kept = new Uint32Array(first.length);
  const data = new Float32Array((from.length / PIECE) * PIECE_FLOATS);
  let n = 0;
  for (let plant = 0; plant + 1 < first.length; plant++) {
    for (let i = first[plant] as number; i < (first[plant + 1] as number); i++) {
      const at = i * PIECE;
      if ((from[at + 17] as number) < 2) continue;
      data.set(from.subarray(at, at + 15), n * PIECE_FLOATS);
      data[n * PIECE_FLOATS + 15] = from[at + 19] as number;
      n++;
    }
    kept[plant + 1] = n;
  }
  return { data: data.slice(0, n * PIECE_FLOATS), first: kept };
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
  return {
    pieces: pieces.data,
    first: pieces.first,
    wood: wood.data,
    firstWood: wood.first,
    limbs: made.limbs.length ? new Float32Array(made.limbs) : new Float32Array(4),
    plants: Float32Array.from(made.order.flatMap((t) => [...t.foot, t.height, ...crownOf(t), leavesOf(t)])),
    reach: made.reach,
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
}
export interface Answer {
  laid: Laid;
  leaves: ImageBitmap[];
  ms: number;
}
self.onmessage = (event: MessageEvent<Asked>) => {
  const start = performance.now();
  const { plants, layout, heights, eye } = event.data;
  readLayout(layout);
  const laid = layPlants(plants, ground(heights, eye));
  const leaves = foliage();
  const answer: Answer = { laid, leaves, ms: performance.now() - start };
  const arrays = [laid.pieces, laid.first, laid.wood, laid.firstWood, laid.limbs, laid.plants, laid.reach];
  self.postMessage(answer, { transfer: [...arrays.map((a) => a.buffer as ArrayBuffer), ...leaves] });
};
