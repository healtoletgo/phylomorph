// Trees. The eye never moves, so a tree is at one distance for good and its parts stand in one order behind each other.
// So a tree is one list of pieces that face the eye, wood (a tapered strip, lit as a round limb) and foliage (a picture
// of a shoot with its leaves), sorted once, far to near, and blended by the share of the pixel each covers. Nothing
// changes with the zoom and nothing is handed over: how finely a tree is made is fixed by its distance, for the most
// zoom.
// The pictures hold no light: leaf tint, the way each leaf faces, and coverage. Light, air and wind are the frame's.
import { BARK_M } from './bark.ts';
import { afresh, WORK } from './form/later.ts';
import { checkError, checkFramebuffer, type Prog, type Textures } from './gl.ts';
import { gpuFree, gpuHold, texBytes } from './gpumem.ts';
import { DU, NT, NU, R0, U_MAX } from './grid.ts';
import { HASH, hash3, RESOLVED, STREAM } from './hash.ts';
import { GLOW_SEEN, OUTPUT } from './output.ts';
import { GRID, HEAD, LAND, SHADOW } from './shaders.ts';
import { WIND } from './wind.ts';

export const HABITS = ['pine', 'broadleaf', 'white cedar', 'paper birch'] as const;
export type Habit = (typeof HABITS)[number];
export interface Tree {
  kind: 'tree';
  x: number;
  z: number;
  height: number;
  crownWidth: number;
  /** metres from the ground to the lowest of the crown */
  crownBase: number;
  habit: Habit;
  /** how many rise from its root: `height` is the tallest's, `crownWidth` that of all their crowns together */
  stems: number;
  number: number;
}
/** Fronds that rise from one place on the ground and lean out all round: no trunk, no roots, no limbs. */
export interface Fern {
  kind: 'fern';
  x: number;
  z: number;
  height: number;
  /** across the tips of its fronds */
  width: number;
  fronds: number;
  number: number;
}
/** Several stems from one root, leafy almost to the ground: no trunk, no roots. */
export interface Shrub {
  kind: 'shrub';
  x: number;
  z: number;
  height: number;
  width: number;
  stems: number;
  number: number;
}
/** Whatever a form says it is made of (form/eval.ts, madeOf): a program that draws it, and the numbers it runs with. */
export interface Described {
  kind: 'plant';
  name: string;
  x: number;
  z: number;
  height: number;
  width: number;
  number: number;
  /** how far over the water the ground it stands on by itself may be */
  aboveWater: [number, number];
  program: string;
  given: Record<string, number>;
}
export type Plant = Tree | Fern | Shrub | Described;
/** the forms of the prelude that are plants */
export const PLANTS = ['tree', 'fern', 'shrub', 'plant'] as const satisfies readonly Plant['kind'][];
/** the first of its leaves' pictures: the pine's (a fern's too, and a plant's plume), or the broad leaf's */
const leafage = (t: Plant): number => (t.kind === 'tree' ? HABIT[t.habit].pictures : t.kind === 'shrub' ? 4 : 0);
/** which leaves and wood it has, for the shader: needles and fronds, broad leaves, a shrub's, a reed's, a cedar's,
 * a birch's */
export const leavesOf = (t: Plant): number => {
  switch (t.kind) {
    case 'fern':
      return 0;
    case 'tree':
      return HABIT[t.habit].leaves;
    case 'shrub':
      return 2;
    case 'plant':
      return 3;
  }
};
/** a plant where it stands: its foot, in metres from the eye */
export type Standing<T extends Plant = Plant> = T & {
  foot: [number, number, number];
  /** how the ground climbs at its foot, metres a metre: to the east, to the south */
  slope: [number, number];
};

/** draws in [0, 1) from one stream of a thing's number, in turn */
const draws = (number: number, part: number): (() => number) => {
  const salt = hash3(number | 0, STREAM.TREE_SHAPE, part);
  let i = 0;
  return () => hash3(salt, STREAM.TREE_SHAPE, i++) / 4294967296;
};

// ---- the shape ----
type V3 = [number, number, number];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: V3, b: V3): V3 => add(a, b, -1);
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lerp = (a: V3, b: V3, t: number): V3 => add(a, sub(b, a), t);

/** a piece: where it starts (from the eye), the way to its other end, half widths, picture (-1: wood), phase */
export const PIECE = 20; // floats: 3 + 3 + 2 + 1 + 1, the tree's row, its limb, 3, 4, 1
/** `on`: where it sits on its tuft, from the tuft's middle (0) to its outside (1): a tuft is lit as a round thing */
/** (wood has no tuft and no phase: `on` is the way it runs where it starts, `phase` where it ends, as `packed`) */
export type Piece = {
  at: V3;
  way: V3;
  w0: number;
  w1: number;
  picture: number;
  phase: number;
  on: V3;
  limb: number;
  grows: [number, number, number, number];
  /** wood: how far up its strand it starts, metres: where its bark goes on from */
  along: number;
  /** how far its middle is from the eye, to sort it by */
  away: number;
};
const WOOD = -1;
/** a plant's strands: strips too, but green and smooth */
const BLADE = -2;
/**
 * A limb: what the wind bends as one. It is held at its base, where it leaves what it grows from (`from`: another limb,
 * or the trunk), and all that grows on it goes with it. The trunk is held by the ground, and its roots are the trunk's.
 */
export type Limb = { base: V3; long: number; from: number };
const TRUNK = -1;
/** what grows out from the foot with the trunk's girth: the roots */
const ROOTED = -2;
/** the limbs' table: texels to a row */
const LIMBS_WIDE = 1024;
/** a shoot's length, metres, and how long its picture may stand before one of a whole bough takes over */
const SHOOT = 0.55;
const BOUGH = 1.1;
/** a shoot grows no smaller than this share of its distance (0.2 degrees: forty pixels at the most zoom) */
const LEAST = 0.0035;
/** a limb's wood is left out where it is thinner than this share of its distance: 2/3 of a pixel at the most zoom */
const FINEST = 0.00006;
/** the pictures: two of each, shoot then bough: the pine's, the broad leaf's, the cedar's, the birch's */
export const PICTURES = 16;
const pictureOf = (first: number, length: number, which: number): number =>
  first + (length > BOUGH ? 2 : 0) + (which < 0.5 ? 0 : 1);

/** what a tree of each habit is like, all in one place */
interface Way {
  /** its first picture, and its leaves' and wood's number in the shader (leavesOf) */
  pictures: number;
  leaves: number;
  /** its trunk's radius over its flare, as a share of its height, by its own number */
  stout: (own: number) => number;
  /** the most its tip leans, as a share of its height, by its own number */
  lean: (own: number) => number;
  /** how far its foot curves out before the trunk rises, as a share of its height */
  sweep: number;
  /** how far the tips of several stems lean apart, as a share of its height */
  apart: number;
  /** how many ridges of root stand out round its foot; a birch's goes into the ground as it is */
  roots: number;
  /** its crown is a cone, fullest low down */
  cone: boolean;
  /** it sheds needles, and little grows in them */
  needles: boolean;
  grow: (t: Standing<Tree>, hand: Hand) => Clock;
}
const PINE_STOUT = 0.024;
const HABIT: Record<Habit, Way> = {
  pine: {
    ...{ pictures: 0, leaves: 0, lean: (own) => 0.05 + 0.12 * own, sweep: 0, apart: 0.08, roots: 6 },
    ...{ cone: true, needles: true, grow: pine },
    stout: (own) => (PINE_STOUT * 0.72) / (0.08 + 0.92 * own) ** 0.45,
  },
  broadleaf: {
    ...{ pictures: 4, leaves: 1, lean: () => 0.5, sweep: 0, apart: 0.16, roots: 7 },
    ...{ cone: false, needles: false, grow: broadLeaved },
    stout: (own) => 0.04 * (0.9 + 0.2 * own),
  },
  'white cedar': {
    ...{ pictures: 8, leaves: 4, lean: (own) => 0.1 + 0.16 * own, sweep: 0.05, apart: 0.12, roots: 8 },
    ...{ cone: true, needles: false, grow: cedar },
    stout: (own) => 0.024 * (0.85 + 0.45 * own),
  },
  'paper birch': {
    ...{ pictures: 12, leaves: 5, lean: (own) => 0.1 + 0.15 * own, sweep: 0.02, apart: 0.17, roots: 0 },
    ...{ cone: false, needles: false, grow: birch },
    stout: (own) => 0.0115 * (0.85 + 0.35 * own),
  },
};
export const shedsNeedles = (t: Plant): boolean => t.kind === 'tree' && HABIT[t.habit].needles;
/** how far its roots show over the ground, in trunk radii: the grass is thin as far (populations.ts) */
export const ROOTS = 4.5;

/**
 * A trunk's radius over its flare, metres. Pines of one height differ as a wood's do, unevenly: half are slim, fewer
 * and fewer are stouter, and about one in ten is twice as stout as the slim ones. Ferns and shrubs have none.
 */
export const trunkOf = (t: Plant): number => {
  if (t.kind !== 'tree') return 0;
  // (this sequence of the many: the near grove is few trees, and it puts a stout one by the saddle among slim ones)
  const own = draws(t.number, 314)();
  return HABIT[t.habit].stout(own) * t.height;
};

/** A tree's roots: ridges that stand out of the trunk low down, bend over, run out along the ground and go under it. */
function roots(t: Standing<Tree>, stem: number, strand: Hand['strand']): void {
  const next = draws(t.number, 5);
  const n = HABIT[t.habit].roots;
  const turn = 6.283 * next();
  for (let i = 0; i < n; i++) {
    const a = turn + (6.283 * (i + 0.7 * (next() - 0.5))) / n;
    const strong = 0.65 + 0.55 * next();
    const veer = 0.7 * (next() - 0.5);
    // out from the trunk's middle and over the ground there, in trunk radii
    const on = (out_: number, over: number, far: number): V3 => {
      const [x, z] = [out_ * stem * Math.cos(a + veer * far), out_ * stem * Math.sin(a + veer * far)];
      return add(t.foot, [x, over * stem + t.slope[0] * x + t.slope[1] * z, z]);
    };
    const reach = ROOTS * strong;
    const k = strong * stem;
    strand(
      [
        [on(0.72, 5 * strong, 0), 0.02 * k],
        [on(0.78, 3 * strong, 0), 0.2 * k],
        [on(0.95, 1.7 * strong, 0), 0.36 * k],
        [on(1.55, 0.7 * strong, 0.2), 0.4 * k],
        [on(0.36 * reach + 0.9, 0.26, 0.5), 0.3 * k],
        [on(0.75 * reach + 0.4, 0.08, 0.8), 0.2 * k],
        [on(reach + 0.4, -0.25, 1), 0.08 * k],
      ],
      ROOTED,
      { born: () => 0 },
    );
    // and a short broad toe between it and the next, so the trunk meets the ground in the round
    const b = a + Math.PI / n;
    const toe = (out_: number, over: number): V3 => {
      const [x, z] = [out_ * stem * Math.cos(b), out_ * stem * Math.sin(b)];
      return add(t.foot, [x, over * stem + t.slope[0] * x + t.slope[1] * z, z]);
    };
    strand(
      [
        [toe(0.7, 2.6), 0.04 * stem],
        [toe(0.85, 1.3), 0.34 * stem],
        [toe(1.2, 0.4), 0.42 * stem],
        [toe(1.75, -0.25), 0.25 * stem],
      ],
      ROOTED,
      { born: () => 0 },
    );
  }
}

/** a direction in one number: its octahedron's square, 4096 a side (read back by `unpacked`, in the shader) */
const packed = (d: V3): number => {
  const l = Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) || 1;
  let [x, z] = [d[0] / l, d[2] / l];
  if (d[1] < 0) [x, z] = [(1 - Math.abs(z)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (z < 0 ? -1 : 1)];
  return Math.round((x * 0.5 + 0.5) * 4095) * 4096 + Math.round((z * 0.5 + 0.5) * 4095);
};
/** a place along a strand, and half its width there */
type Knot = [at: V3, half: number];
/** a curve through the knots, each stretch in so many steps */
function curved(knots: readonly Knot[], steps: number): Knot[] {
  const way = knots.map((_, i) =>
    unit(sub((knots[i + 1] ?? (knots[i] as Knot))[0], (knots[i - 1] ?? (knots[i] as Knot))[0])),
  );
  const out: Knot[] = [knots[0] as Knot];
  for (let i = 1; i < knots.length; i++) {
    const [p, w0] = knots[i - 1] as Knot;
    const [q, w1] = knots[i] as Knot;
    const long = Math.hypot(...sub(q, p));
    for (let k = 1; k <= steps; k++) {
      const u = k / steps;
      const bend = u * u * (3 - 2 * u);
      let at = lerp(p, q, bend);
      at = add(at, way[i - 1] as V3, long * u * (1 - u) ** 2);
      at = add(at, way[i] as V3, -long * u * u * (1 - u));
      out.push([at, w0 + (w1 - w0) * bend]);
    }
  }
  return out;
}

/**
 * When a piece grows: how far the tree's tip had come when it passed a place, in metres (up the trunk, then on
 * along the
 * limbs); and, for what a grown tree no longer has, when the tree sheds it.
 */
interface Growing {
  born: (p: V3) => number;
  shed?: number;
}
/** what a tree is drawn with */
interface Hand {
  /** its shoots' length, metres */
  size: number;
  /** its trunk's radius over its flare */
  stem: number;
  /** its trunk's middle at a height over its foot */
  trunk: (y: number) => V3;
  flare: (y: number) => number;
  trunkTo: (top: number, radius: (y: number) => number, beyond?: Knot) => void;
  /** a new limb, for what is drawn next to be part of: where it is held, its length, and what it grows from */
  limb: (base: V3, long: number, from: number) => number;
  wood: (a: V3, b: V3, w0: number, w1: number, limb: number, when: Growing) => void;
  /** one length of wood through these places, bending and narrowing without a joint */
  strand: (knots: readonly Knot[], limb: number, when: Growing, picture?: number) => void;
  foliage: (at: V3, dir: V3, length: number, next: () => number, on: V3, limb: number, when: Growing) => void;
}

/** a tree's share of its full height when its tip has come so many metres: when a piece is born, for the shader */
type Clock = (metres: number) => number;
/** (the last is born a little before the end, with time to open) */
const LAST = 0.94;
/** what is never shed */
const KEPT = 9;
/** a limb's leaves go before it does: the first of them so many seconds before */
const BARES = 1.5;

/** A fern: its fronds go round as a pine's limbs do, from the lowest to the steepest, their tips on one dome. */
function fern(t: Standing<Fern>, foliage: Hand['foliage']): Clock {
  const [H, R] = [t.height, t.width / 2];
  const next = draws(t.number, 3);
  for (let i = 0; i < t.fronds; i++) {
    const a = i * 2.4 + next() * 0.3;
    const rise = 0.25 + (1.05 * (i + 0.5)) / t.fronds; // up the dome, radians
    const tip: V3 = [R * Math.cos(rise) * Math.cos(a), H * Math.sin(rise), R * Math.cos(rise) * Math.sin(a)];
    const long = Math.hypot(...tip) * (0.68 + 0.32 * next());
    foliage(t.foot, unit(tip), long, next, unit(tip), TRUNK, { born: () => H * next() * 0.4 });
  }
  return (m) => m / H;
}

