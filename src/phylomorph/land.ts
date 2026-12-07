// Land: the ground form. A height field over real distance, sampled on a radial grid whose spacing grows with the distance,
// moved point by point through the scene's compression (ink/space.ts) into one mesh, finest at the centre; coloured by real
// distance; with a thin dark band round the rim. One number makes the whole of it.
import {
  COMPRESSION_RADIUS,
  COMPRESSION_SCALE,
  compress,
  compressionAt,
  HORIZON,
  hex,
  type Rgb,
  radiusAt,
} from '../ink/index.ts';

/** the land's one number: every part draws from a sub-stream of it */
export const LAND = 7;
/** the horizon's real distance: where the drawn distance reaches the scene's radius */
const FAR = HORIZON;
const GROWTH = 1.05;
const AROUND = 400;
/** the rim's thickness, in drawn metres */
const RIM = 0.5;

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

/** value noise of a base wavelength (metres) in real (x, z), whose octaves each fade out where the person would see their
 * features smaller than a few pixels: an octave of wavelength w shows fully when w > R / 8 and not at all when w < R / 24. */
function seenNoise(x: number, z: number, part: number, wave: number, R: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let w = wave;
  for (let o = 0; o < octaves; o++) {
    const seen = smooth(R / 24, R / 8, w);
    sum += amp * (seen * noise(x / w + o * 7.3, z / w + o * 3.1, part + o) + (1 - seen) * 0.5);
    norm += amp;
    w /= 2.03;
    amp *= 0.5;
  }
  // an octave that has faded leaves its middle value behind, so nothing jumps
  return sum / norm;
}

/** The land's real height (metres above where the person stands) at real position (R, a), made in real metres from the
 * Cartesian point (x east, z north): the sea to the north past a shore a few hundred metres off, with a bay and headlands; a
 * meadow with a few metres of undulation underfoot; rolling hills of 100 to 400 m across, metres to tens of metres high; and
 * to the south one real range of two ridges, 8 to 15 km off, running across the line of sight. Finer octaves vanish with
 * distance: the far land is smooth. Nothing here depends on the compression: it only maps this land. */
export function heightAt(R: number, a: number): number {
  const x = R * Math.cos(a);
  const z = R * Math.sin(a);
  const d = offshore(x, z);
  const inland = smooth(0, 1500, -d);
  const meadow =
    // near the person: swells and hollows of 0.1 to 0.5 m over 2 to 6 m, with an open flat patch about 2 m across underfoot
    (seenNoise(x, z, 12, 5, R, 2) - 0.5) * 0.9 * smooth(1, 2.2, R) +
    (seenNoise(x, z, 10, 40, R, 3) - 0.5) * 4 * smooth(1, 10, R) +
    (seenNoise(x, z, 11, 150, R, 2) - 0.5) * 16 * smooth(15, 100, R);
  // the hills: round swells of about 250 m (tens of metres high) and of about 1.2 km (up to ~100 m, foothills toward the range)
  const rolling = (seenNoise(x, z, 30, 250, R, 3) - 0.4) * 60 * smooth(60, 400, R) * (0.3 + 0.7 * inland);
  const broad = (seenNoise(x, z, 31, 1200, R, 3) - 0.3) * 160 * smooth(800, 3000, R) * inland;
  const land = meadow + rolling + broad + mountains(x, z, R);
  // the land comes down gently to the beach over the last few hundred metres and goes on below the water as a seabed
  const shore = smooth(-260, -8, d);
  const bed = SEA + 0.8 - 60 * (1 - Math.exp(-d / 2000));
  const rocks = smooth(-25, -8, d) * (1 - smooth(8, 30, d)) * smooth(0.68, 0.8, noise(x / 9, z / 9, 90)) * 1.2;
  return land * (1 - shore) + bed * shore + rocks;
}

/** the sea's level, metres below where the person stands, on a low bluff so the sea is a real band below the horizon */
const SEA = -14;
/** the sea lies to the north (-z, which the eye faces at turn 0), the range to the south */
const SEA_AT = -Math.PI / 2;
/** the range's own axes: s is the distance south of the person, t the distance along the range (east positive) */
function rangeAxes(x: number, z: number): { s: number; t: number } {
  return { s: -(x * Math.cos(SEA_AT) + z * Math.sin(SEA_AT)), t: -x * Math.sin(SEA_AT) + z * Math.cos(SEA_AT) };
}
/** one range of two ridges across the line of sight, the near about 9.5 km off and 700 to 1100 m high, the far about 12.5 km and
 * 1300 to 2200 m, each rounded, with saddles along its crest, and ending in foothills at about 14 km either side. The far ridge
 * rises above the near one from the eye, so none is hidden. */
