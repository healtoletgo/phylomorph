// How a move varies: nobody goes the same way twice. Learned from how people's moves leave the usual way (learn.ts), and drawn again
// from a seed (route.ts), so that a move with a seed is one of the many a person might make, and the same each time.
import { dot, less, long, plus, type Q, qmul, times, undo, type V } from '../../src/arising/turns.ts';
import { hash3 } from '../../src/language/hash.ts';

/** What was learned of it (library/rules.json, `variation`). Each size is a standard deviation. */
export interface Variation<Part extends string> {
  /** of a move's seconds, by one person in one art: of their natural logarithm */
  time: number;
  /** how uneven it is: how much more or less one whole move strays than another, and one part of it: of the natural logarithm */
  spread: { move: number; part: number };
  /** how far each part is ahead of where it usually is by then, or behind it, shares of its way */
  timing: Record<Part, number>;
  /** how much of that is the same in every part, 0 to 1 */
  shared: number;
  /** how far each part goes to the side of its straight way, by how far it goes: `least` and `slope` times that. Degrees; the
   * `place`, metres. A part that is not here is a hinge, or goes with another. */
  aside: Partial<Record<Part, { least: number; slope: number }>>;
  /** the size of each harmonic beside that of the first */
  harmonics: { timing: number[]; aside: number[] };
}
export const HARMONICS = 8;
/** no part goes slower than this share of its usual speed, seen in so many steps: people linger on the way, and do not go back */
const ON = 0.1;
const STEPS = 40;
/** nothing is drawn further out than this many deviations */
const OUTMOST = 2.5;

/** Each harmonic is a way that a rod shakes which is held fast at both ends: there it is nowhere and goes nowhere, so that a move
 * begins and ends in its poses, and at rest. No two of them overlap, so each is measured by itself, and each is 1 on the whole
 * (its root mean square). */
const RODS = Array.from({ length: HARMONICS }, (_, k) => {
  let beta = (k + 1.5) * Math.PI;
  for (let i = 0; i < 6; i++) {
    const cosh = Math.cosh(beta);
    beta -= (Math.cos(beta) - 1 / cosh) / (-Math.sin(beta) + Math.sinh(beta) / cosh ** 2);
  }
  const under = Math.sinh(beta) - Math.sin(beta);
  // (written so that the great part of each exponential, which cancels, is never made)
  const rest = (Math.cos(beta) - Math.sin(beta) - Math.exp(-beta)) / under;
  return { beta, rest };
});
export const harmonicsAt = (share: number): number[] =>
  share <= 0 || share >= 1
    ? RODS.map(() => 0)
    : RODS.map(({ beta, rest }) => {
        const x = beta * share;
        return (rest * Math.exp(x) + (2 - rest) * Math.exp(-x)) / 2 - Math.cos(x) + (1 - rest) * Math.sin(x);
      });
/** What people do at the ends of a move that no harmonic can say: they are never quite still, and already drift as it begins, or
 * still do as it ends. Each is a curve that goes at one end, is nowhere at both, and is at rest at the other. */
const drifts = (share: number): number[] => [share * (1 - share) ** 2, share * share * (share - 1)];
/** for so many looks, what each of them says of each harmonic */
const fitted = new Map<number, number[][]>();
/** How much of each harmonic there is in a stray, seen at even times all through a move: the nearest that the harmonics and the
 * two drifts come to it together. (By the harmonics alone a drift would be told as a little of every one of them, all in step at
 * that end; and those, drawn each by itself, are a tremble all through the move.) */
export function harmonicsIn(stray: readonly number[]): number[] {
  const many = stray.length;
  let fit = fitted.get(many);
  if (!fit) {
    if (many < HARMONICS + 4) throw new Error(`${many} looks are too few to tell ${HARMONICS} harmonics by.`);
    const shapes = Array.from({ length: many }, (_, i) => {
      const at = i / (many - 1);
      return [...harmonicsAt(at), ...drifts(at)];
    });
    fit = leastSquares(shapes).slice(0, HARMONICS);
    fitted.set(many, fit);
  }
  return fit.map((row) => row.reduce((sum, x, i) => sum + x * (stray[i] as number), 0));
}
/** by how much each look counts for each shape, so that the shapes together come nearest to what was seen */
function leastSquares(shapes: readonly (readonly number[])[]): number[][] {
  const n = shapes[0]?.length ?? 0;
  const rows = Array.from({ length: n }, (_, a) => [
    ...Array.from({ length: n }, (_look, other) =>
      shapes.reduce((sum, at) => sum + (at[a] as number) * (at[other] as number), 0),
    ),
    ...shapes.map((at) => at[a] as number),
  ]);
  for (let k = 0; k < n; k++) {
    const row = rows[k] as number[];
    const by = row[k] as number;
    for (let c = 0; c < row.length; c++) row[c] = (row[c] as number) / by;
    rows.forEach((other, r) => {
      const much = other[k] as number;
      if (r !== k) for (let c = 0; c < row.length; c++) other[c] = (other[c] as number) - much * (row[c] as number);
    });
  }
  return rows.map((row) => row.slice(n));
}
const DEGREES = 180 / Math.PI;
/** a turn as a way: about it, so many degrees as it is long */
export function wayOf(q: Q): V {
  const sign = q[3] < 0 ? -1 : 1;
  const v: V = [q[0] * sign, q[1] * sign, q[2] * sign];
  const flat = long(v);
  return flat < 1e-9 ? [0, 0, 0] : times(v, (2 * Math.atan2(flat, q[3] * sign) * DEGREES) / flat);
}
export function turnOf(way: V): Q {
  const angle = long(way) / DEGREES;
  if (angle < 1e-9) return [0, 0, 0, 1];
  const v = times(way, Math.sin(angle / 2) / long(way));
  return [v[0], v[1], v[2], Math.cos(angle / 2)];
}
/** less than this, degrees or metres, is no way to be beside: it strays to every side */
export const NOWHERE = { turn: 3, place: 0.03 };
/** what of a stray is beside the way gone */
export const beside = (stray: V, gone: V, nowhere: number): V =>
  long(gone) < nowhere ? stray : plus(stray, gone, -dot(stray, gone) / dot(gone, gone));
