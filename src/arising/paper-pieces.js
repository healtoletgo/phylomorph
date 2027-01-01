// @ts-check
// A form as a few flat pieces of cut paper, each with straight sides and turned one way: crowns, rocks, hills and mountains.
// They are cut once, when what they are of changes. A picture then needs only one colour for each piece.
import { ENDS, FACE_HIGH, FACE_ROUND, HILLS, ROUND, rowAt, SHEETS } from './paper-cut.js';
import { chances } from './paper-tooth.js';

/** @typedef {{x: number, y: number, by: number}} Corner a corner, and which piece is beside the side that starts there (-1: none) */
/** @typedef {{at: [number, number], corners: Corner[], chance: number}} Cut */
/** @typedef {{faces: number[], chance: number, more?: number[]}} Piece which way it faces (east, up, north), its own chance, and
 *   for a mountain's how high it is and how much of it is woods */

/** numbers for each triangle, from the middle of a piece to one of its sides */
export const FACET = 20;
const TURN = 2 * Math.PI;

/** what of a piece is nearer to `a` than to `b` @param {Corner[]} corners @param {number[]} a @param {number[]} b
 * @param {number} by @returns {Corner[]} */
function halved(corners, [ax, ay], [bx, by_], by) {
  const [nx, ny] = [bx - ax, by_ - ay];
  const most = (nx * (ax + bx) + ny * (ay + by_)) / 2;
  const out = [];
  for (let i = 0; i < corners.length; i++) {
    const [p, q] = [corners[i], corners[(i + 1) % corners.length]];
    const [dp, dq] = [nx * p.x + ny * p.y - most, nx * q.x + ny * q.y - most];
    if (dp <= 0) out.push(p);
    if (dp <= 0 === dq <= 0) continue;
    const t = dp / (dp - dq);
    out.push({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y), by: dp <= 0 ? by : p.by });
  }
  return out;
}
const areaOf = (/** @type {Corner[]} */ c) =>
  Math.abs(c.reduce((sum, p, i) => sum + p.x * c[(i + 1) % c.length].y - c[(i + 1) % c.length].x * p.y, 0)) / 2;

/** Cuts a sheet into pieces, one round each seed. Those that would be slivers go to the ones beside them.
 * @param {[number, number][]} seeds @param {(seed: [number, number]) => Corner[]} sheet what there is to cut, round this one
 * @param {() => number} next @param {number} least the smallest piece, a share of the mean @param {number} [near] how far
 *   apart two can be and still meet @returns {Cut[]} */
function pieced(seeds, sheet, next, least, near = Infinity) {
  const cut = (/** @type {[number, number][]} */ of) =>
    of.map((at, i) => {
      let corners = sheet(at);
      for (let j = 0; j < of.length && corners.length > 2; j++)
        if (j !== i && Math.abs(of[j][0] - at[0]) < near) corners = halved(corners, at, of[j], j);
      return { at, corners, chance: next() };
    });
  const first = cut(seeds);
  const areas = first.map(({ corners }) => (corners.length > 2 ? areaOf(corners) : 0));
  const real = areas.filter((a) => a > 0);
  const mean = real.reduce((sum, a) => sum + a, 0) / Math.max(1, real.length);
  return least > 0 ? cut(seeds.filter((_, i) => areas[i] > least * mean)) : first;
}

/** The triangles of these pieces. @param {Cut[]} cuts @param {Piece[]} pieces @param {(x: number, y: number) => number[]} laid
 * where a place of the sheet is @param {number} [most] the longest a side may be: the lens bends a longer one @returns {number[]} */
