// The meadow's map: at each point of the terrain's grid, how much of the ground is grass. Landfall's cover store
// (src/landfall/populations.ts, meadowCoverProgram; shaders.ts, rockCover), worked out once a terrain with Landfall's
// own field, hash and trunks. The grass stops where the coast, the river, the snow, a small rock or a tree's roots stop
// it, and the bare ground, the small stones and the flowers all read that here. This is a worker: half a million points.
import { evalField, type Node, standsWhere } from '../landfall/field.ts';
import { hash3, STREAM, streamSalt } from '../landfall/hash.ts';
import { type Plant, ROOTS, trunkOf } from '../landfall/trees.ts';
// @ts-expect-error (Arising's own modules are JavaScript, checked by tsconfig.arising.json)
import { ground } from './ground.js';
// @ts-expect-error (the same)
import { columns, du, r0, readLayout, rings, sea } from './radial.js';
import { standing } from './standing.ts';

/** metres: grass keeps this far off the water */
const RIVER_MARGIN = 0.65;
/** numbers a point holds */
export const CHANNELS = 4;

interface Asked {
  layout: Float64Array;
  heights: Float32Array;
  eye: number;
  /** v8.json's meadow and snow line: where it stands (Landfall's field), its number; metres over the sea and softness */
  where: Node;
  seed: number;
  snowAt: [number, number];
  /** in Landfall's coordinates (z south) */
  rocks: { x: number; z: number; width: number }[];
  plants: Plant[];
  /** the water's level at each point of the grid, metres, as the heights are laid; none while there is no river */
  water?: Float32Array;
}
/**
 * `map`: rings + 1 wide, columns high, four shares a point, 0 to 255: the grass, the needles under the pines, the rushes
 * at the water's edge, and what the rocks take.
 */
export interface Answer {
  map: Uint8Array<ArrayBuffer>;
  ms: number;
}

const smooth = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Landfall's vnoise (hash.ts HASH), on the CPU */
function vnoise(x: number, z: number, salt: number): number {
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const [u, w] = [smooth(0, 1, x - i), smooth(0, 1, z - j)];
  const at = (a: number, b: number): number => (hash3(a, b, salt) >>> 8) / 16777216;
  return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), w);
}

export function meadowMap(asked: Asked): Uint8Array<ArrayBuffer> {
  const { heights, where, seed, snowAt, water } = asked;
  const wide = rings + 1;
  const count = wide * columns;
  for (const [name, given] of Object.entries({ heights, water }))
    if (given && given.length !== count)
      throw new Error(`the meadow's map: ${name} has ${given.length} numbers; the terrain's grid has ${count} points`);
  const field = standsWhere(where);
  const radius = Float64Array.from({ length: wide }, (_, i) => r0 * Math.expm1(i * du));
  const way = Array.from({ length: columns }, (_, j) => [Math.cos(j * du), Math.sin(j * du)] as const);
  /** visit every point of the grid within `reach` metres of (x, z), with its distance */
  function near(x: number, z: number, reach: number, visit: (at: number, distance: number) => void): void {
    const away = Math.hypot(x, z);
    const ringOf = (r: number): number => Math.log1p(Math.max(0, r) / r0) / du;
    const last = Math.min(rings, Math.floor(ringOf(away + reach)));
    const middle = Math.round(Math.atan2(z, x) / du);
    const half = away > reach ? Math.ceil(Math.asin(reach / away) / du) : columns;
    const from = 2 * half + 1 < columns ? -half : 0;
    const to = 2 * half + 1 < columns ? half : columns - 1;
    for (let i = Math.ceil(ringOf(away - reach)); i <= last; i++)
      for (let o = from; o <= to; o++) {
        const j = (((middle + o) % columns) + columns) % columns;
        const [c, s] = way[j] as readonly [number, number];
        const d = Math.hypot((radius[i] as number) * c - x, (radius[i] as number) * s - z);
        if (d < reach) visit(j * wide + i, d);
      }
  }
  // a small rock keeps the grass a width and a half off, thinning; a large one only from inside it
  const rocks = new Float32Array(count);
  for (const { x, z, width } of asked.rocks) {
    const [from, to] = width < 1 ? [0.5, 1.7] : [0.35, 0.5];
    near(x, z, to * width, (at, d) => {
      rocks[at] = Math.max(rocks[at] as number, 1 - smooth(from, to, d / width));
    });
  }
  // little stands over a tree's roots, and a pine sheds needles beyond them
  const left = new Float32Array(count).fill(1);
  const needles = new Float32Array(count);
  for (const plant of standing(asked.plants, ground(heights, asked.eye))) {
    const reach = ROOTS * trunkOf(plant);
    if (reach <= 0) continue;
    const pine = plant.kind === 'tree' && plant.habit === 'pine';
    near(plant.x, plant.z, (pine ? 6 : 2) * reach, (at, d) => {
      if (pine) needles[at] = Math.max(needles[at] as number, 1 - smooth(0.8, 6, d / reach));
      if (d < 2 * reach) left[at] = Math.min(left[at] as number, mix(0.12, 1, smooth(0.5, 1.5, d / reach)));
    });
  }
  const map = new Uint8Array(count * CHANNELS);
  const patch = streamSalt(seed, STREAM.MEADOW_PATCH);
  const clump = streamSalt(seed, STREAM.MEADOW_DENSITY_B);
  const share = (x: number): number => Math.round(255 * Math.min(1, Math.max(0, x)));
  for (let j = 0; j < columns; j++)
    for (let i = 0; i < wide; i++) {
      const at = j * wide + i;
      const h = heights[i * columns + j] as number;
      const [c, s] = way[j] as readonly [number, number];
      const [x, z] = [(radius[i] as number) * c, (radius[i] as number) * s];
      const bank = h - (water ? (water[i * columns + j] as number) : sea);
      const high = 1 - smooth(snowAt[0] * (1 - snowAt[1]), snowAt[0], h - sea);
      let cover = h >= sea ? high * (1 - (rocks[at] as number)) : 0;
      if (cover > 0) cover *= smooth(0.3 * RIVER_MARGIN, 1.4 * RIVER_MARGIN, bank);
      if (cover > 0) cover *= smooth(-2, 1, evalField(field, [x, z]));
      // short turf in scattered openings
      const lush = vnoise(x * 0.115, z * 0.115, patch);
      cover *= mix(0.71, 1, smooth(0.1, 0.43, lush)) * (left[at] as number);
      let litter = needles[at] as number;
      litter = smooth(0.08, 0.93, litter + (lush - 0.5) * 0.26 * litter);
      // rushes in small clumps on the damp margin
      let rush = smooth(0.05, 0.24, bank) * (1 - smooth(0.53, 1.18, bank));
      if (rush > 0) rush *= smooth(0.36, 0.58, vnoise(x * 0.81, z * 0.81, clump));
      cover = Math.min(1, Math.max(cover, rush * cover * 2.5)) * (1 - 0.89 * litter);
      map.set([share(cover), share(litter), share(rush), share(rocks[at] as number)], at * CHANNELS);
    }
  return map;
}

self.onmessage = (event: MessageEvent<Asked>) => {
  const start = performance.now();
  readLayout(event.data.layout);
  const map = meadowMap(event.data);
  const answer: Answer = { map, ms: performance.now() - start };
  self.postMessage(answer, { transfer: [map.buffer] });
};
