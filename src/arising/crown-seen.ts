// A crown as the Eye sees it, for the painted look: masses of leaves, each of them what a few neighbouring boughs bear, one before
// another, with the sky between them where no bough goes. It is worked out once for a tree, since the Eye stays where it is, and
// kept as two small pictures: the masses behind the tree's wood, and those before it. Every dab of paint looks one place of them
// up (painting-wgsl.js, crown_fs).
import { SEEN } from './plant-looks.ts';

/** metres from the tree's foot: to the right of who looks, up, and away from them; and how far it reaches round that */
export type Ball = [number, number, number, number];

/** a mass is this many times as wide for its height: boughs spread more than they rise */
const FLAT = 1.6;
/** a shoot's leaves are softened out to this many times as far as they reach */
const SOFT = 1.3;
/** how thick with leaves a place is where a mass ends; and how much thicker where shoots hang, since light and sky come through those */
const [ENDS, AIRY] = [0.42, 2.2];
/** the empty rim of a picture, a share of it: dabs lie over a crown's edge */
const RIM = 0.06;

export interface Seen {
  /** where its picture lies, metres from the tree's foot: left, low, right, high */
  box: [number, number, number, number];
  /** SEEN wide and high, the lowest row first, four numbers a place, 0 to 255: how thick with leaves it is (over a half: a mass is
   * there), how far that is turned to the right and up, and how open to the light it lies */
  picture: Uint8Array<ArrayBuffer>;
}

interface Mass {
  balls: Ball[];
  middle: [number, number, number];
}
const middleOf = (balls: readonly Ball[]): Mass['middle'] => {
  const sum: Mass['middle'] = [0, 0, 0];
  for (const ball of balls) for (let k = 0; k < 3; k++) sum[k] = (sum[k] as number) + (ball[k] as number);
  return sum.map((x) => x / balls.length) as Mass['middle'];
};
const apart = (a: Mass['middle'], b: Mass['middle']): number =>
  (a[0] - b[0]) ** 2 + (FLAT * (a[1] - b[1])) ** 2 + (a[2] - b[2]) ** 2;

/** Boughs that are near each other, together: so many masses at most. A bough is never parted. */
function massesOf(boughs: readonly Ball[][], most: number): Mass[] {
  const units = boughs.filter(({ length }) => length > 0).map((balls) => ({ balls, middle: middleOf(balls) }));
  if (units.length === 0) return [];
  // (the first is the bough with most on it; each after that the one that is farthest from all before it)
  const first = units.reduce((a, b) => (b.balls.length > a.balls.length ? b : a));
  const middles = [first.middle];
  const off = units.map(({ middle }) => apart(middle, first.middle));
  while (middles.length < Math.min(most, units.length)) {
    const next = (units[off.indexOf(Math.max(...off))] as Mass).middle;
    middles.push(next);
    for (const [i, { middle }] of units.entries()) off[i] = Math.min(off[i] as number, apart(middle, next));
  }
  let masses: Mass[] = [];
  for (let time = 0; time < 4; time++) {
    const held = middles.map((): Ball[][] => []);
    for (const { balls, middle } of units) {
      const all = middles.map((one) => apart(one, middle));
      (held[all.indexOf(Math.min(...all))] as Ball[][]).push(balls);
    }
    masses = held
      .map((some) => some.flat())
      .filter(({ length }) => length > 0)
      .map((balls) => ({ balls, middle: middleOf(balls) }));
    middles.splice(0, middles.length, ...masses.map(({ middle }) => middle));
  }
  return masses;
}