/** how far aside a turn is at each look of the way from the first to the last */
export function turnsAside(turns: readonly Q[]): { gone: V; aside: V[] } {
  const [first, last] = [turns[0] as Q, turns.at(-1) as Q];
  const gone = wayOf(qmul(undo(first), last));
  const aside = turns.map((q, i) => {
    const way = wayOf(qmul(undo(first), q));
    const share =
      long(gone) < NOWHERE.turn ? i / (turns.length - 1) : Math.max(0, Math.min(1, dot(way, gone) / dot(gone, gone)));
    return beside(wayOf(qmul(undo(turnOf(times(gone, share))), qmul(undo(first), q))), gone, NOWHERE.turn);
  });
  return { gone, aside };
}
/** and a place */
export function placesAside(places: readonly V[]): { gone: V; aside: V[] } {
  const first = places[0] as V;
  const gone = less(places.at(-1) as V, first);
  const aside = places.map((at, i) =>
    long(gone) < NOWHERE.place
      ? less(less(at, first), times(gone, i / (places.length - 1)))
      : beside(less(at, first), gone, NOWHERE.place),
  );
  return { gone, aside };
}

/** what a seed draws: the same for the same part and number of it */
const drawn = (seed: number, part: number, cell: number): number => {
  const [a, b] = [0, 1].map((k) => (hash3(seed, part, 2 * cell + k) + 0.5) / 2 ** 32) as [number, number];
  return Math.max(-OUTMOST, Math.min(OUTMOST, Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b)));
};
/** Each finer wave is this much less beside the one before it than was learned. Drawn as learned, the head, chest and hips jerk more than people's
 * do, and it is easier told from them: 85 times in 100 where it is 82 with this (meta/reviews/transitions.md). */
const CALMS = 0.6;
/** The variation of one move. */
export function varied<Part extends string>(rules: Variation<Part>, parts: readonly Part[], seed: number) {
  const [timing, aside] = [rules.harmonics.timing, rules.harmonics.aside].map((sizes) =>
    sizes.map((size, k) => size * CALMS ** k),
  ) as [number[], number[]];
  /** how much more or less a part strays in this move than is usual: the parts from 0, and the joints from 100 */
  const uneven = (which: number): number =>
    Math.exp(rules.spread.move * drawn(seed, 0, 100) + rules.spread.part * drawn(seed, which, 100));
  // (0: what the whole move draws; then each part its timing, and after them each joint its way)
  const all = timing.map((_, k) => drawn(seed, 0, k + 1));
  /** how far a part is on its way at even times, given how far it usually is */
  const ordered = (part: Part, usual: (share: number) => number): number[] => {
    const which = parts.indexOf(part) + 1;
    const sizes = timing.map(
      (size, k) =>
        uneven(which) *
        size *
        rules.timing[part] *
        (Math.sqrt(rules.shared) * (all[k] as number) + Math.sqrt(1 - rules.shared) * drawn(seed, which, k)),
    );
    const out = [0];
    let last = [0, 0] as [number, number];
    for (let i = 1; i <= STEPS; i++) {
      const at = usual(i / STEPS);
      const strayed = at + harmonicsAt(i / STEPS).reduce((sum, x, k) => sum + x * (sizes[k] as number), 0);
      out.push((out.at(-1) as number) + Math.max(strayed - last[1], ON * (at - last[0])));
      last = [at, strayed];
    }
    return out.map((x) => x / (out.at(-1) as number));
  };
  return {
    /** by so much its seconds are more or less */
    time: Math.exp(rules.time * drawn(seed, 0, 0)),
    ordered,
    /** How far to the side of its way something is, by the share of the move: degrees, or metres. `which` tells it from others. */
    aside(part: Part, which: number, gone: V): (share: number) => V {
      const size = rules.aside[part];
      if (!size) throw new Error(`The rules do not say how far the ${part} goes to the side. Run movement.ts learn.`);
      const nowhere = part === 'place' ? NOWHERE.place : NOWHERE.turn;
      const wide = (size.least + size.slope * long(gone)) * uneven(100 + which);
      const ways = aside.map((by, k) =>
        times(
          beside([0, 1, 2].map((axis) => drawn(seed, 100 + which, 3 * k + axis)) as unknown as V, gone, nowhere),
          wide * by,
        ),
      );
      return (share) => harmonicsAt(share).reduce((sum, x, k) => plus(sum, ways[k] as V, x), [0, 0, 0] as V);
    },
  };
}