function pine(t: Standing<Tree>, { size, stem, trunk, flare, trunkTo, limb, wood, strand, foliage }: Hand): Clock {
  const H = t.height;
  const R = t.crownWidth / 2;
  const radius = (y: number): number => Math.max(0.012, stem * Math.max(0, 1 - Math.max(0, y) / H) ** 0.85) * flare(y);
  trunkTo(H, radius);
  const crown = H - t.crownBase;
  const step = Math.max(0.42, 0.5 * size);
  // how much longer its shoots are than a near tree's: what a far one is laid so much the more sparsely by
  const coarse = Math.max(1, size / SHOOT);
  const whorls = Math.ceil(crown / step);
  const limbs = draws(t.number, 2);
  const shoots = draws(t.number, 3);
  const shape = draws(t.number, 9);
  const bearing = 2 * Math.PI * shape();
  const spread = 0.18 + 0.17 * shape();
  // a limb starts where the tip has passed, and lengthens from its own end until the tree is grown (or it is shed): at
  // every age the crown is a cone under the tip
  const along = (p0: V3, long: number, until: number): ((p: V3) => number) => {
    const y = p0[1] - t.foot[1];
    // (the fastest at first: there is a crown close under the tip)
    return (p) => y + (until - y) * (1 - (1 - Math.min(1, Math.hypot(...sub(p, p0)) / long)) ** 0.55);
  };
  // the limbs it had lower down while it was young, shed from the lowest up as its crown rose
  const low = draws(t.number, 8);
  const rows = Math.ceil(t.crownBase / Math.max(0.5, 0.6 * size));
  for (let k = 0; k < 5 * rows; k++) {
    const y = t.crownBase * Math.min(0.98, (k + low()) / (5 * rows) + 0.02);
    const shed = H * (0.22 + 0.5 * (y / t.crownBase) + 0.06 * low());
    const long = ((0.75 + 0.4 * low()) * R * (shed - y)) / crown;
    const a = 2.39996 * k + low();
    const p0 = trunk(y);
    const way = unit([Math.cos(a), 0.25 + 0.25 * low(), Math.sin(a)]);
    const own = limb(p0, long, TRUNK);
    // (it stops lengthening a while before it goes)
    const when = { born: along(p0, long, y + 0.8 * (shed - y)), shed };
    wood(p0, add(p0, way, long), 0.006 + 0.012 * long, 0.003, own, when);
    const shoot = Math.min(size, 0.25 + 0.6 * long);
    const count = Math.max(2, Math.round((2 * long) / (0.5 * shoot)));
    for (let i = 0; i < count; i++) {
      const f = 0.15 + (0.75 * i) / (count - 1);
      const b = a + (i % 2 ? 1 : -1) * (0.3 + 0.6 * low()) * (1.15 - f);
      const high = low();
      const on: V3 = [0.6 * Math.cos(a) * f, 1.5 * high - 0.5, 0.6 * Math.sin(a) * f];
      foliage(add(p0, way, f * long), [Math.cos(b), 0.1 + 0.6 * high, Math.sin(b)], shoot, low, on, own, when);
    }
  }
  // the shoots at its tip, wherever the tip is: one up, the others round it, shed as the limbs under the tip spread
  for (let y = 0.04, next = 0; y < H - 0.3; y = next) {
    next = y + coarse * Math.min(0.28, 0.04 + 0.4 * y);
    // (never before the next have come)
    const when = { born: () => y, shed: Math.max(y + 0.1 * H * (0.8 + 0.4 * low()), coarse > 1 ? next : 0) };
    const turn = 6.28 * low();
    for (let i = 0; i < 4; i++) {
      const a = turn + 2.094 * i;
      const way: V3 = i === 3 ? [0, 1, 0] : [Math.cos(a), 0.5 + 0.5 * low(), Math.sin(a)];
      foliage(trunk(y), way, (0.6 + 0.3 * low()) * size, low, [0.6 * way[0], 0.6, 0.6 * way[2]], TRUNK, when);
    }
  }
  for (let k = 0; k <= whorls; k++) {
    const s = k / whorls; // 0 the lowest limbs, 1 the tip
    // a cone, widest near its foot, some limbs lost and some long
    const reach = R * Math.min(1, 0.8 + 1.6 * s) * (1 - s) ** 0.9;
    const n = s > 0.94 ? 3 : 6;
    const turn = limbs() * 6.28;
    for (let j = 0; j < n; j++) {
      const a = turn + (6.283 * (j + 0.5 * (limbs() - 0.5))) / n;
      // (its shoots reach past it)
      const length = reach * (0.72 + 0.4 * limbs());
      const side = Math.cos(a - bearing);
      const long = Math.max(0.25, length * (1 + spread * side) - 0.6 * Math.min(size, SHOOT));
      const y = t.crownBase + crown * Math.min(0.99, s + ((limbs() - 0.5) * 0.7) / whorls);
      const gone = limbs() < 0.12 * (1 - s); // a limb the tree has dropped
      if (gone) continue;
      const rise = -0.22 + 0.95 * s - 0.24 * side * (1 - s) + 0.25 * (limbs() - 0.5);
      const out1 = unit([Math.cos(a), rise, Math.sin(a)]);
      const out2 = unit([Math.cos(a + 0.2 * (limbs() - 0.5)), rise + 0.4, Math.sin(a)]);
      const p0 = trunk(y);
      const p1 = add(p0, out1, 0.6 * long);
      const p2 = add(p1, out2, 0.4 * long);
      const thick = Math.min(0.5 * radius(y), 0.01 + 0.019 * long);
      const own = limb(p0, long, TRUNK);
      const when = { born: along(p0, long, H) };
      strand(
        [
          [p0, thick],
          [p1, 0.6 * thick],
          [p2, 0.003],
        ],
        own,
        when,
      );
      const shoot = Math.min(size, 0.3 + 0.75 * long); // short toward the tip, so the cone comes to a point
      // Keep the whorl's shoot budget while letting one side reach farther.
      const evenLength = Math.max(0.25, length - 0.6 * Math.min(size, SHOOT));
      const evenShoot = Math.min(size, 0.3 + 0.75 * evenLength);
      const count = Math.max(1, Math.round((1.9 * evenLength) / (0.42 * evenShoot)));
      for (let i = 0; i < count; i++) {
        const f = count === 1 ? 0.45 : 0.22 + (0.74 * i) / (count - 1);
        const q = f < 0.6 ? lerp(p0, p1, f / 0.6) : lerp(p1, p2, (f - 0.6) / 0.4);
        const offset = (i % 2 ? 1 : -1) * (0.35 + 0.6 * shoots()) * (1.15 - f);
        const b = a + offset;
        const high = shoots();
        const on: V3 = [0.6 * Math.cos(a) * f, 1.5 * high - 0.5, 0.6 * Math.sin(a) * f];
        const way: V3 = [Math.cos(b), rise * 0.5 + 0.7 * high - 0.05, Math.sin(b)];
        foliage(q, way, shoot * (0.8 + 0.4 * shoots()), shoots, on, own, when);
      }
    }
  }
  const tip = Math.min(size, 0.09 * H);
  foliage(trunk(H - 0.6 * tip), [0, 1, 0], tip, shoots, [0, 1, 0], TRUNK, { born: () => H - 0.6 * tip });
  // Limbs left standing on the trunk under the crown, here and there, long and crooked, their shoots toward the end: a
  // slim tree keeps the more of them, and the lower.
  const left = draws(t.number, 7);
  const slim = Math.min(1, Math.max(0, 1.5 - stem / (PINE_STOUT * H)));
  const lowest = t.crownBase * (0.5 - 0.28 * slim);
  const kept = Math.round((2 + 3 * left() + 4 * slim) / Math.sqrt(coarse));
  for (let i = 0; i < kept; i++) {
    const y = lowest + (t.crownBase - lowest) * ((i + left()) / kept);
    const a = 2.39996 * i + 1.2 * left() + t.number;
    const long = (0.6 + 0.5 * left()) * R * (0.55 + 0.45 * (y / t.crownBase));
    const droop = -0.28 + 0.4 * left();
    const bow = 0.5 * (left() - 0.5);
    const thick = Math.min(0.28 * stem, 0.014 + 0.018 * long);
    let p = trunk(y);
    const knots: Knot[] = [[p, thick]];
    const own = limb(p, long, TRUNK);
    const when = { born: along(p, long, H) };
    const joints = coarse > 2 ? 2 : 4;
    for (let k = 0; k < joints; k++) {
      const turn = a + bow * k + 0.35 * (left() - 0.5);
      const way = unit([Math.cos(turn), droop + 0.14 * k + 0.2 * (left() - 0.5), Math.sin(turn)]);
      const q = add(p, way, long / joints);
      knots.push([q, thick * (1 - (k + 1) / (joints + 0.3))]);
      // twigs to both sides, each with its tuft
      if (k > 0)
        for (const side of [-1, 1]) {
          const b = turn + side * (0.5 + 0.5 * left());
          const twig = unit([Math.cos(b), 0.15 + 0.35 * left(), Math.sin(b)]);
          const end = add(q, twig, 0.16 * long);
          const tuft = limb(q, 0.3 * long, own);
          wood(q, end, 0.35 * thick, 0.004, tuft, when);
          const tufted = Math.max(1, Math.round(3 / coarse));
          for (let j = 0; j < tufted; j++) {
            const high = left();
            const c = b + 1.1 * (j - (tufted - 1) / 2);
            const shoot = Math.min(size, 0.3 + 0.5 * long) * (0.7 + 0.35 * left());
            foliage(
              add(q, twig, (0.06 + 0.04 * j) * long),
              [Math.cos(c), 0.1 + 0.6 * high, Math.sin(c)],
              shoot,
              left,
              [0.6 * Math.cos(c), 1.5 * high - 0.5, 0.6 * Math.sin(c)],
              tuft,
              when,
            );
          }
        }
      p = q;
    }
    strand(knots, own, when);
  }
  // the stubs of limbs long dead, on the bare trunk
  const stubs = draws(t.number, 4);
  if (H > 2 && Math.hypot(...t.foot) < 80)
    for (let k = 0; k < 9; k++) {
      const y = t.crownBase * (0.35 + 0.65 * stubs());
      const a = stubs() * 6.28;
      wood(
        trunk(y),
        add(trunk(y), unit([Math.cos(a), 0.1 - 0.4 * stubs(), Math.sin(a)]), 0.2 + 0.7 * stubs() ** 2),
        0.014,
        0.004,
        TRUNK,
        { born: () => 0.8 * H },
      );
    }
  return (m) => m / H;
}

function broadLeaved(
  t: Standing<Tree>,
  { size, stem, trunk, flare, trunkTo, limb, wood, strand, foliage }: Hand,
): Clock {
  const H = t.height;
  const R = t.crownWidth / 2;
  // Place the tufts first, then grow the limbs that hold them. One side reaches out low and the other rises
  // over the fork. Each limb divides the tufts it carries and takes its thickness from their number.
  const fork = 0.85 * t.crownBase;
  const top = H - t.crownBase;
  const place = draws(t.number, 2);
  const shoots = draws(t.number, 3);
  const wind = draws(t.number, 4);
  const shape = draws(t.number, 9);
  const bearing = 2 * Math.PI * shape();
  const spread = 0.14 + 0.16 * shape();
  const many = Math.min(30, Math.max(12, Math.round(12 * t.crownWidth)));
  const tufts = Array.from({ length: many }, (_, i) => {
    const inner = i % 6 === 5;
    const up = 1 - (1.18 * (i + place())) / many; // from the crown's top to a little under its rim
    const a = i * 2.39996 + 0.7 * place();
    const side = Math.cos(a - bearing);
    const ball = R * (0.15 + 0.14 * place()) * (1 + 0.16 * side);
    const rim = (R - 0.8 * ball) * Math.sqrt(Math.max(0, 1 - up * up));
    const out_ = rim * (inner ? 0.5 : (0.78 + 0.36 * place()) * (1 + spread * side));
    // its underside is an arch: high round the trunk, low at the rim
    const arch = 0.14 * H * Math.max(0, 1 - (out_ / (1.05 * R)) ** 2) * (1 - Math.max(0, up));
    const high = Math.max(0.03, up * (inner ? 0.6 : 0.82 + 0.26 * place()));
    const lean = -spread * R * Math.max(0, up);
    const lift = -spread * top * side * (0.3 + 0.7 * Math.max(0, up));
    const y = t.crownBase + 0.95 * ball + (top - 1.75 * ball) * high + arch + lift;
    return {
      at: add(trunk(fork), [
        Math.cos(a) * out_ + Math.cos(bearing) * lean,
        y - fork,
        Math.sin(a) * out_ + Math.sin(bearing) * lean,
      ]),
      ball,
    };
  }).filter(({ at }) => {
    // none hangs in front of the trunk: the eye stays where it is, and the trunk in its sight
    const [x, y, z] = sub(at, t.foot);
    const far = Math.hypot(t.foot[0], t.foot[2]);
    const aside = Math.abs(x * t.foot[2] - z * t.foot[0]) / far;
    const nearer = -(x * t.foot[0] + z * t.foot[2]) / far;
    return !(nearer > 0.25 * R && aside < 0.5 * R && y < t.crownBase + 0.3 * top);
  });
  const thick = (count: number): number => Math.max(0.006, 0.86 * stem * (count / many) ** 0.5);
  // (its waist is halfway up: it widens again into the fork)
  trunkTo(fork, (y) => stem * (1 + 0.04 * (Math.max(0, y) / fork) ** 4) * flare(y), [
    trunk(fork + 1.5 * stem),
    0.2 * stem,
  ]);
  type Tuft = (typeof tufts)[number];
  const mean = (set: Tuft[]): V3 => {
    const m = set.reduce<V3>((sum, b) => add(sum, b.at), [0, 0, 0]);
    return [m[0] / set.length, m[1] / set.length, m[2] / set.length];
  };
  const gap = (p: V3, q: V3): number => Math.hypot(...sub(p, q));
  const farthest = (from: V3, set: Tuft[]): V3 =>
    set.reduce((best, b) => (gap(b.at, from) > gap(best, from) ? b.at : best), (set[0] as Tuft).at);
  // how far the tip goes in all: up the trunk, and out to the farthest shoots
  const whole = fork + 1.15 * gap(trunk(fork), farthest(trunk(fork), tufts)) + 0.3 * R;
  // While wood is young it bears its own leaves, in bunches all round it, and sheds them as the tip goes on:
  // so the crown
  // is at its tips at every age
  const early = draws(t.number, 8);
  const leafy = (d: number, long: number, at: (f: number) => V3, own: number): void => {
    for (let m = 0.04; m < long; m += Math.min(0.5 * size, 0.04 + 0.35 * (d + m))) {
      const when = { born: (): number => d + m, shed: d + m + 0.17 * whole * (0.7 + 0.6 * early()) };
      for (let i = 0; i < 4; i++) {
        const a = 1.5708 * i + 6.28 * early();
        const y = 1.4 * early() - 0.4;
        const way = unit([Math.cos(a), y + 0.3, Math.sin(a)]);
        foliage(at(m / long), way, size * (0.75 + 0.4 * early()), early, [0.8 * way[0], y, 0.8 * way[2]], own, when);
      }
    }
  };
  leafy(0, fork, (f) => trunk(f * fork), TRUNK);
  // a limb goes out before it goes up, and bends on the way
  // it starts on its own side of what it grows from (which runs `along`, `w` thick), and leaves it in a curve
  // (`d`: how far the tip had come when it got to `from`)
  const winding = (
    from: V3,
    along: V3,
    w: number,
    to: V3,
    w0: number,
    w1: number,
    own: number,
    forks: boolean,
    d: number,
  ): V3 => {
    const long = gap(from, to);
    const off = (k: number): number => k * long * (wind() - 0.5);
    const a = add(lerp(from, to, 0.36), [off(0.22), off(0.16) - 0.05 * long, off(0.22)]);
    const b = add(lerp(from, to, 0.7), [off(0.2), off(0.14) - 0.04 * long, off(0.2)]);
    const out_ = sub(a, from);
    const aside = unit(add(out_, along, -dot(out_, along)));
    const base = add(from, aside, 0.95 * (w - w0));
    const ridge: Knot[] = [
      [add(add(from, along, -4 * w), aside, 0.75 * w), 0.02 * w0], // (it comes out of its side as a ridge)
      [add(add(from, along, -1.6 * w), aside, 0.95 * (w - w0)), 0.8 * w0],
      [base, w0],
    ];
    const knots: Knot[] = [
      [base, w0],
      [a, 0.7 * w0 + 0.3 * w1],
      [b, 0.35 * w0 + 0.65 * w1],
      [to, w1],
    ];
    const way = unit(sub(to, b));
    if (forks) knots.push([add(to, way, 0.9 * w1), 0.25 * w1]); // (the web between the two that leave it)
    const when = { born: (p: V3): number => d + Math.min(long, gap(from, p)) };
    strand(knots, own, when);
    // the ridge comes with its girth, late; and while what it grows from is thin, this joins them (inside it, later)
    strand(ridge, own, { born: () => d + 0.5 * (whole - d) });
    wood(from, base, 0.7 * w0, w0, own, { born: () => d });
    leafy(
      d,
      long,
      (f) =>
        f < 0.36 ? lerp(base, a, f / 0.36) : f < 0.7 ? lerp(a, b, (f - 0.36) / 0.34) : lerp(b, to, (f - 0.7) / 0.3),
      own,
    );
    return way;
  };
  const tuft = ({ at: c, ball }: Tuft, from: number, came: number): void => {
    const own = limb(c, 1.3 * ball, from);
    const when = { born: (p: V3): number => came + 0.8 * gap(c, p) };
    const n = Math.max(6, Math.round((1.5 * 4 * Math.PI * ball * ball) / (size * size)));
    for (let i = 0; i < n; i++) {
      const y = 1 - (1.55 * (i + shoots())) / n; // (fewer beneath)
      const a = i * 2.39996 + shoots();
      const flat = Math.sqrt(Math.max(0, 1 - y * y));
      const d: V3 = [flat * Math.cos(a), y, flat * Math.sin(a)];
      const k = 0.45 + 0.6 * shoots() ** 0.6;
      const at = add(c, [d[0] * 1.15, d[1] * 0.75, d[2] * 1.15], ball * k);
      // (its twigs bend up and stop inside the leaves, where the shoots hide them)
      if (i % 9 === 4) {
        const [side, up] = [0.3 * Math.sin(5 * i), 0.22];
        const bend = add(c, [d[0] * 0.5 - d[2] * side, d[1] * 0.3 - 0.1, d[2] * 0.5 + d[0] * side], ball * k);
        const knots: Knot[] = [
          [c, 0.008],
          [bend, 0.005],
          [add(lerp(c, at, 0.55), [0, up * ball * 0.3, 0]), 0.002],
        ];
        strand(knots, own, when);
      }
      const length = size * (0.8 + 0.45 * shoots());
      // a shoot reaches out and then up
      const way = unit(add(d, [0, 0.45, 0]));
      foliage(add(at, way, -0.5 * length), way, length, shoots, [d[0] * k, d[1] * k, d[2] * k], own, when);
    }
  };
  const branch = (from: V3, along: V3, set: Tuft[], w: number, parent: number, d: number): void => {
    const only = set.length === 1 ? set[0] : undefined;
    if (only) {
      const own = limb(from, gap(from, only.at), parent);
      winding(from, along, w, only.at, Math.min(w, 1.2 * thick(1)), 0.012, own, false, d);
      tuft(only, own, d + gap(from, only.at));
      return;
    }
    const a = farthest(mean(set), set);
    const b = farthest(a, set);
    const halves = [set.filter((p) => gap(p.at, a) <= gap(p.at, b)), set.filter((p) => gap(p.at, a) > gap(p.at, b))];
    for (const half of halves) {
      if (!half.length) continue;
      const to = lerp(from, mean(half), set.length > 12 ? 0.36 : 0.5);
      const w1 = thick(half.length);
      const own = limb(from, gap(from, to), parent);
      const way = winding(from, along, w, to, Math.min(0.86 * w, 1.08 * w1), w1, own, true, d);
      branch(to, way, half, w1, own, d + gap(from, to));
    }
  };
  branch(trunk(fork), unit(sub(trunk(fork), trunk(0.8 * fork))), tufts, 1.04 * stem, TRUNK, fork);
  const atFork = fork / H;
  return (m) => (m < fork ? m / H : atFork + ((1 - atFork) * (m - fork)) / (whole - fork));
}

