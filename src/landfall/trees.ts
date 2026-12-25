// Trees. The eye never moves, so a tree is at one distance for good and its parts stand in one order behind each other.
// So a tree is one list of pieces that face the eye, wood (a tapered strip, lit as a round limb) and foliage (a picture
// of a shoot with its leaves), sorted once, far to near, and blended by the share of the pixel each covers. Nothing
// changes with the zoom and nothing is handed over: how finely a tree is made is fixed by its distance, for the most
// zoom.
// The pictures hold no light: leaf tint, the way each leaf faces, and coverage. Light, air and wind are the frame's.
import { BARK_M } from './bark.ts';
import { FieldError } from './field.ts';
import { afresh, WORK } from './form/later.ts';
import { checkError, checkFramebuffer, type Prog, type Textures } from './gl.ts';
import { gpuFree, gpuHold, texBytes } from './gpumem.ts';
import { DU, NT, NU, R0, U_MAX } from './grid.ts';
import { HASH, hash3, RESOLVED, STREAM } from './hash.ts';
import { GLOW_SEEN, OUTPUT } from './output.ts';
import { GRID, HEAD, LAND, SHADOW } from './shaders.ts';
import { WIND } from './wind.ts';

/** What all the plants of one form share, beside their colours. */
export interface Kin {
  name: string;
  /** how far over the water the ground it stands on by itself may be */
  aboveWater: [number, number];
  /** 0, a round crown; 1, a cone, fullest low down */
  crownTaper: number;
  /** how much of the ground beneath lies under needles */
  needleLitter: number;
  /** what draws one (form/eval.ts, madeOf), and the plain numbers all of them run it with */
  program: string;
  given: Record<string, number>;
}
/** A plant: whatever a form says it is made of. */
export interface Plant {
  kind: 'plant';
  x: number;
  z: number;
  height: number;
  width: number;
  /** metres from the ground to the lowest of its crown */
  crownBase: number;
  /** across its trunk, over the flare of its foot; 0: it has none */
  trunkWidth: number;
  number: number;
  look: Kin;
  /** the lengths its form has beside these */
  given: Record<string, number>;
}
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
  /** which picture of bark, and which of its plant's matters (its foliage first, and then what that turns to) */
  bark: number;
  matter: number;
  phase: number;
  on: V3;
  limb: number;
  grows: [number, number];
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
/** what grows out from the foot with the trunk's girth: the roots */
const ROOTED = -2;
/** the limbs' table: texels to a row */
const LIMBS_WIDE = 1024;
/** how long, in metres, a shoot's picture may stand before one of a whole bough takes over */
const BOUGH = 1.1;
/** a shoot grows no smaller than this share of its distance (0.2 degrees: forty pixels at the most zoom) */
const LEAST = 0.0035;
/** a limb's wood is left out where it is thinner than this share of its distance: 2/3 of a pixel at the most zoom */
const FINEST = 0.00006;
/** the pictures: two of each, shoot then bough: the pine's, the broad leaf's, the cedar's, the birch's */
export const PICTURES = 16;
const pictureOf = (first: number, length: number, which: number): number =>
  first + (length > BOUGH ? 2 : 0) + (which < 0.5 ? 0 : 1);

/** how far its roots show over the ground, in trunk radii: the grass is thin as far (populations.ts) */
export const ROOTS = 4.5;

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

/** When a piece grows: how far the plant's tip had come, in metres, when it passed a place. */
type Born = (p: V3) => number;
/** (the last is born a little before the end, with time to open) */
const LAST = 0.94;
/** what is never shed */
const KEPT = 9;
/** the pictures a strand and a shoot may have, by name: each strand's its number, each shoot's the first of its four */
export const BARK_PICTURES = ['pine bark', 'plain bark', 'cedar bark', 'birch bark'] as const;
export const SHOOT_PICTURES = ['needles', 'leaves', 'sprays', 'small leaves'] as const;
/** What a plant's program draws with: places from its foot, the limb a piece is on, which of its matters it is of. */
interface MadePen {
  strand: (
    knots: Knot[],
    limb: number,
    starts: number,
    pace: number,
    matter: number,
    picture: number,
    how: { holds: boolean; spreads: boolean },
  ) => number;
  shoot: (
    where: V3,
    toward: V3,
    length: number,
    limb: number,
    starts: number,
    matter: number,
    picture: number,
    outward: V3,
  ) => void;
}
type Program = (one: Record<string, number>, w: typeof WORK, pen: MadePen) => void;
/** each program once, by what it says */
const programs = new Map<string, Program>();
function programIn(said: string): Program {
  const had = programs.get(said);
  if (had) return had;
  const run = new Function('one', 'w', 'pen', said) as Program;
  programs.set(said, run);
  return run;
}
/** (Math.hypot is several times slower) */
const lengthOf = (p: V3): number => Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]);
/** what isn't a number, or is a size under 0, is never drawn */
const sound = (what: string, x: number): void => {
  if (!(x >= 0 && x < Infinity)) throw new FieldError(`${what} is ${x}, and it must be 0 or more`);
};
const placeIn = (what: string, p: V3): void => {
  if (!Number.isFinite(p[0] + p[1] + p[2])) throw new FieldError(`${what} is ${p.join(', ')}, and that is no place`);
};

