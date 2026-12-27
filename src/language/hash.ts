// The one integer hash, its named streams, one value noise built on them, and the one resolved() curve.
//
// A random value is hash(the thing's number, a stream, an integer cell): the thing is a world or a meadow (a number
// the scene holds), the stream is one part of it (a name in STREAM, one
// phenomenon each, never shared), the cell is an integer place (a lattice corner, a blade's cell and index, a frame
// count). Two phenomena of one thing draw from different streams, so
// they never correlate; the same stream of two things differs by their numbers. No sin, no large float product: the
// CPU (Math.imul) and the GPU (uint) agree bit for bit.
// The field's noise (field.ts) is the same scheme: each noise node's salt is its own stream (a salt per node), and
// its hash3 is this one.

/** The 32-bit finaliser. */
export function mix32(x: number): number {
  let h = x >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
/** The one hash of three integers. */
export function hash3(a: number, b: number, c: number): number {
  return mix32((Math.imul(a, 0x27d4eb2f) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x9e3779b1)) >>> 0);
}
/** What a thing's number and a stream make: the salt a draw hashes its cell with. */
export const streamSalt = (number: number, stream: number): number => hash3(number, stream, 0x68e31da4);

/** The streams, one a part (a phenomenon that reads several parts takes a stream for each). Ids are never reused. */
export const STREAM = {
  BLADE_ROOT: 1, // a blade's jitter, cover and rank, and its place in its tuft
  BLADE_TRAIT: 2, // a blade's facing, height, lean and width
  TUFT: 3, // where a tuft stands in its cell
  TILE_TUFT: 4, // the same in the blade tile
  TILE_BLADE_ROOT: 5,
  TILE_BLADE_TRAIT: 6,
  TILE_WOBBLE_X: 7, // the wobble of a tile cell's border
  TILE_WOBBLE_Y: 8,
  MEADOW_PATCH: 11, // the meadow's patches
  MEADOW_JITTER: 12, // the volume's start jitter
  MEADOW_HEIGHT_A: 13, // the canopy's height, two octaves
  MEADOW_HEIGHT_B: 14,
  MEADOW_DENSITY_A: 15, // its clump density, two octaves
  MEADOW_DENSITY_B: 16,
  MEADOW_MOTTLE_A: 17, // its mottling at the pixel's size, two octaves
  MEADOW_MOTTLE_B: 18,
  ROCK_SHAPE: 19,
  ROCK_SPECK: 20, // a rock's speckle
  WIND_VEER: 21,
  WIND_GUST_A: 22, // the gust octaves, large to small
  WIND_GUST_B: 23,
  WIND_GUST_C: 24,
  WAVE_MODULATION: 25, // the swell's slow change of height (a wave's own through the cell's z)
  RIPPLE_AGE: 26, // the ripples' offset of their ages
  RIPPLE_LAYER: 27, // a ripple layer's new number at each birth
  RIPPLE_SLOPE: 28, // the ripples' slope noise
  FOAM_A: 29,
  FOAM_B: 30,
  TUFT_PLACE: 33, // which quarter of its subcell, then which sixteenth, each tuft in turn stands in
  STRIP: 34, // a strip of the undergrowth's pictures: its place round its ring, its picture and offset
  GROUND_CELL: 35, // a cell of the ground layer's pictures: its offset in the picture
  GROUND_WOBBLE_X: 36, // the wobble of that cell's border
  GROUND_WOBBLE_Y: 37,
  CAUSTIC_A: 38, // the light gathered on a bed, two drifting layers
  CAUSTIC_B: 39,
  BED_A: 40, // the stones of a bed, two sizes
  BED_B: 41,
  POPULATION: 42, // which one of a population stands in each cell, and where
  TREE_SHAPE: 43, // a tree's wood and shoots, a sub-stream a part
  TREE_BARK: 44,
  TREE_SHADE: 45, // the gaps in a tree's shadow
  SNOW: 46, // where the snow lies, its flutes and its drifts
  FLOWER_DRIFT: 47, // where the wildflowers stand thick
  FLOWER_KIND: 48, // which kind leads at a place
  FLOWER_TRAIT: 49, // a flower's start, kind, height and turn
  AIRBORNE_SEED: 50, // a seed's launch cell and flight
  FIREFLY: 51, // a firefly's path and flashes
  FORM_CHANCE: 52, // where a form is in what it may be: in a range of colours, first of all
  TILE_CELL: 32, // a tile cell's turn and offset (9 and 10 were these, apart)
} as const;

/** The form's own chance, 0 to 1, by its number alone: `spot.formChance`, the same on every kind of form. */
export const formChance = (number: number): number => (hash3(number | 0, STREAM.FORM_CHANCE, 0) >>> 8) / 16777216;

