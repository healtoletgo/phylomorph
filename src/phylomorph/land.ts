// Land: the ground form. A height field over real distance, sampled on a radial grid whose spacing grows with the distance,
// moved point by point through the scene's compression (ink/space.ts) into one mesh, finest at the centre; coloured by real
// distance; with a thin dark band round the rim. One number makes the whole of it.
import {
  COMPRESSION_RADIUS,
  COMPRESSION_SCALE,
  compress,
  compressionAt,
  DEFAULT_EYE,
  type Eye,
  HORIZON,
  hex,
  type Rgb,
  radiusAt,
} from '../ink/index.ts';
import { worldNumber } from '../ink/number.ts';
import { buildField, matter, readHeight, slopeDeg } from './field.ts';

export { readHeight };

/** the horizon's real distance: where the drawn distance reaches the scene's radius */
const FAR = HORIZON;
const GROWTH = 1.05;
const AROUND = 400;
/** the rim's thickness, in drawn metres */
const RIM = 0.5;

const lattice = (ix: number, iy: number, part: number): number => {
  let h =
    Math.imul(ix, 0x1b873593) ^ Math.imul(iy, 0x85ebca6b) ^ Math.imul(part * 977 + worldNumber() * 131 + 1, 0xc2b2ae35);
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

/** the slope (dh/dx, dh/dz) of the ground's small relief at real (x, z), seen from real distance R */
function lumpSlope(x: number, z: number, R: number): [number, number] {
  let gx = 0;
  let gz = 0;
  let amp = 0.5;
  for (const [w, part] of [
    [4, 81],
    [1.3, 82],
    [0.42, 83],
  ] as const) {
    const seen = smooth(R / 10, R / 4, w) * (1 - smooth(150, 450, R));
    const e = w / 6;
    const h = (u: number, v: number): number => noise(u / w, v / w, part);
    gx += (amp * seen * (h(x + e, z) - h(x - e, z))) / ((2 * e) / w);
    gz += (amp * seen * (h(x, z + e) - h(x, z - e))) / ((2 * e) / w);
    amp *= 0.8;
  }
  return [gx * 6, gz * 6];
}

const SEA = -14;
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
  const h = readHeight(R, a);
  const beach = smooth(-15.5, -13.5, h) * (1 - smooth(-11, -8, h));
  return { beach, shallow: smooth(-18, -14.5, h) * (1 - smooth(-12, -9, h)), wet: 1 - smooth(-14, -11, h) };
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
const OCHRE = hex('#a3a652');
const MEADOW = hex('#8fa650');
const LUSH = hex('#4f7a2a');
const STRAW = hex('#8fa24e');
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
/** the steepest slope within a ring or two and a column or two: a cliff's foot is the cliff's, so the meadow's green stops at its
 * own vertices and cannot fan up between them */
function steepNear(R: number, a: number): number {
  const da = ((Math.PI * 2) / AROUND) * 2;
  let m = 0;
  for (const fr of [0.93, 0.97, 1, 1.03, 1.07])
    for (const fa of [-1, 0, 1]) m = Math.max(m, slopeDeg(R * fr, a + fa * da));
  return m;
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
  const hill = 1 - smooth(40, 200, readHeight(R, a)); // meadow stays on low ground; a mountain's face is never tinted
  const high = readHeight(R, a);
  const m = matter(R, a);
  // steep ground is the mountain's whatever its height, so a cliff's foot is not meadow-green smeared up between vertices
  const range = Math.max(smooth(150, 600, high), smooth(14, 30, steepNear(R, a)));
  // the mountains' own colour: dark forest on the lower slopes, grey-brown rock above; the air makes them blue with distance
  // snow lies in streaks: ridged noise breaks it, so rock shows between (the gullies), and it thins at the edges
  const ridged = 1 - Math.abs(fbm(x / 700 + 5, z / 700 + 5, 61, 3) - 0.5) * 2;
  const snow = m.snow * smooth(0.45, 0.75, ridged);
  const forest = mix(FOREST, FOREST_FAR, smooth(2500, 12000, R)); // far land takes the near colours; the air does the blueing
  const slope = mix(mix(forest, ROCK, Math.max(m.rock, smooth(900, 1900, high))), SNOW, snow);
  const far = mix(mix(plain, meadow, share * hill), slope, range);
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

const SAND = hex('#d0c6a0');
const TEAL = hex('#2f6f78');
const GREYBLUE = hex('#8fa8c0');
const FOREST = hex('#33432f');
const FOREST_FAR = hex('#58783f');
const ROCK = hex('#6a5f55');
const SNOW = hex('#eef0f4');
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
      data[j * size + i] = readHeight(Math.hypot(x, z), Math.atan2(z, x));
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
    const h = readHeight(Math.hypot(px, pz), Math.atan2(pz, px));
    best = Math.max(best, Math.atan2(h - y - (r * r) / (2 * PLANET), r));
  }
  return best;
}
const horizonAt = (x: number, y: number, z: number): [number, number] => [
  horizonToward(x, y, z, ...RISE),
  horizonToward(x, y, z, ...SET),
];
let worldKept: WorldMesh | undefined;
let worldAt = ''; // the eye's ground position the kept mesh is centred on
/** the world changed: rebuild the field (GPU, read back once) and drop what was made from the old one; returns the milliseconds */
export function rebuildWorld(): number {
  const ms = buildField();
  worldKept = undefined;
  valleyKept = undefined;
  return ms;
}
/** the land's own world mesh: the same at every compression, so made once. The horizon map is worked on a coarse lattice of the
 * mesh's rows and columns and interpolated between. */
