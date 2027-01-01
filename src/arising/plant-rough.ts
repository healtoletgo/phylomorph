// The rough shape of a tree, asked of its own form: how far its crown reaches at each height and to each side, and the lines
// of its trunks and largest limbs. Its program is told that nothing finer is worth making, so it never makes a twig or a
// leaf (plant-shapes.ts, build). A worker: the page asks it for the trees that paper shows (painting.js).
import type { Look } from '../language/eval.ts';
import { HEIGHTS, PLACES, WAYS } from './plant-looks.ts';
import { type Piece, type Plant, roughly, type Standing, type V3 } from './plant-shapes.ts';
import { type Shown, withLooks } from './standing.ts';

/** the finest that is made: a share of the tree's height, and metres at least */
const [FINE, LEAST] = [0.07, 0.5];
/** what of a crown's shoots are inside its outline: the few that stick out are not its shape */
const [MOST, FEW] = [0.9, 0.05];
/** shoots looked at, about: so many say what a crown's outline is */
const LOOKED = 700;
/** a limb is kept if it is so thick beside its trunk, and leaves it so low in the crown (a share of its depth) */
const [THICK, LOW] = [0.3, 0.4];
/** limbs a trunk at most, the thickest */
const LIMBS = 6;

/** Lengths from the tree's foot: x east, y up, z south. */
export interface Rough {
  /** its crown: the lowest and the highest of it; at each height its middle (x, z), and its reach each way round */
  crown: { low: number; high: number; middles: [number, number][]; reach: number[][] };
  /** its trunks and their largest limbs: each place with half the width there, and which trunk it is of */
  wood: { trunk: number; line: [...V3, number][] }[];
  /** the first of its matters: its leaves', and its bark's after it (plant-looks.ts) */
  matters: number;
}

/** each number the mean of itself and those beside it, itself counted twice; past an end it is the end's, or round again */
function evened(row: number[], round: boolean): number[] {
  const at = (i: number): number =>
    row[round ? (i + row.length) % row.length : Math.min(row.length - 1, Math.max(0, i))] as number;
  return row.map((x, i) => (at(i - 1) + 2 * x + at(i + 1)) / 4);
}

/** what a share of these are no more than */
function within(of: number[], share: number): number {
  // (a typed array is sorted without a call for every two)
  return Float64Array.from(of).sort()[Math.round(share * (of.length - 1))] as number;
}

function crownOf(all: readonly Piece[], [fx, fy, fz]: V3): Rough['crown'] {
  const every = Math.ceil(all.length / LOOKED);
  const leaves = all.filter((_, i) => i % every === 0);
  // (each shoot as two balls along it, where it is thick with leaves)
  const balls = leaves.flatMap(({ at, way, w0 }) =>
    [0.1, 0.6].map((s) => [at[0] - fx + s * way[0], at[1] - fy + s * way[1], at[2] - fz + s * way[2], 0.35 * w0]),
  ) as [number, number, number, number][];
  const low = within(
    balls.map(([, y, , r]) => y - r),
    FEW,
  );
  const high = balls.reduce((most, [, y, , r]) => Math.max(most, y + r), -Infinity);
  const deep = (high - low) / HEIGHTS;
  let before: [number, number] = [0, 0];
  const middles: [number, number][] = [];
  let reach = Array.from({ length: HEIGHTS }, (_, h) => {
    const own = balls.filter(([, y, , r]) => y + r > low + h * deep && y - r < low + (h + 1) * deep);
    // (where there is a gap in it, the crown goes on over that)
    if (own.length > 0)
      before = [0, 2].map((k) => own.reduce((sum, b) => sum + (b[k] as number), 0) / own.length) as [number, number];
    const [mx, mz] = before;
    middles.push([mx, mz]);
    return Array.from({ length: WAYS }, (__, w) => {
      const [x, z] = [Math.cos((2 * Math.PI * w) / WAYS), Math.sin((2 * Math.PI * w) / WAYS)];
      return within([0, ...own.map(([a, , c, r]) => (a - mx) * x + (c - mz) * z + r)], MOST);
    });
  });
  reach = reach.map((row) => evened(row, true));
  const upward = Array.from({ length: WAYS }, (_, w) =>
    evened(
      reach.map((row) => row[w] as number),
      false,
    ),
  );
  return { low, high, middles, reach: reach.map((_, h) => upward.map((row) => row[h] as number)) };
}