/**
 * A white cedar: a broad soft cone, fullest low down, its outline ragged. Limbs all the way up, that dip and turn up at
 * the end; from them its flat sprays hang outward, the upper over the lower, and only about the top do they stand up.
 */
function cedar(t: Standing<Tree>, { size, stem, trunk, flare, trunkTo, limb, strand, foliage }: Hand): Clock {
  const H = t.height;
  const R = t.crownWidth / 2;
  const radius = (y: number): number => Math.max(0.01, stem * Math.max(0, 1 - Math.max(0, y) / H) ** 0.9) * flare(y);
  trunkTo(H, radius);
  const crown = H - t.crownBase;
  const coarse = Math.max(1, size / SHOOT);
  const rows = Math.ceil(crown / Math.max(0.34, 0.6 * size));
  const limbs = draws(t.number, 2);
  const shoots = draws(t.number, 3);
  for (let k = 0; k <= rows; k++) {
    const s = k / rows; // 0 the lowest limbs, 1 the tip
    const reach = R * Math.min(1, 0.8 + 1.2 * s) * (1 - s) ** 0.72;
    const n = s > 0.93 ? 3 : 7;
    const turn = 6.283 * limbs();
    for (let j = 0; j < n; j++) {
      const a = turn + (6.283 * (j + 0.6 * (limbs() - 0.5))) / n;
      const length = reach * (0.55 + 0.65 * limbs() ** 0.7);
      const long = Math.max(0.15, length - 0.5 * Math.min(size, SHOOT));
      const y = t.crownBase + crown * Math.min(0.985, s + (0.8 * (limbs() - 0.5)) / rows);
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const p0 = trunk(y);
      const dip = -0.16 + 0.5 * s;
      const p1 = add(p0, [0.6 * long * c, 0.6 * long * dip, 0.6 * long * d]);
      const p2 = add(p1, [0.4 * long * c, 0.4 * long * (dip + 0.5), 0.4 * long * d]);
      const own = limb(p0, Math.max(0.3, long), TRUNK);
      const when = { born: (p: V3): number => y + 0.5 * (H - y) * Math.min(1, Math.hypot(...sub(p, p0)) / long) };
      const thick = Math.min(0.4 * radius(y), 0.007 + 0.013 * long);
      strand(
        [
          [p0, thick],
          [p1, 0.6 * thick],
          [p2, 0.003],
        ],
        own,
        when,
      );
      const shoot = Math.min(size, 0.3 + 0.35 * length);
      const count = Math.max(3, Math.round((4.2 * length) / (0.45 * shoot) / Math.sqrt(coarse)));
      for (let i = 0; i < count; i++) {
        const f = 0.3 + (0.7 * (i + shoots())) / count;
        const q = f < 0.6 ? lerp(p0, p1, f / 0.6) : lerp(p1, p2, (f - 0.6) / 0.4);
        const b = a + (i % 2 ? 1 : -1) * (0.15 + 0.75 * shoots()) * (1.25 - 0.7 * f);
        const high = shoots();
        // (the crown is one dense thing to the light, not a pile of tufts)
        const on: V3 = [0.85 * c * f, 0.25 + 0.5 * high * f, 0.85 * d * f];
        // (a limb's end reaches out; behind it the sprays hang)
        const hang = -1.7 + 1.3 * high + 1.1 * f ** 4 + 2.6 * s ** 5;
        const way: V3 = [Math.cos(b), hang, Math.sin(b)];
        foliage(add(q, [0, 0.12 * shoot, 0]), way, shoot * (0.8 + 0.4 * shoots()), shoots, on, own, when);
      }
    }
  }
  const tip = Math.min(size, 0.08 * H);
  foliage(trunk(H - 0.7 * tip), [0, 1, 0], tip, shoots, [0, 1, 0], TRUNK, { born: () => H - 0.7 * tip });
  // under the crown a few old limbs hang on, thin and drooping, with a spray or two; and the stubs of others
  const left = draws(t.number, 4);
  if (Math.hypot(...t.foot) < 80)
    for (let k = 0; k < Math.round(2.6 * t.crownBase); k++) {
      const y = t.crownBase * (0.3 + 0.7 * left() ** 0.5);
      const a = 6.283 * left();
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const long = y < 0.65 * t.crownBase ? 0.15 + 0.25 * left() : R * (0.5 + 0.4 * left());
      const p0 = trunk(y);
      const p1 = add(p0, [0.6 * long * c, -0.12 * long, 0.6 * long * d]);
      const p2 = add(p1, [0.4 * long * c, (0.3 * left() - 0.2) * long, 0.4 * long * d]);
      const own = limb(p0, long, TRUNK);
      const when = { born: (): number => 0.8 * H };
      strand(
        [
          [p0, 0.012],
          [p1, 0.008],
          [p2, 0.004],
        ],
        own,
        when,
      );
      if (y < 0.75 * t.crownBase) continue;
      for (let i = 0; i < 3; i++) {
        const b = a + 1.4 * (left() - 0.5);
        const way: V3 = [Math.cos(b), 0.2 + 0.7 * left(), Math.sin(b)];
        foliage(
          i % 2 ? lerp(p0, p1, 0.5 + 0.5 * left()) : lerp(p1, p2, left()),
          way,
          0.9 * size,
          left,
          [0.6 * c, 0.2, 0.6 * d],
          own,
          when,
        );
      }
    }
  return (m) => m / H;
}

/**
 * A paper birch: a slim trunk to the top, thin limbs that rise from it and arch over, and from them fine twigs that
 * hang, their leaves apart enough to see the sky and the white wood through.
 */
function birch(t: Standing<Tree>, { size, stem, trunk, flare, trunkTo, limb, strand, foliage }: Hand): Clock {
  const H = t.height;
  const R = t.crownWidth / 2;
  const radius = (y: number): number =>
    Math.max(0.006, stem * Math.max(0, 1 - Math.max(0, y) / H) ** 0.8) * (1 + 0.5 * (flare(y) - 1));
  trunkTo(0.97 * H, radius);
  const crown = H - t.crownBase;
  const coarse = Math.max(1, size / SHOOT);
  const limbs = draws(t.number, 2);
  const shoots = draws(t.number, 3);
  const many = Math.round(10 + 1.5 * crown);
  for (let i = 0; i < many; i++) {
    const s = (i + limbs()) / many;
    const y = t.crownBase + 0.93 * crown * s;
    const a = 2.39996 * i + 0.9 * limbs();
    // an oval, fullest under its middle; a limb rises, so it starts under where its leaves are
    const long = Math.max(0.35, 1.2 * R * Math.sqrt(Math.max(0, 1 - ((s - 0.3) / 0.72) ** 2)) * (0.75 + 0.4 * limbs()));
    const rise = 0.65 + 0.9 * s + 0.35 * (limbs() - 0.5);
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const p0 = trunk(y);
    const p1 = add(p0, unit([c, rise, d]), 0.55 * long);
    const p2 = add(p1, unit([c, 0.45 * rise, d]), 0.45 * long);
    const own = limb(p0, long, TRUNK);
    const when = { born: (p: V3): number => y + 0.6 * (H - y) * Math.min(1, Math.hypot(...sub(p, p0)) / long) };
    const thick = Math.min(0.45 * radius(y), 0.007 + 0.011 * long);
    strand(
      [
        [p0, thick],
        [p1, 0.6 * thick],
        [p2, 0.003],
      ],
      own,
      when,
    );
    const twigs = Math.max(2, Math.round((2 + 3 * long) / coarse));
    for (let j = 0; j < twigs; j++) {
      const f = 0.28 + (0.72 * (j + 0.5 * limbs())) / twigs;
      const q = f < 0.55 ? lerp(p0, p1, f / 0.55) : lerp(p1, p2, (f - 0.55) / 0.45);
      const b = a + (j % 2 ? 1 : -1) * (0.4 + 0.8 * limbs()) * (1.2 - 0.7 * f);
      const [e, g] = [Math.cos(b), Math.sin(b)];
      const reach = (0.4 + 0.5 * limbs()) * Math.min(1.3, 0.5 + 0.5 * long);
      const over = add(q, [0.6 * reach * e, 0.12 * reach, 0.6 * reach * g]);
      const end = add(over, [0.35 * reach * e, -0.5 * reach, 0.35 * reach * g]);
      const twig = limb(q, reach, own);
      strand(
        [
          [q, 0.006],
          [over, 0.004],
          [end, 0.0015],
        ],
        twig,
        when,
      );
      for (let k = 0; k < 4; k++) {
        const u = (k + shoots()) / 4;
        const at = u < 0.6 ? lerp(q, over, u / 0.6) : lerp(over, end, (u - 0.6) / 0.4);
        const h = b + 2.2 * (shoots() - 0.5);
        const high = shoots();
        const way: V3 = [Math.cos(h), 0.35 - 1.3 * u + 0.5 * (high - 0.5), Math.sin(h)];
        // (light comes in from every side: even its lowest leaves are not dark)
        const on: V3 = [0.7 * e * f, 0.6 * s + 0.6 * high - 0.1, 0.7 * g * f];
        foliage(at, way, size * (0.7 + 0.4 * shoots()), shoots, on, twig, when);
      }
    }
  }
  for (let k = 0; k < 4; k++) {
    const a = 1.571 * k + shoots();
    const way: V3 = k > 0 ? [Math.cos(a), 0.6, Math.sin(a)] : [0, 1, 0];
    foliage(trunk(0.95 * H), way, 0.8 * size, shoots, [0.4 * way[0], 0.8, 0.4 * way[2]], TRUNK, {
      born: () => 0.95 * H,
    });
  }
  return (m) => m / H;
}

/** A shrub: its stems lean out from one root, each holding its own mound of leaves, from its tip almost to the root. */
function shrub(t: Standing<Shrub>, far: number, pen: Pick<Hand, 'limb' | 'wood' | 'strand' | 'foliage'>): Clock {
  const [H, R] = [t.height, t.width / 2];
  const size = Math.min(Math.max(0.3 * Math.min(H, R) + 0.08, LEAST * far), 0.6 * Math.min(H, 2 * R));
  const place = draws(t.number, 2);
  const shoots = draws(t.number, 3);
  const whole = 1.1 * Math.hypot(H, R);
  const gap = (p: V3, q: V3): number => Math.hypot(...sub(p, q));
  for (let i = 0; i < t.stems; i++) {
    const a = i * 2.39996 + 1.1 * place();
    // the middle ones stand up, the outer ones lean out
    const out_ = t.stems === 1 ? 0 : R * Math.sqrt((i + 0.35) / t.stems) * (0.62 + 0.2 * place());
    const tall = H * (1 - 0.5 * (out_ / R) ** 2) * (0.78 + 0.22 * place());
    const ball = Math.max(0.42 * Math.min(R, H) * (0.8 + 0.5 * place()), 0.5 * size);
    const tip = add(t.foot, [out_ * Math.cos(a), Math.max(0.5 * tall, tall - 0.8 * ball), out_ * Math.sin(a)]);
    const own = pen.limb(t.foot, gap(t.foot, tip) + ball, TRUNK);
    const bend = add(lerp(t.foot, tip, 0.5), [0, 0.08 * H, 0]);
    const thick = Math.min(0.03, 0.014 * H);
    const up: Growing = { born: (p) => gap(t.foot, p) };
    pen.strand(
      [
        [add(t.foot, [0, -0.05, 0]), thick],
        [bend, 0.7 * thick],
        [tip, 0.3 * thick],
      ],
      own,
      up,
    );
    const n = Math.max(5, Math.round((7 * ball * (ball + 0.6 * tall)) / (size * size)));
    for (let k = 0; k < n; k++) {
      const y = 1 - (2 * (k + shoots())) / n;
      const turn = k * 2.39996 + shoots();
      const flat = Math.sqrt(Math.max(0, 1 - y * y));
      const d: V3 = [flat * Math.cos(turn), y, flat * Math.sin(turn)];
      const deep = 0.5 + 0.55 * shoots() ** 0.6;
      // under its middle the mound runs down to the ground
      const down = y < 0 ? Math.max(ball, 0.85 * (tip[1] - t.foot[1])) : 0.8 * ball;
      const at = add(tip, [d[0] * ball * deep, d[1] * down * deep, d[2] * ball * deep]);
      const long = size * (0.75 + 0.45 * shoots());
      const way = unit(add(d, [0, 0.7, 0]));
      pen.foliage(add(at, way, -0.5 * long), way, long, shoots, [d[0] * deep, d[1] * deep, d[2] * deep], own, up);
    }
  }
  return (m) => m / whole;
}