function landWorld(radii: number[], tri: Uint32Array, ex: number, ez: number): WorldMesh {
  const key = `${ex},${ez}`;
  if (worldKept && worldAt === key) return worldKept;
  const rows = radii.length;
  const pos = new Float32Array(rows * AROUND * 3);
  radii.forEach((R, i) => {
    for (let j = 0; j < AROUND; j++) {
      const a = (j / AROUND) * Math.PI * 2;
      const x = ex + R * Math.cos(a);
      const z = ez + R * Math.sin(a);
      pos.set([x, readHeight(Math.hypot(x, z), Math.atan2(z, x)), z], (i * AROUND + j) * 3);
    }
  });
  const nrm = normals(pos, tri, AROUND);
  // the ground's own small relief, of real size (lumps of 4 m, 1.3 m and 0.4 m), tilts the normal so a raking sun finds it: each
  // size shows only where it spans a few mesh cells, so the near ground is fine and the far ground broad
  radii.forEach((R, i) => {
    if (R > 460) return;
    for (let j = 0; j < AROUND; j++) {
      const a = (j / AROUND) * Math.PI * 2;
      const x = ex + R * Math.cos(a);
      const z = ez + R * Math.sin(a);
      const k = (i * AROUND + j) * 3;
      const [gx, gz] = lumpSlope(x, z, R);
      const nx = (nrm[k] ?? 0) - gx;
      const ny = nrm[k + 1] ?? 1;
      const nz = (nrm[k + 2] ?? 0) - gz;
      const l = Math.hypot(nx, ny, nz) || 1;
      nrm.set([nx / l, ny / l, nz / l], k);
    }
  });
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
  worldAt = key;
  worldKept = { pos, nrm, horizon };
  return worldKept;
}

/** the real distance at which the map puts a drawn distance r */
const realOf = (r: number): number =>
  r >= COMPRESSION_RADIUS ? FAR : Math.min(FAR, COMPRESSION_SCALE * (Math.exp(r / COMPRESSION_SCALE) - 1));

/** the water: its own, finer grid over the coast's sector (the sea's ripples are small, and the sun's mirror image breaks into glints
 * only where the mesh resolves them), flat at sea level through the same compression as the land. Its normals are up, tilted a
 * little by noise as wide as a cell, so each facet mirrors the sun on its own. */
