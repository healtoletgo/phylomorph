// The plants' shapes, made by Landfall's own code (src/landfall/trees.ts): every plant is a list of pieces that face the
// Eye, sorted once, the farthest first. This is a worker: a forest takes seconds. plants.js sends it the plants and the
// land's heights; it answers with the pieces laid out for the shader, and the leaves' pictures.

import type { Look } from '../language/eval.ts';
import { formChance, hash3, STREAM, streamSalt } from '../language/hash.ts';
// @ts-expect-error (Arising's own modules are JavaScript, checked by tsconfig.arising.json)
import { ground } from './ground.js';
import {
  addLimbs,
  type Broad,
  byDistance,
  crownOf,
  drawPicture,
  PICTURES,
  type Piece,
  plantOf,
  type Said,
  SIDE,
  sizeAt,
  startsOf,
  tallEnough,
} from './plant-shapes.ts';
// @ts-expect-error (the same)
import { NOBODY } from './plants-wgsl.js';
// @ts-expect-error (the same)
import { readLayout } from './radial.js';
import { type Given, type Ground, type Shown, standing, withLooks } from './standing.ts';

/** what each piece is drawn from: 3 + 3 + 4 + 2 + 3 + 1 numbers */
const PIECE_FLOATS = 16;
/** steps in the time of a plant's growth, 0 to 1, that a piece's birth is kept in */
const AGES = 8191;
export interface Laid {
  /** the farthest plant first, and in it the farthest piece first; and which of them are wood */
  pieces: Float32Array<ArrayBuffer>;
  first: Uint32Array;
  wood: Uint32Array<ArrayBuffer>;
  firstWood: Uint32Array;
  /** 4 numbers a limb: its base; 64 x how many limbs back what it grows from is, plus its length */
  limbs: Float32Array<ArrayBuffer>;
  /** the plant each limb is of */
  owners: Uint32Array<ArrayBuffer>;
  /** the broad leaves, each with its plant and what it says */
  broad: (Broad & Said & { plant: number })[];
  /** each plant's foot and height; its crown's middle over the foot and radii, and the first of its matters; its trunk's radius, whether it is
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

/** Room for pieces as plants.js reads them, that grows as they come. */
class Packed {
  data = new Float32Array(PIECE_FLOATS * 65536);
  // (the picture's number, and when the piece starts and is done, share one word: plants-wgsl.js, bornAt)
  words = new Uint32Array(this.data.buffer);
  count = 0;
  /** @param plant its number @param limb the number of the first of its plant's limbs */
  add(p: Piece, plant: number, limb: number): void {
    const k = PIECE_FLOATS * this.count++;
    if (k === this.data.length) {
      const more = new Float32Array(2 * k);
      more.set(this.data);
      this.data = more;
      this.words = new Uint32Array(more.buffer);
    }
    const { data } = this;
    const { at, way, on, grows } = p;
    for (let n = 0; n < 3; n++) {
      data[k + n] = at[n] as number;
      data[k + 3 + n] = way[n] as number;
      data[k + 12 + n] = on[n] as number;
    }
    data[k + 6] = p.w0;
    data[k + 7] = p.w1;
    this.words[k + 8] = (p.picture + 2 + 32 * age(grows[0]) + 32 * (AGES + 1) * age(grows[1])) >>> 0;
    data[k + 9] = p.phase;
    data[k + 10] = plant;
    data[k + 11] = p.limb >= 0 ? p.limb + limb : p.limb;
    // (its bark and its matter share a number with how far along it is: plants-wgsl.js, barkOf)
    data[k + 15] = (p.along % 64) + 64 * p.bark + 256 * p.matter;
  }
  whole(): Float32Array<ArrayBuffer> {
    return this.data.slice(0, PIECE_FLOATS * this.count);
  }
}
const age = (share: number): number => Math.round(Math.min(1, Math.max(0, Math.fround(share))) * AGES);

/** Each limb's plant, from the pieces on it and on the limbs that grow from it (NOBODY: none are left). */
function ownersOf(limbs: ArrayLike<number>, pieces: Float32Array, leaves: Laid['broad']): Uint32Array<ArrayBuffer> {
  const owners = new Uint32Array(Math.max(1, limbs.length / 4)).fill(NOBODY);
  for (let at = 0; at < pieces.length; at += PIECE_FLOATS) {
    const limb = pieces[at + 11] as number;
    if (limb >= 0) owners[limb] = pieces[at + 10] as number;
  }
  for (const { limb, plant } of leaves) owners[limb] = plant;
  // (what a limb grows from comes before it)
  for (let limb = owners.length - 1; limb > 0; limb--) {
    const back = Math.floor((limbs[4 * limb + 3] ?? 0) / 64);
    if (back > 0 && owners[limb] !== NOBODY) owners[limb - back] = owners[limb] as number;
  }
  return owners;
}

/** What a plant's number gives what draws it, whatever stands beside it: its chance, where in its bark's picture it
 * begins, and what the patches on its bark are drawn by (a whole number that a float holds). */
function ownOf(number: number): number[] {
  const bark = streamSalt(number | 0, STREAM.TREE_BARK);
  const begins = [0, 1].map((k) => (hash3(bark, k, 0) >>> 8) / 16777216);
  return [formChance(number), ...begins, bark >>> 8];
}
/** The plants that stand on this land, those of one share with their pieces. */
function layPlants(plants: readonly Given[], land: Ground, { at, of }: Asked['share']): Laid {
  let [hidden, turn] = [0, 0];
  const order = byDistance(standing(plants, land));
  const [first, firstWood] = [new Uint32Array(order.length + 1), new Uint32Array(order.length + 1)];
  const reach = new Float32Array(2 * order.length);
  const pieces = new Packed();
  const wood: number[] = [];
  const limbs: number[] = [];
  const leaves: Laid['broad'] = [];
  for (const [i, t] of order.entries()) {
    if (turn++ % of === at) {
      const wide = 0.6 * t.width + 0.15 * t.height;
      if (!tallEnough(t) && land.hides(t.foot[0], -t.foot[2], wide, t.foot[1] + 1.1 * t.height)) hidden++;
      else {
        const built = plantOf(t);
        const base = limbs.length / 4;
        addLimbs(limbs, built.limbs);
        for (const one of built.leaves)
          leaves.push({ ...one, ...t.leaves?.[one.said], limb: base + one.limb, plant: i });
        for (const p of built.pieces) {
          if (p.picture < 0) wood.push(pieces.count);
          pieces.add(p, i, base);
        }
        reach.set([built.out, built.up], 2 * i);
      }
    }
    first[i + 1] = pieces.count;
    firstWood[i + 1] = wood.length;
  }
  const data = pieces.whole();
  const starts = startsOf(order);
  return {
    pieces: data,
    first,
    wood: Uint32Array.from(wood),
    firstWood,
    limbs: limbs.length ? new Float32Array(limbs) : new Float32Array(4),
    owners: ownersOf(limbs, data, leaves),
    broad: leaves,
    plants: Float32Array.from(
      // (what stands is what was asked for, with its foot: standing.ts)
      (order as ((typeof order)[number] & { matters: number })[]).flatMap((t, i) => {
        const drawn = first[i] === first[i + 1] ? 0 : 1;
        return [...t.foot, t.height, ...crownOf(t), t.matters, t.trunkWidth / 2, drawn, 1, 1, ...ownOf(t.number)];
      }),
    ),
    reach,
    starts,
    late: starts.reduce((most, x) => Math.max(most, x), 0),
    sizes: Float32Array.from({ length: 4097 }, (_, i) => sizeAt(i / 4096)),
    hidden,
  };
}

/** The leaves' pictures, each a shoot that grows up from the middle of its bottom edge (trees.ts, drawPicture), and their
 * outlines, one after another. */
function foliage(): { leaves: ImageBitmap[]; outlines: Float32Array } {
  const outlines: number[] = [];
  const leaves = Array.from({ length: PICTURES }, (_, i) => {
    const canvas = new OffscreenCanvas(SIDE, SIDE);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error("The leaves' pictures: the browser gave no 2D canvas. Reload the page.");
    drawPicture(context, i);
    outlines.push(...outlineOf(context.getImageData(0, 0, SIDE, SIDE).data, i));
    return canvas.transferToImageBitmap();
  });
  return { leaves, outlines: new Float32Array(outlines) };
}

/** The least shape of eight sides (upright, level and slanting) round what is painted of a picture: its corners, 0 to 1
 * across and down, in the order a strip of triangles takes them. */
function outlineOf(data: Uint8ClampedArray, picture: number): number[] {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  // the least and the most of across + down, and of across - down
  let [least, most, under, over] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let y = 0; y < SIDE; y++) {
    let first = 0;
    while (first < SIDE && data[4 * (y * SIDE + first) + 3] === 0) first++;
    if (first === SIDE) continue;
    let last = SIDE - 1;
    while (data[4 * (y * SIDE + last) + 3] === 0) last--;
    // (a pixel is as wide as it is: its far edges are one on)
    left = Math.min(left, first);
    right = Math.max(right, last + 1);
    top = Math.min(top, y);
    bottom = y + 1;
    least = Math.min(least, first + y);
    most = Math.max(most, last + y + 2);
    under = Math.min(under, first - y - 1);
    over = Math.max(over, last + 1 - y);
  }
  if (right < left) throw new Error(`Leaf picture ${picture} is empty: nothing was painted on it.`);
  const corners = [
    [right, most - right],
    [most - bottom, bottom],
    [right, right - over],
    [bottom + under, bottom],
    [top + over, top],
    [left, left - under],
    [least - top, top],
    [left, least - left],
  ];
  return corners.flat().map((x) => x / SIDE);
}

