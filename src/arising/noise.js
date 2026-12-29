// Landfall's one integer hash, its named streams and the value noise built on them (src/landfall/hash.ts), in WGSL for
// the things ported from Landfall. The numbers are Landfall's bit for bit, so a rock, a stone or a flower here is the
// same one as there; tests/noise.test.js holds the streams and constants to hash.ts. A shape is made in Landfall's own
// frame (x east, y up, z south) and turned to the Eye's (z north) last: the noise knows no mirror.

/** The streams the ported things read, by Landfall's name and id. */
export const STREAM = {
  MEADOW_PATCH: 11,
  ROCK_SHAPE: 19,
  ROCK_SPECK: 20,
  RIPPLE_AGE: 26,
  FOAM_A: 29,
  FOAM_B: 30,
  CAUSTIC_A: 38,
  CAUSTIC_B: 39,
  BED_A: 40,
  BED_B: 41,
  TREE_BARK: 44,
  TREE_SHADE: 45,
  SNOW: 46,
  FLOWER_DRIFT: 47,
  FLOWER_KIND: 48,
  FLOWER_TRAIT: 49,
  AIRBORNE_SEED: 50,
  FIREFLY: 51,
};

export const NOISE = /* wgsl */ `
${Object.entries(STREAM)
  .map(([name, id]) => `const S_${name} = ${id}u;`)
  .join('\n')}
fn mix32(x: u32) -> u32 {
  var h = x;
  h ^= h >> 15u; h *= 0x85ebca6bu; h ^= h >> 13u; h *= 0xc2b2ae35u; h ^= h >> 16u;
  return h;
}
fn hash3(a: u32, b: u32, c: u32) -> u32 { return mix32((a * 0x27d4eb2fu) ^ (b * 0x165667b1u) ^ (c * 0x9e3779b1u)); }
fn streamSalt(number: u32, stream: u32) -> u32 { return hash3(number, stream, 0x68e31da4u); }
fn hashAt(salt: u32, cell: vec3i) -> u32 {
  return hash3(bitcast<u32>(cell.x), bitcast<u32>(cell.y), salt ^ (bitcast<u32>(cell.z) * 0x85ebca6bu));
}
fn unit01(h: u32) -> f32 { return f32(h >> 8u) * (1.0 / 16777216.0); }
fn rand01(salt: u32, cell: vec3i) -> f32 { return unit01(hashAt(salt, cell)); }
fn rand4(salt: u32, cell: vec3i) -> vec4f {
  let h = hashAt(salt, cell);
  return vec4f(unit01(h), unit01(mix32(h + 0x9e3779b9u)), unit01(mix32(h + 0x3c6ef372u)), unit01(mix32(h + 0xdaa66d2bu)));
}
// rand01 of a cell and of the next ones east, north, and both: its four corners at once. A chip's compiler writes every call
// out in full, and corner by corner this was most of the longest programs (28 December 2026: the opening on a Galaxy A14)
fn corners01(salt: u32, cell: vec3i) -> vec4f {
  let c = bitcast<vec3u>(cell);
  let x = vec2u(c.x, c.x + 1u) * 0x27d4eb2fu;
  let y = vec2u(c.y, c.y + 1u) * 0x165667b1u;
  var h = x.xyxy ^ y.xxyy ^ vec4u((salt ^ (c.z * 0x85ebca6bu)) * 0x9e3779b1u);
  h ^= h >> vec4u(15u); h *= 0x85ebca6bu; h ^= h >> vec4u(13u); h *= 0xc2b2ae35u; h ^= h >> vec4u(16u);
  return vec4f(h >> vec4u(8u)) * (1.0 / 16777216.0);
}
fn vnoise(p: vec2f, salt: u32) -> f32 {
  let fl = floor(p);
  var f = p - fl;
  f = f * f * (3.0 - 2.0 * f);
  let c = corners01(salt, vec3i(vec2i(fl), 0));
  let m = mix(c.xz, c.yw, f.x);
  return mix(m.x, m.y, f.y);
}
fn vnoise3(p: vec3f, salt: u32) -> f32 {
  let fl = floor(p);
  var f = p - fl;
  f = f * f * (3.0 - 2.0 * f);
  let i = vec3i(fl);
  let a = corners01(salt, i);
  let b = corners01(salt, i + vec3i(0, 0, 1));
  let m = mix(vec4f(a.xz, b.xz), vec4f(a.yw, b.yw), f.x);
  let n = mix(m.xz, m.yw, f.y);
  return mix(n.x, n.y, f.z);
}
// the same noise (w) and its slope (xyz)
fn vnoise3Grad(p: vec3f, salt: u32) -> vec4f {
  let fl = floor(p);
  let f = p - fl;
  let u = f * f * (3.0 - 2.0 * f);
  let du = 6.0 * f * (1.0 - f);
  let i = vec3i(fl);
  let a = corners01(salt, i);   // the cell's corners, near and far in z
  let b = corners01(salt, i + vec3i(0, 0, 1));
  let m = mix(a, b, u.z);
  let d = b - a;
  return vec4f(du.x * mix(m.y - m.x, m.w - m.z, u.y), du.y * mix(m.z - m.x, m.w - m.y, u.x),
    du.z * mix(mix(d.x, d.y, u.x), mix(d.z, d.w, u.x), u.y), mix(mix(m.x, m.y, u.x), mix(m.z, m.w, u.x), u.y));
}
// the share of a feature \`size\` metres wide that a sample \`footprint\` wide shows: whole at two footprints, none at one
fn resolved(size: f32, footprint: f32) -> f32 { return 1.0 - smoothstep(0.5, 1.0, footprint / size); }
`;

const LATTICE = 256;
/** A random byte a point of a square that repeats (Landfall's sky/noise.ts, to the bit). */
export function lattice() {
  const f = Math.fround;
  const part = (x) => f(x - Math.floor(x));
  const data = new Uint8Array(LATTICE * LATTICE);
  for (let y = 0; y < LATTICE; y++)
    for (let x = 0; x < LATTICE; x++) {
      const a = part(f(x * f(0.1031)));
      const b = part(f(y * f(0.1031)));
      const c = f(33.33);
      const d = f(f(f(a * f(b + c)) + f(b * f(a + c))) + f(a * f(a + c)));
      const sum = f(f(a + d) + f(b + d));
      data[y * LATTICE + x] = Math.round(part(f(sum * f(a + d))) * 255);
    }
  return data;
}

/** The lattice as the layers read it (LUMP), one for all of them. */
export function createLattice(gpu, device) {
  const texture = gpu.texture({
    label: 'Arising lattice',
    format: 'r8unorm',
    size: [LATTICE, LATTICE],
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture({ texture }, lattice(), { bytesPerRow: LATTICE }, [LATTICE, LATTICE]);
  const linear = /** @type {const} */ ({ minFilter: 'linear', magFilter: 'linear' });
  const filter = device.createSampler({ ...linear, addressModeU: 'repeat', addressModeV: 'repeat' });
  return { texture, view: texture.createView(), filter };
}

/** Value noise read from the lattice, one look in place of four hashes. It wants `lattice` and `smoothly` bound. */
export const LUMP = /* wgsl */ `
fn lump(p: vec2f) -> f32 {
  let i = floor(p);
  var f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return textureSampleLevel(lattice, smoothly, (i + f + 0.5) / ${LATTICE}.0, 0.0).r;
}`;