function waterAt(t: number, eye: Eye): Water {
  const wide = 1600;
  const radii: number[] = [];
  for (let R = 90; R < FAR; R *= 1.02) radii.push(R);
  radii.push(FAR);
  const atPolar = (i: number, j: number): [number, number] => [radii[i] ?? FAR, (j / wide) * Math.PI * 2];
  const at = (i: number, j: number): [number, number] => {
    const [R, a] = atPolar(i, j);
    return [R * Math.cos(a), R * Math.sin(a)];
  };
  const wetAt = (i: number, j: number): boolean => readHeight(...atPolar(i, j % wide)) < SEA;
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
    // a vertex that stands on dry land slides along its row or column to where the land crosses sea level, so the water's edge
    // is the shore's own curve and not the grid's
    let [x, z] = at(i, j);
    if (!wetAt(i, j)) {
      const h0 = readHeight(...atPolar(i, j % wide));
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const ni = i + di;
        const nj = (j + dj + wide) % wide;
        if (ni < 0 || ni >= radii.length || !wetAt(ni, nj)) continue;
        const h1 = readHeight(...atPolar(ni, nj));
        const f = Math.min(1, Math.max(0, (h0 - SEA) / (h0 - h1)));
        const [x1, z1] = at(ni, nj);
        [x, z] = [x + (x1 - x) * f, z + (z1 - z) * f];
        break;
      }
    }
    pos.set(compress(x, SEA, z, COMPRESSION_RADIUS, t, eye), v * 3);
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
    nrm.set([0, 1, 0], v * 3); // level: the ripples are the shader's, a function of the world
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
export function ground(t = 1, eye: Eye = DEFAULT_EYE): Ground {
  // finest at the centre (a few cm there), the spacing growing with the distance
  const radii = [0];
  for (let R = 0.06; R < FAR; R *= GROWTH) radii.push(R);
  radii.push(FAR);
  const [ex, , ez] = eye.at;
  const rows = radii.length;
  const pos = new Float32Array(rows * AROUND * 3);
  const colour = new Float32Array(rows * AROUND * 3);
  radii.forEach((R, i) => {
    for (let j = 0; j < AROUND; j++) {
      const a = (j / AROUND) * Math.PI * 2;
      const wx = ex + R * Math.cos(a); // rings are round the eye, so the finest ground is where it stands
      const wz = ez + R * Math.sin(a);
      const Rw = Math.hypot(wx, wz);
      const aw = Math.atan2(wz, wx);
      const [x, y, z] = compress(wx, readHeight(Rw, aw), wz, COMPRESSION_RADIUS, t, eye);
      pos.set([x, y, z], (i * AROUND + j) * 3);
      const c = colourAt(Rw, aw);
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
  const world = landWorld(radii, tri, ex, ez);
  // shading by the valleys is read once, on the compressed disk (its hollows are the same hollows at every t)
  const home = eye.at.every((v, i) => v === DEFAULT_EYE.at[i]) && eye.up.every((v, i) => v === DEFAULT_EYE.up[i]); // the eye by its value
  if (t === 1 && home) valleyKept = valleys(pos, eye);
  const occlusion = t === 1 && !home ? valleys(pos, eye) : (valleyKept ?? ground(1).occlusion);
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
  const sea = waterAt(t, eye);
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
function valleys(pos: Float32Array, eye: Eye): Float32Array {
  const [ex, , ez] = eye.at;
  const out = new Float32Array(pos.length / 3);
  const reach = 3;
  for (let v = 0; v < out.length; v++) {
    const x = pos[v * 3] ?? 0;
    const y = pos[v * 3 + 1] ?? 0;
    const z = pos[v * 3 + 2] ?? 0;
    let up = 0;
    for (let k = 0; k < 6; k++) {
      const q = (k / 6) * Math.PI * 2;
      const nx = x - ex + reach * Math.cos(q);
      const nz = z - ez + reach * Math.sin(q);
      const R = realOf(Math.hypot(nx, nz)); // real distance from the eye
      const a = Math.atan2(nz, nx);
      const wx = ex + R * Math.cos(a);
      const wz = ez + R * Math.sin(a);
      up += readHeight(Math.hypot(wx, wz), Math.atan2(wz, wx)) * compressionAt(R) - y;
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