/** what a plant's program draws with: places from its foot, and the limb each piece is on */
interface MadePen {
  strand: (knots: Knot[], limb: number, starts: number, pace: number, holds: boolean) => number;
  shoot: (where: V3, toward: V3, length: number, limb: number, starts: number) => void;
}
type Program = (one: Record<string, number>, w: typeof WORK, pen: MadePen) => void;
/** each program once, by what it says */
const programs = new Map<string, Program>();
/** A plant that a form describes, drawn by its program. */
function described(t: Standing<Described>, far: number, pen: Pick<Hand, 'limb' | 'strand' | 'foliage'>): Clock {
  let run = programs.get(t.program);
  if (!run) {
    run = new Function('one', 'w', 'pen', t.program) as Program;
    programs.set(t.program, run);
  }
  const next = draws(t.number, 3);
  const one = { ...t.given, height: t.height, width: t.width, number: t.number, finest: LEAST * far };
  /** what isn't a number, or is a size under 0, is never drawn */
  const sound = (what: string, sizes: number[], places: V3[] = []): void => {
    const bad = sizes.find((x) => !(x >= 0 && x < Infinity)) ?? places.flat().find((x) => !Number.isFinite(x));
    if (bad !== undefined) throw new Error(`${what} is ${bad}: sizes are 0 or more, and places are numbers`);
  };
  afresh();
  try {
    run(one, WORK, {
      strand(knots, on, starts, pace, holds) {
        sound('A width, starts or pace of a strand', [...knots.map((k) => k[1]), starts, pace]);
        sound(
          'A place of a strand',
          [],
          knots.map((k) => k[0]),
        );
        const line = knots.map(([at, width]): Knot => [add(t.foot, at), width / 2]);
        const [root, tip] = [(line[0] as Knot)[0], (line[line.length - 1] as Knot)[0]];
        const own = holds ? pen.limb(root, Math.hypot(...sub(tip, root)), on) : on;
        pen.strand(line, own, { born: (p) => starts + pace * Math.hypot(...sub(p, root)) }, BLADE);
        return own;
      },
      shoot(where, toward, length, on, starts) {
        sound('A length or starts of a shoot', [length, starts]);
        sound('A place of a shoot', [], [where, toward]);
        pen.foliage(add(t.foot, where), toward, length, next, [0, 0.8, 0], on, { born: () => starts });
      },
    });
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    throw new Error(`Drawing the plant “${t.name}”, ${t.height.toFixed(2)} m high: ${why}.`, { cause: e });
  }
  return (m) => m / t.height;
}

type Pen = Pick<Hand, 'limb' | 'wood' | 'strand' | 'foliage'>;
/** A tree, drawn with the `pen`: each of its stems, which lean apart from one root, the first the tallest. */
function treeOf(t: Standing<Tree>, far: number, pen: Pen): Clock {
  if (t.stems === 1) return stemOf(t, far, pen, [0, 0]);
  const own = draws(t.number, 20);
  const turn = 6.283 * own();
  const { apart } = HABIT[t.habit];
  const clocks = Array.from({ length: t.stems }, (_, i) => {
    const a = turn + (6.283 * (i + 0.5 * (own() - 0.5))) / t.stems;
    const out_ = 1.1 * trunkOf(t) * (t.stems > 2 ? 1.25 : 1);
    const share = i === 0 ? 1 : 0.74 + 0.2 * own();
    const foot = add(t.foot, [out_ * Math.cos(a), 0, out_ * Math.sin(a)]);
    foot[1] += t.slope[0] * out_ * Math.cos(a) + t.slope[1] * out_ * Math.sin(a);
    const one = { ...t, stems: 1, foot, height: share * t.height, crownBase: share * t.crownBase };
    const leans = apart * (0.7 + 0.6 * own());
    one.crownWidth = 0.7 * t.crownWidth;
    one.number = Math.floor(own() * 2 ** 32) >>> 0;
    return stemOf(one, far, pen, [leans * Math.cos(a), leans * Math.sin(a)]);
  });
  return clocks[0] as Clock;
}
/** One stem: its trunk and roots, then its limbs and leaves as its habit has them. `apart`: how far its tip leans from
 * the others', as a share of its height. */
function stemOf(t: Standing<Tree>, far: number, pen: Pen, apart: readonly [number, number]): Clock {
  const way = HABIT[t.habit];
  const size = Math.min(Math.max(SHOOT, LEAST * far), 0.75 * t.crownWidth);
  const H = t.height;
  const r = draws(t.number, 1);
  const x = r() - 0.5;
  const z = r() - 0.5;
  const angle = r() * 6.28;
  const frequency = 1.5 + 2 * r();
  const lean = way.lean(r()) * H;
  const bow = way.sweep * H;
  const bowed = 6.283 * r();
  const trunk = (y: number): V3 => {
    const s = y / H;
    const k = s * s * (1.5 - s) * 2;
    const wave = 0.006 * H * Math.sin(frequency * 3 * s + angle) * s;
    // (a swept foot: it leaves the ground at a slant and is upright within a metre or two)
    const swept = bow * (1 - Math.exp(-Math.max(0, y) / (0.11 * H)));
    const off = (i: 0 | 1): number => H * apart[i] * Math.max(0, s) ** 0.8;
    return add(t.foot, [
      x * lean * k + wave + swept * Math.cos(bowed) + off(0),
      y,
      z * lean * k - wave + swept * Math.sin(bowed) + off(1),
    ]);
  };
  const stem = trunkOf(t);
  const flare = (y: number): number => 1 + 0.5 * Math.exp(-Math.max(0, y) / (1.8 * stem));
  const up: Growing = { born: (p) => Math.max(0, p[1] - t.foot[1]) };
  const trunkTo = (top: number, radius: (y: number) => number, beyond?: Knot): void => {
    const n = Math.max(3, Math.min(14, Math.ceil(top / Math.max(0.8, 2 * size))));
    const low = Math.min(6 * stem, 0.55 * top);
    const ys = [
      -0.4,
      0,
      0.2 * low,
      0.5 * low,
      ...Array.from({ length: n }, (_, i) => low + ((top - low) * i) / (n - 1)),
    ];
    const knots = ys.map((y): Knot => [trunk(y), radius(y)]);
    pen.strand(beyond ? [...knots, beyond] : knots, TRUNK, up);
  };
  if (stem > 0.0007 * far) roots(t, stem, pen.strand);
  const hand: Hand = { size, stem, trunk, flare, trunkTo, ...pen };
  return way.grow(t, hand);
}

/** `grown`: without what a grown one has shed, for a page that never shows it younger than its leaves say */
function build(t: Standing, grown: boolean): { pieces: Piece[]; limbs: Limb[] } {
  const out: Piece[] = [];
  const limbs: Limb[] = [];
  const limb = (base: V3, long: number, from: number): number => limbs.push({ base, long, from }) - 1;
  const far = Math.hypot(...t.foot);
  const strand = (knots: readonly Knot[], own: number, when: Growing, picture = WOOD): void => {
    if (grown && when.shed !== undefined) return;
    const thick = Math.max(...knots.map((k) => k[1]));
    if (own >= 0 && 2 * thick < FINEST * far) return;
    const line = curved(knots, thick > 0.002 * far ? 4 : thick > 0.0005 * far ? 2 : 1);
    const way = line.map((_, i) =>
      unit(sub((line[i + 1] ?? (line[i] as Knot))[0], (line[i - 1] ?? (line[i] as Knot))[0])),
    );
    let born = when.born((line[0] as Knot)[0]);
    let along = 0;
    for (let i = 1; i < line.length; i++) {
      const [a, w0] = line[i - 1] as Knot;
      const [b, w1] = line[i] as Knot;
      // two that meet share their corners: each end is as wide, and turned as, the other's
      const phase = packed(way[i] as V3);
      const from = born;
      born = Math.max(born, when.born(b));
      const grows: Piece['grows'] = [from, born, when.shed ?? Infinity, 0];
      out.push({
        at: a,
        way: sub(b, a),
        w0,
        w1,
        picture,
        phase,
        on: way[i - 1] as V3,
        limb: own,
        grows,
        along,
        away: 0,
      });
      along += Math.hypot(...sub(b, a));
    }
  };
  const wood = (a: V3, b: V3, w0: number, w1: number, own: number, when: Growing): void =>
    strand(
      [
        [a, w0],
        [b, w1],
      ],
      own,
      when,
    );
  const foliage = (at: V3, dir: V3, length: number, next: () => number, on: V3, own: number, when: Growing): void => {
    if (grown && when.shed !== undefined) {
      // (what comes after it in the sequence is as it would be)
      next();
      next();
      return;
    }
    // one that points at the eye would be seen as a line: it is turned half aside
    const sight = unit(at);
    const d = unit(add(unit(dir), sight, -0.6 * dot(unit(dir), sight)));
    const way: V3 = [d[0] * length, d[1] * length, d[2] * length];
    const picture = pictureOf(leafage(t), length, next());
    const born = when.born(at);
    const grows: Piece['grows'] = [born, born, when.shed ?? Infinity, 0];
    out.push({
      at,
      way,
      w0: length / 2,
      w1: length / 2,
      picture,
      phase: next(),
      on,
      limb: own,
      grows,
      along: 0,
      away: 0,
    });
  };
  const pen = { limb, wood, strand, foliage };
  const grow = (): Clock => {
    switch (t.kind) {
      case 'fern':
        return fern(t, foliage);
      case 'shrub':
        return shrub(t, far, pen);
      case 'plant':
        return described(t, far, pen);
      case 'tree':
        return treeOf(t, far, pen);
    }
  };
  const clock = grow();
  const share = (m: number): number => LAST * Math.min(1, Math.max(0, clock(m)));
  // (a limb's pieces are shed together: worked out once for them all)
  let [last, lastGoes] = [Number.NaN, 0];
  for (const p of out) {
    const [from, to, shed] = p.grows;
    const born = share(from);
    if (shed === Infinity) {
      p.grows = [born, share(to), KEPT, KEPT];
      continue;
    }
    if (shed !== last) [last, lastGoes] = [shed, growthAt(Math.min(1, LAST * clock(shed)))];
    let goes = lastGoes;
    if (p.picture >= 0) {
      const early = (BARES / TREE_GROWS) * ((p.phase * 17.3) % 1);
      goes = Math.min(goes, Math.max(goes - early, growthAt(born) + 0.04));
    }
    p.grows = [born, share(to), sizeAt(goes), goes];
  }
  return { pieces: out, limbs };
}

/**
 * every tree's pieces, the farthest tree first and in it the farthest piece first; the wood among them again on its
 * own, for the pass that draws nothing else; their limbs, 4 floats each; and how far each tree comes: out from its
 * foot to either side, and up. One that is `unseen` keeps its place in the order and has no pieces
 */
export interface Made {
  order: Standing[];
  pieces: Float32Array;
  first: Uint32Array;
  wood: Float32Array;
  firstWood: Uint32Array;
  limbs: Float32Array;
  reach: Float32Array;
}
/**
 * One plant's pieces, the farthest first, its limbs, how many of the pieces are wood, and how far it comes: out from
 * its foot to either side, and up.
 */
export interface Built {
  pieces: Piece[];
  limbs: Limb[];
  woody: number;
  out: number;
  up: number;
}
export function plantOf(t: Standing, grown = false): Built {
  const { pieces, limbs } = build(t, grown);
  let [woody, out, up] = [0, 0, 0];
  const [fx, fy, fz] = t.foot;
  // (a quarter of a million pieces: no arrays made on the way, and no Math.hypot, which is several times slower)
  for (const p of pieces) {
    const [ax, ay, az] = p.at;
    const [wx, wy, wz] = p.way;
    const [mx, my, mz] = [ax + 0.5 * wx, ay + 0.5 * wy, az + 0.5 * wz];
    p.away = Math.sqrt(mx * mx + my * my + mz * mz);
    if (p.picture < 0) woody++;
    const wide = Math.max(p.w0, p.w1);
    const [x, y, z] = [ax - fx, ay - fy, az - fz];
    const [ex, ez] = [x + wx, z + wz];
    out = Math.max(out, Math.sqrt(x * x + z * z) + wide, Math.sqrt(ex * ex + ez * ez) + wide);
    up = Math.max(up, y + wide, y + wy + wide);
  }
  pieces.sort((a, b) => b.away - a.away);
  return { pieces, limbs, woody, out, up };
}
/** The farthest first. */
export const byDistance = (trees: readonly Standing[]): Standing[] =>
  trees
    .map((t) => ({ t, far: Math.hypot(...t.foot) }))
    .sort((a, b) => b.far - a.far)
    .map(({ t }) => t);
/**
 * A plant's limbs after those in `into`, four numbers each: its base; and how many limbs back what it grows from is
 * (0: the trunk), and its length.
 */
export function addLimbs(into: number[], limbs: readonly Limb[]): void {
  for (const [k, l] of limbs.entries())
    into.push(...l.base, 64 * (l.from === TRUNK ? 0 : k - l.from) + Math.min(63, Math.max(0.1, l.long)));
}
/** a forest takes a while: it stops for the page to draw each time it has been at it so many milliseconds */
const TURN = 6;
/** one that is unseen */
const NOTHING: Built = { pieces: [], limbs: [], woody: 0, out: 0, up: 0 };
function* making(trees: readonly Standing[], unseen: (t: Standing) => boolean): Generator<'more', Made> {
  let t0 = performance.now();
  const order = byDistance(trees);
  const first = new Uint32Array(order.length + 1);
  const firstWood = new Uint32Array(order.length + 1);
  const reach = new Float32Array(order.length * 2);
  const limbs: number[] = [];
  const all: Piece[][] = [];
  for (const [i, t] of order.entries()) {
    if (performance.now() - t0 > TURN) {
      yield 'more';
      t0 = performance.now();
    }
    const { pieces, limbs: own, woody, out, up } = unseen(t) ? NOTHING : plantOf(t);
    const base = limbs.length / 4;
    addLimbs(limbs, own);
    if (base > 0) for (const p of pieces) if (p.limb >= 0) p.limb += base;
    first[i + 1] = (first[i] as number) + pieces.length;
    firstWood[i + 1] = (firstWood[i] as number) + woody;
    reach.set([out, up], i * 2);
    all.push(pieces);
  }
  const pieces = new Float32Array((first[order.length] as number) * PIECE);
  const wood = new Float32Array((firstWood[order.length] as number) * PIECE);
  let [k, kw] = [0, 0];
  for (const [i, list] of all.entries()) {
    if (performance.now() - t0 > TURN) {
      yield 'more';
      t0 = performance.now();
    }
    for (const p of list) {
      for (let n = 0; n < 3; n++) {
        pieces[k + n] = p.at[n] as number;
        pieces[k + 3 + n] = p.way[n] as number;
        pieces[k + 12 + n] = p.on[n] as number;
      }
      pieces[k + 6] = p.w0;
      pieces[k + 7] = p.w1;
      pieces[k + 8] = p.picture;
      pieces[k + 9] = p.phase;
      pieces[k + 10] = i;
      pieces[k + 11] = p.limb;
      for (let n = 0; n < 4; n++) pieces[k + 15 + n] = p.grows[n] as number;
      pieces[k + 19] = p.along;
      k += PIECE;
      if (p.picture >= 0) continue;
      wood.set(pieces.subarray(k - PIECE, k), kw);
      kw += PIECE;
    }
  }
  return { order, pieces, first, wood, firstWood, limbs: Float32Array.from(limbs), reach };
}
/** all of it at once */
export function piecesOf(trees: readonly Standing[], unseen: (t: Standing) => boolean = () => false): Made {
  const work = making(trees, unseen);
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

/**
 * How tall a tree is at a growth (0: a seed, 1: full grown), as a share of its full height: a seedling for a
 * while, then
 * up, slowing to its height. The one place this is worked out: the draw and the shade are both given it.
 */
export const sizeAt = (growth: number): number => growth ** 2.2 * (1 + 2.2 * (1 - growth));
/** the growth at which a tree is so tall: sizeAt the other way round */
export function growthAt(size: number): number {
  let [low, high] = [0, 1];
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    if (sizeAt(mid) < size) low = mid;
    else high = mid;
  }
  return high;
}
/** how far behind the first the last tree starts, as a share of the time one takes */
const LATE = 0.8;
/** seconds for all the trees to grow, and for one */
export const TREES_GROW = 21;
const TREE_GROWS = TREES_GROW / (1 + LATE);
/** seconds by which all that was shed has fallen and gone */
const FALLEN = 14;
/**
 * How far behind the first each tree starts: the one with the most wood (its height by its trunk's section) first, the
 * slightest last. Shrinking is growing backwards, so the biggest are also the last to go.
 */