const [WIDE, HIGH] = SEEN;
/** how thick with leaves each place of the picture is, by one mass */
function thickness({ balls }: Mass, [left, low, right, high]: Seen['box'], ends: number): Float32Array {
  const full = new Float32Array(WIDE * HIGH);
  const [sx, sy] = [WIDE / (right - left), HIGH / (high - low)];
  for (const [x, y, , r] of balls) {
    const [cx, cy] = [(x - left) * sx - 0.5, (y - low) * sy - 0.5];
    const [rx, ry] = [Math.max(1.2, SOFT * r * sx), Math.max(1.2, SOFT * r * sy)];
    for (let j = Math.max(0, Math.ceil(cy - ry)); j <= Math.min(HIGH - 1, cy + ry); j++)
      for (let i = Math.max(0, Math.ceil(cx - rx)); i <= Math.min(WIDE - 1, cx + rx); i++) {
        const near = 1 - ((i - cx) / rx) ** 2 - ((j - cy) / ry) ** 2;
        if (near > 0) full[i + WIDE * j] = (full[i + WIDE * j] as number) + near * near;
      }
  }
  return full.map((much) => much / (much + ends));
}
/** each place the mean of those so near it */
function softened(from: Float32Array, soft: number): Float32Array {
  let now = from;
  for (const [step, long, ones, other] of [
    [1, WIDE, HIGH, WIDE],
    [WIDE, HIGH, WIDE, 1],
  ] as const) {
    const next = new Float32Array(now.length);
    for (let line = 0; line < ones; line++) {
      let sum = 0;
      const at = (i: number): number => now[line * other + Math.min(long - 1, Math.max(0, i)) * step] as number;
      for (let i = -soft; i <= soft; i++) sum += at(i);
      for (let i = 0; i < long; i++) {
        next[line * other + i * step] = sum / (2 * soft + 1);
        sum += at(i + soft + 1) - at(i - soft);
      }
    }
    now = next;
  }
  return now;
}

/** these masses in one picture, the farthest first */
function pictured(masses: readonly Mass[], box: Seen['box'], ends: number, back: boolean): Seen {
  const [there, right, up, open] = [0, 1, 2, 3].map(() => new Float32Array(WIDE * HIGH)) as [
    Float32Array,
    Float32Array,
    Float32Array,
    Float32Array,
  ];
  const beneath = Math.round(0.035 * HIGH);
  for (const [n, mass] of masses.entries()) {
    const thick = thickness(mass, box, ends);
    const round = softened(softened(thick, 3), 3);
    const own = ((n * 0.618 + 0.37) % 1) - 0.5;
    for (let j = 0; j < HIGH; j++)
      for (let i = 0; i < WIDE; i++) {
        const at = i + WIDE * j;
        const much = thick[at] as number;
        if (much > (there[at] as number)) there[at] = much;
        if (much < 0.5) {
          // what is under a mass, and behind it, is in its shade
          const over = j + beneath < HIGH ? (thick[at + WIDE * beneath] as number) : 0;
          open[at] = (open[at] as number) - 0.34 * Math.max(0, over - 0.25);
          if ((there[at] as number) > much) continue;
        }
        const slope = (step: number, edge: boolean): number =>
          edge ? 0 : (round[at - step] as number) - (round[at + step] as number);
        // (rounded as a mass is, and a little as all the crown is)
        const [x, y] = [(2 * i) / WIDE - 1, (2 * j) / HIGH - 1];
        const a = 7 * slope(1, i === 0 || i === WIDE - 1) + 0.42 * x;
        const b = 7 * slope(WIDE, j === 0 || j === HIGH - 1) + 0.34 * y + 0.1;
        const long = Math.hypot(a, b, 0.8);
        right[at] = a / long;
        up[at] = b / long;
        open[at] = (back ? -0.42 : 0.06) + 0.26 * own + 0.3 * (b / long) + 0.2 * y;
      }
  }
  const picture = new Uint8Array(4 * WIDE * HIGH);
  const byte = (x: number): number => Math.round(127.5 + 127.5 * Math.min(1, Math.max(-1, x)));
  for (let at = 0; at < WIDE * HIGH; at++)
    picture.set(
      [2 * (there[at] as number) - 1, right[at] as number, up[at] as number, open[at] as number].map(byte),
      4 * at,
    );
  return { box, picture };
}

/** A crown's masses, by what each of its boughs bears: those behind its wood and those before it. @param most of them, at most
 * @param droop how far its shoots hang, 0 to 1 */
export function crownSeen(boughs: readonly Ball[][], most: number, droop: number): { back: Seen; front: Seen } {
  const masses = massesOf(boughs, most).sort((a, b) => b.middle[2] - a.middle[2]);
  const box: Seen['box'] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y, , r] of boughs.flat()) {
    box[0] = Math.min(box[0], x - r);
    box[1] = Math.min(box[1], y - r);
    box[2] = Math.max(box[2], x + r);
    box[3] = Math.max(box[3], y + r);
  }
  const [aside, over] = [RIM * (box[2] - box[0]), RIM * (box[3] - box[1])];
  const all: Seen['box'] = [box[0] - aside, box[1] - over, box[2] + aside, box[3] + over];
  const half = Math.ceil(0.6 * masses.length);
  const ends = ENDS + AIRY * droop;
  return {
    back: pictured(masses.slice(0, half), all, ends, true),
    front: pictured(masses.slice(half), all, ends, false),
  };
}