function trianglesOf(cuts, pieces, laid, most = Infinity) {
  const out = [];
  for (const [i, { corners }] of cuts.entries()) {
    if (corners.length < 3) continue;
    const at = corners.map(({ x, y }) => laid(x, y));
    const middle = [0, 1].map((k) => at.reduce((sum, p) => sum + p[k], 0) / at.length);
    for (const [c, p] of corners.entries()) {
      const [q, next] = [corners[(c + 1) % corners.length], at[(c + 1) % at.length]];
      const parts = Math.max(1, Math.ceil(Math.hypot(next[0] - at[c][0], next[1] - at[c][1]) / most));
      const on = Array.from({ length: parts + 1 }, (_, n) =>
        laid(p.x + ((q.x - p.x) * n) / parts, p.y + ((q.y - p.y) * n) / parts),
      );
      const of = [pieces[i], pieces[p.by < 0 ? i : p.by]];
      // (-1: nothing is beside it)
      const lies = p.by < 0 ? -1 : 0;
      for (let n = 0; n < parts; n++) {
        const [a, b] = [on[n], on[n + 1]];
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (long < 1e-6) continue;
        const deep = Math.abs((b[0] - a[0]) * (a[1] - middle[1]) - (b[1] - a[1]) * (a[0] - middle[0])) / long;
        out.push(...a, ...b, ...middle, deep, lies, ...of.flatMap(({ faces, chance }) => [...faces, chance]));
        for (const { more = [0, 0] } of of) out.push(...more);
      }
    }
  }
  return out;
}
const box = (/** @type {number[][]} */ places) => places.map(([x, y]) => ({ x, y, by: -1 }));
/** seeds over a stretch, one to a unit, none quite where its square's middle is */
function strewn(/** @type {number[]} */ [x0, x1], /** @type {number[]} */ [y0, y1], /** @type {() => number} */ next) {
  /** @type {[number, number][]} */
  const out = [];
  for (let y = Math.floor(y0); y < y1; y++)
    for (let x = Math.floor(x0); x < x1; x++) out.push([x + 0.14 + 0.72 * next(), y + 0.14 + 0.72 * next()]);
  return out;
}

/** places up a crown's outline, closest together at its ends, which are round */
export const ROWS = 56;
/** A crown's outline, as the program's Crown has it: aside, up, half its width, and how far up it that is.
 * @param {{low: number, high: number, sides: (up: number) => number[]}} crown */
export function crownLine({ low, high, sides }) {
  return Array.from({ length: ROWS }, (_, i) => {
    const up = 0.5 - 0.5 * Math.cos((Math.PI * i) / (ROWS - 1));
    const [l, r] = sides(up);
    return [(l + r) / 2, low + (high - low) * up, (r - l) / 2, up];
  }).flat();
}