export function startsOf(trees: readonly Plant[]): Float32Array {
  const wood = trees.map((t) => t.height * trunkOf(t) ** 2);
  const bySize = [...trees.keys()].sort((a, b) => (wood[b] as number) - (wood[a] as number));
  const late = new Float32Array(trees.length);
  for (const [rank, i] of bySize.entries()) late[i] = (LATE * rank) / Math.max(1, trees.length - 1);
  return late;
}

// ---- the pictures ----
export const SIDE = 512;
/**
 * The foliage, drawn once: each picture a shoot that grows up from the middle of its bottom edge. red: the leaf's tint;
 * green, blue: the way it faces, across the picture and along it; alpha: coverage (premultiplied, so a smaller copy
 * holds the true share of the pixel that is leaf).
 */
export function drawPicture(c: OffscreenCanvasRenderingContext2D, layer: number): void {
  const broad = layer >= 4 && layer < 8;
  if (layer >= 8) {
    if (layer < 12) drawCedar(c, layer);
    else drawBirch(c, layer);
    return;
  }
  const r = draws(layer + 1, 9);
  const ink = (tint: number, nx: number, ny: number): string => {
    const b = (v: number): number => Math.round(255 * Math.min(1, Math.max(0, v)));
    return `rgb(${b(tint)},${b(0.5 + 0.5 * nx)},${b(0.5 + 0.5 * ny)})`;
  };
  const leaf = (x: number, y: number, a: number, long: number, tint: number): void => {
    const [dx, dy] = [Math.cos(a), -Math.sin(a)]; // (a: from the right, up; the canvas counts down)
    const wide = long * (0.26 + 0.08 * r());
    const tilt = 0.5 * (r() - 0.5);
    for (const side of [-1, 1]) {
      const [sx, sy] = [side * -dy * wide, side * dx * wide];
      c.fillStyle = ink(tint * (side < 0 ? 0.92 : 1), side * -dy * 0.45 + tilt, -(side * dx) * 0.45 + tilt);
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(
        x + dx * long * 0.2 + sx,
        y + dy * long * 0.2 + sy,
        x + dx * long * 0.6 + sx,
        y + dy * long * 0.6 + sy,
        x + dx * long,
        y + dy * long,
      );
      c.closePath();
      c.fill();
    }
  };
  const twig = (x: number, y: number, a: number, long: number, wide: number): void => {
    c.strokeStyle = ink(0.3, 0, 0);
    c.lineWidth = wide;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a) * long, y - Math.sin(a) * long);
    c.stroke();
  };
  // a twig in its leaves; `one`: a leaf's or a needle's length, pixels
  const dressed = (x: number, y: number, a: number, long: number, one: number): void => {
    twig(x, y, a, long, Math.max(1, 0.06 * one));
    const n = Math.max(3, Math.round((broad ? 3.4 : 15) * (long / one)));
    for (let i = 0; i <= n; i++) {
      const f = (i + 0.3 * r()) / n;
      const [px, py] = [x + Math.cos(a) * long * f, y - Math.sin(a) * long * f];
      const tint = 0.5 + 0.5 * r() * (0.6 + 0.4 * f);
      if (broad) leaf(px, py, a + (i === n ? 0 : (i % 2 ? 1 : -1) * (0.6 + 0.7 * r())), one * (0.75 + 0.5 * r()), tint);
      else
        for (const side of [-1, 1]) {
          const b = a + side * (0.25 + 0.65 * r()) * (1.1 - 0.5 * f);
          c.strokeStyle = ink(tint, side * Math.sin(b) * 0.6, 0.35 + 0.3 * (r() - 0.5));
          c.lineWidth = Math.max(0.9, 0.028 * one);
          c.beginPath();
          c.moveTo(px, py);
          c.lineTo(px + Math.cos(b) * one * (0.7 + 0.4 * r()), py - Math.sin(b) * one * (0.7 + 0.4 * r()));
          c.stroke();
        }
    }
  };
  const shoot = (x: number, y: number, a: number, long: number, one: number): void => {
    const sides = broad ? 6 : 5;
    for (let i = 0; i < sides; i++) {
      const f = 0.12 + (0.72 * (i + 0.7 * (r() - 0.5))) / sides;
      const b = a + (i % 2 ? 1 : -1) * (broad ? 0.6 + 0.35 * r() : 0.35 + 0.5 * r());
      dressed(
        x + Math.cos(a) * long * f,
        y - Math.sin(a) * long * f,
        b,
        long * (broad ? 0.42 : 0.3 + 0.2 * r()) * (1.1 - 0.6 * f),
        one,
      );
    }
    dressed(x, y, a, long * 0.86, one);
  };
  const up = Math.PI / 2;
  const full = SIDE * (broad ? 0.135 : 0.125); // a leaf or a needle 7 cm long, on a shoot of 55
  c.lineCap = 'round';
  if (layer % 4 < 2) {
    shoot(SIDE / 2, SIDE - 2, up, SIDE * 0.95, full);
    return;
  }
  // a bough: shoots on a limb, their leaves a third the size, as the picture is about three times as wide
  twig(SIDE / 2, SIDE - 2, up, SIDE * 0.8, 4);
  for (let i = 0; i < 17; i++) {
    const f = 0.04 + (0.66 * i) / 16;
    const b = up + (i % 2 ? 1 : -1) * (0.35 + 0.75 * r()) * (1.1 - 0.6 * f);
    shoot(SIDE / 2, SIDE * (1 - f), b, SIDE * 0.36 * (0.85 + 0.3 * r()), full * 0.34);
  }
}
/** a colour that says a leaf's tint and the way it faces (drawPicture) */
const inkOf = (tint: number, nx: number, ny: number): string => {
  const b = (v: number): number => Math.round(255 * Math.min(1, Math.max(0, v)));
  return `rgb(${b(tint)},${b(0.5 + 0.5 * nx)},${b(0.5 + 0.5 * ny)})`;
};
type At = [x: number, y: number];
const UP = Math.PI / 2;
/** so far from a place along a bearing (from the right, up; the canvas counts down) */
const onward = ([x, y]: At, a: number, long: number): At => [x + Math.cos(a) * long, y - Math.sin(a) * long];
/** A bough's picture: shoots on a limb, a third the size. */
function boughOf(
  c: OffscreenCanvasRenderingContext2D,
  r: () => number,
  shoot: (p: At, a: number, long: number) => void,
) {
  c.strokeStyle = inkOf(0.3, 0, 0);
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(SIDE / 2, SIDE - 2);
  c.lineTo(SIDE / 2, SIDE * 0.2);
  c.stroke();
  for (let i = 0; i < 19; i++) {
    const f = 0.03 + (0.67 * i) / 18;
    const b = UP + (i % 2 ? 1 : -1) * (0.35 + 0.75 * r()) * (1.1 - 0.6 * f);
    shoot([SIDE / 2, SIDE * (1 - f)], b, SIDE * 0.34 * (0.85 + 0.3 * r()));
  }
}
/** A cedar's: flat fans of scaly cords, each branching to both sides in its own plane as a pressed fern does. */
function drawCedar(c: OffscreenCanvasRenderingContext2D, layer: number): void {
  const r = draws(layer + 1, 9);
  c.lineCap = 'round';
  const cord = (p: At, a: number, bend: number, long: number, wide: number, ink: string): void => {
    const [m, q] = [onward(p, a, 0.5 * long), onward(onward(p, a, 0.5 * long), a + bend, 0.5 * long)];
    c.strokeStyle = ink;
    c.lineWidth = wide;
    c.beginPath();
    c.moveTo(...p);
    c.quadraticCurveTo(...m, ...q);
    c.stroke();
  };
  const fan = (p: At, a: number, long: number): void => {
    const [nx, ny] = [0.6 * (r() - 0.5), 0.6 * (r() - 0.5)];
    const deep = 0.22 + 0.3 * r();
    const wide = Math.max(1.3, 0.042 * long);
    cord(p, a, 0, long, 1.2 * wide, inkOf(deep * 0.8, nx, ny));
    const n = 7;
    for (let i = 0; i < n; i++) {
      const f = 0.1 + (0.86 * i) / n;
      const side = i % 2 ? 1 : -1;
      const b = a + side * (0.78 - 0.25 * f);
      const reach = long * 0.46 * (1 - f) ** 0.7 * (0.8 + 0.4 * r());
      const from = onward(p, a, f * long);
      cord(from, b, -0.25 * side, reach, wide, inkOf(deep, nx, ny));
      for (let j = 1; j < 5; j++) {
        const g = j / 5;
        const turn = j % 2 ? 1 : -1;
        // the young ends are the palest
        const ink = inkOf(deep + 0.3 * g + 0.35 * f + 0.12 * r(), nx + 0.15 * turn, ny);
        cord(onward(from, b, g * reach), b + 0.6 * turn, -0.2 * turn, reach * 0.42 * (1.15 - g), 0.95 * wide, ink);
      }
    }
  };
  const shoot = (p: At, a: number, long: number): void => {
    cord(p, a, 0, 0.7 * long, Math.max(1, 0.012 * long), inkOf(0.25, 0, 0));
    for (let i = 0; i < 7; i++) {
      const f = 0.04 + (0.62 * i) / 7;
      const b = a + (i % 2 ? 1 : -1) * (0.4 + 0.45 * r()) * (1.1 - 0.5 * f);
      fan(onward(p, a, f * long), b, long * (0.34 + 0.2 * r()) * (1.1 - 0.4 * f));
    }
    fan(onward(p, a, 0.5 * long), a, 0.48 * long);
  };
  if (layer % 4 < 2) shoot([SIDE / 2, SIDE - 2], UP, 0.98 * SIDE);
  else boughOf(c, r, shoot);
}
/** A birch's: small leaves, egg shaped with a point and teeth, each on its own stalk along fine twigs. */
function drawBirch(c: OffscreenCanvasRenderingContext2D, layer: number): void {
  const r = draws(layer + 1, 9);
  c.lineCap = 'round';
  const line = (p: At, q: At, wide: number): void => {
    c.strokeStyle = inkOf(0.3, 0, 0);
    c.lineWidth = wide;
    c.beginPath();
    c.moveTo(...p);
    c.lineTo(...q);
    c.stroke();
  };
  const leaf = (p: At, a: number, long: number, tint: number): void => {
    const [dx, dy] = [Math.cos(a), -Math.sin(a)];
    const wide = long * (0.31 + 0.07 * r());
    const tilt = 0.6 * (r() - 0.5);
    const teeth = long > 20 ? 12 : 5;
    for (const side of [-1, 1]) {
      const [sx, sy] = [side * -dy, side * dx];
      c.fillStyle = inkOf(tint * (side < 0 ? 0.9 : 1), sx * 0.4 + tilt, -sy * 0.4 + tilt);
      c.beginPath();
      c.moveTo(...p);
      for (let i = 1; i <= teeth; i++) {
        const f = i / teeth;
        const w =
          wide * (f < 0.34 ? Math.sin((UP * f) / 0.34) ** 0.6 : 1 - ((f - 0.34) / 0.66) ** 1.55) * (i % 2 ? 1 : 0.9);
        c.lineTo(p[0] + dx * long * f + sx * w, p[1] + dy * long * f + sy * w);
      }
      c.closePath();
      c.fill();
    }
  };
  const twig = (p: At, a: number, long: number, one: number): void => {
    line(p, onward(p, a, long), Math.max(1, 0.05 * one));
    const n = Math.max(3, Math.round((2.3 * long) / one));
    for (let i = 0; i <= n; i++) {
      const b = a + (i === n ? 0 : (i % 2 ? 1 : -1) * (0.55 + 0.7 * r()));
      const from = onward(p, a, (long * (i + 0.3 * r())) / n);
      const stalk = onward(from, b, 0.25 * one);
      line(from, stalk, 1);
      leaf(stalk, b + 0.4 * (r() - 0.5), one * (0.7 + 0.5 * r()), 0.5 + 0.5 * r());
    }
  };
  const shoot =
    (one: number) =>
    (p: At, a: number, long: number): void => {
      for (let i = 0; i < 6; i++) {
        const f = 0.1 + (0.7 * (i + 0.6 * (r() - 0.5))) / 6;
        const b = a + (i % 2 ? 1 : -1) * (0.5 + 0.4 * r());
        twig(onward(p, a, f * long), b, long * 0.4 * (1.1 - 0.5 * f), one);
      }
      twig(p, a, 0.84 * long, one);
    };
  const full = 0.115 * SIDE; // a leaf 6 cm long, on a shoot of 55
  if (layer % 4 < 2) shoot(full)([SIDE / 2, SIDE - 2], UP, 0.95 * SIDE);
  else boughOf(c, r, shoot(0.36 * full));
}
export function makePictures(gl: WebGL2RenderingContext): WebGLTexture {
  const t = gl.createTexture();
  const c = new OffscreenCanvas(SIDE, SIDE).getContext('2d', { willReadFrequently: true });
  if (!t || !c) throw new Error('the foliage pictures: could not create a texture and a canvas');
  const levels = Math.log2(SIDE) + 1;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, SIDE, SIDE, PICTURES);
  gpuHold('other', t, (SIDE * SIDE * 4 * PICTURES * 4) / 3);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  for (let i = 0; i < PICTURES; i++) {
    c.clearRect(0, 0, SIDE, SIDE);
    drawPicture(c, i);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, SIDE, SIDE, 1, gl.RGBA, gl.UNSIGNED_BYTE, c.canvas);
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  checkError(gl, 'making the foliage pictures');
  return t;
}

