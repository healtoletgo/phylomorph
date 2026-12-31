// Trees. The eye never moves, so a tree is at one distance for good and its parts stand in one order behind each other.
// So a tree is one list of pieces that face the eye, wood (a tapered strip, lit as a round limb) and foliage (a picture
// of a shoot with its leaves), sorted once, far to near, and blended by the share of the pixel each covers. Nothing
// changes with the zoom and nothing is handed over: how finely a tree is made is fixed by its distance, for the most
// zoom.
// The pictures hold no light: leaf tint, the way each leaf faces, and coverage. Light, air and wind are the frame's.
import type { Leaf } from '../language/eval.ts';
import { FieldError } from '../language/field.ts';
import { hash3, STREAM } from '../language/hash.ts';
import { afresh, WORK } from '../language/later.ts';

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
  /** what its broad leaves say and do, by the numbers its program has them by */
  leaves?: Said[];
}
/** what is written on a broad leaf, and what a touch of it does */
export interface Said {
  text?: string;
  touched?: Leaf;
}
/** a broad leaf where it stands: from the Eye (x east, y up, z south), the way it goes, the limb it is on, the share of its
 * plant's growth at which it opens, and which of the plant's `leaves` it is */
export interface Broad {
  at: V3;
  way: V3;
  length: number;
  limb: number;
  born: number;
  said: number;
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
export type V3 = [number, number, number];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: V3, b: V3): V3 => add(a, b, -1);
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lerp = (a: V3, b: V3, t: number): V3 => add(a, sub(b, a), t);
/** `on`: where it sits on its tuft, from the tuft's middle (0) to its outside (1): a tuft is lit as a round thing */
/** (wood has no tuft and no phase: `on` is the way it runs where it starts, `phase` where it ends, as `packed`) */
export type Piece = {
  at: V3;
  way: V3;
  w0: number;
  w1: number;
  picture: number;
  /** which picture of bark, and which of its plant's matters (its foliage first) */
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
/** the pictures a strand and a shoot may have, by name: each strand's its number, each shoot's the first of its four */
export const BARK_PICTURES = ['pine bark', 'plain bark', 'cedar bark', 'birch bark'] as const;
export const SHOOT_PICTURES = ['needles', 'leaves', 'sprays', 'small leaves'] as const;
/** (each is drawn by itself, from a list of this many: menu.js) */
const LEAVES_MOST = 400;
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
  leaf: (where: V3, toward: V3, length: number, limb: number, said: number) => void;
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

/** A plant's pieces and its limbs, drawn by its form's program. `finest`: metres, what is smaller is not worth making. */
function build(
  t: Standing,
  finest = LEAST * Math.hypot(...t.foot),
): { pieces: Piece[]; limbs: Limb[]; leaves: Broad[] } {
  const out: Piece[] = [];
  const limbs: Limb[] = [];
  const leaves: Broad[] = [];
  /** when each limb is somewhere */
  const grew: Born[] = [];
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
    ...{ finest, climbEast: slope[0], climbSouth: slope[1] },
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
        if (holds) grew[own] = born;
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
      leaf(where, toward, length, limb, said) {
        sound('The length of a leaf', length);
        placeIn('The where of a leaf', where);
        placeIn('The toward of a leaf', toward);
        if (lengthOf(toward) === 0) throw new FieldError('The toward of a leaf goes nowhere');
        const born = grew[limb];
        if (!born) throw new FieldError("A broad leaf grows on a strand: write it in a strand's contents");
        if (leaves.length === LEAVES_MOST) throw new FieldError(`A plant has ${LEAVES_MOST} broad leaves at most`);
        const at = add(t.foot, where);
        leaves.push({ at, way: unit(toward), length, limb, born: share(born(at)), said });
      },
    });
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    const all = `Drawing the plant “${t.look.name}”, ${t.height.toFixed(2)} m high: ${why}`;
    // (what its form asks for that can't be is the mistake of whoever wrote it)
    if (e instanceof FieldError) throw new FieldError(all);
    throw new Error(`${all}.`, { cause: e });
  }
  return { pieces: out, limbs, leaves };
}
/**
 * One plant's pieces, the farthest first, its limbs, how many of the pieces are wood, and how far it comes: out from
 * its foot to either side, and up.
 */
export interface Built {
  pieces: Piece[];
  limbs: Limb[];
  leaves: Broad[];
  woody: number;
  out: number;
  up: number;
}
/** A plant as little of which is made as can be, its roots left out: nothing in it is finer than this, metres. */
export const roughly = (t: Standing, finest: number): Piece[] =>
  build(t, finest).pieces.filter(({ limb }) => limb !== ROOTED);
export function plantOf(t: Standing): Built {
  const { pieces, limbs, leaves } = build(t);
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
  for (const { at, way, length } of leaves) {
    out = Math.max(out, Math.hypot(at[0] - fx, at[2] - fz) + length);
    up = Math.max(up, at[1] - fy + length * Math.max(0, way[1]));
  }
  pieces.sort((a, b) => b.away - a.away);
  return { pieces, limbs, leaves, woody, out, up };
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
/**
 * How tall a tree is at a growth (0: a seed, 1: full grown), as a share of its full height: a seedling for a
 * while, then
 * up, slowing to its height. The one place this is worked out: the draw and the shade are both given it.
 */
export const sizeAt = (growth: number): number => growth ** 2.2 * (1 + 2.2 * (1 - growth));
/** how far behind the first the last tree starts, as a share of the time one takes */
const LATE = 0.8;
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
/** a tree is pictured for the water where it stands at least this tall to the eye (height over distance) */
const SEEN_FROM = 0.04;
export const tallEnough = (t: Standing): boolean => t.height > SEEN_FROM * Math.hypot(...t.foot);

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
