import { smooth } from './curves.js';
import { DEPTH, LAID } from './depth.js';
import { FLOWERS, flowersOf, tallestSown } from './flowers.js';
import { allocator, compileWGSL } from './gpu.js';
import { createPicked } from './picked.js';
// The Eye's near grass as an instanced draw (crates/arising/src/blades.wgsl): one instance is a world cell, its blades are
// the vertices. Rings of cells, Landfall's (populations.ts RINGS, cells of 0.16 m x 2^k): the cell doubles as the distance
// does, each ring's blades come in over the last fifth of the one before, and a blade is whole at 6 pixels on screen,
// gone at 3. Which cells are listed is the view's wedge on the ground; the blade's own rank thins the rest.
import { columns, du, eyeAt, r0 as radius0, rings as ringCount, sea } from './radial.js';

const CELL0 = 0.16;
// The rings reach as far as a blade is seen at all (a blade is gone at 3 pixels, so 16 km at the narrowest zoom): past the
// last ring the stand's mean alone is drawn, and `drawn_` has said so there.
const ENDS = [3, 6, 12, 24, 48, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384];
const SEGS = [3, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
// A far cell is split into SUBS x SUBS sub-cells, each with its own blades (a blade belongs to one sub-cell, whatever the
// zoom), so a cell larger than the screen lists only the sub-blocks it shows: the frame's blades follow its pixels.
// (Some five metres each: of coarser ones, three blades in four of a narrow view were off the canvas or behind a hill, and
// looked at one by one. Halved again they cost the listing more than the picking gains.)
const SUBS = [1, 1, 1, 1, 1, 1, 2, 4, 8, 16, 32, 64, 64, 64];
const RING_MAX = ENDS.length;
const DENSITY = 195 * 3.2; // blades a square metre (populations.ts GRASS_DENSITY)
const PX_REF = 0.00104;
const FAR_PX_M = 0.02;
const TUFT = 3;
// A cell lists what the shader keeps of it: 0.5 blades a pixel of the ground it faces (PIXEL_BLADES), the ground's
// foreshortening read from its normal against the way to the eye. The most-facing of 9 roots in the cell, and a margin
// over it, bound the cell, so the listing never lists fewer blades than the shader keeps.
const FACING_FROM = 3; // rings 0 to 2 are under 12 m: every cell keeps its ring's slots
const FACING_MARGIN = 1.2;
const FAR_PX_M2 = 0.02;
const FACING_REF = 0.25;

// the polar grid's row edges (metres), worked out once: the ground is read at tens of thousands of points a listing
let rowEdgeOf;
const rowEdge = () =>
  (rowEdgeOf ??= Float64Array.from({ length: ringCount + 1 }, (_, i) => radius0 * Math.expm1(i * du)));
/** What `groundAt` returns, reused by every call: read it before the next call. */
const ground = { h: 0, facing: 0 };

/** The ground's height and how much it faces the Eye at (x, z) metres from the Eye faces it (the shader's `facing`: the ground's normal against the
 * way to the eye), 0 under the sea. The polar height grid read as terrainSurface reads it. `wantFacing` false skips the
 * facing (left as 0). Returns the shared `ground`, valid until the next call. */
function groundAt(heights, x, z, eye, wantFacing = true) {
  const r = Math.max(Math.sqrt(x * x + z * z), 1e-3);
  const dx = x / r;
  const dz = z / r;
  const i = Math.min(ringCount - 1, Math.floor(Math.log1p(r / radius0) / du));
  const column = Math.atan2(-dz, dx) / du;
  const fc = Math.floor(column);
  const c0 = ((fc % columns) + columns) % columns;
  const c1 = (c0 + 1) % columns;
  const w = column - fc;
  const a0 = i * columns;
  const a1 = a0 + columns;
  const h00 = heights[a0 + c0];
  const h01 = heights[a0 + c1];
  const h10 = heights[a1 + c0];
  const h11 = heights[a1 + c1];
  const h0 = h00 + (h01 - h00) * w;
  const h1 = h10 + (h11 - h10) * w;
  const edges = rowEdge();
  const lo = edges[i];
  const hi = edges[i + 1];
  const t = r <= lo ? 0 : r >= hi ? 1 : Math.log((r + radius0) / (lo + radius0)) / du;
  const u = Math.min(1, Math.max(0, t));
  const h = h0 + (h1 - h0) * u;
  if (h <= sea) {
    ground.h = sea;
    ground.facing = 0;
    return ground;
  }
  ground.h = h;
  if (!wantFacing) return ground;
  const radial = (h1 - h0) / (du * (r + radius0));
  const dc0 = h01 - h00;
  const angular = (dc0 + (h11 - h10 - dc0) * t) / (du * r);
  const gx = radial * dx + angular * dz;
  const gz = radial * dz - angular * dx;
  const hg = h - eye;
  // n = (-gx, 1, -gz) / |n|, towards the eye (-x, -hg, -z) / |.|
  const dot = (gx * x - hg + gz * z) / (Math.sqrt(gx * gx + 1 + gz * gz) * Math.sqrt(x * x + hg * hg + z * z));
  ground.facing = Math.min(1, Math.max(0, dot));
  return ground;
}

/** The view's lens as a function: where a point (metres from the Eye) is on the canvas, in pixels (the blades' shader's
 * `project`), as a shared [x, y] valid until the next call, or null for a point the lens cannot show. */
function projector(view) {
  const focal = 1 / Math.hypot(view[4], view[5], view[6]);
  const rx = view[4] * focal,
    ry = view[5] * focal,
    rz = view[6] * focal;
  const ux = view[8] * focal,
    uy = view[9] * focal,
    uz = view[10] * focal;
  const [cx, cy, mode] = [view[12], view[13], view[14]];
  const at = [0, 0];
  return (x, y, z) => {
    const a = rx * x + ry * y + rz * z;
    const b = ux * x + uy * y + uz * z;
    const c = view[0] * x + view[1] * y + view[2] * z;
    if (mode > 2.5) {
      const az = Math.atan2(x, z) - Math.atan2(view[0], view[2]);
      const alt = Math.atan2(y, Math.hypot(x, z));
      const drop = Math.asin(Math.max(-1, Math.min(1, view[1]))) - alt;
      at[0] = cx + focal * Math.atan2(Math.sin(az), Math.cos(az));
      at[1] = cy + focal * drop;
      return at;
    }
    if (mode < 0.5) {
      if (c < 0.05) return null;
      const k = focal / c;
      at[0] = cx + a * k;
      at[1] = cy - b * k;
      return at;
    }
    const radial = Math.hypot(a, b);
    const angle = Math.atan2(radial, c);
    const radius = mode < 1.5 ? 2 * Math.tan(0.5 * angle) : angle;
    const k = radial > 0 ? (focal * radius) / radial : 0;
    at[0] = cx + a * k;
    at[1] = cy - b * k;
    return at;
  };
}

// populations.ts meadowCount, at distance d for a pixel of px radians
const count = (d, px) => {
  const f = d * px;
  return 1 / (1 + Math.max(0, f - 6 * PX_REF) / (5 * PX_REF)) / (1 + Math.max(0, f - FAR_PX_M) / FAR_PX_M);
};

const HIDE_FROM = 24; // metres
let hideHeight = 1.2; // the tallest that stands
const HIDE_MARGIN = 0.0005;
/** How steeply the land surely rises from the Eye before each row of the grid, for each two neighbouring columns: at one
 * distance the land between them is nowhere under the lower of the two, so the highest of those lows hides what is under it. */
function horizonOf(heights, eye) {
  const edges = rowEdge();
  const horizon = new Float32Array(columns * (ringCount + 1));
  const most = new Float64Array(columns).fill(-Infinity);
  for (let i = 0; i <= ringCount; i++) {
    const row = i * columns;
    const r = edges[i];
    for (let j = 0; j < columns; j++) {
      if (r > 3) {
        const rise = (Math.min(heights[row + j], heights[row + ((j + 1) % columns)]) - eye) / r;
        if (rise > most[j]) most[j] = rise;
      }
      horizon[row + j] = most[j];
    }
  }
  return horizon;
}
/** Whether nearer land hides a block wholly, at every bearing it spans: its middle, half its diagonal, its nearest and
 * farthest points, and the highest its ground comes over the Eye. */
function hidden(xc, zc, radius, nearest, farthest, high, over) {
  const top = high + hideHeight;
  const rise = top / (top > 0 ? nearest : farthest) + HIDE_MARGIN;
  const row = columns * Math.min(ringCount, Math.floor(Math.log1p(nearest / radius0) / du));
  const middle = Math.atan2(-zc, xc) / du;
  const span = Math.asin(Math.min(1, radius / Math.sqrt(xc * xc + zc * zc))) / du;
  for (let j = Math.floor(middle - span); j <= middle + span; j++)
    if (over[row + (((j % columns) + columns) % columns)] <= rise) return false;
  return true;
}

/**
 * A test of whether a box (metres from the Eye) is wholly outside one side of a perspective view's frustum, `margin`
 * pixels beyond the canvas: every corner is on the outer side of the same plane through the Eye. Corners behind the Eye
 * are outside the plane they are behind too, so a box round the Eye is never culled by a plane it straddles.
 */
export function frustum(view, margin) {
  const focal = 1 / Math.hypot(view[4], view[5], view[6]);
  const cx = view[12] + margin;
  const cy = view[13] + margin;
  const rx = view[4] * focal,
    ry = view[5] * focal,
    rz = view[6] * focal;
  const ux = view[8] * focal,
    uy = view[9] * focal,
    uz = view[10] * focal;
  const [f0, f1, f2] = view;
  return (x0, x1, y0, y1, z0, z1) => {
    let left = true,
      right = true,
      top = true,
      bottom = true;
    for (let n = 0; n < 8; n++) {
      const x = n & 1 ? x1 : x0;
      const y = n & 2 ? y1 : y0;
      const z = n & 4 ? z1 : z0;
      const a = focal * (rx * x + ry * y + rz * z);
      const b = focal * (ux * x + uy * y + uz * z);
      const c = f0 * x + f1 * y + f2 * z;
      if (cx * c + a >= 0) left = false;
      if (cx * c - a >= 0) right = false;
      if (cy * c - b >= 0) top = false;
      if (cy * c + b >= 0) bottom = false;
      if (!(left || right || top || bottom)) return false;
    }
    return true;
  };
}

/** The most a thing reaches past its box on the screen, pixels: the thin are drawn wider, a leaf's outline is let out. */
const PAST_BOX = 64;
/**
 * A test of whether what lies in a box (metres from the Eye) may show in a picture's rows [from, to): not, if every
 * corner is over the plane through the Eye of the first row, or under that of the last, `PAST_BOX` pixels wider (as
 * `frustum` tests the canvas's sides, so a box may reach behind the Eye). With no rows, or another lens, it may.
 * @returns {(rows: number[] | undefined, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => boolean}
 */
export function inRows(view) {
  if (!(view[14] < 0.5)) return () => true;
  const focal = 1 / Math.hypot(view[4], view[5], view[6]);
  const [ux, uy, uz] = [view[8] * focal, view[9] * focal, view[10] * focal];
  const [f0, f1, f2] = view;
  const cy = view[13];
  return (rows, x0, x1, y0, y1, z0, z1) => {
    if (!rows) return true;
    const first = cy - rows[0] + PAST_BOX;
    const last = cy - rows[1] - PAST_BOX;
    let over = true;
    let under = true;
    for (let n = 0; n < 8; n++) {
      const x = n & 1 ? x1 : x0;
      const y = n & 2 ? y1 : y0;
      const z = n & 4 ? z1 : z0;
      const b = focal * (ux * x + uy * y + uz * z);
      const c = f0 * x + f1 * y + f2 * z;
      if (first * c - b >= 0) over = false;
      if (last * c - b <= 0) under = false;
      if (!(over || under)) return true;
    }
    return false;
  };
}

// What a far block's ground is does not change with the view: its grid's heights, how much it faces the Eye, its lowest
// and highest, and whether a ridge hides it. They are kept between listings (until the terrain changes, or this many are kept), so a moving view works out only what it projects.
const BLOCKS_KEPT = 300000;
const blocks = new Map();
/** the lowest and highest ground of each near cell (under 12 m, so a few hundred) */
const nearCells = new Map();
let horizon = new Float32Array(0);
let cacheEye = Number.NaN;
let cacheTerrain = null;
// the listing's scratch, kept between listings: the cells as a Float32Array that grows (4 numbers a block), and the blocks of
// a ring as flat numbers (6 a block: i, j, ax, ay, w, the slots it draws)
let cellBuf = new Float32Array(4096);
let cellCount = 0;
const mine = [];
const pushCell = (a, b, c, d) => {
  if (4 * cellCount + 4 > cellBuf.length) {
    const grown = new Float32Array(2 * cellBuf.length);
    grown.set(cellBuf);
    cellBuf = grown;
  }
  const at = 4 * cellCount++;
  cellBuf[at] = a;
  cellBuf[at + 1] = b;
  cellBuf[at + 2] = c;
  cellBuf[at + 3] = d;
};

/** One line a ring for the benchmark's report, worked out only when asked. */
function reportOf(listed) {
  return listed.rings.map((r, k) => {
    const ringGroups = listed.groups.filter((g) => g.ring === k);
    const blades = ringGroups.reduce((n, g) => n + g.count * g.slots, 0);
    return `ring ${k}: ${r.near.toFixed(1)}-${r.end.toFixed(1)} m, ${r.count} blocks of ${r.sub}x${r.sub} sub-cells, ${blades} blades, ${blades * (2 * r.segs - 1) * 3} vertices`;
  });
}

/** The rings and the cells a view lists. `view` is the camera as the kernel gives it (four rows of four: forward,
 * right and up per pixel, then the centre and lens). */
// biome-ignore lint/complexity/noExcessiveLinesPerFunction: the listing reads as one walk of the rings
function listCells(view, grass, terrain) {
  if (!terrain) throw new Error('listCells: give the terrain (setTerrain) before listing the blades.');
  const [fx, fy, fz] = view.slice(0, 3);
  const px = Math.hypot(view[4], view[5], view[6]);
  const focal = 1 / px;
  const [cx, cy, mode] = view.slice(12, 15);
  const bearing = Math.atan2(fx, fz);
  const tilt = Math.asin(Math.max(-1, Math.min(1, fy)));
  const corner = Math.hypot(cx, cy) / focal;
  const half = mode === 0 ? Math.atan(corner) : mode === 1 ? 2 * Math.atan(corner / 2) : corner;
  // canvas is a longitude/latitude map: a pixel's azimuth is the centre's plus its offset, whatever the tilt
  const canvas = mode > 2.5;
  const all = canvas ? cx * px >= Math.PI : Math.abs(tilt) + half >= Math.PI / 2;
  const spread = all ? Math.PI : canvas ? cx * px : Math.asin(Math.min(1, Math.sin(half) / Math.cos(tilt)));
  // a blade is gone at a third of its length in pixels: drawn_'s own ratio reads the stand's mean height (BLADE_PX 3)
  const reach = Math.min(ENDS.at(-1), (0.5 * (grass[0] + grass[1])) / (3 * px)) * 1.001;
  const rings = [];
  cellCount = 0;
  const [bearingX, bearingZ, cosSpread, sinSpread] = [
    Math.sin(bearing),
    Math.cos(bearing),
    Math.cos(spread),
    Math.sin(spread),
  ];
  const projectAt = projector(view);
  const outside = frustum(view, 8);
  const allGroups = [];
  const eyeHeight = terrain.eye;
  // (as much over the tallest blade as it is over the prelude's)
  const tallest = Math.max(1.2, 1.5 * tallestSown());
  if (cacheEye !== eyeHeight || cacheTerrain !== terrain || hideHeight !== tallest) {
    hideHeight = tallest;
    blocks.clear();
    nearCells.clear();
    horizon = horizonOf(terrain.heights, eyeHeight);
    cacheEye = eyeHeight;
    cacheTerrain = terrain;
  }
  // the shader's own keep at distance d (the ring's bands included) on ground that faces the eye by `facing`
  const bandsAt = (k, d) =>
    (k > 0 ? smooth(0.8 * ENDS[k - 1], ENDS[k - 1], d) : 1) *
    (k < ENDS.length - 1 ? 1 - smooth(0.8 * ENDS[k], ENDS[k], d) : 1);
  const keepAt = (k, d, facing) => {
    const f = d * px;
    const by = 1 + (Math.min(1, Math.max(0.1, facing / FACING_REF)) - 1) * smooth(FAR_PX_M2, 2 * FAR_PX_M2, f);
    return bandsAt(k, d) * Math.min(count(d, px) * by, (0.5 * Math.max(facing, 0.02)) / (DENSITY * f * f));
  };
  let from = 0;
  for (let k = 0; k < ENDS.length && from < reach; k++) {
    const end = Math.min(ENDS[k], reach);
    const size = CELL0 * 2 ** k;
    const sub = SUBS[k];
    const subSize = size / sub;
    const near = k > 0 ? 0.8 * ENDS[k - 1] : 0;
    // a sub-cell's most blades, in tufts; a block of w x w sub-cells draws them round the sub-cells (blade n is sub-cell
    // n mod w^2, its (n / w^2)th), so any prefix of a block is an even thinning of every sub-cell in it
    const mostSub = TUFT * Math.ceil((DENSITY * subSize * subSize) / TUFT);
    // the most a slot's rank can be under, over the ring: the share listed (and thinned, facing the eye) times the
    // ring's own bands, the largest of 48 distances with 2% over (the shader's keep, at facing 1)
    let share = 0;
    const last = Math.max(end, near + 1e-3);
    for (let n = 0; n <= 48; n++) {
      const d = Math.max(0.01, near + ((last - near) * n) / 48);
      share = Math.max(share, bandsAt(k, d) * Math.min(count(d, px), 0.5 / (DENSITY * (d * px) ** 2)));
    }
    const ringShare = Math.min(1, share * 1.02);
    const slotsOf = (most, keep) => Math.min(most, TUFT * Math.ceil((most * Math.min(ringShare, keep * 1.02)) / TUFT));
    const first = cellCount;
    const lo = Math.floor(-last / size) - 1;
    const hi = Math.ceil(last / size) + 1;
    mine.length = 0;
    // what a block draws is rounded up to 3, 6, 12, ... up to the ring's own
    const whole = slotsOf(mostSub * sub * sub, 1);
    const found = new Set();
    // one block of w x w sub-cells at (ax, ay) of cell (i, j): list it, split it, or leave it out
    const visit = (i, j, ax, ay, w) => {
      const x0 = (i + ax / sub) * size;
      const x1 = (i + (ax + w) / sub) * size;
      const z0 = (j + ay / sub) * size;
      const z1 = (j + (ay + w) / sub) * size;
      // the block holds roots in [x0, x1) and a root may stray 6 mm: its nearest and its farthest point
      // (square roots, not Math.hypot, which is several times slower: this runs for every block)
      const byX = x0 > 0 ? x0 : x1 < 0 ? -x1 : 0;
      const byZ = z0 > 0 ? z0 : z1 < 0 ? -z1 : 0;
      const nearest = Math.sqrt(byX * byX + byZ * byZ) - 0.01;
      if (nearest >= end) return;
      const toX = Math.max(-x0, x1);
      const toZ = Math.max(-z0, z1);
      const farthest = Math.sqrt(toX * toX + toZ * toZ) + 0.01;
      if (farthest <= near) return;
      const xc = 0.5 * (x0 + x1);
      const zc = 0.5 * (z0 + z1);
      const radius = 0.5 * Math.sqrt((x1 - x0) * (x1 - x0) + (z1 - z0) * (z1 - z0)) + 0.01;
      const d = Math.sqrt(xc * xc + zc * zc);
      if (!all && d > radius) {
        // wholly to one side: further round from the view's bearing than the view's half width and the block's own
        const own = radius / d;
        const past = cosSpread * Math.sqrt(1 - own * own) - sinSpread * own;
        if ((spread <= Math.PI / 2 || own < sinSpread) && xc * bearingX + zc * bearingZ < d * past) return;
      }
      const most = mostSub * w * w;
      const near3 = k < FACING_FROM;
      // a near cell (no canvas test below) off the canvas of a perspective view lists nothing: its blades, with their
      // bend, reach this far above the ground and sideways
      if (near3 && mode < 0.5) {
        const reachUp = 1.5 * Math.max(grass[0], grass[1], tallestSown()) + 0.1;
        const id = (k * 128 + i + 64) * 128 + j + 64;
        let cell = nearCells.get(id);
        if (!cell) {
          cell = { floor: Infinity, roof: -Infinity };
          for (let c = 0; c < 4; c++) {
            const h = groundAt(terrain.heights, c & 1 ? x1 : x0, c & 2 ? z1 : z0, eyeHeight, false).h - eyeHeight;
            cell.floor = Math.min(cell.floor, h);
            cell.roof = Math.max(cell.roof, h);
          }
          nearCells.set(id, cell);
        }
        const { floor, roof } = cell;
        if (outside(x0 - reachUp, x1 + reachUp, floor - 0.3, roof + 0.3 + reachUp, z0 - reachUp, z1 + reachUp)) return;
      }
      let facing = near3 ? 1 : 0;
      let kept = null;
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity,
        unseen = false,
        low = Infinity,
        high = -Infinity;
      if (!near3) {
        // the ground at a grid of points of the block (the terrain's alone, so kept between listings): how much it
        // faces the Eye, its lowest and highest, and where it shows on the canvas
        const id = ((((k * 128 + i + 64) * 128 + j + 64) * 64 + ax) * 64 + ay) * 8 + Math.log2(w);
        let block = blocks.get(id);
        if (!block) {
          const n = x1 - x0 > 30 ? 4 : 2;
          block = {
            n,
            height: new Float64Array((n + 1) * (n + 1)),
            facing: 0,
            low: Infinity,
            high: -Infinity,
            hidden: null,
            // what it needs, and the size of a pixel that was worked out for
            need: 0,
            px: Number.NaN,
          };
          for (let b = 0; b <= n; b++)
            for (let a = 0; a <= n; a++) {
              const g = groundAt(terrain.heights, x0 + ((x1 - x0) * a) / n, z0 + ((z1 - z0) * b) / n, eyeHeight);
              const up = g.h - eyeHeight;
              block.height[b * (n + 1) + a] = up;
              block.facing = Math.max(block.facing, g.facing);
              block.low = Math.min(block.low, up);
              block.high = Math.max(block.high, up);
            }
          if (blocks.size >= BLOCKS_KEPT) blocks.clear();
          blocks.set(id, block);
        }
        if (block.facing <= 0) return;
        kept = block;
        ({ low, high } = block);
        // wholly outside a side of the frustum (a perspective view; the block's ground between its points, and the
        // blades' height and bend, widen the box): nothing of it can show, even where part of it is behind the Eye
        if (mode < 0.5) {
          const up = 1.5 * Math.max(grass[0], grass[1], tallestSown()) + 0.1 + 0.25 * (high - low);
          if (outside(x0 - up, x1 + up, low - up, high + up, z0 - up, z1 + up)) return;
        }
        facing = Math.min(1, block.facing * FACING_MARGIN);
        if (nearest > HIDE_FROM) {
          block.hidden ??= hidden(xc, zc, radius, nearest, farthest, high + 0.25 * (high - low), horizon);
          if (block.hidden) return;
        }
        const { n } = block;
        for (let b = 0; b <= n; b++)
          for (let a = 0; a <= n; a++) {
            const at = projectAt(x0 + ((x1 - x0) * a) / n, block.height[b * (n + 1) + a], z0 + ((z1 - z0) * b) / n);
            if (!at) unseen = true;
            else {
              minX = Math.min(minX, at[0]);
              maxX = Math.max(maxX, at[0]);
              minY = Math.min(minY, at[1]);
              maxY = Math.max(maxY, at[1]);
            }
          }
      }
      let inside = near3;
      if (!(near3 || unseen)) {
        // the grid's box, widened for the ground between its points and for a blade's height: wholly off the canvas, or
        // wholly on it, or neither (split it, down to one sub-cell)
        const m = 0.25 * Math.max(maxX - minX, maxY - minY) + 8;
        if (maxX + m < 0 || minX - m > 2 * cx || maxY + m < 0 || minY - m > 2 * cy) return;
        inside = minX - m >= 0 && maxX + m <= 2 * cx && minY - m >= 0 && maxY + m <= 2 * cy;
      }
      if (!(inside || w === 1)) {
        const h = w / 2;
        for (let c = 0; c < 4; c++) visit(i, j, ax + (c & 1 ? h : 0), ay + (c & 2 ? h : 0), h);
        return;
      }
      let need = slotsOf(most, 1);
      if (kept) {
        if (kept.px !== px) {
          let keep = 0;
          const dLo = Math.max(nearest, near, 0.01);
          const dHi = Math.max(farthest, dLo);
          for (let n = 0; n <= 6; n++) keep = Math.max(keep, keepAt(k, dLo + ((dHi - dLo) * n) / 6, facing));
          kept.need = slotsOf(most, keep);
          kept.px = px;
        }
        need = kept.need;
      }
      if (need <= 0) return;
      const slots = Math.min(whole, TUFT * 2 ** Math.ceil(Math.log2(need / TUFT)));
      found.add(slots);
      mine.push(i, j, ax, ay, w, slots);
    };
    for (let j = lo; j <= hi; j++) for (let i = lo; i <= hi; i++) visit(i, j, 0, 0, sub);
    // the blocks that need the same slots draw together, the fewest first, each in the order it was found
    const groups = [];
    for (const slots of [...found].sort((p, q) => p - q)) {
      const group = { ring: k, first: cellCount, count: 0, slots, segs: SEGS[k] };
      for (let at = 0; at < mine.length; at += 6)
        if (mine[at + 5] === slots)
          pushCell(mine[at], mine[at + 1], k + 16 * Math.log2(mine[at + 4]), mine[at + 2] * 256 + mine[at + 3]);
      group.count = cellCount - group.first;
      groups.push(group);
    }
    allGroups.push(...groups);
    const count1 = cellCount - first;
    rings.push({
      first,
      count: count1,
      segs: SEGS[k],
      slots: slotsOf(mostSub * sub * sub, 1),
      most: mostSub,
      sub,
      size,
      near,
      end,
    });
    from = end;
  }
  // per ring: (cell, near, end, slots), (segs, most, sub-cells a side), (in from, in to, out from, out to)
  const table = new Float32Array(12 * RING_MAX);
  rings.forEach((r, k) => {
    const next = rings[k + 1];
    table.set(
      [r.size, r.near, r.end, r.slots, r.segs, r.most, r.sub, 0, k ? 0.8 * ENDS[k - 1] : 0, k ? ENDS[k - 1] : 0, 0, 0],
      12 * k,
    );
    if (next) table.set([0.8 * ENDS[k], ENDS[k]], 12 * k + 10);
  });
  return { px, rings, groups: allGroups, cells: cellBuf.subarray(0, 4 * cellCount), table };
}

/** A blade as blade_cs leaves it (blades.wgsl), and the corners of one of 3, 2 and 1 lengths. */
const BLADES = { label: 'blades', bytes: 28, corners: [15, 9, 3], most: [30000, 40000, 1500000], binding: 3 };
/** A seed head as head_cs leaves it (head_shapes.wgsl): one shape. */
const HEADS = { label: 'seed heads', bytes: 24, corners: [12, 12, 12], most: [200000, 0, 0], binding: 7 };
const SEED_EVERY = 15; // blades.wgsl's
const HEAD_LONG = 0.055; // head_shapes.wgsl's
/** The seed heads a group of blocks may show at this view, as a job for picked.js, or null: none shows. */
function headsOf(group, { rings, px }) {
  const ring = rings[group.ring];
  if (ring.near * px > (1.25 * HEAD_LONG) / 3) return null;
  return {
    first: group.first,
    count: group.count,
    many: Math.ceil(group.slots / SEED_EVERY) + ring.sub ** 2,
    shape: 0,
  };
}
/** What stands in the meadow: its record, the compute and vertex stages that pick and draw it, and the job a group of
 * blocks makes for it. */
const KINDS = [
  {
    of: BLADES,
    pick: 'blade_cs',
    draw: 'blade_vs',
    jobOf: (g) => ({ first: g.first, count: g.count, many: g.slots, shape: 3 - g.segs }),
  },
  { of: HEADS, pick: 'head_cs', draw: 'head_vs', jobOf: headsOf },
  { of: FLOWERS, pick: 'flower_cs', draw: 'flower_vs', jobOf: flowersOf },
];
/** The bindings the kinds all read, and `build`, which makes the pipelines of a shader; `people` is the
 * light's picture of them (shadow.js) and `layouts` are each kind's own. */
function bladeShaders(device, formats, rendererStats, people, stirs, layouts) {
  const { VERTEX, FRAGMENT, COMPUTE } = GPUShaderStage;
  const uniforms = [0, 2, 3, 4, 5, 11, 12, 13, 14];
  const bindings = device.createBindGroupLayout({
    label: 'Arising blades',
    entries: [
      ...uniforms.map((binding) => ({ binding, visibility: VERTEX | FRAGMENT | COMPUTE, buffer: {} })),
      { binding: 1, visibility: VERTEX | COMPUTE, buffer: { type: 'read-only-storage' } },
      { binding: 7, visibility: VERTEX, texture: {} },
      { binding: 8, visibility: VERTEX, sampler: {} },
      { binding: 9, visibility: VERTEX | COMPUTE, texture: {} },
      { binding: 10, visibility: VERTEX | COMPUTE, texture: { sampleType: 'unfilterable-float' } },
      ...people.layout(VERTEX),
      ...stirs.layout(VERTEX | COMPUTE),
    ],
  });
  const layoutOf = (...bindGroupLayouts) => device.createPipelineLayout({ bindGroupLayouts });
  /** The pipelines of one shader, by target format (a shader that does not compile throws, with its messages). */
  async function build(label, source) {
    const module = await compileWGSL(device, label, source);
    const pipelines = new Map();
    const picking = Promise.all(
      KINDS.map(({ pick }, i) =>
        device.createComputePipelineAsync({
          label: `${label} ${pick}`,
          layout: layoutOf(bindings, layouts[i].picks),
          compute: { module, entryPoint: pick },
        }),
      ),
    );
    const make = (format, entryPoint, { drawn }) =>
      device.createRenderPipelineAsync({
        label: `${label} ${entryPoint} ${format}`,
        layout: layoutOf(bindings, drawn),
        vertex: { module, entryPoint },
        fragment: { module, entryPoint: 'blade_fs', targets: [{ format, blend: LAID.solid }] },
        primitive: { cullMode: 'none' },
        depthStencil: DEPTH.solid,
      });
    const drawing = formats.map((format) => Promise.all(KINDS.map(({ draw }, i) => make(format, draw, layouts[i]))));
    const [picks, ...byFormat] = await Promise.all([picking, ...drawing]);
    for (const [i, format] of formats.entries()) pipelines.set(format, { picks, draws: byFormat[i] });
    rendererStats.pipelineBuilds += KINDS.length * (1 + formats.length);
    return pipelines;
  }
  return { bindings, build };
}

/** The blades' pass: build its pipelines once (a shader that does not compile throws, with its messages), then
 * `set` what a picture needs and `encode` into the picture's pass. `grid` is the terrain's height buffer. */
export async function createBlades(device, code, grid, shadow, cover, stirs, formats, rendererStats, problem) {
  /** more stood than there was room for: say so, and pick again */
  const short = (error) => {
    picked = '';
    problem(error);
  };
  const standing = KINDS.map(({ of }) => createPicked(device, rendererStats, of, short));
  const { bindings, build } = bladeShaders(
    device,
    formats,
    rendererStats,
    shadow.people,
    stirs,
    standing.map((kind) => kind.layouts),
  );
  const shader = await build('Arising blades', code);
  const gpu = allocator(device, rendererStats);
  const uniform = (size) =>
    gpu.buffer({ label: 'Arising blades', size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const ringBuffer = uniform(3 * RING_MAX * 16);
  let buffers = null;
  let group = null;
  let instances = null;
  let instanceBytes = 0;
  let listed = { rings: [], groups: [] };
  let terrain = null;
  let terrainCount = 0;
  let picked = ''; // the listing, the ground and the shader what stands was picked for
  let rule = ''; // the values the blades stand by (`drawn_` and `project_`)
  let key = '';
  const stats = {
    /** the ring lines, worked out when read (the benchmark's report) */
    get report() {
      return reportOf(listed);
    },
    blades: 0,
    instances: 0,
    rings: 0,
    vertices: 0,
    drawnInstances: 0,
    drawnVertices: 0,
    drawnRings: 0,
    /** how many stood of each shape at the last pick read back */
    get stood() {
      return Object.fromEntries(KINDS.map(({ of }, i) => [of.label, standing[i].stood()]));
    },
  };

  /** The terrain's packed grid (radial.js packGrid): the listing reads the ground's heights from it. */
  function setTerrain(packed) {
    terrain = { heights: packed.subarray(0, columns * (ringCount + 1)), eye: packed[eyeAt] };
    terrainCount++;
    key = '';
  }

  function set(values, lengths) {
    if (lengths.length !== 8) throw new Error(`Blades: expected 8 value blocks, got ${lengths.length}.`);
    buffers ??= [...lengths].map((n) => uniform(n * 4));
    let at = 0;
    // what stands changes with the season (season.rs), as with the two kernel functions below
    rule = values.subarray(28, 40).join();
    lengths.forEach((n, i) => {
      device.queue.writeBuffer(buffers[i], 0, values, at, n);
      if (i === 2 || i === 3) rule += `/${values.subarray(at, at + n).join()}`;
      at += n;
    });
    const view = values.subarray(0, lengths[0]);
    stats.listMs = 0;
    stats.writeMs = 0;
    const next = `${Array.from(view.subarray(0, 16)).join()}/${view[18]}/${view[19]}/${tallestSown()}`;
    if (next === key) return;
    key = next;
    const listStart = performance.now();
    listed = listCells(view, [view[18], view[19]], terrain);
    const listEnd = performance.now();
    stats.listMs = listEnd - listStart;
    // (there may be none where one looks first, and a buffer is needed all the same)
    if (!instances || listed.cells.byteLength > instanceBytes) {
      if (instances) gpu.free(instances);
      instanceBytes = Math.max(listed.cells.byteLength, 1024) * 2;
      instances = gpu.buffer({
        label: 'Arising blade cells',
        size: instanceBytes,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      });
    }
    device.queue.writeBuffer(instances, 0, listed.cells);
    device.queue.writeBuffer(ringBuffer, 0, listed.table);
    stats.writeMs = performance.now() - listEnd;
    stats.instances = listed.cells.length / 4;
    stats.rings = listed.rings.length;
    stats.blades = listed.groups.reduce((n, r) => n + r.count * r.slots, 0);
    stats.vertices = listed.groups.reduce((n, r) => n + r.count * r.slots * (2 * r.segs - 1) * 3, 0);
  }

  /** What both passes read. */
  function shared() {
    // the view, then the kernel functions' values in the order Mountains.bladeValues gives them
    group ??= device.createBindGroup({
      label: 'Arising blades',
      layout: bindings,
      entries: [
        ...[0, 2, 3, 4, 11, 12, 13, 14].map((binding, i) => ({ binding, resource: { buffer: buffers[i] } })),
        { binding: 1, resource: { buffer: grid } },
        { binding: 5, resource: { buffer: ringBuffer } },
        { binding: 7, resource: shadow.view },
        { binding: 8, resource: shadow.filter },
        { binding: 9, resource: cover.map },
        { binding: 10, resource: cover.table },
        ...shadow.people.entries,
        ...stirs.entries,
      ],
    });
    return group;
  }

  /** Find what stands, when the listing, the ground or the shader has changed since last time. */
  function pick(encoder, hits) {
    if (!buffers || !instances) throw new Error('Blades: set the picture before drawing it.');
    const now = `${key}/${rule}/${terrainCount}/${cover.version}`;
    if (now === picked) return;
    picked = now;
    const { picks } = shader.values().next().value;
    const shown = listed.rings.length;
    const groups = listed.groups.filter((g) => g.ring < shown && g.count && g.slots);
    KINDS.forEach(({ jobOf }, i) => {
      const work = groups.map((g) => jobOf(g, listed)).filter((job) => job !== null);
      standing[i].pick(encoder, picks[i], shared(), instances, work, hits);
    });
    // of the listing: how many of these stand is known only on the GPU
    stats.drawnRings = Math.min(shown, listed.rings.length);
    stats.drawnInstances = groups.reduce((n, g) => n + g.count, 0);
    stats.drawnVertices = groups.reduce((n, g) => n + g.count * g.slots * (2 * g.segs - 1) * 3, 0);
  }

  /** @param {number} [kind] one kind alone, and of it one shape: a picture in pieces takes them one by one */
  function encode(pass, format, kind, shape) {
    const pipeline = shader.get(format);
    pass.setBindGroup(0, shared());
    pipeline.draws.forEach((draw, i) => {
      if (kind === undefined || kind === i) standing[i].draw(pass, draw, shape);
    });
  }

  function destroy() {
    for (const b of buffers ?? []) gpu.free(b);
    if (instances) gpu.free(instances);
    for (const kind of standing) kind.destroy();
    gpu.free(ringBuffer);
  }
  return { set, setTerrain, pick, encode, kinds: KINDS.map(({ of }) => of), destroy, stats };
}