function mountains(x: number, z: number, R: number): number {
  const { s, t } = rangeAxes(x, z);
  // the crest line wanders a little, so it is not a ruler
  const wander = (noise(t / 2500 + 5, 0.5, 55) - 0.5) * 1800;
  const along = 1 - smooth(10000, 15000, Math.abs(t));
  const ridge = (at: number, half: number, low: number, high: number, part: number): number => {
    const across = Math.exp(-(((s - at - wander) / half) ** 2));
    const crest = low + (high - low) * smooth(0.2, 0.8, seenNoise(t, 0, part, 2600, R, 3));
    return across * crest;
  };
  return along * (ridge(9500, 1500, 700, 1100, 53) + ridge(12500, 1900, 1300, 2200, 54)) * smooth(0, 4000, s);
}
/** how far past the waterline the point (x, z) lies, in metres along the way to the sea (negative on land): a shore running
 * across the sea's direction a few hundred metres from the person, with a bay in front of them and headlands either side, its line
 * wandering a little */
function offshore(x: number, z: number): number {
  const u = x * Math.cos(SEA_AT) + z * Math.sin(SEA_AT);
  const v = -x * Math.sin(SEA_AT) + z * Math.cos(SEA_AT);
  const bay = Math.exp(-((v / 700) ** 2));
  const headlands = Math.exp(-(((Math.abs(v) - 1500) / 600) ** 2));
  const coast =
    260 -
    130 * bay +
    380 * headlands +
    (noise(v / 500 + 3, 0.5, 81) - 0.5) * 260 +
    (noise(v / 120 + 9, 2.5, 82) - 0.5) * 40;
  return u - coast;
}
/** the water's surface: the sea's own thing, flat at sea level, through the same compression as the land */
export interface Water {
  pos: Float32Array;
  nrm: Float32Array;
  tri: Uint32Array;
  occlusion: Float32Array;
  colour: Float32Array;
  world: WorldMesh;
}
/** the shore at real (R, a): `beach` how much of the sand band lies here, `shallow` how much of the seabed is near the waterline */
function shoreAt(R: number, a: number): { beach: number; shallow: number; wet: number } {
  const d = offshore(R * Math.cos(a), R * Math.sin(a));
  const beach = smooth(-40, -10, d) * (1 - smooth(10, 40, d));
  return { beach, shallow: smooth(-10, 5, d) * (1 - smooth(60, 260, d)), wet: smooth(-5, 10, d) };
}

const STOPS: [number, Rgb][] = [
  [0, hex('#62742f')],
  [30, hex('#74883f')],
  [160, hex('#8fa068')],
  [900, hex('#9aa45f')],
  [3000, hex('#86a07e')],
  [5500, hex('#8eaaa6')],
  [8000, hex('#a4b2cc')],
  [14000, hex('#b6b8d8')],
  [20400, hex('#c8c0e2')],
];
const OCHRE = hex('#b6a052');
const MEADOW = hex('#98a652');
const LUSH = hex('#4f7a2a');
const STRAW = hex('#a8a054');
const CLOVER = hex('#6f9a3c');
const EARTH = hex('#7b6643');
const mix = (a: Rgb, b: Rgb, k: number): Rgb => a.map((v, i) => v + ((b[i] ?? v) - v) * k) as unknown as Rgb;
/** the colour ramp by real distance: olive near, sage, then blue-green, blue-grey and lavender outward */
function ramp(R: number): Rgb {
  const u = Math.log1p(R);
  let base = STOPS[0]?.[1] as Rgb;
  for (let i = 1; i < STOPS.length; i++) {
    const [r1, c1] = STOPS[i] as [number, Rgb];
    if (R <= r1 || i === STOPS.length - 1) {
      const [r0, c0] = STOPS[i - 1] as [number, Rgb];
      const k = Math.min(1, Math.max(0, (u - Math.log1p(r0)) / (Math.log1p(r1) - Math.log1p(r0))));
      base = mix(c0, c1, k * k * (3 - 2 * k));
      break;
    }
  }
  return base;
}
/** the colour at real distance R and bearing a: deep olive near, sage, then a low-frequency field of muted yellow-green and
 * golden ochre meadows across the middle, then blue-green, blue-grey and lavender on the mountains, less saturated outward */