type Line = [...V3, number][];
/** so many places along a line, evenly by its length */
function sampled(line: Line): Line {
  const along = [0];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1] as Line[number], line[i] as Line[number]];
    along.push((along[i - 1] as number) + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const long = along[along.length - 1] as number;
  let i = 1;
  return Array.from({ length: PLACES }, (_, k) => {
    const to = (long * k) / (PLACES - 1);
    while (i < line.length - 1 && (along[i] as number) < to) i++;
    const [from, until] = [along[i - 1] as number, along[i] as number];
    const s = until > from ? Math.min(1, (to - from) / (until - from)) : 0;
    const [a, b] = [line[i - 1] as Line[number], line[i] as Line[number]];
    return a.map((x, n) => x + s * ((b[n] as number) - x)) as Line[number];
  });
}

function woodOf(pieces: readonly Piece[], [fx, fy, fz]: V3, { low, high }: Rough['crown']): Rough['wood'] {
  const strands: Line[] = [];
  for (const { at, way, w0, w1, along } of pieces) {
    const own = (p: V3, half: number): Line[number] => [p[0] - fx, p[1] - fy, p[2] - fz, half];
    if (along === 0) strands.push([own(at, w0)]);
    (strands.at(-1) as Line).push(own([at[0] + way[0], at[1] + way[1], at[2] + way[2]], w1));
  }
  const isTrunk = (line: Line): boolean => (line[0] as Line[number])[1] <= 0;
  // (what is high in the crown is behind its leaves)
  const top = low + 0.7 * (high - low);
  const trunks = strands.filter(isTrunk).map((line) => line.filter(([, y], i) => i < 2 || y < top));
  const thickOf = (line: Line): number =>
    line.reduce((most, [, y, , half]) => (y > 1 ? Math.max(most, half) : most), 0);
  const limbs = trunks.map((): Line[] => []);
  for (const line of strands) {
    const [x, y, z, half] = line[0] as Line[number];
    if (isTrunk(line) || y > low + LOW * (high - low)) continue;
    // whose it is: the trunk that comes nearest to where it starts
    const off = trunks.map((trunk) => Math.min(...trunk.map((p) => Math.hypot(p[0] - x, 0.3 * (p[1] - y), p[2] - z))));
    const own = off.indexOf(Math.min(...off));
    if (own >= 0 && half >= THICK * thickOf(trunks[own] as Line)) (limbs[own] as Line[]).push(line);
  }
  return trunks.flatMap((line, trunk) => [
    ...(limbs[trunk] as Line[])
      .sort((a, b) => (b[0] as Line[number])[3] - (a[0] as Line[number])[3])
      .slice(0, LIMBS)
      .map((limb) => ({ trunk, line: sampled(limb) })),
    { trunk, line: sampled(line) },
  ]);
}

/** @param t a tree where it stands */
export function roughOf(t: Standing & { matters: number }): Rough {
  const pieces = roughly(t, Math.max(LEAST, FINE * t.height));
  const crown = crownOf(
    pieces.filter(({ picture }) => picture >= 0),
    t.foot,
  );
  const wood = woodOf(
    pieces.filter(({ picture }) => picture < 0),
    t.foot,
    crown,
  );
  return { crown, wood, matters: t.matters };
}

/** what painting.js asks for: these trees, where the feet of each are */
interface Asked {
  plants: Shown[];
  looks: Look[];
  feet: V3[];
}
self.onmessage = (event: MessageEvent<Asked>) => {
  const { plants, looks, feet } = event.data;
  const trees = withLooks(plants, looks) as (Plant & { matters: number })[];
  self.postMessage(trees.map((t, i) => roughOf({ ...t, foot: feet[i] as V3, slope: [0, 0] })));
};