/** the corners of the tightest outline round these places, in turn @param {number[][]} places */
function hullOf(places) {
  const sorted = places.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (/** @type {number[][]} */ of) => {
    const out = [];
    for (const p of of) {
      for (; out.length > 1; out.pop()) {
        const [a, b] = out.slice(-2);
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}
/** a rock's outline has so many corners at most, and so many pieces go across it */
const [CORNERS, BROKEN] = [8, 1.9];
/** each corner is cut off so far along its sides, and what that leaves again: no stone is sharp */
const WORN = [0.15, 0.25];
/** @param {number[][]} outline @param {number} share */
const worn = (outline, share) =>
  outline.flatMap((p, i) => {
    const q = outline[(i + 1) % outline.length];
    return [share, 1 - share].map((t) => [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
  });
/** A rock, from its own picture: which way it faces at each pixel, and whether it is there.
 * @param {{half: number, tall: number, chance: number}} card @param {Uint8Array} picture @param {number} side */
export function rockPieces({ half, tall, chance }, picture, side) {
  const next = chances(Math.floor(chance * 4294967296));
  const unit = Math.max(2 * half, tall) / BROKEN;
  const placeOf = (/** @type {number} */ x, /** @type {number} */ y) => [
    ((x / side - 0.5) * 2 * half) / unit,
    ((1 - y / side) * tall) / unit,
  ];
  const there = [];
  for (let y = 0; y < side; y++) {
    const row = Array.from({ length: side }, (_, x) => x).filter((x) => picture[4 * (y * side + x) + 3] > 127);
    if (row.length > 0) there.push(placeOf(row[0], y + 0.5), placeOf(row[row.length - 1] + 1, y + 0.5));
  }
  if (there.length < 6) return [];
  const outline = hullOf(there);
  // the corners that matter least are cut off
  while (outline.length > 7) {
    const own = outline.map((p, i) => {
      const [a, b] = [outline[(i + outline.length - 1) % outline.length], outline[(i + 1) % outline.length]];
      return areaOf(box([a, p, b]));
    });
    const least = Math.min(...own);
    if (outline.length <= CORNERS && least > 0.02) break;
    outline.splice(own.indexOf(least), 1);
  }
  const [xs, ys] = [0, 1].map((k) => outline.map((p) => p[k]));
  const span = (/** @type {number[]} */ of) => [Math.min(...of) - 0.5, Math.max(...of) + 0.5];
  const cuts = pieced(strewn(span(xs), span(ys), next), () => box(WORN.reduce(worn, outline)), next, 0.45);
  const pieces = cuts.map(({ corners, chance: own }) => {
    const sum = [0, 0, 0];
    for (const c of corners) {
      // (looked at a little inside each of its corners)
      const on = [0.5 + (c.x * unit) / (2 * half), 1 - (c.y * unit) / tall];
      const [x, y] = on.map((v) => Math.min(side - 1, Math.max(0, Math.floor((0.5 + 0.82 * (v - 0.5)) * side))));
      const at = 4 * (y * side + x);
      if (picture[at + 3] > 127) for (let k = 0; k < 3; k++) sum[k] += picture[at + k] / 127.5 - 1;
    }
    const long = Math.hypot(...sum);
    return { faces: long > 1e-3 ? sum.map((n) => n / long) : [0, 1, 0], chance: own };
  });
  return trianglesOf(cuts, pieces, (x, y) => [x * unit, y * unit]);
}

/** Mountains are cut along a slant, down to the left: a piece is so much longer that way than across it. Where a place is for that
 * (by turn and slope), and back. */
const [SLANT, LONG] = [0.62, 2.3];
const [RUN, RISE] = [Math.cos(SLANT), Math.sin(SLANT)];
/** @type {(x: number, y: number) => [number, number]} */
const slanted = (x, y) => [(x * RUN + y * RISE) / LONG, y * RUN - x * RISE];
/** @type {(u: number, v: number) => [number, number]} */
const unslanted = (u, v) => [u * LONG * RUN - v * RISE, u * LONG * RISE + v * RUN];
/** a mountain's pieces under its ridge are about so wide, and one side of it is never wider; a notch is a side of its own from so wide */
const [WIDE, SIDE, NOTCH] = [0.2, 0.42, 0.06];
/** No side of one is straight: every place of a sheet is moved a little aside, as the places round it are. */
/** @type {(x: number, y: number) => [number, number]} */
const bent = (x, y) => [
  x + 0.024 * Math.sin(17 * y + 5 * x) + 0.012 * Math.sin(41 * y - 12 * x + 1),
  y + 0.026 * Math.sin(13 * x + 2) + 0.009 * Math.sin(37 * x + 11 * y),
];
/** Hills and mountains, each sheet's by itself: a piece hangs from every straight side of its ridge, turned as that side is, so a
 * peak has a lit side and a shaded one; under those lie broader ones.
 * @param {Float32Array} edges @param {number[][]} ridges each sheet's corners, by bearing @param {Float32Array} faces */
export function rangePieces(edges, ridges, faces) {
  const edgeOf = (/** @type {number} */ k, /** @type {number} */ turn, n = 0) =>
    edges[4 * (k * ROUND + ((Math.round((turn / TURN) * ROUND) + 2 * ROUND) % ROUND)) + n];
  /** which way the land faces there, on that sheet @returns {number[]} */
  const facing = (k, turn, slope) => {
    const c = Math.floor((((turn / TURN) % 1) + 1) * FACE_ROUND) % FACE_ROUND;
    const row = Math.min(FACE_HIGH - 1, Math.max(0, Math.floor(rowAt(Math.atan(slope)))));
    for (let off = 0; off < 24; off++)
      for (const r of [row - off, row + off]) {
        const at = 4 * (r * FACE_ROUND + c);
        const far = r >= 0 && r < FACE_HIGH ? Math.exp(faces[at + 3]) - 1 : 0;
        if (far > 0.7 * ENDS[k - 1] && far < 1.35 * ENDS[k]) return [faces[at], faces[at + 1], faces[at + 2]];
      }
    return [0, 1, 0];
  };
  return Array.from({ length: SHEETS - HILLS }, (_, i) => {
    const k = HILLS + i;
    const next = chances(8150 + k);
    const before = (/** @type {number} */ turn) => {
      let most = -Infinity;
      for (let j = 0; j < k; j++) most = Math.max(most, edgeOf(j, turn));
      return most;
    };
    // (all are cut off at one height over the ridge and one under the land: a side that two share must end in one place for both,
    // or the lens bends it two ways and something shows between them)
    const line = edges.subarray(4 * k * ROUND, 4 * (k + 1) * ROUND).filter((__, c) => c % 4 === 0);
    const [lowest, highest] = [Math.min(...line) - 0.5, Math.max(...line) + 0.02];
    /** @type {[number, number][]} */
    const seeds = [];
    /** how each leans along its ridge @type {Map<string, number>} */
    const leans = new Map();
    const corners = ridges[k].map((c) => (c / ROUND) * TURN);
    for (const [n, from] of corners.entries()) {
      const to = n + 1 < corners.length ? corners[n + 1] : corners[0] + TURN;
      if (to - from < NOTCH) continue;
      const parts = Math.ceil((to - from) / SIDE);
      const rise = (edgeOf(k, to) - edgeOf(k, from)) / (to - from);
      for (let p = 0; p < parts; p++) {
        const x = from + ((to - from) * (p + 0.5)) / parts;
        const top = edgeOf(k, x);
        if (top < before(x) - 0.01) continue;
        /** @type {[number, number]} */
        const seed = [x % TURN, top - Math.min(0.05, 0.35 * ((to - from) / parts))];
        seeds.push(seed);
        leans.set(seed.join(), Math.max(-1.2, Math.min(1.2, rise)));
      }
    }
    for (const [x, y] of strewn([0, Math.floor(TURN / WIDE)], [-4, 9], next)) {
      const [turn, slope] = [(x / Math.floor(TURN / WIDE)) * TURN, y * WIDE * 0.8];
      const top = edgeOf(k, turn);
      if (slope < top - 0.085 && slope > Math.max(before(turn) - 0.05, lowest)) seeds.push([turn, slope]);
    }
    // (those near where the round begins are cut again a round away, to be beside the last of it)
    const again = (/** @type {number} */ by, /** @type {(x: number) => boolean} */ which) =>
      seeds.filter(([x]) => which(x)).map(([x, y]) => /** @type {[number, number]} */ ([x + by, y]));
    const everyOne = () => [...seeds, ...again(TURN, (x) => x < 1), ...again(-TURN, (x) => x > TURN - 1)];
    const own = new Map(seeds.map((seed) => [seed, next()]));
    const cutAs = (/** @type {[number, number][]} */ of) =>
      pieced(
        of.map(([x, y]) => slanted(x, y)),
        (seed) => {
          const [x] = unslanted(...seed);
          return box(
            [
              [x - 1, lowest],
              [x + 1, lowest],
              [x + 1, highest],
              [x - 1, highest],
            ].map(([a, b]) => slanted(a, b)),
          );
        },
        next,
        0,
        0.9,
      );
    // (a thin one between two others is theirs)
    const thin = cutAs(everyOne()).map(({ corners: c }) => {
      const round = c.reduce(
        (sum, p, n) => sum + Math.hypot(p.x - c[(n + 1) % c.length].x, p.y - c[(n + 1) % c.length].y),
        0,
      );
      return c.length > 2 && areaOf(c) < 0.03 * round * round;
    });
    seeds.splice(0, seeds.length, ...seeds.filter((__, n) => !thin[n]));
    const all = everyOne();
    const cuts = cutAs(all);
    const pieces = cuts.map(({ chance }, n) => {
      const [x, y] = all[n];
      const seed = seeds[n] ?? seeds.find(([a, b]) => b === y && Math.abs(Math.abs(a - x) - TURN) < 1e-6);
      const lean = leans.get(seed?.join() ?? '');
      const way = facing(k, x, Math.min(y, edgeOf(k, x) - 0.004));
      const side = -0.9 * (lean ?? 0);
      const faced = [way[0] + side * Math.cos(x), way[1], way[2] - side * Math.sin(x)];
      const long = Math.hypot(...faced);
      cuts[n].chance = own.get(seed) ?? chance;
      return {
        faces: faced.map((v) => v / long),
        chance: cuts[n].chance,
        more: [y * edgeOf(k, x, 1), edgeOf(k, x, 2)],
      };
    });
    // (only the ones of this round are drawn, and of them only what can be seen)
    const all_ = trianglesOf(
      cuts.map((one, n) => (n < seeds.length ? one : { ...one, corners: [] })),
      pieces,
      (u, v) => bent(...unslanted(u, v)),
      0.03,
    );
    const seen = [];
    for (let n = 0; n < all_.length; n += FACET) {
      const [xs, ys] = [0, 1].map((o) => [0, 2, 4].map((c) => all_[n + c + o]));
      const [from, to] = [Math.min(...xs), Math.max(...xs)];
      // (its bearings, a hundredth of a radian apart at most, and one more to each side)
      const steps = Math.ceil((to - from) / 0.01) + 2;
      const at = Array.from({ length: steps + 1 }, (__, c) => from - 0.005 + ((to - from + 0.01) * c) / steps);
      const over = Math.min(...ys) > Math.max(...at.map((x) => edgeOf(k, x))) + 0.01;
      if (!over && Math.max(...ys) > Math.min(...at.map(before)) - 0.01)
        for (let c = 0; c < FACET; c++) seen.push(all_[n + c]);
    }
    return seen;
  });
}