export function colourAt(R: number, a = 0): Rgb {
  const plain = ramp(Math.min(R, 900)); // plains, meadows and coast keep their own colours to the rim; the blues are the mountains'
  const x = R * Math.cos(a);
  const z = R * Math.sin(a);
  const sea = shoreAt(R, a);
  const f = fbm(x / 130 + 11, z / 130 + 11, 60, 2);
  const meadow = mix(MEADOW, OCHRE, smooth(0.45, 0.66, f));
  const share = smooth(20, 140, R) * (1 - smooth(2500, 7000, R)) * 0.75;
  const high = mountains(x, z, R);
  const range = smooth(150, 600, high);
  // the mountains' own colour: dark forest on the lower slopes, grey-brown rock above; the air makes them blue with distance
  const slope = mix(FOREST, ROCK, smooth(450, 1300, high));
  const far = mix(mix(plain, meadow, share), slope, range);
  // within about 20 m the ground is richer: patches of lush green, dry straw and clover, finer the nearer, and bare earth
  // in the open patch where the person stands
  const near = 1 - smooth(8, 22, R);
  if (near <= 0) return seaColour(far, sea);
  const patch = seenNoise(x + 40, z + 40, 70, 3, R, 3);
  const grain = seenNoise(x, z, 75, 0.7, R, 2);
  let c = mix(LUSH, STRAW, smooth(0.38, 0.62, patch));
  c = mix(c, CLOVER, smooth(0.62, 0.8, grain) * 0.6);
  c = mix(c, mix(c, [0, 0, 0] as unknown as Rgb, 0.22), smooth(0.55, 0.3, grain) * 0.5);
  c = mix(c, EARTH, 1 - smooth(0.7, 1.5, R + (grain - 0.5) * 0.8));
  return seaColour(mix(far, c, near), sea);
}

const SAND = hex('#d6c79a');
const TEAL = hex('#2f6f78');
const GREYBLUE = hex('#8fa8c0');
const FOREST = hex('#33432f');
const ROCK = hex('#6a5f55');
const BEDDARK = hex('#3f6a66');
/** sand on the beach band, then a seabed of sand going dark with depth; the water is its own surface over it */
function seaColour(c: Rgb, shore: { beach: number; shallow: number; wet: number }): Rgb {
  return mix(mix(c, BEDDARK, shore.wet), SAND, Math.max(shore.beach * 0.9, shore.shallow * 0.8));
}
const waterColour = (R: number): Rgb => mix(TEAL, GREYBLUE, smooth(300, 14000, R));

/** a surface in world metres (x east, y up, z north), as a Mesh is but in the world's axes: one continuous ground */
/** a mesh's place in the world, in real metres (x, y up, z): the position and normal of each vertex, and the elevation angle of the
 * land's horizon (planet's curve included) toward the two azimuths the sun and moon ever take, sunrise's then sunset's */
export interface WorldMesh {
  pos: Float32Array;
  nrm: Float32Array;
  horizon: Float32Array;
}
export interface Ground {
  world: WorldMesh;
  pos: Float32Array;
  nrm: Float32Array;
  tri: Uint32Array;
  occlusion: Float32Array;
  /** per vertex colour, channels 0..1, by the vertex's real distance and bearing */
  colour: Float32Array;
  across: number;
  /** the rim's band, drawn dark */
  rim: { pos: Float32Array; nrm: Float32Array; tri: Uint32Array };
  /** the sea's surface over the seabed */
  sea: Water;
}

/** the real land's heights on a square grid over ±extent metres (x east, z north), for the ridges' shadow in the air */
export function landHeights(size = 160, extent = FAR): { size: number; extent: number; data: Float32Array } {
  const data = new Float32Array(size * size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = ((i + 0.5) / size) * 2 * extent - extent;
      const z = ((j + 0.5) / size) * 2 * extent - extent;
      data[j * size + i] = heightAt(Math.hypot(x, z), Math.atan2(z, x));
    }
  return { size, extent, data };
}

