// The ground of the water study: a winding channel in a meadow, made from one seed.
// 256 x 128 m. The channel is 12 to 30 m wide and 2.5 to 4 m deep, with bays, spurs, a narrows, a deep pool and boulders
// in the bed; the whole ground falls 0.5% downstream. The meadow rises gently away from the banks and has a few hollows.
// The result is the bed on cell corners, as the scheme wants it: per corner (bed height m, Manning n, channel 0..1, rock 0..1).

export const LX = 256;
export const LY = 128;
export const FALL = 0.005;
export const MANNING_CHANNEL = 0.03;

/** a small seeded stream (mulberry32) */
export function stream(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const gauss = (d: number, s: number): number => Math.exp(-(d * d) / (2 * s * s));

/** 1-D value noise from a table of seeded values, smooth between them */
function noise1(rng: () => number, n = 512): (x: number) => number {
  const t = Float64Array.from({ length: n }, () => rng() * 2 - 1);
  return (x) => {
    const i = Math.floor(x);
    const f = x - i;
    const s = f * f * (3 - 2 * f);
    const a = t[((i % n) + n) % n] as number;
    const b = t[(((i + 1) % n) + n) % n] as number;
    return a + (b - a) * s;
  };
}
function noise2(rng: () => number, n = 64): (x: number, y: number) => number {
  const t = Float64Array.from({ length: n * n }, () => rng() * 2 - 1);
  const at = (i: number, j: number) => t[(((j % n) + n) % n) * n + (((i % n) + n) % n)] as number;
  return (x, y) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = x - i;
    const fy = y - j;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * sx;
    const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * sx;
    return a + (b - a) * sy;
  };
}

export interface Ground {
  /** nx+1 by ny+1 corners, 4 floats each: bed height, Manning n, channel 0..1, rock 0..1 */
  corners: Float32Array;
  nx: number;
  ny: number;
  dx: number;
}

export function makeGround(seed: number, nx: number, ny: number): Ground {
  const dx = LX / nx;
  const rng = stream(seed * 7919 + 17);
  const nW = noise1(rng);
  const nL = noise1(rng);
  const nR = noise1(rng);
  const nD = noise1(rng);
  const nB = noise2(rng);
  const nM = noise2(rng);
  const p1 = rng() * 6.28;
  const p2 = rng() * 6.28;
  // the centreline, the width, the bays (positive) and spurs (negative) of each bank
  const centre = (x: number) => 64 + 19 * Math.sin((6.283 * x) / 150 + p1) + 8 * Math.sin((6.283 * x) / 61 + p2);
  const poolX = 85 + rng() * 25;
  const narrowX = 165 + rng() * 25;
  const width = (x: number) =>
    21 + 3 * nW(x / 25) + 6 * gauss(x - poolX, 14) - 9 * gauss(x - narrowX, 9) + 1.5 * nW(x / 7 + 100);
  type Bump = { side: 0 | 1; x: number; a: number; s: number };
  const bumps: Bump[] = [];
  for (let k = 0; k < 9; k++) {
    const spur = rng() < 0.5;
    bumps.push({
      side: rng() < 0.5 ? 0 : 1,
      x: 12 + rng() * 232,
      a: spur ? -(3 + rng() * 4) : 3 + rng() * 5,
      s: spur ? 2.5 + rng() * 2.5 : 5 + rng() * 5,
    });
  }
  const off = (side: 0 | 1, x: number) => {
    let o = 2 * (side ? nR : nL)(x / 9) + 1.2 * (side ? nR : nL)(x / 3.3 + 50);
    for (const b of bumps) if (b.side === side) o += b.a * gauss(x - b.x, b.s);
    return o;
  };
  const edges = (x: number): [number, number] => {
    const c = centre(x);
    let w = width(x);
    let l = c - w / 2 - off(0, x);
    let r = c + w / 2 + off(1, x);
    if (r - l < 9) {
      w = 9;
      l = c - w / 2;
      r = c + w / 2;
    }
    return [l, r];
  };
  // hollows in the meadow, boulders in and beside the bed
  const hollows = Array.from({ length: 6 }, () => ({
    x: 10 + rng() * 236,
    y: rng() < 0.5 ? 6 + rng() * 22 : 100 + rng() * 22,
    d: 0.6 + rng() * 0.7,
    s: 6 + rng() * 5,
  }));
  type Boulder = { x: number; y: number; r: number; h: number };
  const boulders: Boulder[] = [];
  for (let k = 0; k < 55; k++) {
    const x = 6 + rng() * 244;
    const [l, r] = edges(x);
    const u = k < 45 ? 0.1 + rng() * 0.8 : rng() < 0.5 ? 0.02 : 0.98;
    const rad = 0.9 + rng() * 1.5;
    boulders.push({ x, y: l + u * (r - l), r: rad, h: rad * (0.5 + rng() * 0.8) });
  }

  const corners = new Float32Array((nx + 1) * (ny + 1) * 4);
  const hollowsAt = (x: number, y: number) => {
    let d = 0;
    for (const h of hollows) d += h.d * gauss(Math.hypot(x - h.x, y - h.y), h.s);
    return d;
  };
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = i * dx;
      const y = j * dx;
      const [l, r] = edges(x);
      const din = Math.min(y - l, r - y); // metres inside the banks, negative outside
      const inside = smooth(-1, 3.5, din);
      const u = Math.min(1, Math.max(0, (y - l) / (r - l)));
      const meadow =
        4 -
        FALL * x +
        0.2 * Math.min(40, Math.max(0, -din)) +
        0.22 * nM(x / 17, y / 17) +
        0.45 * gauss(Math.min(din, 0) + 2.5, 3.5) * (din < 0 ? 1 : 0) - // a low natural levee along the banks
        hollowsAt(x, y) * smooth(9, 20, -din);
      const depth = 3.1 + 0.35 * nD(x / 20) + 1.5 * gauss(x - poolX, 15) * (0.4 + 0.6 * Math.sin(Math.PI * u)); // deeper in the pool
      const cross = 0.62 + 0.38 * Math.sin(Math.PI * u);
      let z = meadow - depth * cross * inside + 0.18 * nB(x / 5, y / 4) * inside;
      let rock = 0;
      for (const b of boulders) {
        const d = Math.hypot(x - b.x, y - b.y) / b.r;
        if (d < 1) {
          const bump = b.h * (1 - d * d) ** 0.7;
          z += bump;
          rock = Math.max(rock, Math.min(1, bump * 6));
        }
      }
      const k = (j * (nx + 1) + i) * 4;
      corners[k] = z;
      corners[k + 1] = MANNING_CHANNEL + 0.03 * (1 - inside) + 0.04 * rock;
      corners[k + 2] = inside;
      corners[k + 3] = rock;
    }
  }
  return { corners, nx, ny, dx };
}

