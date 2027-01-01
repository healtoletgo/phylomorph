// A crown as the Eye sees it, for the painted look: the volume that its own shoots fill, wrapped so that the gaps between them
// close, and the face of that which is toward the Eye. What its outline is and how each part of it is turned come from the one
// volume. It is worked out once for a tree, since the Eye stays where it is: a pixel looks it up (painting-wgsl.js, crown_fs).
import { SEEN } from './plant-looks.ts';

/** metres from the tree's foot: to the right of who looks, up, and away from them; and how far it reaches round that */
export type Ball = [number, number, number, number];

/** cells from the foot to the tip of all that the tree bears, or from side to side if that is more. One that looks small has half as many, and
 * all that is counted in cells is half as much: the same shape, for an eighth of the work */
const CELLS = 46;
/** It is wrapped: it goes out until the gaps between its boughs close, and then comes in again as far. Each is a softening,
 * over so many cells each way, and how full a cell is then to be: less than a half goes out, and more comes in */
const [OUT, IN] = [
  { soft: 2, full: 0.06 },
  { soft: 2, full: 0.8 },
];
/** a softening is done so many times: two are nearly as good as a bell curve */
const TIMES = 2;
/** empty cells round it, which it goes out into */
const ROUND = 10;

/** how full each cell is, x first, then up, then away */
interface Volume {
  cell: number;
  from: [number, number, number];
  size: [number, number, number];
  full: Float32Array;
}

/** the corners of the box that these are in */
function boxOf(balls: readonly Ball[]): { from: [number, number, number]; to: number[] } {
  const from: [number, number, number] = [Infinity, Infinity, Infinity];
  const to = [-Infinity, -Infinity, -Infinity];
  for (const ball of balls)
    for (let k = 0; k < 3; k++) {
      from[k] = Math.min(from[k] as number, (ball[k] as number) - ball[3]);
      to[k] = Math.max(to[k] as number, (ball[k] as number) + ball[3]);
    }
  return { from, to };
}
/** how large a cell is for a tree that bears all of these: each of its volumes is wrapped as closely @param detail 1, or a half for one
 * that looks small */
export function cellOf(balls: readonly Ball[], detail: 1 | 0.5): number {
  const { from, to } = boxOf(balls);
  return Math.max(...to.map((t, k) => t - (from[k] as number))) / (CELLS * detail);
}
function filled(balls: readonly Ball[], cell: number, detail: number): Volume {
  const rim = ROUND * detail;
  const { from, to } = boxOf(balls);
  const size = to.map((t, k) => Math.ceil((t - (from[k] as number)) / cell) + 2 * rim) as Volume['size'];
  for (let k = 0; k < 3; k++) from[k] = (from[k] as number) - rim * cell;
  const [w, h, d] = size;
  const full = new Float32Array(w * h * d);
  for (const [x, y, z, r] of balls) {
    const [cx, cy, cz] = [(x - from[0]) / cell - 0.5, (y - from[1]) / cell - 0.5, (z - from[2]) / cell - 0.5];
    // (never so small that it falls between the cells)
    const own = Math.max(r / cell, 0.6);
    for (let k = Math.ceil(cz - own); k <= cz + own; k++)
      for (let j = Math.ceil(cy - own); j <= cy + own; j++)
        for (let i = Math.ceil(cx - own); i <= cx + own; i++)
          if ((i - cx) ** 2 + (j - cy) ** 2 + (k - cz) ** 2 <= own * own) full[i + w * (j + h * k)] = 1;
  }
  return { cell, from, size, full };
}

/** Each cell the mean of those so near it along x, up and away. (Past the rim all is empty.) */
function softened([w, h, d]: Volume['size'], full: Float32Array, soft: number): Float32Array {
  let now = full;
  let next = new Float32Array(full.length) as typeof full;
  const lines: [number, number, number, number, number][] = [
    [1, w, w, h, w * h],
    [w, h, 1, w, w * h],
    [w * h, d, 1, w, w],
  ];
  for (let time = 0; time < TIMES; time++)
    for (const [step, long, one, ones, other] of lines) {
      for (let b = 0; b < (w * h * d) / (long * ones); b++)
        for (let a = 0; a < ones; a++) {
          const first = a * one + b * other;
          let sum = 0;
          for (let i = -soft; i < long; i++) {
            if (i + soft < long) sum += now[first + (i + soft) * step] as number;
            if (i > soft) sum -= now[first + (i - soft - 1) * step] as number;
            if (i >= 0) next[first + i * step] = sum / (2 * soft + 1);
          }
        }
      [now, next] = [next, now];
    }
  return now;
}

/** the face of it toward the Eye, a cell a place: how much fuller it is there than where the crown ends, and which way it is
 * turned (to the right, up, toward who looks) */