/** A plant's pieces and its limbs, drawn by its form's program. */
function build(t: Standing): { pieces: Piece[]; limbs: Limb[] } {
  const out: Piece[] = [];
  const limbs: Limb[] = [];
  const far = Math.hypot(...t.foot);
  const next = draws(t.number, 3);
  const share = (metres: number): number => LAST * Math.min(1, Math.max(0, metres / t.height));
  const strand = (knots: readonly Knot[], limb: number, born: Born, matter: number, picture: number): void => {
    let thick = 0;
    for (const [, wide] of knots) thick = Math.max(thick, wide);
    if (limb >= 0 && 2 * thick < FINEST * far) return;
    const line = curved(knots, thick > 0.002 * far ? 4 : thick > 0.0005 * far ? 2 : 1);
    const way = line.map((_, i) =>
      unit(sub((line[i + 1] ?? (line[i] as Knot))[0], (line[i - 1] ?? (line[i] as Knot))[0])),
    );
    let last = born((line[0] as Knot)[0]);
    let along = 0;
    for (let i = 1; i < line.length; i++) {
      const [a, w0] = line[i - 1] as Knot;
      const [b, w1] = line[i] as Knot;
      const from = last;
      last = Math.max(last, born(b));
      const run = sub(b, a);
      // two that meet share their corners: each end is as wide, and turned as, the other's
      const [phase, on] = [packed(way[i] as V3), way[i - 1] as V3];
      const [grows, what]: [[number, number], number] = [[share(from), share(last)], picture < 0 ? BLADE : WOOD];
      const bark = Math.max(0, picture);
      out.push({ at: a, way: run, w0, w1, picture: what, bark, matter, phase, on, limb, grows, along, away: 0 });
      along += lengthOf(run);
    }
  };
  const { height, width, crownBase, trunkWidth, number, slope } = t;
  const one = {
    ...{ ...t.look.given, ...t.given, height, width, crownBase, trunkWidth, number },
    ...{ finest: LEAST * far, climbEast: slope[0], climbSouth: slope[1] },
  };
  afresh();
  try {
    programIn(t.look.program)(one, WORK, {
      strand(knots, on, starts, pace, matter, picture, { holds, spreads }) {
        sound('The starts of a strand', starts);
        sound('The pace of a strand', pace);
        const line = knots.map(([at, wide]): Knot => {
          placeIn('A place of a strand', at);
          sound('The width of a strand', wide);
          return [add(t.foot, at), wide / 2];
        });
        const [root, tip] = [(line[0] as Knot)[0], (line[line.length - 1] as Knot)[0]];
        const own = holds ? limbs.push({ base: root, long: lengthOf(sub(tip, root)), from: on }) - 1 : on;
        const born: Born = spreads ? () => 0 : (p) => starts + pace * lengthOf(sub(p, root));
        strand(line, spreads ? ROOTED : own, born, matter, picture);
        return own;
      },
      shoot(where, toward, length, limb, starts, matter, picture, on) {
        sound('The length of a shoot', length);
        sound('The starts of a shoot', starts);
        placeIn('The where of a shoot', where);
        placeIn('The toward of a shoot', toward);
        const at = add(t.foot, where);
        // one that points at the eye would be seen as a line: it is turned half aside
        const sight = unit(at);
        const to = unit(toward);
        const d = unit(add(to, sight, -0.6 * dot(to, sight)));
        const born = share(starts);
        const way: V3 = [d[0] * length, d[1] * length, d[2] * length];
        const [w0, bark, grows]: [number, number, [number, number]] = [length / 2, 0, [born, born]];
        const [what, phase] = [pictureOf(4 * picture, length, next()), next()];
        out.push({ at, way, w0, w1: w0, picture: what, bark, matter, phase, on, limb, grows, along: 0, away: 0 });
      },
    });
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    const all = `Drawing the plant “${t.look.name}”, ${t.height.toFixed(2)} m high: ${why}`;
    // (what its form asks for that can't be is the mistake of whoever wrote it)
    if (e instanceof FieldError) throw new FieldError(all);
    throw new Error(`${all}.`, { cause: e });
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
export function plantOf(t: Standing): Built {
  const { pieces, limbs } = build(t);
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
    into.push(...l.base, 64 * (l.from < 0 ? 0 : k - l.from) + Math.min(63, Math.max(0.1, l.long)));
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
      pieces.set([...p.grows, KEPT, KEPT], k + 15);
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
  const wood = trees.map((t) => t.height * t.trunkWidth ** 2);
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
export const crownOf = (t: Plant, size = 1): [number, number, number] => {
  const deep = Math.max(0.05, (t.height - t.crownBase) / 2);
  const { crownTaper } = t.look;
  return [
    size * (t.crownBase + (1 - 0.2 * crownTaper) * deep),
    size * Math.max(0.05, (0.5 - 0.1 * crownTaper) * t.width),
    size * deep,
  ];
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
    const tree = [
      x + eye[0],
      z + eye[1],
      y + up,
      t.height,
      mid,
      rx,
      ry,
      size * 0.5 * full.trunkWidth,
      Math.min(1, 3 * size),
    ];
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
      const wide = 0.6 * t.width + 0.15 * t.height;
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
      this.order.flatMap((x) => [...x.foot, x.height, ...crownOf(x), 0, ROOTS * 0.5 * x.trunkWidth, 1, 1, 0]),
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
        gl.uniform1i(at('uPine'), tree.look.needleLitter > 0 ? 1 : 0);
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
    const reach = t.width + 0.1 * t.height;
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