const PLANET = 6371000;
/** the horizontal bearings the sun and moon ever take (see sunWay in home-kit.ts): sunrise's, then sunset's (its opposite) */
const RISE: [number, number] = [0.6, 0.8];
const SET: [number, number] = [-0.6, -0.8];
/** the elevation angle (radians) of the land's horizon from a real point toward a bearing: the highest of the land along it, each
 * point dropped by the planet's curve (d^2 / 2R), and no lower than the planet's own horizon at the point's height */
function horizonToward(x: number, y: number, z: number, dx: number, dz: number): number {
  let best = -Math.sqrt((2 * Math.max(y, 0)) / PLANET);
  for (let r = 4; r < FAR; r *= 1.08) {
    const px = x + dx * r;
    const pz = z + dz * r;
    const h = heightAt(Math.hypot(px, pz), Math.atan2(pz, px));
    best = Math.max(best, Math.atan2(h - y - (r * r) / (2 * PLANET), r));
  }
  return best;
}
const horizonAt = (x: number, y: number, z: number): [number, number] => [
  horizonToward(x, y, z, ...RISE),
  horizonToward(x, y, z, ...SET),
];
let worldKept: WorldMesh | undefined;
/** the land's own world mesh: the same at every compression, so made once. The horizon map is worked on a coarse lattice of the
 * mesh's rows and columns and interpolated between. */
function landWorld(radii: number[], tri: Uint32Array): WorldMesh {
  if (worldKept) return worldKept;
  const rows = radii.length;
  const pos = new Float32Array(rows * AROUND * 3);
  radii.forEach((R, i) => {
    for (let j = 0; j < AROUND; j++) {
      const a = (j / AROUND) * Math.PI * 2;
      pos.set([R * Math.cos(a), heightAt(R, a), R * Math.sin(a)], (i * AROUND + j) * 3);
    }
  });
  const nrm = normals(pos, tri, AROUND);
  const RS = 3;
  const CS = 5;
  const ri = [...new Set([...Array.from({ length: Math.ceil(rows / RS) }, (_, k) => k * RS), rows - 1])];
  const cn = AROUND / CS;
  const coarse = new Float32Array(ri.length * cn * 2);
  ri.forEach((i, ci) => {
    for (let cj = 0; cj < cn; cj++) {
      const k = (i * AROUND + cj * CS) * 3;
      coarse.set(horizonAt(pos[k] ?? 0, pos[k + 1] ?? 0, pos[k + 2] ?? 0), (ci * cn + cj) * 2);
    }
  });
  const horizon = new Float32Array(rows * AROUND * 2);
  let c0 = 0;
  for (let i = 0; i < rows; i++) {
    while (c0 < ri.length - 2 && (ri[c0 + 1] ?? 0) <= i) c0++;
    const ra = ri[c0] ?? 0;
    const rb = ri[c0 + 1] ?? ra;
    const fr = rb === ra ? 0 : Math.min(1, (i - ra) / (rb - ra));
    for (let j = 0; j < AROUND; j++) {
      const u = j / CS;
      const j0 = Math.floor(u) % cn;
      const j1 = (j0 + 1) % cn;
      const fj = u - Math.floor(u);
      for (let k = 0; k < 2; k++) {
        const at = (c: number, jj: number) => coarse[(c * cn + jj) * 2 + k] ?? 0;
        const lo = at(c0, j0) * (1 - fj) + at(c0, j1) * fj;
        const hi = at(c0 + 1, j0) * (1 - fj) + at(c0 + 1, j1) * fj;
        horizon[(i * AROUND + j) * 2 + k] = lo * (1 - fr) + hi * fr;
      }
    }
  }
  worldKept = { pos, nrm, horizon };
  return worldKept;
}

/** the real distance at which the map puts a drawn distance r */
const realOf = (r: number): number =>
  r >= COMPRESSION_RADIUS ? FAR : Math.min(FAR, COMPRESSION_SCALE * (Math.exp(r / COMPRESSION_SCALE) - 1));

/** the water: its own, finer grid over the coast's sector (the sea's ripples are small, and the sun's mirror image breaks into glints
 * only where the mesh resolves them), flat at sea level through the same compression as the land. Its normals are up, tilted a
 * little by noise as wide as a cell, so each facet mirrors the sun on its own. */