// ---- the shaders ----
/** how much of the light a metre of crown takes */
const CROWN = /* glsl */ `
// (a wide crown is thinner stuff than a narrow one)
float crownTakes(vec3 radii) { return min(0.5, 1.2 / radii.x); }
// the metres of a crown (an ellipsoid: its radii) a ray from p, which is measured from the crown's middle, goes through
float crownAhead(vec3 p, vec3 way, vec3 radii) {
  vec3 e = p / radii, l = way / radii;
  float a = dot(l, l), b = dot(e, l), d = b * b - a * (dot(e, e) - 1.0);
  if (d <= 0.0) return 0.0;
  d = sqrt(d);
  return max(0.0, (d - b) / a) - max(0.0, (-d - b) / a);
}
`;
export const treeProgram = () => ({
  vs: `${HEAD}${WIND}${GRID}${SHADOW}${LAND.replace(OUTPUT, GLOW_SEEN)}${CROWN}
layout(location = 0) in vec3 aAt;    // where it starts, from the eye
layout(location = 1) in vec3 aWay;
// half its width at each end, its picture (-1: wood), its phase (wood: its way at its end)
layout(location = 2) in vec4 aWidth;
layout(location = 3) in vec2 aPart;  // its tree, its limb (-1: the trunk)
// where it sits on its tuft (middle 0, outside 1); wood: the way it runs at its start
layout(location = 4) in vec3 aOn;
// as shares of its tree's height: when the tip gets to its start, to its end; and when it is shed (or past 1: never);
// and its tree's growth when it is shed
layout(location = 5) in vec4 aGrows;
layout(location = 6) in float aAlong; // wood: metres up its strand where it starts
// a row a tree: its foot from the eye, height; its crown's middle, radii, habit; its roots, growth,
// size, how far behind
uniform highp sampler2D uTrees;
uniform bool uGrowing;               // some tree is not full grown, or sheds: the third texel of its row says how far
// the last time the trees grew: from, to (of all their growth); the seconds since; the seconds they have been shrinking
uniform vec4 uGrew;
uniform highp sampler2D uLimbs;       // a texel a limb: its base from the eye; 64 x (limbs back to its parent) + length
out vec3 vUv;                        // foliage: in its picture; wood: across (metres), up the tree, 0
flat out int vPicture;
flat out vec3 vTint;
flat out vec3 vThrough;              // what a leaf lets through
out float vHalf; out float vPx; out float vShare;
out vec3 vSun; out vec3 vSky; out vec3 vAir; out vec3 vClear;
out vec3 vSide; out vec3 vUp; out vec3 vToEye; out vec3 vRound;
flat out float vNumber;
flat out vec3 vBark;                 // wood: where in the bark's picture it starts, which picture
out float vHigh;                     // metres over the tree's foot
vec3 unpacked(float n) {
  vec2 e = vec2(floor(n / 4096.0), mod(n, 4096.0)) / 4095.0 * 2.0 - 1.0;
  vec3 d = vec3(e.x, 1.0 - abs(e.x) - abs(e.y), e.y);
  if (d.y < 0.0) d.xz = (1.0 - abs(d.zx)) * vec2(d.x < 0.0 ? -1.0 : 1.0, d.z < 0.0 ? -1.0 : 1.0);
  return normalize(d);
}
// How far the wind w carries two points of one limb, a and b. The trunk leans and sways, held by the ground; a limb
// turns about its base, more the farther out, and goes with what it grows from, down to the trunk. A short limb turns
// farther and beats faster than a long one.
vec3 bends(float long_, float phase, vec2 w) {
  float beat = uT * 5.0 * pow(long_, -0.6) + phase, rise = 0.6 + 0.4 * sin(0.31 * beat + 2.0 * phase);
  vec3 swing = vec3(sin(beat), 0.8 * sin(beat * 0.77 + 1.0), sin(beat * 0.91 + 2.0));
  return 0.0065 * pow(long_, -0.7) * (0.6 * vec3(w.y, 0.0, -w.x) + 0.8 * length(w) * rise * swing);
}
void carry(inout vec3 a, inout vec3 b, int limb, vec3 foot, float tall, vec2 w, float number) {
  vec3 p = a, q = b, by = vec3(0.0);
  bool first = true;
  for (int i = 0; i < 12 && limb >= 0; i++) {
    vec4 l = texelFetch(uLimbs, ivec2(limb % ${LIMBS_WIDE}, limb / ${LIMBS_WIDE}), 0);
    float long_ = mod(l.w, 64.0);
    int back = int(l.w / 64.0);
    vec3 turn = bends(long_, fract(float(limb) * 0.618034) * 6.283, w), r = p - l.xyz;
    vec3 move = cross(turn, r) * min(length(r) / long_, 1.5);
    if (first) {
      r = q - l.xyz;
      b += cross(turn, r) * min(length(r) / long_, 1.5);
      a += move;
      first = false;
    } else by += move;
    p = q = l.xyz;
    limb = back > 0 ? limb - back : -1;
  }
  vec2 up = clamp((vec2(p.y, q.y) - foot.y) / tall, 0.0, 1.0);
  // the trunk: it gives to the wind and rocks in it, the taller the slower, a little across it too
  float rock = uT * 6.5 / sqrt(max(tall, 1.0)) + number;
  vec3 lean = (vec3(w.x, 0.0, w.y) * (1.0 + 0.5 * sin(rock)) + vec3(-w.y, 0.0, w.x) * 0.22 * sin(0.83 * rock + 1.7))
    * 0.0055 * tall;
  a += by + lean * up.x * up.x;
  b += by + lean * up.y * up.y;
}
// the height of the ground under a place, from the eye
float groundUnder(vec3 p) {
  vec2 q = polarOf(p.xz + fr_eye.xz);
  return storeH(min(q.x, float(NU) * DU - 1e-4), q.y) - fr_eye.y;
}
vec4 limbAt(int limb) { return texelFetch(uLimbs, ivec2(limb % ${LIMBS_WIDE}, limb / ${LIMBS_WIDE}), 0); }
float leafFalls() { return 2.4 + 1.8 * fract(aWidth.w * 7.9); }   // metres a second
// the middle of a whole limb (they are straight, those that are shed)
vec3 limbMiddle(vec3 a, vec3 b, vec4 l) { return l.xyz + 0.5 * mod(l.w, 64.0) * normalize(b - a); }
// when what lets go lands, in seconds, and when it is gone
vec2 falling(vec3 a, vec3 b, bool leaf, int limb) {
  vec3 mid = leaf ? 0.5 * (a + b) : limbMiddle(a, b, limbAt(limb));
  float high = max(mid.y - groundUnder(mid), 0.05);
  if (leaf) { float lands = high / leafFalls() + 0.4; return vec2(lands, lands + 1.2); }
  float lands = sqrt(high / 4.9);
  return vec2(lands, lands + 4.5);
}
// Moves what let go 'loose' seconds ago. A leaf rocks down on the wind, turning, and goes into the grass. A limb, bare
// by then, breaks off at the trunk, drops tip first and levels out, lies there, and sinks into the ground.
void falls(inout vec3 a, inout vec3 b, inout vec2 wide, bool leaf, int limb, vec2 w, float loose) {
  vec2 when = falling(a, b, leaf, limb);
  float s = min(loose, when.x), lain = max(loose - when.x, 0.0);
  if (leaf) {
    vec3 mid = 0.5 * (a + b), arm = 0.5 * (b - a);
    float own = fract(aWidth.w * 17.3) * 6.283, rock = own + s * (2.0 + fract(aWidth.w * 5.7)), free = min(s, 1.0);
    mid.y -= leafFalls() * (s - 0.4 * (1.0 - exp(-s / 0.4)));
    mid.xz += 0.35 * free * vec2(sin(rock), cos(1.3 * rock)) + 0.12 * s * w;
    float turn = 1.1 * free * sin(rock);
    vec3 across = normalize(cross(arm, vec3(sin(own), 0.3, cos(own))));
    float size = mix(1.0, 0.5, smoothstep(0.0, 1.5, s)) * (1.0 - smoothstep(0.0, 1.2, lain));
    arm = (arm * cos(turn) + across * length(arm) * sin(turn)) * size;
    a = mid - arm; b = mid + arm;
    wide *= size;
    return;
  }
  vec4 l = limbAt(limb);
  vec3 way = normalize(b - a), mid = limbMiddle(a, b, l);
  float q = s / when.x, long_ = mod(l.w, 64.0), dips = 0.9 * min(1.0, 0.4 * (mid.y - groundUnder(mid)));
  float up = asin(clamp(way.y, -1.0, 1.0)) * (1.0 - q) - dips * sin(3.1416 * q);
  vec2 level = normalize(way.xz + vec2(1e-5, 0.0));
  vec3 turned = vec3(level * cos(up), sin(up)).xzy;
  vec2 along = vec2(dot(a - l.xyz, way), dot(b - l.xyz, way)) - 0.5 * long_;
  mid += vec3(level * 0.3 * s, -4.9 * s * s).xzy;
  mid.y -= 0.4 * smoothstep(1.5, 4.5, lain);
  a = mid + turned * along.x; b = mid + turned * along.y;
  wide *= 1.0 - smoothstep(2.5, 4.5, lain);
}
// A tree grows from its tips (age: its growth; its height as a share of the full one; how far behind the first it is).
// Nothing moves: wood lengthens to where the tip has come, and thickens with the years since; a leaf opens where the
// tip has just been. What the grown tree no longer has is shed, and falls ('falls', above); when the tree shrinks, it
// comes out again as that age had it, and draws in. 'loose': the seconds since it let go (under 0: it holds). False:
// there is nothing of it
bool grownTo(inout vec3 a, inout vec3 b, inout vec2 wide, bool leaf, int limb, vec4 foot, vec3 age, out float loose) {
  loose = -1e3;
  if (age.x <= 0.0) return false;
  bool sheds = aGrows.z < 2.0;
  float t = age.y;
  if (sheds) {
    vec2 grew = uGrew.xy * ${(1 + LATE).toFixed(3)} - age.z;
    // (only what let go while the tree grew goes on falling after)
    bool gone = grew.y >= aGrows.w;
    float since = ((gone ? grew.y : age.x) - aGrows.w) * ${TREE_GROWS.toFixed(3)} + (gone ? uGrew.z : 0.0);
    float ends = falling(a, b, leaf, limb).y;
    if (aGrows.w >= grew.x && since < ends) {
      loose = since;
      t = min(t, aGrows.z);
      if (since > 0.0) t = aGrows.z;
    } else {
      if (t > aGrows.z) t = aGrows.z - 4.0 * (t - aGrows.z);
      if (aGrows.w >= grew.x) t = mix(aGrows.x, t, smoothstep(0.0, 1.0, min(uGrew.w, since - ends)));
    }
  } else if (age.x >= 1.0) return true;
  if (limb == ${ROOTED}) {
    // (the roots go out as the trunk thickens)
    float girth = pow(t, 0.9);
    a = foot.xyz + girth * (a - foot.xyz);
    b = foot.xyz + girth * (b - foot.xyz);
    wide *= girth;
    return true;
  }
  if (t <= aGrows.x) return false;
  if (leaf) {
    // folded, it is narrow and hangs; a small tree's leaves are small
    float open = smoothstep(0.0, 0.05, t - aGrows.x), full = length(b - a);
    float long_ = min(full, 0.04 + t * max(0.45 * foot.w, full)) * open;
    vec3 way = (b - a) / full;
    b = a + long_ * normalize(mix(normalize(0.5 * way - vec3(0.0, 1.0, 0.0)), way, smoothstep(0.1, 0.9, open)));
    wide = vec2(0.5 * long_ * mix(0.2, 1.0, open));
    return long_ > 1e-4;
  }
  float come = clamp((t - aGrows.x) / max(aGrows.y - aGrows.x, 1e-5), 0.0, 1.0);
  vec2 since = t - vec2(aGrows.x, mix(aGrows.x, aGrows.y, come));
  vec2 all_ = max(min(aGrows.z, 1.0) - vec2(aGrows.x, mix(aGrows.x, aGrows.y, come)), 0.02);
  b = mix(a, b, come);
  wide = vec2(wide.x, mix(wide.x, wide.y, come)) * pow(clamp(since / all_, 0.0, 1.0), vec2(0.9));
  return true;
}
void main() {
  int id = gl_VertexID;
  float tree = aPart.x;
  int limb = int(aPart.y);
  // (what a grown tree has shed)
  if (!uGrowing && aGrows.z < 2.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  bool leaf = aWidth.z >= 0.0;
  vec2 c = vec2((id & 1) == 0 ? -1.0 : 1.0, float(id >> 1));
  vec4 foot = texelFetch(uTrees, ivec2(0, int(tree)), 0), crown = texelFetch(uTrees, ivec2(1, int(tree)), 0);
  float number = fract(tree * 0.618) * 6.283;
  float lost;
  vec2 w = wind(foot.xz + fr_eye.xz, 0.5 * foot.w, 2.0, lost);
  vec3 a = aAt, b = aAt + aWay;
  carry(a, b, limb, foot.xyz, foot.w, w, number);
  vec2 half_ = aWidth.xy;
  vec3 startWay = aOn, endWay = leaf ? aOn : unpacked(aWidth.w);
  float size = 1.0, brown = 0.0;
  if (uGrowing) {
    vec3 age = texelFetch(uTrees, ivec2(2, int(tree)), 0).yzw;
    float loose;
    size = age.y;
    if (!grownTo(a, b, half_, leaf, limb, foot, age, loose)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    // (a limb's leaves die on it; the trunk's, at its growing tip, are green until they let go)
    if (leaf) brown = limb < 0 ? smoothstep(0.0, 1.0, loose) : smoothstep(-0.5, 0.6, loose);
    if (loose > 0.0) {
      falls(a, b, half_, leaf, limb, w, loose);
      startWay = endWay = normalize(b - a);
    }
  }
  float len = length(b - a);
  vPicture = int(aWidth.z);
  vHigh = 0.0;
  if (leaf) b += 0.011 * length(w) * len * sin(uT * vec3(6.1, 7.3, 5.2) + 40.0 * aWidth.w + vec3(0.0, 2.0, 4.0));
  vec3 mid = 0.5 * (a + b);
  float far = length(mid), px = fr_view.x * far;
  vec3 toEye = -mid / far, side = normalize(cross(b - a, toEye) + vec3(1e-6, 0.0, 0.0));
  vec3 p;
  vShare = 1.0;
  if (leaf) {
    // one under two pixels wide is drawn two wide, and thinner by as much
    float k = max(1.0, px / half_.x);
    vShare = 1.0 / (k * k);
    p = mid + (mix(a, b, c.y) - mid) * k + side * c.x * half_.x * k;
    vUv = vec3(0.5 + 0.5 * c.x, 1.0 - c.y, aWidth.z);
  } else {
    float wide = mix(half_.x, half_.y, c.y), least = max(wide, 0.5 * px);
    vShare = wide / least;
    vHalf = least;
    vUv = vec3(c.x * (least + 0.5 * px), vPicture == -2 ? mix(a, b, c.y).y - foot.y : aAlong + c.y * len, 0.0);
    vHigh = mix(a, b, c.y).y - foot.y;
    vec3 q = c.y < 0.5 ? a : b;
    toEye = normalize(-q);
    side = normalize(cross(c.y < 0.5 ? startWay : endWay, toEye) + vec3(1e-6, 0.0, 0.0));
    p = q + side * vUv.x;
  }
  vPx = px;
  vBark = vec3(fract(vec2(0.618, 0.754877) * (tree + 7.0 * float(limb + 1))), crown.w < 0.5 ? 0.0 : 1.0);
  vNumber = tree;
  vSide = side; vToEye = toEye; vUp = cross(toEye, side);
  bool pine = crown.w < 0.5;
  // the light: what the land and the clouds let past, then what the tree's own crown does
  vec3 radii = vec3(crown.y, crown.z, crown.y), at = leaf ? mid : mix(a, b, c.y);
  vec3 from = at - foot.xyz - vec3(0.0, crown.x, 0.0);
  vec3 e = from / radii;
  float deep = crownAhead(from, fr_sun.xyz, radii) * (leaf ? 0.6 + 0.8 * aWidth.w : 0.6);
  float land = landPast(shadowAt(at + fr_eye.xyz), at.y - foot.y);
  float past = land * exp(-crownTakes(radii) * deep);
  float out_ = clamp(length(e), 0.0, 1.0);
  float open = mix(0.3, 1.0, out_ * out_) * (0.75 + 0.25 * clamp(e.y, -1.0, 1.0));
  vRound = normalize(e / radii + vec3(0.0, 0.15, 0.0));
  if (leaf) {
    // a tuft is round to the light: bright toward it, dark beneath and within, where its own shoots stand over it
    past *= mix(0.12, 1.0, smoothstep(-0.5, 0.65, dot(aOn, fr_sun.xyz)));
    open *= mix(0.4, 1.0, smoothstep(-0.7, 0.8, aOn.y));
    vRound = normalize(0.5 * vRound + aOn);
  }
  SkyLight s = skyLight();
  vec3 dark = lightOn(vRound, 0.0, 0.0, s);
  vSky = lightOn(vRound, 0.0, leaf ? open : 0.6 * open + 0.5, s) - dark * (1.0 - open);
  vSun = lightOn(vRound, past, 0.0, s) - dark;
  if (!leaf) {
    // the sunlit meadow lights the wood from all round, most of it low down
    vec3 up = vec3(0.0, 1.0, 0.0);
    vec3 meadow = (lightOn(up, land, 0.0, s) - lightOn(up, 0.0, 0.0, s)) * max(fr_sun.y, 0.0);
    vSky += meadow * vec3(0.17, 0.18, 0.07) * exp(-max(at.y - foot.y, 0.0) / (0.6 * foot.w * size));
  }
  // the air's share and its colour, worked out at the corners (weathered is a multiple of the colour and a sum)
  vAir = weathered(vec3(0.0), p);
  vClear = weathered(vec3(1.0), p) - vAir;
  float own = fract(tree * 0.754877), shoot = aWidth.w;
  if (leaf) {
    vTint = crown.w > 2.5 ? mix(vec3(0.16, 0.105, 0.075), vec3(0.25, 0.185, 0.11), own)   // a plume
      : pine ? mix(vec3(0.050, 0.098, 0.030), vec3(0.085, 0.125, 0.030), own)
      : crown.w > 1.5 ? mix(vec3(0.080, 0.150, 0.040), vec3(0.150, 0.195, 0.058), own)
      : mix(vec3(0.088, 0.200, 0.016), vec3(0.135, 0.225, 0.016), own);
    vTint = mix(vTint, pine ? vec3(0.17, 0.085, 0.030) : vec3(0.24, 0.17, 0.020), 0.85 * brown);   // (it dies first)
    vTint *= 0.6 + 0.8 * shoot;
    vThrough = pine ? vec3(0.05, 0.07, 0.015) : vec3(0.20, 0.30, 0.010);
    // light that comes through toward the eye, most when the light is behind
    vThrough *= 0.35 + 1.3 * pow(max(dot(-toEye, fr_sun.xyz), 0.0), 4.0);
  } else {
    // a reed is straw at its foot and green above
    vec3 green = mix(vec3(0.055, 0.125, 0.032), vec3(0.105, 0.165, 0.040), own);
    vTint = vPicture == -2 ? mix(vec3(0.20, 0.17, 0.065), green, smoothstep(0.05, 0.4, vUv.y / foot.w))
      : pine ? mix(vec3(0.178, 0.146, 0.122), vec3(0.160, 0.142, 0.126), own)
      : mix(vec3(0.200, 0.180, 0.150), vec3(0.175, 0.162, 0.140), own);
    vThrough = vec3(0.0);
  }
  gl_Position = fr_viewProj * vec4(p + fr_eye.xyz, 1.0);
}`,
  fs: `${HEAD}${HASH}${RESOLVED}${LAND}
uniform highp sampler2DArray uFoliage;
uniform highp sampler2DArray uBark;
uniform bool uSolid;
in vec3 vUv;
flat in int vPicture;
flat in vec3 vTint; flat in vec3 vThrough;
in float vHalf; in float vPx; in float vShare;
in vec3 vSun; in vec3 vSky; in vec3 vAir; in vec3 vClear;
in vec3 vSide; in vec3 vUp; in vec3 vToEye; in vec3 vRound;
flat in float vNumber; flat in vec3 vBark; in float vHigh;
out vec4 o;
void main() {
  vec3 col; float share;
  if (vPicture >= 0) {
    vec4 t = texture(uFoliage, vUv);
    share = t.a * vShare;
    if (share < 0.004) discard;
    t.rgb /= t.a;
    vec2 f = t.gb * 2.0 - 1.0;
    vec3 n = normalize(0.8 * (vSide * f.x + vUp * f.y) + 0.45 * vToEye + 0.7 * vRound);
    float face = dot(n, fr_sun.xyz);
    vec3 own = vTint * (0.45 + 0.9 * t.r);
    col = own * (vSun * max(0.85 * face + 0.15, 0.0) + vSky * (0.85 + 0.3 * n.y))
      + vThrough * t.r * vSun * (0.6 - 0.4 * face);
  } else {
    float rim = vHalf;
    if (vPicture == -1 && vHalf > 4.0 * vPx) {
      // its outline is the bark's: in at the furrows, out at the plates
      vec2 q = vec2(sign(vUv.x) * 1.5708 * vHalf, vUv.y) / vec2(${BARK_M[0]}, ${BARK_M[1]});
      rim -= min(0.03, 0.14 * vHalf) * (1.0 - textureLod(uBark, vec3(q + vBark.xy, vBark.z), 2.0).z);
    }
    share = clamp((rim - abs(vUv.x)) / vPx + 0.5, 0.0, 1.0) * vShare;
    // the solid wood is drawn before the ground and hides it; its edges and its thin twigs are blended after
    if (uSolid != (share > 0.99)) discard;
    if (share < 0.004) discard;
    float x = clamp(vUv.x / vHalf, -1.0, 1.0);
    vec3 n = normalize(normalize(vSide) * x + normalize(vToEye) * sqrt(max(1.0 - x * x, 0.0)));
    if (vPicture == -2) {
      // a blade is thin: what does not light its face comes through it
      // (low in the clump the others shade it)
      col = vTint * smoothstep(-0.9, 1.3, vUv.y)
        * (vSun * (0.35 + 0.5 * abs(dot(n, fr_sun.xyz))) + vSky * (0.85 + 0.25 * n.y));
    } else {
    // bark: its ridges, plates and cracks, lit by the way they face (bark.ts)
    vec2 q = vec2(asin(x) * vHalf, vUv.y);
    vec3 at = vec3(q / vec2(${BARK_M[0]}, ${BARK_M[1]}) + vBark.xy, vBark.z);
    vec4 t = texture(uBark, at, -0.7), closer = texture(uBark, vec3(at.xy * 3.3 + 0.37, at.z));
    vec2 f = (t.xy - 0.5) * 2.0 + (closer.xy - 0.5) * 0.7;
    float high = t.z, round_ = sqrt(max(1.0 - x * x, 0.0)), stout = smoothstep(0.02, 0.12, vHalf);
    vec3 along = normalize(vUp), about = normalize(vSide) * round_ - normalize(vToEye) * x;
    n = normalize(n * 0.75 + (about * f.x + along * f.y) * mix(0.6, 1.15, stout));
    // grey plates, some paler, rust where they have flaked, near black in the furrows; lichen, and moss low down
    uint salt = streamSalt(uint(vNumber), S_TREE_BARK);
    float patch_ = vnoise(q * vec2(5.0, 3.2) + 9.0, salt), tone = t.w + 0.5 * (closer.w - 0.5);
    vec3 rust = vBark.z < 0.5 ? vec3(0.200, 0.112, 0.074) : vec3(0.150, 0.112, 0.076);
    col = vTint * (0.66 + 0.7 * t.w);
    col = mix(col, rust, 0.7 * smoothstep(0.52, 0.8, tone) * smoothstep(0.75, 0.45, high));
    col *= 0.6 + 0.8 * closer.z;
    float lichen = smoothstep(0.5, 0.72, patch_ + 0.35 * (closer.z - 0.5)) * smoothstep(0.4, 0.7, high);
    col = mix(col, vec3(0.255, 0.275, 0.240), 0.5 * lichen * stout);
    float moss = smoothstep(0.75, 0.0, vHigh + 1.1 * (patch_ - 0.5)) * smoothstep(0.1, 0.8, n.y + 0.9 * patch_);
    col = mix(col, vec3(0.125, 0.140, 0.016) * (0.6 + 0.8 * closer.z), 0.85 * moss * stout);
    col *= mix(vec3(0.22, 0.170, 0.135), vec3(1.12), smoothstep(0.05, 0.62, high));
    col *= vSun * max(dot(n, fr_sun.xyz), 0.0) + vSky * (0.85 + 0.25 * n.y);
    }
  }
  col = byNight(col) * vClear + vAir;
  o = vec4(output_(col, fr_sun.w) * share, share);
}`,
});

