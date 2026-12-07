// Land: the ground form. A height field over real distance, sampled on a radial grid whose spacing grows with the distance,
// moved point by point through the scene's compression (ink/space.ts) into one mesh, finest at the centre; coloured by real
// distance; with a thin dark band round the rim. One number makes the whole of it.
import { compress, hex, occlusionOf, type Rgb } from '../ink/index.ts';

/** the land's one number: every part draws from a sub-stream of it */
export const LAND = 7;
const FAR = 40000;
const GROWTH = 1.06;
const AROUND = 168;
/** the rim's thickness, in drawn metres */
const RIM = 1.1;

const lattice = (ix: number, iy: number, part: number): number => {
  let h = Math.imul(ix, 0x1b873593) ^ Math.imul(iy, 0x85ebca6b) ^ Math.imul(part * 977 + LAND * 131 + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** value noise 0..1 */
function noise(x: number, y: number, part: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const u = x - ix;
  const v = y - iy;
  const s = u * u * (3 - 2 * u);
  const t = v * v * (3 - 2 * v);
  const a = lattice(ix, iy, part);
  const b = lattice(ix + 1, iy, part);
  const c = lattice(ix, iy + 1, part);
  const d = lattice(ix + 1, iy + 1, part);
  return a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t;
}
function fbm(px: number, py: number, part: number, octaves = 4): number {
  let x = px;
  let y = py;
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(x, y, part + o);
    norm += amp;
    x *= 2.03;
    y *= 2.03;
    amp *= 0.5;
  }
  return sum / norm;
}

/** The land's real height (metres above where the person stands) at real distance R and bearing a: gentle undulation near,
 * rolling hills from about 100 m, mountains about a kilometre high from about 5 to 15 km, a different silhouette each way. */
export function heightAt(R: number, a: number): number {
  const x = R * Math.cos(a);
  const z = R * Math.sin(a);
  const near = (fbm(x / 14, z / 14, 10) - 0.5) * 2.4 + (fbm(x / 60, z / 60, 20) - 0.5) * 5;
  const hills = (fbm(x / 520, z / 520, 30) - 0.35) * 150 * smooth(60, 500, R);
  const way = noise(Math.cos(a) * 2.1 + 9, Math.sin(a) * 2.1 + 9, 40);
  const strength = 0.3 + 0.7 * way ** 1.2;
  const ridge = 1 - Math.abs(2 * fbm(x / 2600, z / 2600, 50, 5) - 1);
  const band = smooth(3500, 6500, R) * (1 - smooth(14000, 19500, R));
  const mountains = 1250 * band * strength * ridge ** 1.6;
  return near * smooth(1, 6, R) + hills + mountains;
}

const STOPS: [number, Rgb][] = [
  [0, hex('#4f6228')],
  [25, hex('#667b3a')],
  [150, hex('#86996a')],
  [800, hex('#a3a864')],
  [3000, hex('#8f9a82')],
  [7000, hex('#7a889f')],
  [16000, hex('#9387b3')],
  [40000, hex('#a79dc4')],
];
/** the colour at real distance R: deep olive near, sage, muted yellow-green, then blue-grey and lavender on the mountains */
export function colourAt(R: number): Rgb {
  const u = Math.log1p(R);
  for (let i = 1; i < STOPS.length; i++) {
    const [r1, c1] = STOPS[i] as [number, Rgb];
    if (R <= r1 || i === STOPS.length - 1) {
      const [r0, c0] = STOPS[i - 1] as [number, Rgb];
      const k = Math.min(1, Math.max(0, (u - Math.log1p(r0)) / (Math.log1p(r1) - Math.log1p(r0))));
      return c0.map((v, j) => Math.round(v + ((c1[j] ?? v) - v) * k)) as unknown as Rgb;
    }
  }
  return STOPS[0]?.[1] as Rgb;
}

/** a surface in world metres (x east, y up, z north), as a Mesh is but in the world's axes, with the real distance of each ring */
export interface Ground {
  pos: Float32Array;
  nrm: Float32Array;
  tri: Uint32Array;
  occlusion: Float32Array;
  /** a band of rings: the first vertex row, the last, and its colour */
  bands: { from: number; to: number; colour: Rgb }[];
  across: number;
  /** the rim's band, drawn dark */
  rim: { pos: Float32Array; nrm: Float32Array; tri: Uint32Array };
}

export function ground(): Ground {
  const radii = [0];
  for (let R = 0.35; R < FAR; R *= GROWTH) radii.push(R);
  radii.push(FAR);
  const rows = radii.length;
  const pos = new Float32Array(rows * AROUND * 3);
  radii.forEach((R, i) => {
    for (let j = 0; j < AROUND; j++) {
      const a = (j / AROUND) * Math.PI * 2;
      const [x, y, z] = compress(R * Math.cos(a), heightAt(R, a), R * Math.sin(a));
      pos.set([x, y, z], (i * AROUND + j) * 3);
    }
  });
  const tri = new Uint32Array((rows - 1) * AROUND * 6);
  let n = 0;
  for (let i = 0; i < rows - 1; i++)
    for (let j = 0; j < AROUND; j++) {
      const j1 = (j + 1) % AROUND;
      const a = i * AROUND + j;
      const b = i * AROUND + j1;
      const c = (i + 1) * AROUND + j;
      const d = (i + 1) * AROUND + j1;
      tri.set([a, c, b, b, c, d], n);
      n += 6;
    }
  const nrm = normals(pos, tri);
  const occlusion = occlusionOf(pos, nrm, tri, { radius: 0.03, depth: 0.2 });
  const bands: Ground['bands'] = [];
  const per = 4;
  for (let i = 0; i < rows - 1; i += per) {
    const to = Math.min(rows - 1, i + per + 1);
    const mid = ((radii[i] ?? 0) + (radii[Math.min(rows - 1, i + per)] ?? 0)) / 2;
    bands.push({ from: i, to, colour: colourAt(mid) });
  }
  // the rim: a thin wall straight down from the last ring
  const wall = new Float32Array(AROUND * 2 * 3);
  const wallN = new Float32Array(AROUND * 2 * 3);
  const last = (rows - 1) * AROUND;
  for (let j = 0; j < AROUND; j++) {
    const x = pos[(last + j) * 3] ?? 0;
    const y = pos[(last + j) * 3 + 1] ?? 0;
    const z = pos[(last + j) * 3 + 2] ?? 0;
    const l = Math.hypot(x, z) || 1;
    wall.set([x, y, z], j * 3);
    wall.set([x, y - RIM, z], (AROUND + j) * 3);
    for (const k of [j, AROUND + j]) wallN.set([x / l, 0, z / l], k * 3);
  }
  const wallTri = new Uint32Array(AROUND * 6);
  for (let j = 0; j < AROUND; j++) {
    const j1 = (j + 1) % AROUND;
    wallTri.set([j, AROUND + j, j1, j1, AROUND + j, AROUND + j1], j * 6);
  }
  return { pos, nrm, tri, occlusion, bands, across: AROUND, rim: { pos: wall, nrm: wallN, tri: wallTri } };
}

/** area-weighted vertex normals of the compressed surface, pointing up */
function normals(pos: Float32Array, tri: Uint32Array): Float32Array {
  const out = new Float32Array(pos.length);
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, c] = [(tri[t] ?? 0) * 3, (tri[t + 1] ?? 0) * 3, (tri[t + 2] ?? 0) * 3];
    const ux = (pos[b] ?? 0) - (pos[a] ?? 0);
    const uy = (pos[b + 1] ?? 0) - (pos[a + 1] ?? 0);
    const uz = (pos[b + 2] ?? 0) - (pos[a + 2] ?? 0);
    const vx = (pos[c] ?? 0) - (pos[a] ?? 0);
    const vy = (pos[c + 1] ?? 0) - (pos[a + 1] ?? 0);
    const vz = (pos[c + 2] ?? 0) - (pos[a + 2] ?? 0);
    // winding (a, c, b) is counter-clockwise seen from above
    const nx = vy * uz - vz * uy;
    const ny = vz * ux - vx * uz;
    const nz = vx * uy - vy * ux;
    for (const k of [a, b, c]) {
      out[k] = (out[k] ?? 0) + nx;
      out[k + 1] = (out[k + 1] ?? 0) + ny;
      out[k + 2] = (out[k + 2] ?? 0) + nz;
    }
  }
  for (let v = 0; v < out.length; v += 3) {
    const l = Math.hypot(out[v] ?? 0, out[v + 1] ?? 0, out[v + 2] ?? 0) || 1;
    const sign = (out[v + 1] ?? 0) < 0 ? -1 : 1;
    out[v] = ((out[v] ?? 0) / l) * sign;
    out[v + 1] = ((out[v + 1] ?? 1) / l) * sign;
    out[v + 2] = ((out[v + 2] ?? 0) / l) * sign;
  }
  return out;
}