function waterAt(t: number): Water {
  const wide = 1600;
  const radii: number[] = [];
  for (let R = 90; R < FAR; R *= 1.02) radii.push(R);
  radii.push(FAR);
  const at = (i: number, j: number): [number, number] => {
    const R = radii[i] ?? FAR;
    const a = (j / wide) * Math.PI * 2;
    return [R * Math.cos(a), R * Math.sin(a)];
  };
  const wetAt = (i: number, j: number): boolean => offshore(...at(i, j % wide)) > -12;
  const index = new Map<number, number>();
  const pts: number[] = [];
  const take = (i: number, j: number): number => {
    const key = i * wide + (j % wide);
    let v = index.get(key);
    if (v === undefined) {
      v = pts.length / 3;
      index.set(key, v);
      pts.push(i, j % wide, 0);
    }
    return v;
  };
  const tri: number[] = [];
  for (let i = 0; i < radii.length - 1; i++)
    for (let j = 0; j < wide; j++)
      if (wetAt(i, j) || wetAt(i, j + 1) || wetAt(i + 1, j) || wetAt(i + 1, j + 1)) {
        const a = take(i, j);
        const b = take(i, j + 1);
        const c = take(i + 1, j);
        const d = take(i + 1, j + 1);
        tri.push(a, c, b, b, c, d);
      }
  const n = pts.length / 3;
  const pos = new Float32Array(n * 3);
  const nrm = new Float32Array(n * 3);
  const colour = new Float32Array(n * 3);
  const wpos = new Float32Array(n * 3);
  const hz = new Float32Array(n * 2);
  const seen = new Map<number, [number, number]>();
  for (let v = 0; v < n; v++) {
    const i = pts[v * 3] ?? 0;
    const j = pts[v * 3 + 1] ?? 0;
    const R = radii[i] ?? FAR;
    const [x, z] = at(i, j);
    pos.set(compress(x, SEA, z, COMPRESSION_RADIUS, t), v * 3);
    wpos.set([x, SEA, z], v * 3);
    // the horizon changes slowly over the water: worked at every third ring and 16th column, the nearest taken
    const ci = Math.round(i / 3);
    const cj = Math.round((pts[v * 3 + 1] ?? 0) / 16);
    const key = ci * 1000 + cj;
    let h = seen.get(key);
    if (!h) {
      const [cx, cz] = at(Math.min(ci * 3, radii.length - 1), (cj * 16) % wide);
      h = horizonAt(cx, SEA, cz);
      seen.set(key, h);
    }
    hz.set(h, v * 2);
    const wc = waterColour(R);
    colour.set([wc[0] / 255, wc[1] / 255, wc[2] / 255], v * 3);
    // the ripples are noise over the mesh's own rows and columns, a cell a few vertices each way: sampled in real metres, the
    // rings (2% of R apart) were far coarser than the columns (0.4%), and the noise changed fast outward and slowly around: spokes
    const u = i / 1.5;
    const w = j / 6;
    const tx = 0.3 * (noise(u + 40, w, 95) - 0.5);
    const tz = 0.3 * (noise(u, w + 40, 96) - 0.5);
    const l = Math.hypot(tx, 1, tz);
    nrm.set([tx / l, 1 / l, tz / l], v * 3);
  }
  return {
    pos,
    nrm,
    tri: Uint32Array.from(tri),
    occlusion: new Float32Array(n),
    colour,
    world: { pos: wpos, nrm, horizon: hz },
  };
}