/** what plants.js asks for: the plants as the scene has them, and the land they stand on (radial.js, shape.js) */
interface Asked {
  plants: Shown[];
  looks: Look[];
  layout: Float64Array;
  heights: Float32Array;
  eye: number;
  /** the river's level at each point of the grid (water-store.js) */
  water: Float32Array;
  /** which plants are this worker's: each `of`-th of them in the order they are laid, from `at` */
  share: { at: number; of: number };
  /** whether to paint the leaves too */
  pictures: boolean;
}
export interface Answer {
  /** every plant keeps its place in it; another worker's has no pieces (plants-laid.js joins them) */
  laid: Laid;
  /** when asked for */
  foliage?: { leaves: ImageBitmap[]; outlines: Float32Array };
  ms: number;
}
self.onmessage = (event: MessageEvent<Asked>) => {
  const start = performance.now();
  const { plants, looks, layout, heights, eye, water, share, pictures: paints } = event.data;
  readLayout(layout);
  const laid = layPlants(withLooks(plants, looks), ground(heights, eye, water), share);
  const pictures = paints ? foliage() : undefined;
  const answer: Answer = { laid, ...(pictures && { foliage: pictures }), ms: performance.now() - start };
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
    ...(pictures ? [pictures.outlines] : []),
  ];
  const transfer = [...arrays.map((a) => a.buffer as ArrayBuffer), ...(pictures?.leaves ?? [])];
  self.postMessage(answer, { transfer });
};
