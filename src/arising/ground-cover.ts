// What covers the ground: the meadow's map, and the small stones laid by it.
// The map: at each point of the terrain's grid, how much of the ground is grass. Landfall's cover store
// (src/landfall/populations.ts, meadowCoverProgram; shaders.ts, rockCover), worked out once a terrain with Landfall's
// own field, hash and trunks. The grass stops where the coast, the river, a small rock or a tree's roots stop
// it (the picture takes the steep and the snowy ground off it), and the bare ground, the small stones and the flowers all
// read that here. It is worked out when the scene is compiled (scripts/arising-cover.ts): half a million points.
// The stones are placed and shaped by Landfall's own code (src/arising/stone-forms.ts); stones.js draws them.
import type { Bed, Look } from '../language/eval.ts';
import { evalField, type Node, standsWhere } from '../language/field.ts';
import { hash3, STREAM, streamSalt } from '../language/hash.ts';
import { BEDS_MOST, shareOf, TUFTS } from './beds.ts';
// @ts-expect-error (Arising's own modules are JavaScript, checked by tsconfig.arising.json)
import { ground } from './ground.js';
import { ROOTS } from './plant-shapes.ts';
// @ts-expect-error (the same)
import { columns, du, r0, rings, sea } from './radial.js';
import type { Rock } from './rock-shapes.ts';
import { type Shown, standing, withLooks } from './standing.ts';
import { form, NEAR_FINE, placeStones, VARIANTS } from './stone-forms.ts';

/** metres: grass keeps this far off the water */
const RIVER_MARGIN = 0.65;
/** numbers a point holds */
export const CHANNELS = 4;

export interface Asked {
  heights: Float32Array;
  eye: number;
  /** bellstone-estuary.json's meadow: where it stands (Landfall's field), and its number */
  where: Node;
  seed: number;
  /** the populations of flowers in it */
  beds: Omit<Bed, 'flower'>[];
  /** where the ground is steeper it is rock, radians */
  rockAt: number;
  /** in Landfall's coordinates (z south) */
  rocks: (Omit<Rock, 'color'> & { colour: Rock['color'] })[];
  plants: Shown[];
  looks: Look[];
  /** the grass is pressed down where they are, as it is round a small rock, and the small stones are out of their way */
  people: { x: number; z: number; width: number }[];
  /** the water's level at each point of the grid, metres, as the heights are laid; none while there is no river */
  water?: Float32Array;
}
/**
 * `map`: rings + 1 wide, columns high, four shares a point, 0 to 255: the grass, the needles under the pines, the rushes
 * at the water's edge, and how the land hollows there (a half: level; under it: a hollow).
 */
export interface Answer {
  map: Uint8Array<ArrayBuffer>;
  /** laid as `map` is: how whole each population of flowers is at a point, 0 to 255; nothing where there is none */
  beds: Uint8Array<ArrayBuffer>;
  stones: Stones;
  /** Landfall's table of the stones, a texel to a square of ground: nothing grows where one lies */
  table: Float32Array<ArrayBuffer>;
}

/** a stone as stone-forms.ts lays it: x, y, z, half width, slope x, slope z, turn, tone */
type Placed = [number, number, number, number, number, number, number, number];
/** The small stones: a few forms, each in a coarse and a fine mesh, and the stones that take each. */
export interface Stones {
  /** a corner's place and the way it faces, six numbers */
  corners: Float32Array<ArrayBuffer>;
  indices: Uint16Array<ArrayBuffer>;
  /** a stone: its middle on the ground from the Eye (z south) and half width; the ground's slope there, its turn, its tone */
  stones: Float32Array<ArrayBuffer>;
  /** the stones of each mesh in each wedge of the ground round the Eye, so the ones off the screen can be left out */
  draws: {
    /** as drawIndexed takes them: indices, stones, first index, first corner, first stone */
    draw: [number, number, number, number, number];
    /** what holds them, metres from the Eye: east, up and north, each from and to */
    box: [number, number, number, number, number, number];
  }[];
}