/** A start close to the steady flow of q m3/s: in each column the level at which Manning's conveyance carries q. */
export function steadyStart(g: Ground, q: number): Float32Array {
  const { nx, ny, dx, corners } = g;
  const s = new Float32Array(nx * ny * 4);
  const root = Math.sqrt(FALL);
  const cell = (i: number, j: number, c: number) =>
    0.25 *
    ((corners[(j * (nx + 1) + i) * 4 + c] as number) +
      (corners[(j * (nx + 1) + i + 1) * 4 + c] as number) +
      (corners[((j + 1) * (nx + 1) + i) * 4 + c] as number) +
      (corners[((j + 1) * (nx + 1) + i + 1) * 4 + c] as number));
  const qq = Math.max(q, 0.5);
  for (let i = 0; i < nx; i++) {
    const b: number[] = [];
    const n: number[] = [];
    for (let j = 0; j < ny; j++) {
      b.push(cell(i, j, 0));
      n.push(cell(i, j, 1));
    }
    const carry = (level: number) => {
      let sum = 0;
      for (let j = 0; j < ny; j++) {
        const h = level - (b[j] as number);
        if (h > 0) sum += (dx * h ** (5 / 3) * root) / (n[j] as number);
      }
      return sum;
    };
    let lo = Math.min(...b);
    let hi = Math.max(...b) + 20;
    for (let it = 0; it < 50; it++) {
      const mid = 0.5 * (lo + hi);
      if (carry(mid) < qq) lo = mid;
      else hi = mid;
    }
    for (let j = 0; j < ny; j++) {
      // only the channel and what the flood reaches: a level above a hollow far from the channel is a pond already there
      const h = Math.max(0, hi - (b[j] as number));
      const k = (j * nx + i) * 4;
      s[k] = h;
      s[k + 1] = h > 0 ? (h ** (5 / 3) * root) / (n[j] as number) : 0;
    }
  }
  return s;
}