/** texels to a tree's row of uTreeStands */
export const STANDS = 3;
/** the side of a tree's picture for the water, in pixels */
const SEEN_SIDE = 128;
/** a tree is pictured for the water where it stands at least this tall to the eye (height over distance) */
const SEEN_FROM = 0.04;
export const tallEnough = (t: Standing): boolean => t.height > SEEN_FROM * Math.hypot(...t.foot);
/**
 * A tree as the water turns it back: its own pieces, still and full grown, seen level from the eye's side. Its colour
 * before the light (the light is the frame's, mirror.ts), and the share of each pixel it covers.
 */
export const treePictureProgram = () => ({
  vs: `${HEAD}
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aWay;
layout(location = 2) in vec4 aWidth;
layout(location = 3) in vec2 aPart;
layout(location = 4) in vec3 aOn;
layout(location = 5) in vec4 aGrows;
uniform vec3 uFoot;   // from the eye
uniform vec2 uBox;    // half as wide, and as tall, as its picture
uniform bool uPine;
out vec3 vUv; out float vHalf; out float vShare;
flat out vec3 vTint; flat out int vPicture;
void main() {
  // (what a grown tree has shed)
  if (aGrows.z < 2.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 c = vec2((gl_VertexID & 1) == 0 ? -1.0 : 1.0, float(gl_VertexID >> 1));
  vec2 away = normalize(uFoot.xz), across = vec2(-away.y, away.x);
  vec2 a = vec2(dot(aAt.xz - uFoot.xz, across), aAt.y - uFoot.y), way = vec2(dot(aWay.xz, across), aWay.y);
  float px = 2.0 * uBox.x / ${SEEN_SIDE}.0;
  vec2 side = normalize(vec2(way.y, -way.x) + vec2(1e-5, 0.0));
  vPicture = int(aWidth.z);
  bool leaf = vPicture >= 0;
  float wide = leaf ? aWidth.x : mix(aWidth.x, aWidth.y, c.y), least = max(wide, (leaf ? 1.0 : 0.5) * px);
  vShare = wide / least;
  vHalf = least;
  vUv = leaf ? vec3(0.5 + 0.5 * c.x, 1.0 - c.y, aWidth.z) : vec3(c.x, 0.0, 0.0);
  // a tuft is dark beneath and within
  vTint = leaf ? (uPine ? vec3(0.068, 0.112, 0.030) : vec3(0.112, 0.212, 0.016)) * (0.6 + 0.8 * aWidth.w)
      * mix(0.35, 1.0, smoothstep(-0.7, 0.8, aOn.y))
    : (uPine ? vec3(0.172, 0.132, 0.102) : vec3(0.165, 0.140, 0.108)) * 0.6;
  vec2 p = a + way * c.y + side * c.x * least;
  gl_Position = vec4(p.x / uBox.x, 2.0 * p.y / uBox.y - 1.0, 0.0, 1.0);
}`,
  fs: `${HEAD}
uniform highp sampler2DArray uFoliage;
in vec3 vUv; in float vHalf; in float vShare;
flat in vec3 vTint; flat in int vPicture;
out vec4 o;
void main() {
  vec3 col = vTint;
  float share = vShare;
  if (vPicture >= 0) {
    vec4 t = texture(uFoliage, vUv);
    share *= t.a;
    if (share < 0.004) discard;
    col *= 0.45 + 0.9 * t.r / t.a;
  } else col *= 0.55 + 0.45 * sqrt(max(1.0 - vUv.x * vUv.x, 0.0));
  o = vec4(sqrt(col) * share, share);   // (its root: eight bits hold the dark better)
}`,
});

/**
 * What the trees leave of the light on the ground: a factor drawn into the shadow map's third channel, one box of the
 * map to a tree (boxes, below), each the crown's metres along the ray to the light, gaps and all, and the trunk.
 */
export const treeShadeProgram = () => ({
  vs: `${HEAD}${GRID}
layout(location = 0) in vec4 aBox;   // in the map's texels: from, to
layout(location = 1) in vec4 aFoot;  // place, height over the ground at the eye, the tree's height
layout(location = 2) in vec4 aCrown; // its middle over the foot, radii, the trunk's radius
layout(location = 3) in float aLeaf; // how much of its leaf is out
flat out vec4 vFoot; flat out vec4 vCrown; flat out float vLeaf;
void main() {
  vFoot = aFoot; vCrown = aCrown; vLeaf = aLeaf;
  vec2 c = mix(aBox.xy, aBox.zw, vec2(gl_VertexID & 1, gl_VertexID >> 1));
  gl_Position = vec4(2.0 * c / vec2(float(NU + 1), float(NT)) - 1.0, 0.0, 1.0);
}`,
  fs: `${HEAD}${HASH}${GRID}${CROWN}
uniform sampler2D uShade;
uniform vec3 uToLight;
flat in vec4 vFoot; flat in vec4 vCrown; flat in float vLeaf;
out vec4 o;
void main() {
  float u = floor(gl_FragCoord.x) * DU, th = floor(gl_FragCoord.y) * DU, texel = gridS(u);
  vec3 p = vec3(placeAt(u, th), texelFetch(uShade, ivec2(gl_FragCoord.xy), 0).w).xzy - vFoot.xzy;   // from the foot
  vec3 l = uToLight, from = p - vec3(0.0, vCrown.x, 0.0);
  // (the box knows no slope: ground far over or under the foot is met where it is)
  float metres = crownAhead(from, l, vCrown.yzy);
  float past = 1.0;
  if (metres > 0.0) {
    // where the ray goes through the crown's middle, across the light: the gaps there move with the light
    vec3 at = from - l * dot(from, l), ax = normalize(cross(l, vec3(0.0, 0.0, 1.0))), ay = cross(l, ax);
    vec2 q = vec2(dot(at, ax), dot(at, ay));
    uint salt = streamSalt(uint(abs(vFoot.x * 64.0)), S_TREE_SHADE);
    float gaps = 0.65 * vnoise(q * 1.7, salt) + 0.35 * vnoise(q * 4.3, salt);
    gaps = mix(0.5, gaps, 1.0 - smoothstep(0.2, 0.6, texel));
    past = exp(-crownTakes(vCrown.yzy) * metres * vLeaf * 2.2 * smoothstep(0.1, 0.9, gaps));
  }
  float level = max(length(l.xz), 1e-3);
  vec2 way = l.xz / level;
  float along = dot(-p.xz, way), aside = abs(dot(-p.xz, vec2(-way.y, way.x)));
  if (along > -vCrown.w && p.y + along * l.y / level < vFoot.w) {
    float soft = 0.5 * texel + 0.0047 * max(along, 0.0) / level;
    past *= 1.0 - min(1.0, vCrown.w / soft) * (1.0 - smoothstep(max(vCrown.w - soft, 0.0), vCrown.w + soft, aside));
  }
  o = vec4(past);
}`,
});