function faceOf({ size: [w, h, d] }: Volume, full: Float32Array): Float32Array {
  const face = new Float32Array(4 * w * h);
  const at = (i: number): number => full[i] ?? 0;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const first = i + w * j;
      let [most, where, meets] = [0, 0, -1];
      for (let k = 0; k < d; k++) {
        const here = at(first + w * h * k);
        if (here > most) [most, where] = [here, k];
        if (here >= IN.full && meets < 0) meets = k;
      }
      const on = first + w * h * (meets < 0 ? where : meets);
      const turned = [at(on - 1) - at(on + 1), at(on - w) - at(on + w), at(on + w * h) - at(on - w * h)];
      const long = Math.hypot(...turned) || 1;
      face.set([most - IN.full, ...turned.map((n) => n / long)], 4 * first);
    }
  return face;
}

/** a place's shares of the four cells about it, along one line: no corner shows between one cell and the next */
function shares(place: number): [number, number[]] {
  const i = Math.floor(place);
  const t = place - i;
  const all = [(1 - t) ** 3, 3 * t ** 3 - 6 * t * t + 4, -3 * t ** 3 + 3 * t * t + 3 * t + 1, t ** 3];
  return [i - 1, all.map((x) => x / 6)];
}

export interface Seen {
  /** where its picture lies, metres from the tree's foot: left, low, right, high */
  box: [number, number, number, number];
  /** SEEN wide and high, the lowest row first, four numbers a place, 0 to 255, the middle being none: whether it is there,
   * how far it is turned to the right and up, and how far to its side it is */
  picture: Uint8Array<ArrayBuffer>;
}

/** how far to its side each place of the crown is, -1 to 1, as its strokes go round it: its sides are evened, so they run on
 * up it from its foot to its tip */
function roundOf([w, h]: Volume['size'], face: Float32Array): (i: number, j: number) => number {
  let sides: [number, number][] = [];
  for (let j = 0; j < h; j++) {
    const there = Array.from({ length: w }, (_, i) => i).filter((i) => (face[4 * (i + w * j)] as number) > 0);
    if (there.length) sides[j] = [(there[0] as number) - 0.5, (there.at(-1) as number) + 0.5];
  }
  const first = sides.findIndex(Boolean);
  const at = (j: number) => sides[Math.min(sides.length - 1, Math.max(first, j))] as [number, number];
  for (let time = 0; time < 6; time++)
    sides = Array.from({ length: h }, (_, j) => {
      const [a, b, c] = [at(j - 1), at(j), at(j + 1)];
      return [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4];
    });
  return (i, j) => {
    const [left, right] = sides[j] as [number, number];
    return Math.min(1, Math.max(-1, (2 * i - left - right) / (right - left)));
  };
}

/** @param cell and @param detail as cellOf has them */
export function crownSeen(balls: readonly Ball[], cell: number, detail: 1 | 0.5): Seen {
  const volume = filled(balls, cell, detail);
  const { from, size } = volume;
  const wrapped = softened(size, volume.full, OUT.soft * detail).map((full) => Number(full >= OUT.full));
  const face = faceOf(volume, softened(size, wrapped, IN.soft * detail));
  const round = roundOf(size, face);
  // (the way it is turned is known by two of its numbers)
  for (let i = 0; i < size[0] * size[1]; i++) face[4 * i + 3] = round(i % size[0], Math.floor(i / size[0]));
  const [w, h] = size;
  const [wide, high] = SEEN;
  const across = Array.from({ length: wide }, (_, x) => shares(((x + 0.5) / wide) * w - 0.5));
  const picture = new Uint8Array(4 * wide * high);
  for (let y = 0; y < high; y++) {
    const [low, ups] = shares(((y + 0.5) / high) * h - 0.5);
    for (let x = 0; x < wide; x++) {
      const [left, besides] = across[x] as [number, number[]];
      const sum = [0, 0, 0, 0];
      for (let b = 0; b < 4; b++)
        for (let a = 0; a < 4; a++) {
          const i = Math.min(w - 1, Math.max(0, left + a)) + w * Math.min(h - 1, Math.max(0, low + b));
          const share = (besides[a] as number) * (ups[b] as number);
          for (let k = 0; k < 4; k++) sum[k] = (sum[k] as number) + share * (face[4 * i + k] as number);
        }
      for (let k = 0; k < 4; k++)
        picture[4 * (y * wide + x) + k] = Math.round(127.5 + 127.5 * Math.min(1, Math.max(-1, sum[k] as number)));
    }
  }
  return { box: [from[0], from[1], from[0] + w * cell, from[1] + h * cell], picture };
}