/** wedges of the ground the stones are drawn by */
const WEDGES = 16;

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
  const { heights, where, seed, water } = asked;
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
  for (const { x, z, width, small } of [
    ...asked.rocks.map((r) => ({ ...r, small: r.width < 1 })),
    ...asked.people.map((p) => ({ ...p, small: true })),
  ]) {
    const [from, to] = small ? [0.5, 1.7] : [0.35, 0.5];
    near(x, z, to * width, (at, d) => {
      rocks[at] = Math.max(rocks[at] as number, 1 - smooth(from, to, d / width));
    });
  }
  // little stands over a tree's roots, and a pine sheds needles beyond them
  const left = new Float32Array(count).fill(1);
  const needles = new Float32Array(count);
  const land = ground(heights, asked.eye, water);
  const ring = Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)] as const);
  for (const plant of standing(withLooks(asked.plants, asked.looks), land)) {
    const reach = ROOTS * 0.5 * plant.trunkWidth;
    if (reach <= 0) continue;
    const { needleLitter } = plant.look;
    near(plant.x, plant.z, (needleLitter > 0 ? 6 : 2) * reach, (at, d) => {
      needles[at] = Math.max(needles[at] as number, needleLitter * (1 - smooth(0.8, 6, d / reach)));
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
      let cover = h >= sea ? 1 - (rocks[at] as number) : 0;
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
      // how the land hollows: its height over the mean of a ring of six points' width (shaders.ts, shade)
      const round = 6 * ((radius[i] as number) + r0) * du;
      let sum = 0;
      for (const [rx, rz] of ring) sum += land.height(x + round * rx, -(z + round * rz));
      const hollow = Math.min(1, Math.max(-1, (h - sum / ring.length) / (0.6 * round)));
      map.set([share(cover), share(litter), share(rush), share(0.5 + 0.5 * hollow)], at * CHANNELS);
    }
  return map;
}

/** Where each population of flowers grows. One that shows none, or more than the grass has tufts for, is a mistake. */
export function bedsMap({ beds, heights, rockAt }: Asked, map: Uint8Array): Uint8Array<ArrayBuffer> {
  const wide = rings + 1;
  const out = new Uint8Array(beds.length ? wide * columns * BEDS_MOST : 0);
  if (!beds.length) return out;
  const fields = beds.map((one) => standsWhere(one.where));
  const shares = beds.map(shareOf);
  const grown = beds.map(() => 0);
  const height = (i: number, j: number): number => heights[i * columns + ((j + columns) % columns)] as number;
  for (let i = 0; i < wide; i++) {
    const r = r0 * Math.expm1(i * du);
    const step = (r + r0) * du;
    for (let j = 0; j < columns; j++) {
      const [x, z] = [r * Math.cos(j * du), r * Math.sin(j * du)];
      const at = (j * wide + i) * CHANNELS;
      let all = 0;
      for (const [k, { from, edge }] of beds.entries()) {
        const inside = evalField(fields[k] as Node, [x - from.x, z - from.z]);
        const whole = inside > 0 ? Math.min(1, edge > 0 ? inside / edge : 1) : 0;
        if (whole === 0) continue;
        out[at + k] = Math.round(255 * whole);
        all += whole * (shares[k] as number);
        // (as the page has it: no flower on rock, nor among the rushes)
        const out_ = (height(Math.min(i + 1, rings), j) - height(Math.max(i - 1, 0), j)) / (2 * step);
        const round = (height(i, j + 1) - height(i, j - 1)) / Math.max(2 * r * du, 1e-6);
        if (i === 0 || Math.atan(Math.hypot(out_, round)) > rockAt || (map[at + 2] as number) > 12) continue;
        const grass = (map[at] as number) / 255;
        grown[k] = (grown[k] as number) + whole * (shares[k] as number) * grass * TUFTS * r * du * step;
      }
      if (all > 1.001) {
        const here = beds.filter((_, k) => (out[at + k] as number) > 0).map((one) => one.name);
        const [east, bearing] = [Math.hypot(x, z), ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360];
        throw new Error(
          `${here.join(' and ')} ask for ${(all * TUFTS).toFixed(0)} flowers a square metre at ` +
            `@${bearing.toFixed(0)}°/${east.toFixed(0)}m, and the grass has ${TUFTS} tufts there. Give them a wider spacing.`,
        );
      }
    }
  }
  for (const [k, { name }] of beds.entries())
    if ((grown[k] as number) < 1)
      throw new Error(
        `${name}: no flower of it would grow. Its where meets no grass (or is narrower than the ground's map can hold), ` +
          'or its spacing is too wide for its size. Move it onto the meadow, widen its where, or write a smaller spacing.',
      );
  return out;
}

/** The stones on this land, each in the list of its mesh (src/landfall/stones.ts, Stones.lay). */
function layStones(asked: Asked, map: Uint8Array): Pick<Answer, 'stones' | 'table'> {
  const { water, seed } = asked;
  const land = ground(asked.heights, asked.eye);
  /** a value of the grid's points at a place, straight between them, as the heights are read (ground.js) */
  const between = (x: number, z: number, value: (ring: number, column: number) => number): number => {
    const row = Math.min(Math.log1p(Math.hypot(x, z) / r0) / du, rings - 1e-6);
    const column = Math.atan2(z, x) / du;
    const [i, j] = [Math.floor(row), Math.floor(column)];
    const [u, w] = [row - i, column - j];
    const [j0, j1] = [(j + columns) % columns, (j + 1 + columns) % columns];
    return mix(mix(value(i, j0), value(i, j1), w), mix(value(i + 1, j0), value(i + 1, j1), w), u);
  };
  const { stones, table } = placeStones(
    [0, 0],
    {
      height: (x, z) => land.height(x, -z),
      water: (x, z) => (water ? between(x, z, (i, j) => water[i * columns + j] as number) : sea),
      meadow: (x, z) => between(x, z, (i, j) => (map[(j * (rings + 1) + i) * CHANNELS] as number) / 255),
      taken: (x, z) => asked.people.some((one) => Math.hypot(x - one.x, z - one.z) < one.width),
    },
    asked.rocks.map(({ colour, ...rock }) => ({ ...rock, color: colour })),
    sea,
    seed,
  );
  const lists: number[][][] = Array.from({ length: 2 * VARIANTS }, () => []);
  for (const [x, y, z, half, ...lies] of stones as Placed[]) {
    const fine = half / Math.max(1.5, Math.hypot(x, z)) > NEAR_FINE ? 1 : 0;
    const variant = Math.floor(lies[3] * 977) % VARIANTS;
    (lists[2 * variant + fine] as number[][]).push([x, y - land.eye, z, half, ...lies]);
  }
  const forms = lists.map((_, g) => form(g >> 1, 1 + 2 * (g & 1)));
  const draws: Stones['draws'] = [];
  let [index, corner, stone] = [0, 0, 0];
  const wedge = ([x, , z]: number[]): number =>
    Math.floor((Math.atan2(z as number, x as number) / (2 * Math.PI) + 1) * WEDGES) % WEDGES;
  for (const [g, { corners, tris }] of forms.entries()) {
    const list = lists[g] as number[][];
    list.sort((a, b) => wedge(a) - wedge(b));
    for (let w = 0; w < WEDGES; w++) {
      const own = list.filter((s) => wedge(s) === w);
      if (!own.length) continue;
      const box: Stones['draws'][number]['box'] = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
      for (const [x, y, z, half] of own as [number, number, number, number][])
        for (const [axis, middle] of [x, y, -z].entries()) {
          box[2 * axis] = Math.min(box[2 * axis] as number, middle - 2 * half);
          box[2 * axis + 1] = Math.max(box[2 * axis + 1] as number, middle + 2 * half);
        }
      draws.push({ draw: [tris.length, own.length, index, corner, stone], box });
      stone += own.length;
    }
    index += tris.length;
    corner += corners.length / 6;
  }
  const indices = new Uint16Array(index + (index % 2));
  let at = 0;
  for (const { tris } of forms) {
    indices.set(tris, at);
    at += tris.length;
  }
  const laid: Stones = {
    corners: Float32Array.from(forms.flatMap((f) => [...f.corners])),
    indices,
    stones: Float32Array.from(lists.flat(2)),
    draws,
  };
  return { stones: laid, table: new Float32Array(table) };
}

/** All of it. (The grid's layout is read before: radial.js, readLayout.) */
export function groundCover(asked: Asked): Answer {
  const map = meadowMap(asked);
  return { map, beds: bedsMap(asked, map), ...layStones(asked, map) };
}