let valleyKept: Float32Array | undefined;
/** the land with the fraction t of the compression applied (1 is the scene's disk, 0 the real land); the same mesh, re-mapped */
export function ground(t = 1): Ground {
  // finest at the centre (a few cm there), the spacing growing with the distance
  const radii = [0];
  for (let R = 0.06; R < FAR; R *= GROWTH) radii.push(R);
  radii.push(FAR);
  const rows = radii.length;
  const pos = new Float32Array(rows * AROUND * 3);
  const colour = new Float32Array(rows * AROUND * 3);
  radii.forEach((R, i) => {
    for (let j = 0; j < AROUND; j++) {
      const a = (j / AROUND) * Math.PI * 2;
      const [x, y, z] = compress(R * Math.cos(a), heightAt(R, a), R * Math.sin(a), COMPRESSION_RADIUS, t);
      pos.set([x, y, z], (i * AROUND + j) * 3);
      const c = colourAt(R, a);
      colour.set([c[0] / 255, c[1] / 255, c[2] / 255], (i * AROUND + j) * 3);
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
  const nrm = normals(pos, tri, AROUND);
  const world = landWorld(radii, tri);
  // shading by the valleys is read once, on the compressed disk (its hollows are the same hollows at every t)
  if (t === 1) valleyKept = valleys(pos);
  const occlusion = valleyKept ?? ground(1).occlusion;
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
    wall.set([x, y - RIM * (radiusAt(t) / COMPRESSION_RADIUS), z], (AROUND + j) * 3);
    for (const k of [j, AROUND + j]) wallN.set([x / l, 0, z / l], k * 3);
  }
  const wallTri = new Uint32Array(AROUND * 6);
  for (let j = 0; j < AROUND; j++) {
    const j1 = (j + 1) % AROUND;
    wallTri.set([j, AROUND + j, j1, j1, AROUND + j, AROUND + j1], j * 6);
  }
  const sea = waterAt(t);
  return { world, pos, nrm, tri, occlusion, colour, across: AROUND, sea, rim: { pos: wall, nrm: wallN, tri: wallTri } };
}

/** area-weighted vertex normals of the compressed surface, pointing up */
function normals(pos: Float32Array, tri: Uint32Array, across: number): Float32Array {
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
  // the first ring is one point: its vertices share one normal
  for (let k = 0; k < 3; k++) {
    let sum = 0;
    for (let j = 0; j < across; j++) sum += out[j * 3 + k] ?? 0;
    for (let j = 0; j < across; j++) out[j * 3 + k] = sum;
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

/** how shut in each vertex is (0 open, up to 0.25 in a valley): how far its neighbours, a few drawn metres round it, stand above it */
function valleys(pos: Float32Array): Float32Array {
  const out = new Float32Array(pos.length / 3);
  const reach = 3;
  for (let v = 0; v < out.length; v++) {
    const x = pos[v * 3] ?? 0;
    const y = pos[v * 3 + 1] ?? 0;
    const z = pos[v * 3 + 2] ?? 0;
    let up = 0;
    for (let k = 0; k < 6; k++) {
      const q = (k / 6) * Math.PI * 2;
      const nx = x + reach * Math.cos(q);
      const nz = z + reach * Math.sin(q);
      const r = Math.hypot(nx, nz);
      const R = realOf(r);
      const a = Math.atan2(nz, nx);
      up += heightAt(R, a) * compressionAt(R) - y;
    }
    out[v] = 0.25 * smooth(0, 1.2, up / 6);
  }
  return out;
}

/** the person's mark at the exact centre: an upright capsule, 1.98 m tall (the eye's height above the feet is the scene's own), plain matter */
export function person(height = 1.98, radius = 0.25): { pos: Float32Array; nrm: Float32Array; tri: Uint32Array } {
  const SIDES = 12;
  const ARC = 5;
  const rings: [number, number, number, number][] = []; // y, ring radius, normal's horizontal and vertical parts
  for (let i = 0; i <= ARC; i++) {
    const q = (i / ARC) * (Math.PI / 2);
    rings.push([radius * (1 - Math.cos(q)), radius * Math.sin(q), Math.sin(q), -Math.cos(q)]);
  }
  for (let i = 0; i <= ARC; i++) {
    const q = (i / ARC) * (Math.PI / 2);
    rings.push([height - radius + radius * Math.sin(q), radius * Math.cos(q), Math.cos(q), Math.sin(q)]);
  }
  const pos = new Float32Array(rings.length * SIDES * 3);
  const nrm = new Float32Array(pos.length);
  rings.forEach(([y, r, nh, nv], i) => {
    for (let j = 0; j < SIDES; j++) {
      const t = (j / SIDES) * Math.PI * 2;
      pos.set([r * Math.cos(t), y, r * Math.sin(t)], (i * SIDES + j) * 3);
      nrm.set([nh * Math.cos(t), nv, nh * Math.sin(t)], (i * SIDES + j) * 3);
    }
  });
  const tri = new Uint32Array((rings.length - 1) * SIDES * 6);
  let n = 0;
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < SIDES; j++) {
      const j1 = (j + 1) % SIDES;
      const [a, b, c, d] = [i * SIDES + j, i * SIDES + j1, (i + 1) * SIDES + j, (i + 1) * SIDES + j1];
      tri.set([a, b, c, b, d, c], n);
      n += 6;
    }
  return { pos, nrm, tri };
}
