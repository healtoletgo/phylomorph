// The rough shape of a tree, asked of its own form: what its crown looks like from the Eye (crown-seen.ts), and the lines
// of its trunks and largest limbs. Its program is told that nothing finer is worth making, so it never makes a twig or a
// leaf (plant-shapes.ts, build). A worker: the page asks it for the trees that paper shows (painting.js).
import type { Look } from '../language/eval.ts';
import { type Ball, crownSeen, type Seen } from './crown-seen.ts';
import { PLACES } from './plant-looks.ts';
import { type Piece, type Plant, roughly, type Standing, type V3 } from './plant-shapes.ts';
import { type Shown, withLooks } from './standing.ts';

/** the finest that is made: a share of the tree's height, and metres at least */
const [FINE, LEAST] = [0.03, 0.2];
/** what of a crown's shoots hang lower than it does */
const FEW = 0.05;
/** one that looks higher than this, a metre out, is worked out in full */
const NEAR = 0.3;
/** a shoot is thick with leaves so far along, and so far round it, a share of its width */
const [ALONG, ABOUT] = [[0.1, 0.35, 0.6, 0.85], 0.55];
/** a limb is kept if it is so thick beside its trunk, and leaves it so low in the crown (a share of its depth) */
const [THICK, LOW] = [0.42, 0.4];
/** limbs a trunk at most, the thickest */
const LIMBS = 6;

/** Lengths from the tree's foot: x east, y up, z south. */
export interface Rough {
  crown: Seen;
  /** its trunks and their largest limbs: each place with half the width there, and which trunk it is of */
  wood: { trunk: number; line: [...V3, number][] }[];
  /** the first of its matters: its leaves', and its bark's after it (plant-looks.ts) */
  matters: number;
}

/** what a share of these are no more than */
function within(of: number[], share: number): number {
  // (a typed array is sorted without a call for every two)
  return Float64Array.from(of).sort()[Math.round(share * (of.length - 1))] as number;
}

/** a crown's shoots as balls along them, metres from the tree's foot: x east, y up, z south */
const ballsOf = (shoots: readonly Piece[], [fx, fy, fz]: V3): Ball[] =>
  shoots.flatMap(({ at, way, w0 }) =>
    ALONG.map((s): Ball => [at[0] - fx + s * way[0], at[1] - fy + s * way[1], at[2] - fz + s * way[2], ABOUT * w0]),
  );
/** the same as the Eye sees them, laid flat where the tree stands: what is nearer is larger. `foot`: from the Eye */
function seenFrom(balls: readonly Ball[], [x, y, z]: V3): Ball[] {
  const far = Math.hypot(x, z);
  return balls.map(([a, b, c, r]) => {
    const beyond = (a * x + c * z) / far;
    const ahead = Math.max(0.3, 1 + beyond / far);
    return [(c * x - a * z) / far / ahead, (y + b) / ahead - y, beyond, r / ahead];
  });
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

function woodOf(pieces: readonly Piece[], [fx, fy, fz]: V3, [low, high]: [number, number]): Rough['wood'] {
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

/** @param t a tree where it stands @param grown how far it has grown, 0 to 1 */
export function roughOf(t: Standing & { matters: number }, grown: number): Rough {
  const pieces = roughly(t, Math.max(LEAST, FINE * t.height));
  const shoots = pieces.filter(({ picture }) => picture >= 0);
  const balls = ballsOf(shoots, t.foot);
  const low = within(
    balls.map(([, y, , r]) => y - r),
    FEW,
  );
  const high = balls.reduce((most, [, y, , r]) => Math.max(most, y + r), -Infinity);
  const wood = woodOf(
    pieces.filter(({ picture }) => picture < 0),
    t.foot,
    [low, high],
  );
  const detail = t.height * grown > NEAR * Math.hypot(...t.foot) ? 1 : 0.5;
  // (one that is half as large looks as it would from twice as far)
  const crown = crownSeen(seenFrom(balls, t.foot.map((n) => n / grown) as V3), detail);
  return { crown, wood, matters: t.matters };
}

/** what painting.js asks for: these trees, where the feet of each are, and how far each has grown */
interface Asked {
  plants: Shown[];
  looks: Look[];
  feet: V3[];
  grown: number[];
}
self.onmessage = (event: MessageEvent<Asked>) => {
  const { plants, looks, feet, grown } = event.data;
  const trees = withLooks(plants, looks) as (Plant & { matters: number })[];
  self.postMessage(trees.map((t, i) => roughOf({ ...t, foot: feet[i] as V3, slope: [0, 0] }, grown[i] as number)));
};