/** The hash as GLSL, and one value noise built on it. Idempotent: any chunk may include it. */
export const HASH = /* glsl */ `
#ifndef FR_HASH
#define FR_HASH
${Object.entries(STREAM)
  .map(([n, id]) => `const uint S_${n} = ${id}u;`)
  .join('\n')}
uint mix32(uint h) { h ^= h >> 15; h *= 0x85ebca6bu; h ^= h >> 13; h *= 0xc2b2ae35u; h ^= h >> 16; return h; }
uint hash3(uint a, uint b, uint c) { return mix32((a * 0x27d4eb2fu) ^ (b * 0x165667b1u) ^ (c * 0x9e3779b1u)); }
uint streamSalt(uint number, uint stream) { return hash3(number, stream, 0x68e31da4u); }
uint hashAt(uint salt, ivec3 cell) { return hash3(uint(cell.x), uint(cell.y), salt ^ (uint(cell.z) * 0x85ebca6bu)); }
float unit01(uint h) { return float(h >> 8) * (1.0 / 16777216.0); }
float rand01(uint salt, ivec3 cell) { return unit01(hashAt(salt, cell)); }
vec4 rand4(uint salt, ivec3 cell) {
  uint h = hashAt(salt, cell);
  return vec4(unit01(h), unit01(mix32(h + 0x9e3779b9u)),
              unit01(mix32(h + 0x3c6ef372u)), unit01(mix32(h + 0xdaa66d2bu)));
}
// value noise in [0, 1): the lattice corner's value is rand01(salt, corner), the cell shifted by \`shift\` (a time's
// whole cells, kept apart from its fraction, so a drift stays exact for hours)
float vnoiseS(vec2 p, uint salt, ivec2 shift) {
  vec2 fl = floor(p), f = p - fl; f = f * f * (3.0 - 2.0 * f);
  ivec2 i = ivec2(fl) + shift;
  return mix(mix(rand01(salt, ivec3(i, 0)), rand01(salt, ivec3(i + ivec2(1, 0), 0)), f.x),
             mix(rand01(salt, ivec3(i + ivec2(0, 1), 0)), rand01(salt, ivec3(i + ivec2(1, 1), 0)), f.x), f.y);
}
float vnoise(vec2 p, uint salt) { return vnoiseS(p, salt, ivec2(0)); }
vec2 vnoiseGrad(vec2 p, uint salt) {
  vec2 fl = floor(p), f = p - fl, u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  ivec2 i = ivec2(fl);
  float a = rand01(salt, ivec3(i, 0)), b = rand01(salt, ivec3(i + ivec2(1, 0), 0));
  float c = rand01(salt, ivec3(i + ivec2(0, 1), 0)), d = rand01(salt, ivec3(i + ivec2(1, 1), 0));
  return du * vec2(mix(b - a, d - c, u.y), mix(c - a, d - b, u.x));
}
float vnoise3(vec3 p, uint salt) {
  vec3 fl = floor(p), f = p - fl; f = f * f * (3.0 - 2.0 * f);
  ivec3 i = ivec3(fl);
  float a = mix(mix(rand01(salt, i), rand01(salt, i + ivec3(1, 0, 0)), f.x),
                mix(rand01(salt, i + ivec3(0, 1, 0)), rand01(salt, i + ivec3(1, 1, 0)), f.x), f.y);
  float b = mix(mix(rand01(salt, i + ivec3(0, 0, 1)), rand01(salt, i + ivec3(1, 0, 1)), f.x),
                mix(rand01(salt, i + ivec3(0, 1, 1)), rand01(salt, i + ivec3(1, 1, 1)), f.x), f.y);
  return mix(a, b, f.z);
}
// the same noise (w) and its slope (xyz)
vec4 vnoise3Grad(vec3 p, uint salt) {
  vec3 fl = floor(p), f = p - fl, u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  ivec3 i = ivec3(fl);
  vec4 a, b;   // the cell's corners, near and far in z
  for (int k = 0; k < 4; k++) {
    ivec3 c = i + ivec3(k & 1, k >> 1, 0);
    a[k] = rand01(salt, c); b[k] = rand01(salt, c + ivec3(0, 0, 1));
  }
  vec4 m = mix(a, b, u.z), d = b - a;
  return vec4(du.x * mix(m.y - m.x, m.w - m.z, u.y), du.y * mix(m.z - m.x, m.w - m.y, u.x),
    du.z * mix(mix(d.x, d.y, u.x), mix(d.z, d.w, u.x), u.y), mix(mix(m.x, m.y, u.x), mix(m.z, m.w, u.x), u.y));
}
#endif
`;

/** A smooth, uneven number, 0 to 1, at a place in steps of its size: value noise. The graphics chip has the same
 * (spotNoise, src/arising/painted.ts). `seed`: which one, told apart to a 65536th. */
export function noiseAt(x: number, y: number, z: number, seed: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [x - i, y - j, z - k].map((f) => f * f * (3 - 2 * f)) as [number, number, number];
  const salt = Math.imul(Math.floor(seed * 65536), 0x85ebca6b);
  let all = 0;
  for (let c = 0; c < 8; c++) {
    const [a, b, d] = [c & 1, (c >> 1) & 1, c >> 2];
    const share = (a ? u : 1 - u) * (b ? v : 1 - v) * (d ? w : 1 - w);
    all += (share * (hash3(i + a, j + b, (k + d) ^ salt) >>> 8)) / 16777216;
  }
  return all;
}
