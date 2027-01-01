// The rough shape of a tree, asked of its own form: what its crown looks like from the Eye (crown-seen.ts), and the lines
// of its trunks and largest limbs. Its program is told that nothing finer is worth making, so it never makes a twig or a
// leaf (plant-shapes.ts, build). A worker: the page asks it for the trees that paper shows (painting.js).
import type { Look } from '../language/eval.ts';
import { type Ball, crownSeen, type Seen } from './crown-seen.ts';
import { PLACES } from './plant-looks.ts';
import { type Piece, type Plant, roughly, type Standing, type V3 } from './plant-shapes.ts';
import { type Shown, withLooks } from './standing.ts';

/** places along wood: where, half its width, and how far along it */
export type Line = [...V3, number, number][];

/** the finest that is made: a share of the tree's height, and metres at least */
const [FINE, LEAST] = [0.03, 0.2];
/** what of a crown's shoots hang lower than it does */
const FEW = 0.05;
/** one that looks higher than this, a metre out, is worked out in full */
const NEAR = 0.3;
/** a shoot is thick with leaves so far along, and so far round it, a share of its width */
const [ALONG, ABOUT] = [[0.1, 0.35, 0.6, 0.85], 0.55];
/** a limb is kept if it is so thick beside its trunk, and leaves it so low in the crown (a share of its depth) */
const [THICK, LOW] = [0.2, 0.75];
/** limbs a trunk at most, the thickest */
const LIMBS = 12;
/** masses of leaves that a trunk bears at most, where the tree looks large and where it looks small */
const [MANY, SOME] = [16, 7];

/** Lengths from the tree's foot: x east, y up, z south. */
export interface Rough {
  /** What its crown is of, the farthest first: each trunk fills a volume of its own, and they stand one in another. (One that looks small is
   * all one.) With each are its trunks and their largest limbs: at each place half the width there, and how far along the bark it is; and how near
   * that trunk is beside the others, 0 to 1 (null: there is one) */
  masses: { back: Seen; front: Seen; near: number | null; wood: { near: number | null; line: Line }[] }[];
  /** how far its shoots hang, 0 to 1 */
  droop: number;
  /** which picture its bark is (plant-shapes.ts, BARK_PICTURES) */
  bark: number;
  /** the first of its matters: its leaves', and its bark's after it (plant-looks.ts) */
  matters: number;
}

/** what a share of these are no more than */
function within(of: number[], share: number): number {
  // (a typed array is sorted without a call for every two)
  return Float64Array.from(of).sort()[Math.round(share * (of.length - 1))] as number;
}

/** a crown's shoots as balls along them, metres from the tree's foot: x east, y up, z south */
const ballsOf = (shoots: readonly Piece[], [fx, fy, fz]: V3): Ball[][] =>
  shoots.map(({ at, way, w0 }) =>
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

/** a trunk, and what grows from it */
interface Stem {
  strands: Line[];
  shoots: Piece[];
}
const isTrunk = (line: Line): boolean => (line[0] as Line[number])[1] <= 0;
/** A tree's trunks, each with its own. (A tree's form draws a trunk and then all that it bears: prelude.form, tree.) */
function stemsOf(pieces: readonly Piece[], [fx, fy, fz]: V3): Stem[] {
  const stems: Stem[] = [];
  const last = (): Stem => {
    const stem = stems.at(-1);
    if (!stem) throw new Error('A tree’s form draws a limb or a shoot before any trunk.');
    return stem;
  };
  for (const piece of pieces) {
    if (piece.picture >= 0) {
      last().shoots.push(piece);
      continue;
    }
    const { at, way, w0, w1, along } = piece;
    const own = (p: V3, half: number, on: number): Line[number] => [p[0] - fx, p[1] - fy, p[2] - fz, half, on];
    if (along === 0) {
      const line: Line = [own(at, w0, 0)];
      if (isTrunk(line)) stems.push({ strands: [], shoots: [] });
      last().strands.push(line);
    }
    const end: V3 = [at[0] + way[0], at[1] + way[1], at[2] + way[2]];
    (last().strands.at(-1) as Line).push(own(end, w1, along + Math.hypot(...way)));
  }
  return stems;
}
/** a trunk's largest limbs, and then itself, in a crown that goes from so low to so high */
function woodOf(strands: readonly Line[], [low, high]: [number, number]): Line[] {
  // (what is high in the crown is behind its leaves)
  const top = low + 0.9 * (high - low);
  const trunks = strands.filter(isTrunk).map((line) => line.filter(([, y], i) => i < 2 || y < top));
  const thick = Math.max(...trunks.flat().map(([, y, , half]) => (y > 1 ? half : 0)));
  const begins = (line: Line): Line[number] => line[0] as Line[number];
  const limbs = strands.filter(
    (line) => !isTrunk(line) && begins(line)[1] <= low + LOW * (high - low) && begins(line)[3] >= THICK * thick,
  );
  limbs.sort((a, b) => begins(b)[3] - begins(a)[3]);
  return [...limbs.slice(0, LIMBS), ...trunks].map(sampled);
}

const droopOf = (shoots: readonly Piece[]): number =>
  Math.max(0, -shoots.reduce((sum, { way }) => sum + way[1] / Math.hypot(...way), 0) / Math.max(1, shoots.length));

/** @param t a tree where it stands @param grown how far it has grown, 0 to 1 */
export function roughOf(t: Standing & { matters: number }, grown: number): Rough {
  const [fx, , fz] = t.foot;
  // (by where a trunk is between its foot and its crown)
  const away = ({ strands: [trunk = []] }: Stem): number => {
    const [x, , z] = trunk[trunk.length >> 1] ?? [0, 0, 0];
    return x * fx + z * fz;
  };
  const pieces = roughly(t, Math.max(LEAST, FINE * t.height));
  const stems = stemsOf(pieces, t.foot).sort((a, b) => away(b) - away(a));
  const nearOf = (stem: Stem) => (stems.length > 1 ? stems.indexOf(stem) / (stems.length - 1) : null);
  // (one that is half as large looks as it would from twice as far)
  const at = t.foot.map((n) => n / grown) as V3;
  const large = t.height * grown > NEAR * Math.hypot(...t.foot);
  const droop = droopOf(stems.flatMap(({ shoots }) => shoots));
  const massOf = (of: readonly Stem[], near: number | null): Rough['masses'][number] => {
    const boughs = ballsOf(
      of.flatMap(({ shoots }) => shoots),
      t.foot,
    );
    const balls = boughs.flat();
    const low = within(
      balls.map(([, y, , r]) => y - r),
      FEW,
    );
    const high = balls.reduce((most, [, y, , r]) => Math.max(most, y + r), -Infinity);
    const { back, front } = crownSeen(
      boughs.map((one) => seenFrom(one, at)),
      large ? MANY : SOME,
      droop,
    );
    const wood = of.flatMap((stem) => woodOf(stem.strands, [low, high]).map((line) => ({ near: nearOf(stem), line })));
    return { back, front, near, wood };
  };
  const apart = large && stems.length > 1 && stems.every(({ shoots }) => shoots.length > 0);
  return {
    masses: apart ? stems.map((stem) => massOf([stem], nearOf(stem))) : [massOf(stems, null)],
    droop,
    bark: pieces.find(({ picture }) => picture < 0)?.bark ?? 0,
    matters: t.matters,
  };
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