/** its crown's middle over its foot, and its radii, when it has this share of its height */
export const crownOf = (t: Plant, share = 1): [number, number, number] => {
  const top = share * t.height;
  if (t.kind !== 'tree') return [top / 2, Math.max(0.05, 0.5 * share * t.width), Math.max(0.05, top / 2)];
  // what it starts at, low on a young tree; and how far it has spread for its depth
  const base = t.crownBase * (HABIT[t.habit].cone ? Math.max(0, (share - 0.22) / 0.78) : Math.min(share, 1));
  const ry = Math.max(0.05, (top - base) / 2);
  const spread = Math.min(1, (2 * ry) / (t.height - t.crownBase));
  return HABIT[t.habit].cone
    ? [base + 0.8 * ry, 0.4 * t.crownWidth * spread, ry]
    : [base + ry, 0.5 * t.crownWidth * spread, ry];
};
const BOX = 13; // floats
/** each tree's box in the shadow map for a light, twice where it crosses the map's seam; `up`: the eye's height */
export function shadeBoxes(
  trees: readonly Standing[],
  eye: readonly [number, number],
  up: number,
  l: readonly number[],
  growth: (i: number) => number = () => 1,
): Float32Array {
  const [lx = 0, ly = 0, lz = 0] = l;
  if (ly <= 0.01) return new Float32Array(0);
  const level = Math.max(1e-3, Math.hypot(lx, lz));
  const way = [-lx / level, -lz / level] as const;
  const out: number[] = [];
  for (const [at, full] of trees.entries()) {
    const size = sizeAt(growth(at));
    if (size <= 0) continue;
    const t = { ...full, height: size * full.height };
    const [mid, rx, ry] = crownOf(full, size);
    const [x, y, z] = t.foot;
    const wide = rx + 0.5;
    const long = Math.min((t.height * level) / ly, 40 * t.height) * 1.25 + wide; // (more, for ground that falls)
    // the strip of ground it can shade, sampled; where the eye is in it, the box is every bearing
    const along = -(x * way[0] + z * way[1]);
    const aside = Math.abs(x * way[1] - z * way[0]);
    let [u0, u1, a0, a1] = [Infinity, 0, Infinity, -Infinity];
    const c0 = Math.atan2(z + way[1] * 0.5 * long, x + way[0] * 0.5 * long);
    const round = aside < wide + 1 && along > -wide - 1 && along < long + 1;
    for (let i = 0; i <= 24; i++)
      for (const s of [-wide, 0, wide]) {
        const d = -wide + ((long + wide) * i) / 24;
        const px = x + way[0] * d - way[1] * s;
        const pz = z + way[1] * d + way[0] * s;
        const u = Math.log(1 + Math.hypot(px, pz) / R0);
        let a = Math.atan2(pz, px) - c0;
        a -= 2 * Math.PI * Math.round(a / (2 * Math.PI));
        u0 = Math.min(u0, u);
        u1 = Math.max(u1, u);
        a0 = Math.min(a0, a);
        a1 = Math.max(a1, a);
      }
    if (round) [u0, a0, a1] = [0, -Math.PI, Math.PI];
    // (the nearest the strip comes may fall between samples)
    else if (along > 0 && along < long) u0 = Math.min(u0, Math.log(1 + Math.max(0, aside - wide) / R0));
    const from = Math.max(0, Math.floor(u0 / DU) - 2);
    const to = Math.min(NU + 1, Math.ceil(Math.min(u1, U_MAX) / DU) + 3);
    let t0 = Math.floor((c0 + a0) / DU) - 2;
    const n = Math.min(NT, Math.ceil((a1 - a0) / DU) + 5);
    t0 = ((t0 % NT) + NT) % NT;
    const tree = [x + eye[0], z + eye[1], y + up, t.height, mid, rx, ry, size * trunkOf(full), Math.min(1, 3 * size)];
    out.push(from, t0, to, Math.min(NT, t0 + n), ...tree);
    if (t0 + n > NT) out.push(from, 0, to, t0 + n - NT, ...tree);
  }
  return Float32Array.from(out);
}

/** floats per instance, as consecutive attributes of these sizes, read from a byte offset on */
function attributes(gl: WebGL2RenderingContext, sizes: readonly number[], stride: number, from: number): void {
  let at = 0;
  for (const [i, n] of sizes.entries()) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, from + at * 4);
    gl.vertexAttribDivisor(i, 1);
    at += n;
  }
}

/**
 * whether nearer land hides a round thing at (x, z) from the eye, so far out from its middle, its top so far
 * over it
 */
export type Hidden = (x: number, z: number, reach: number, top: number) => boolean;

/** The trees of a world, on the GPU. */
export class Trees {
  private readonly gl: WebGL2RenderingContext;
  private readonly vao: WebGLVertexArrayObject;
  private readonly pieces: WebGLBuffer;
  private readonly boxVao: WebGLVertexArrayObject;
  private readonly boxes: WebGLBuffer;
  private table: WebGLTexture | undefined;
  private limbs: WebGLTexture | undefined;
  private pictures: WebGLTexture | undefined;
  /** what the water turns back of them (picture) */
  private seen: WebGLTexture | undefined;
  private seenRows: WebGLTexture | undefined;
  /** its rows: where each of those stands and how big it is (picture) */
  stands: Float32Array = new Float32Array(4 * STANDS);
  private standing: number[] = []; // which tree each is
  private readonly wood: WebGLBuffer;
  private first: Uint32Array = new Uint32Array(1);
  private firstWood: Uint32Array = new Uint32Array(1);
  private reach: Float32Array = new Float32Array(0);
  /** which trees nearer land hides whole (1), and what that was worked out from */
  private behind: Uint8Array = new Uint8Array(0);
  private behindOf: unknown;
  private order: Standing[] = [];
  private starts: Float32Array = new Float32Array(0);
  /** the table's numbers, and how far all the trees are grown, 0 to 1 (each is a little behind or ahead: growthOf) */
  private rows: Float32Array = new Float32Array(12);
  private growth = 1;
  /** the last time they grew: from, to; the seconds since; and the seconds they have been shrinking */
  private grew: [number, number, number, number] = [0, 1, FALLEN, 0];
  /** changes when the trees do: what the shadow map is made from */
  key = '';
  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    const [vao, pieces, wood, boxVao, boxes] = [
      gl.createVertexArray(),
      gl.createBuffer(),
      gl.createBuffer(),
      gl.createVertexArray(),
      gl.createBuffer(),
    ];
    if (!vao || !pieces || !wood || !boxVao || !boxes)
      throw new Error('trees: could not create GL objects (context lost?)');
    [this.vao, this.pieces, this.wood, this.boxVao, this.boxes] = [vao, pieces, wood, boxVao, boxes];
  }
  get count(): number {
    return this.order.length;
  }
  /** these trees from now on (of the far ones, those `hidden` whole are not made); says what it made, or '' when they
   * are the ones it has */
  *set(trees: readonly Standing[], textures: Textures, hidden: Hidden): Generator<'more', string> {
    const key = JSON.stringify(trees);
    if (key === this.key) return '';
    const t0 = performance.now();
    const { gl } = this;
    // (the water sees round what hides a tree from the eye, so one it would picture is made all the same)
    let unseen = 0;
    const made = yield* making(trees, (t) => {
      const wide = 0.6 * (t.kind === 'tree' ? t.crownWidth : t.width) + 0.15 * t.height;
      const gone = !tallEnough(t) && hidden(t.foot[0], t.foot[2], wide, t.foot[1] + 1.1 * t.height);
      if (gone) unseen++;
      return gone;
    });
    this.key = key;
    this.order = made.order;
    this.standing = [];
    this.starts = startsOf(made.order);
    this.first = made.first;
    this.firstWood = made.firstWood;
    this.reach = made.reach;
    this.behindOf = undefined;
    for (const [buffer, data] of [
      [this.pieces, made.pieces],
      [this.wood, made.wood],
    ] as const) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gpuHold('other', buffer, data.byteLength);
    }
    if (!this.pictures) {
      this.pictures = makePictures(gl);
      textures.set('uFoliage', this.pictures);
    }
    const rows = Float32Array.from(
      this.order.flatMap((x) => [...x.foot, x.height, ...crownOf(x), leavesOf(x), ROOTS * trunkOf(x), 1, 1, 0]),
    );
    // (the meadow reads it whether there are trees or not: with none, one row of nothing)
    this.rows = trees.length ? rows : new Float32Array(12);
    this.fillGrowth();
    this.table = this.tableOf(this.table, this.rows, 3);
    textures.set('uTrees', this.table);
    const limbs = new Float32Array(Math.max(1, Math.ceil(made.limbs.length / 4 / LIMBS_WIDE)) * LIMBS_WIDE * 4);
    limbs.set(made.limbs);
    this.limbs = this.tableOf(this.limbs, limbs, LIMBS_WIDE);
    textures.set('uLimbs', this.limbs);
    checkError(gl, 'making the trees');
    if (!trees.length) return 'no trees';
    const ms = (performance.now() - t0).toFixed(0);
    const [n, m] = [made.pieces.length / PIECE, made.limbs.length / 4];
    return `${this.order.length} plants in ${n} pieces on ${m} limbs, in ${ms} ms (${unseen} hidden, not made)`;
  }
  /** a tree's own growth, 0 to 1: the biggest start first (startsOf) */
  private growthOf(i: number): number {
    if (this.growth >= 1) return 1;
    return Math.min(1, Math.max(0, this.growth * (1 + LATE) - (this.starts[i] as number)));
  }
  private fillGrowth(): void {
    for (let i = 0; i < this.order.length; i++) {
      const g = this.growthOf(i);
      const share = sizeAt(g);
      this.rows.set(crownOf(this.order[i] as Standing, share), i * 12 + 4);
      this.rows.set([g, share, this.starts[i] as number], i * 12 + 9);
    }
    for (const [k, i] of this.standing.entries()) this.stands[k * 4 * STANDS + 8] = sizeAt(this.growthOf(i));
  }
  /** how far all the trees are grown from now on, 0 to 1, `dt` seconds after the last time; without: at once, and
   * nothing is falling */
  setGrowth(growth: number, dt?: number): void {
    const [from, , since, shrinking] = this.grew;
    if (dt === undefined) {
      if (growth !== this.growth) this.grew = [growth, growth, FALLEN, 0];
    } else if (growth > this.growth) this.grew = [since > 0 ? this.growth : from, growth, 0, 0];
    else {
      this.grew[2] = Math.min(FALLEN, since + dt);
      if (growth < this.growth) this.grew[3] = shrinking + dt;
    }
    if (growth === this.growth) return;
    this.growth = growth;
    if (!this.table || !this.order.length) return;
    this.fillGrowth();
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.table);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 3, this.order.length, gl.RGBA, gl.FLOAT, this.rows);
  }
  /** a table of numbers, four to a texel, `wide` texels to a row, in place of the one before */
  private tableOf(old: WebGLTexture | undefined, data: Float32Array, wide: number): WebGLTexture {
    const { gl } = this;
    if (old) {
      gpuFree(old);
      gl.deleteTexture(old);
    }
    const t = gl.createTexture();
    if (!t) throw new Error('trees: could not create a table (context lost?)');
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, wide, data.length / 4 / wide, 0, gl.RGBA, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gpuHold('other', t, data.byteLength);
    return t;
  }
  /**
   * Which trees are hidden whole by nearer land, asked once for each `horizon` it can be told from: the eye stays where
   * it is, so they are hidden from every view. `hidden`: of a round thing at (x, z) from the eye, so far across from
   * its middle, its top so far over the eye. Says how many, or '' when it knew. (They still
   * shade the ground, but for those too far off to have been made: shadeFor.)
   */
  hide(horizon: unknown, hidden: Hidden): string {
    if (this.behindOf === horizon) return '';
    this.behindOf = horizon;
    this.behind = Uint8Array.from(this.order, (t, i) => {
      const sway = 0.02 * t.height;
      const [out, up] = [this.reach[i * 2] as number, this.reach[i * 2 + 1] as number];
      return hidden(t.foot[0], t.foot[2], out + sway, t.foot[1] + up + sway) ? 1 : 0;
    });
    const n = this.behind.reduce((a, b) => a + b, 0);
    return `${n} of ${this.order.length} trees stand behind nearer land and are not drawn`;
  }
  /** Draws what stands in the wedge (bearings from north through east; null: all round), the farthest first. */
  draw(p: Prog, textures: Textures, wedge: [number, number] | null, solid: boolean): void {
    const { gl } = this;
    textures.use(p);
    gl.uniform1i(gl.getUniformLocation(p.program, 'uSolid'), solid ? 1 : 0);
    gl.uniform1i(gl.getUniformLocation(p.program, 'uGrowing'), this.growth < 1 || this.grew[2] < FALLEN ? 1 : 0);
    gl.uniform4f(gl.getUniformLocation(p.program, 'uGrew'), ...this.grew);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, solid ? this.wood : this.pieces);
    const first = solid ? this.firstWood : this.first;
    const run = (tree: number, end: number): void => {
      const [a, b] = [first[tree] as number, first[end] as number];
      if (b === a) return;
      attributes(gl, [3, 3, 4, 2, 3, 4, 1], PIECE, a * PIECE * 4);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, b - a);
    };
    let from = -1;
    for (const [i, t] of this.order.entries()) {
      const seen = !this.behind[i] && this.growthOf(i) > 0 && (wedge === null || this.within(t, wedge));
      if (seen && from < 0) from = i;
      if (!seen && from >= 0) {
        run(from, i);
        from = -1;
      }
    }
    if (from >= 0) run(from, this.order.length);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }
  /**
   * The trees near enough for the water to turn back, the nearest first: a picture of each (uTreeSeen, a layer a tree),
   * and where it stands and how big it is (uTreeStands: foot from the eye, its picture's half width; its picture's
   * height, its crown's middle over its foot and radii; how tall it is now, a share). Says what it made.
   */
  picture(p: Prog, textures: Textures): string {
    const { gl } = this;
    const t0 = performance.now();
    const near = this.order
      .map((tree, i) => ({ tree, i }))
      .filter(({ tree }) => tallEnough(tree))
      .reverse();
    const most = gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS) as number;
    const seen = near.slice(0, most);
    const rows = new Float32Array(Math.max(1, seen.length) * 4 * STANDS);
    const t = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!t || !fbo) throw new Error("the water's trees: could not create a texture and a framebuffer (context lost?)");
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    const layers = Math.max(1, seen.length);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(SEEN_SIDE) + 1, gl.RGBA8, SEEN_SIDE, SEEN_SIDE, layers);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gpuHold('bakes', t, texBytes('RGBA8', SEEN_SIDE, SEEN_SIDE, layers, true));
    const at = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(p.program, name);
    try {
      textures.use(p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, SEEN_SIDE, SEEN_SIDE);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0);
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pieces);
      for (const [k, { tree, i }] of seen.entries()) {
        // (a little room about it, so its edge is never the picture's)
        const [half, tall] = [1.08 * (this.reach[i * 2] as number), 1.08 * (this.reach[i * 2 + 1] as number)];
        const [mid, rx, ry] = crownOf(tree);
        rows.set([...tree.foot, half, tall, mid, rx, ry, sizeAt(this.growthOf(i))], k * 4 * STANDS);
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, k);
        if (k === 0) checkFramebuffer(gl, "the water's trees");
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform3f(at('uFoot'), ...tree.foot);
        gl.uniform2f(at('uBox'), half, tall);
        gl.uniform1i(at('uPine'), leafage(tree) === 0 ? 1 : 0);
        const [a, b] = [this.first[i] as number, this.first[i + 1] as number];
        attributes(gl, [3, 3, 4, 2, 3, 4, 1], PIECE, a * PIECE * 4);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, b - a);
      }
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      checkError(gl, "picturing the water's trees");
    } finally {
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);
    }
    if (this.seen) {
      gpuFree(this.seen);
      gl.deleteTexture(this.seen);
    }
    this.seen = t;
    this.stands = rows;
    this.standing = seen.map(({ i }) => i);
    this.seenRows = this.tableOf(this.seenRows, rows, STANDS);
    textures.set('uTreeSeen', t);
    textures.set('uTreeStands', this.seenRows);
    const ms = (performance.now() - t0).toFixed(0);
    return `the ${seen.length} nearest of ${near.length} trees tall enough pictured for the water: ${ms} ms`;
  }
  private within(t: Standing, [a, b]: [number, number]): boolean {
    const [x, , z] = t.foot;
    // (a shoot past the crown, and the wind)
    const reach = (t.kind === 'tree' ? t.crownWidth : t.width) + 0.1 * t.height;
    const d = Math.hypot(x, z);
    if (d <= reach) return true;
    const slack = Math.asin(reach / d);
    const mid = (a + b) / 2;
    let off = Math.atan2(x, -z) - mid;
    off -= 2 * Math.PI * Math.round(off / (2 * Math.PI));
    return Math.abs(off) <= (b - a) / 2 + slack;
  }
  /** The boxes of a light, to be drawn over any part of the shadow map: the caller binds its target and program. */
  shadeFor(eye: readonly [number, number], up: number, light: readonly number[]): () => void {
    const { gl } = this;
    // (one that was never made is far off and behind nearer land, and so is nearly all the ground it shades)
    const made = (i: number): boolean => this.first[i] !== this.first[i + 1];
    const data = shadeBoxes(this.order, eye, up, light, (i) => (made(i) ? this.growthOf(i) : 0));
    gl.bindVertexArray(this.boxVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boxes);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gpuHold('other', this.boxes, data.byteLength);
    attributes(gl, [4, 4, 4, 1], BOX, 0);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return () => {
      gl.bindVertexArray(this.boxVao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, data.length / BOX);
      gl.bindVertexArray(null);
    };
  }
}
