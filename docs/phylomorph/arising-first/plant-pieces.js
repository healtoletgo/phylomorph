// src/landfall/gl.ts
var FRAME_FIELDS = [
  ["mat4", "viewProj"],
  ["vec4", "eye"],
  // xyz camera position
  ["vec4", "origin"],
  // xz: the grid's centre (the eye's place on the ground); y: ground height there; w: time (s)
  ["vec4", "sun"],
  // xyz: direction to the one light (sun and moon summed); w: exposure
  ["vec4", "grid"],
  // r0, du, NU, NT
  ["vec4", "view"],
  // x: radians per pixel, at the density detail is chosen at
  ["vec4", "camF"],
  // the view's forward
  ["vec4", "matter"],
  // x: the index of the ground's matter in the constants texture; y: the river's, or -1
  ["vec4", "sea"],
  // x: the sea's level (eye datum); yzw: the ocean's colour (display-encoded)
  // the sea's roughness and transmission, a river's transmission, the ripples' lives so far (a second each, wrapped)
  ["vec4", "seaFeel"],
  // rgb: the one light's radiance (linear, cloud-dimmed, 0 with no body up); w: the air's extinction a metre
  ["vec4", "light"],
  // the sun and the moon as the sky draws them, for the water's mirror: the way to each (unit), its disc's falloff
  // (exp(-angle^2 w)), and its disc's light (linear, what the clouds let through, none once it has set)
  ["vec4", "river"],
  // a river's water: its colour (display-encoded) and roughness
  // the swell (waters.ts): xy the way it goes, zw its two trains' phases (wrapped)
  ["vec4", "swell"],
  // the opening's fog: x whether there is any, y how much of its texture shows, z its age (s), w how far its clearing
  // has come (s, shaders.ts clearingAt)
  ["vec4", "fog"],
  // the loading screen's colour (sRGB, as the page has it), which the fog's own comes in from; w: 0, there was none
  ["vec4", "fogFrom"],
  ["vec4", "sunAt"],
  ["vec4", "sunSeen"],
  ["vec4", "moonAt"],
  ["vec4", "moonSeen"],
  // x: the cloud cover; y: the eye's height above the sea (haze's uEyeY); z: the wind, 0 to 1; w: the rain
  ["vec4", "weather"],
  // the one wind (wind.ts): x the mean speed (m/s); yz the direction it blows toward; w the gust amount
  ["vec4", "wind"],
  // the whole cells and the fraction the gusts' octaves (x, y, z) and the veer's drift (w) have been carried: exact
  // in double precision on the CPU (wind.ts, gustRows)
  ["vec4", "gustInt"],
  ["vec4", "gustFrac"],
  // x: the world's number: the wind's and the water's noise are streams of it (hash.ts)
  ["vec4", "world"],
  // the rocks in the constants texture: x the index of the first, y how many (twelve constants each); z, w:
  // the meadow's blade height, lowest and highest
  ["vec4", "stand"],
  ["vec4", "whitewater"],
  // x: first stroke constant; y: number of strokes
  // x: the meadow's number; y: 1 when its volume is switched off (the benchmark's stages, Spine.off);
  // z: 1 when its undergrowth is pictures (strips.ts); w: how far it is grown, 0 to 1 (populations.ts meadowGrown)
  ["vec4", "meadow"],
  // the clouds' shadow map: its centre (x, z), how much it counts (0: none), and the mean share of the light these
  // clouds let through
  ["vec4", "clouds"],
  ["vec4", "glow"],
  // rgb: the night's own light from overhead, added to the sky's (linear; 0 by day);
  // w: how far the eye sees by night, 0 to 1
  ["vec4", "flowers"]
  // x: how far the wildflowers are grown, 0 to 1 (populations.ts)
];
var FRAME_GLSL = `layout(std140) uniform Frame {
${FRAME_FIELDS.map(([t, n]) => `  ${t} fr_${n};`).join(
  "\n"
)}
};
`;
var FRAME_OFFSET = (() => {
  let at = 0;
  const m = /* @__PURE__ */ new Map();
  for (const [t, n] of FRAME_FIELDS) {
    m.set(n, at);
    at += t === "mat4" ? 16 : 4;
  }
  return { at, m };
})();

// src/landfall/hash.ts
function mix32(x) {
  let h = x >>> 0;
  h = (h ^ h >>> 15) >>> 0;
  h = Math.imul(h, 2246822507) >>> 0;
  h = (h ^ h >>> 13) >>> 0;
  h = Math.imul(h, 3266489909) >>> 0;
  return (h ^ h >>> 16) >>> 0;
}
function hash3(a, b, c) {
  return mix32((Math.imul(a, 668265263) ^ Math.imul(b, 374761393) ^ Math.imul(c, 2654435761)) >>> 0);
}
var STREAM = {
  BLADE_ROOT: 1,
  // a blade's jitter, cover and rank, and its place in its tuft
  BLADE_TRAIT: 2,
  // a blade's facing, height, lean and width
  TUFT: 3,
  // where a tuft stands in its cell
  TILE_TUFT: 4,
  // the same in the blade tile
  TILE_BLADE_ROOT: 5,
  TILE_BLADE_TRAIT: 6,
  TILE_WOBBLE_X: 7,
  // the wobble of a tile cell's border
  TILE_WOBBLE_Y: 8,
  MEADOW_PATCH: 11,
  // the meadow's patches
  MEADOW_JITTER: 12,
  // the volume's start jitter
  MEADOW_HEIGHT_A: 13,
  // the canopy's height, two octaves
  MEADOW_HEIGHT_B: 14,
  MEADOW_DENSITY_A: 15,
  // its clump density, two octaves
  MEADOW_DENSITY_B: 16,
  MEADOW_MOTTLE_A: 17,
  // its mottling at the pixel's size, two octaves
  MEADOW_MOTTLE_B: 18,
  ROCK_SHAPE: 19,
  ROCK_SPECK: 20,
  // a rock's speckle
  WIND_VEER: 21,
  WIND_GUST_A: 22,
  // the gust octaves, large to small
  WIND_GUST_B: 23,
  WIND_GUST_C: 24,
  WAVE_MODULATION: 25,
  // the swell's slow change of height (a wave's own through the cell's z)
  RIPPLE_AGE: 26,
  // the ripples' offset of their ages
  RIPPLE_LAYER: 27,
  // a ripple layer's new number at each birth
  RIPPLE_SLOPE: 28,
  // the ripples' slope noise
  FOAM_A: 29,
  FOAM_B: 30,
  TUFT_PLACE: 33,
  // which quarter of its subcell, then which sixteenth, each tuft in turn stands in
  STRIP: 34,
  // a strip of the undergrowth's pictures: its place round its ring, its picture and offset
  GROUND_CELL: 35,
  // a cell of the ground layer's pictures: its offset in the picture
  GROUND_WOBBLE_X: 36,
  // the wobble of that cell's border
  GROUND_WOBBLE_Y: 37,
  CAUSTIC_A: 38,
  // the light gathered on a bed, two drifting layers
  CAUSTIC_B: 39,
  BED_A: 40,
  // the stones of a bed, two sizes
  BED_B: 41,
  POPULATION: 42,
  // which one of a population stands in each cell, and where
  TREE_SHAPE: 43,
  // a tree's wood and shoots, a sub-stream a part
  TREE_BARK: 44,
  TREE_SHADE: 45,
  // the gaps in a tree's shadow
  SNOW: 46,
  // where the snow lies, its flutes and its drifts
  FLOWER_DRIFT: 47,
  // where the wildflowers stand thick
  FLOWER_KIND: 48,
  // which kind leads at a place
  FLOWER_TRAIT: 49,
  // a flower's start, kind, height and turn
  AIRBORNE_SEED: 50,
  // a seed's launch cell and flight
  FIREFLY: 51,
  // a firefly's path and flashes
  TILE_CELL: 32
  // a tile cell's turn and offset (9 and 10 were these, apart)
};
var HASH = (
  /* glsl */
  `
#ifndef FR_HASH
#define FR_HASH
${Object.entries(STREAM).map(([n, id]) => `const uint S_${n} = ${id}u;`).join("\n")}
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
`
);
var RESOLVED = (
  /* glsl */
  `
#ifndef FR_RESOLVED
#define FR_RESOLVED
float resolved(float size, float footprint) { return 1.0 - smoothstep(0.5, 1.0, footprint / size); }
void dropped(inout float roughness, float variance, float share) { roughness += variance * (1.0 - share * share); }
#endif
`
);

// src/landfall/field.ts
var FieldError = class extends Error {
};
var unit = (h) => (h >>> 8) / 8388608 - 1;
var quintic = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function band(x, z, salt) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = quintic(x - ix);
  const fz = quintic(z - iz);
  const v = (i, j) => unit(hash3(i | 0, j | 0, salt));
  const a = v(ix, iz) + (v(ix + 1, iz) - v(ix, iz)) * fx;
  const b = v(ix, iz + 1) + (v(ix + 1, iz + 1) - v(ix, iz + 1)) * fx;
  return a + (b - a) * fz;
}
var GAIN = 0.5;
var smooth = (t) => t * t * (3 - 2 * t);
var clamp01 = (t) => Math.min(1, Math.max(0, t));
var TAPS = 24;
var tap = (j, reach) => {
  const r = reach * Math.sqrt((j + 0.5) / TAPS);
  const a = j * 2.399963;
  return [r * Math.cos(a), r * Math.sin(a)];
};
function seaside(p, k, closed) {
  const n = k.length / 2;
  let best = Number.POSITIVE_INFINITY;
  let side = 1;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n;
    const ax = k[2 * i];
    const az = k[2 * i + 1];
    const bx = k[2 * j] - ax;
    const bz = k[2 * j + 1] - az;
    const px = p[0] - ax;
    const pz = p[1] - az;
    const t = clamp01((px * bx + pz * bz) / (bx * bx + bz * bz));
    const d = Math.hypot(px - t * bx, pz - t * bz);
    if (d < best) {
      best = d;
      side = bx * pz - bz * px < 0 ? 1 : -1;
    }
  }
  return side * best;
}
var LIP_SLOPE = Math.tan(60 * Math.PI / 180);
var SHORE_HEAD = 6;
function shore(h, s, k) {
  const [level, bank, beach, lip, depth] = k;
  if (s > 0) return level - (Math.min(lip, s * LIP_SLOPE) + Math.min(depth, s * beach));
  return Math.min(h, level + (h - level) * smooth(clamp01(-s / bank)));
}
var TRENCH_HEAD = 2;
var TRENCH_STRIDE = 6;
function trenchProfile(h, e, hw, dp, valley, lv) {
  if (e < hw) return Math.min(h, lv - dp * (1 - e * e / Math.max(hw * hw, 1e-6)));
  return Math.min(h, lv + (h - lv) * smooth(clamp01((e - hw) / Math.max(valley - hw, 1e-3))));
}
var runLows = /* @__PURE__ */ new WeakMap();
function trenchLevel(k, j, land) {
  if (k[0] === 0) return k[TRENCH_HEAD + TRENCH_STRIDE * j + 5];
  const low = runLows.get(k) ?? [];
  runLows.set(k, low);
  while (low.length <= j) {
    const q = low.length;
    const g = land([k[TRENCH_HEAD + TRENCH_STRIDE * q], k[TRENCH_HEAD + TRENCH_STRIDE * q + 1]]);
    low.push(q === 0 ? g : Math.min(low[q - 1], g));
  }
  return low[j];
}
function nearestSample(p, k) {
  const n = k[1];
  let best = { seg: 0, t: 0, e: Number.POSITIVE_INFINITY };
  for (let i = 0; i + 1 < n; i++) {
    const o = TRENCH_HEAD + TRENCH_STRIDE * i;
    const ax = k[o];
    const az = k[o + 1];
    const dx = k[o + TRENCH_STRIDE] - ax;
    const dz = k[o + TRENCH_STRIDE + 1] - az;
    const t = clamp01(((p[0] - ax) * dx + (p[1] - az) * dz) / Math.max(dx * dx + dz * dz, 1e-6));
    const e = Math.hypot(p[0] - ax - dx * t, p[1] - az - dz * t);
    if (e < best.e) best = { seg: i, t, e };
  }
  return best;
}
function trench(p, k, land) {
  const { seg, t, e } = nearestSample(p, k);
  const o = TRENCH_HEAD + TRENCH_STRIDE * seg;
  const at = (c) => k[o + c] + (k[o + TRENCH_STRIDE + c] - k[o + c]) * t;
  const h = land(p);
  const hw = at(2);
  const valley = at(4);
  if (e >= valley) return h;
  const l0 = trenchLevel(k, seg, land);
  const l1 = trenchLevel(k, seg + 1, land);
  return trenchProfile(h, e, hw, at(3), valley, l0 + (l1 - l0) * t);
}
var polyDistance = (p, k, from) => {
  let best = Number.POSITIVE_INFINITY;
  for (let i = from; i + 3 < k.length; i += 2) {
    const ax = k[i];
    const az = k[i + 1];
    const bx = k[i + 2] - ax;
    const bz = k[i + 3] - az;
    const t = clamp01(((p[0] - ax) * bx + (p[1] - az) * bz) / Math.max(bx * bx + bz * bz, 1e-6));
    best = Math.min(best, Math.hypot(p[0] - ax - t * bx, p[1] - az - t * bz));
  }
  return best;
};
var bearingOf = (x, z) => (Math.atan2(x, -z) * 180 / Math.PI % 360 + 360) % 360;
var sectorFactor = (x, z, k) => {
  const [from, to, near, far, edge] = k;
  const r = Math.hypot(x, z);
  let span = ((to - from) % 360 + 360) % 360;
  if (span === 0) span = 360;
  const da = ((bearingOf(x, z) - from) % 360 + 360) % 360;
  const within = da <= span ? Math.min(da, span - da) : -Math.min(da - span, 360 - da);
  const arc = span >= 360 ? 1e9 : within * Math.PI * r / 180;
  return smooth(clamp01(Math.min(arc, r - near, far - r) / Math.max(edge, 1e-3)));
};
var GU_U0 = 396;
var GU_R0 = 1500;
var GU_TAP = 20;
var BALL_N = 8;
var ghash = (cx, cy, seed, i) => {
  let h = (Math.imul(cx, 374761393) ^ Math.imul(cy, 668265263) ^ Math.imul(seed + 1, 1442695041) ^ Math.imul(i + 1, 2246822519)) >>> 0;
  h = (h ^ h >>> 13) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  h = (h ^ h >>> 16) >>> 0;
  let k = Math.imul(h, 2654435761) >>> 0;
  k = Math.imul((k ^ k >>> 15) >>> 0, 2246822519) >>> 0;
  k = (k ^ k >>> 13) >>> 0;
  return [Math.fround(h) / 4294967296, Math.fround(k) / 4294967296];
};
function gullyAt(pre, x, z, k, s = 0) {
  const [scale, octaves, gain, depth, sharp, br, slopeDeg, seed] = k;
  const e = GU_TAP;
  const gx = (pre(x + e, z) - pre(x - e, z)) / (2 * e) * (GU_R0 / GU_U0);
  const gz = (pre(x, z + e) - pre(x, z - e)) / (2 * e) * (GU_R0 / GU_U0);
  const h = pre(x, z) / GU_U0;
  const angle = slopeDeg * Math.PI / 180;
  const eight = 8 * Math.PI / 180;
  let acc = 0;
  let a = depth / GU_U0;
  let f = 1 / scale;
  let dx = 0;
  let dz = 0;
  let mask = 1;
  let prevF = Math.min(1, Math.max(-1, (h - 0.35) / 0.35));
  const L = 0.7 * Math.max(Math.hypot(gx, gz), 0.5);
  for (let i = 0; i < Math.min(octaves, 8); i++) {
    const w0 = s > 0 ? clamp01(1 / f / s - 1) : 1;
    if (w0 <= 0) break;
    const Gx = gx + dx * (1 + 2 * br);
    const Gz = gz + dz * (1 + 2 * br);
    const gl = Math.hypot(gx + dx, gz + dz);
    const sa = Math.atan(gl * GU_U0 / GU_R0);
    let gate = slopeDeg <= 0 ? 1 : smooth(clamp01((sa - (angle - eight)) / (2 * eight)));
    if (slopeDeg <= 0 && i === 0) gate = smooth(clamp01(gl * GU_U0 / GU_R0 / 0.05));
    mask *= gate;
    const gn = Math.hypot(Gx, Gz);
    const dirx = gn > 1e-6 ? Gx / gn : 1;
    const dirz = gn > 1e-6 ? Gz / gn : 0;
    const px = -dirz;
    const pz = dirx;
    const qx = x * f;
    const qz = z * f;
    const bx = Math.floor(qx);
    const bz = Math.floor(qz);
    let sv = 0;
    let sw = 0;
    let sc = 0;
    let ss = 0;
    for (let j = -1; j <= 2; j++)
      for (let kk = -1; kk <= 2; kk++) {
        const cx = bx + kk;
        const cz = bz + j;
        const [hx, hz] = ghash(cx, cz, seed, i);
        const ddx = qx - (cx + hx);
        const ddz = qz - (cz + hz);
        const w = Math.max(Math.exp(-2.5 * (ddx * ddx + ddz * ddz)) - 0.01, 0);
        const xx = ddx * px + ddz * pz;
        const ph = 6.283185307 * xx;
        const cs = Math.cos(ph);
        const fr = xx + 0.5 - Math.floor(xx + 0.5);
        const tr = 1 - 4 * Math.abs(fr - 0.5);
        sv += w * (cs + (tr - cs) * sharp);
        sw += w;
        sc += w * cs;
        ss += w * Math.sin(ph);
      }
    sw = Math.max(sw, 1e-6);
    const nrm = 1 / (1 + (Math.max(Math.hypot(sc, ss) / sw, 0.3) - 1) * 0.6);
    const wave = sv / sw * nrm;
    const m = 1 + (mask - 1) * sharp;
    const fd = prevF + (wave - prevF) * m;
    prevF = fd;
    acc += a * fd * w0;
    let sdv = 0;
    for (let j = -1; j <= 2; j++)
      for (let kk = -1; kk <= 2; kk++) {
        const cx = bx + kk;
        const cz = bz + j;
        const [hx, hz] = ghash(cx, cz, seed, i);
        const ddx = qx - (cx + hx);
        const ddz = qz - (cz + hz);
        const w = Math.max(Math.exp(-2.5 * (ddx * ddx + ddz * ddz)) - 0.01, 0);
        const xx = ddx * px + ddz * pz;
        const fr = xx + 0.5 - Math.floor(xx + 0.5);
        const dtr = -4 * Math.sign(fr - 0.5);
        const dc = -Math.sin(6.283185307 * xx) * 6.283185307;
        sdv += w * (dc + (dtr - dc) * sharp) * f * GU_R0;
      }
    const slope = sdv / sw * nrm;
    dx += mask * a * slope * px + br * L * Math.sign(slope) * px;
    dz += mask * a * slope * pz + br * L * Math.sign(slope) * pz;
    f *= 2;
    a *= gain;
  }
  return (h + acc) * GU_U0;
}
function ball(p, r, up, at) {
  const st = r / BALL_N;
  let best = up ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
  for (let j = -BALL_N; j <= BALL_N; j++)
    for (let i = -BALL_N; i <= BALL_N; i++) {
      const dx = i * st;
      const dz = j * st;
      const r2 = dx * dx + dz * dz;
      if (r2 > r * r) continue;
      const g = Math.sqrt(r * r - r2) - r;
      const h = at(p[0] + dx, p[1] + dz);
      best = up ? Math.max(best, h + g) : Math.min(best, h - g);
    }
  return best;
}
var arg = (name) => ({ name, type: "Length", role: "uniform" });
var natives = {
  noise: {
    name: "noise",
    // scale: wavelength of octave 0; amp: amplitude of octave 0
    args: [arg("scale"), arg("amp"), arg("octaves"), arg("seed")],
    out: "Length",
    pass: false,
    nonlinear: false,
    bands: true,
    packed: true,
    cpu: ([x, z], k) => {
      let sum = 0;
      for (let t = 0; t < k.length; t += 4) {
        const [scale, amp, octaves, seed] = k.slice(t, t + 4);
        for (let o = 0; o < octaves; o++) {
          const lambda = scale / 2 ** o;
          sum += amp * GAIN ** o * band(x / lambda, z / lambda, seed * 64 + o >>> 0);
        }
      }
      return sum;
    }
  },
  cone: {
    name: "cone",
    args: [arg("x"), arg("z"), arg("height"), arg("radius")],
    out: "Length",
    pass: false,
    nonlinear: false,
    bands: false,
    packed: true,
    cpu: ([x, z], k) => {
      let sum = 0;
      for (let t = 0; t < k.length; t += 4) {
        const [cx, cz, height, radius] = k.slice(t, t + 4);
        sum += height * Math.max(0, 1 - Math.hypot(x - cx, z - cz) / radius);
      }
      return sum;
    }
  },
  flat: {
    name: "flat",
    args: [arg("height")],
    out: "Length",
    pass: false,
    nonlinear: false,
    bands: false,
    packed: true,
    cpu: (_p, k) => k.reduce((a, b) => a + b, 0)
  },
  bump: {
    // a pin's body: `delta` at its place falling smoothly to nothing at `radius`
    name: "bump",
    args: [arg("x"), arg("z"), arg("delta"), arg("radius")],
    out: "Length",
    pass: false,
    nonlinear: false,
    bands: false,
    packed: true,
    // Terrain's pin rule: each pin pulls by the inverse-distance share (1/r - 1/R)^2,
    // so overlapping pins interpolate by nearness, and the pull
    // fades in over the pin's outer half (smoothstep of 1 - r/R from 0 to 0.5)
    cpu: ([x, z], k) => {
      let sw = 0;
      let sd = 0;
      let near = 0;
      for (let t = 0; t < k.length; t += 4) {
        const [cx, cz, delta, radius] = k.slice(t, t + 4);
        const r = Math.hypot(x - cx, z - cz);
        if (r >= radius) continue;
        const w = (1 / Math.max(r, 1e-3) - 1 / radius) ** 2;
        sw += w;
        sd += w * delta;
        near = Math.max(near, 1 - r / radius);
      }
      return sw <= 0 ? 0 : sd / sw * smooth(clamp01(near / 0.5));
    }
  },
  add: {
    name: "add",
    args: [{ name: "terms", type: "Length", role: "varying" }],
    // variadic
    out: "Length",
    pass: false,
    nonlinear: false,
    bands: false,
    packed: false,
    cpu: (p, _k, kid, kids) => {
      let sum = 0;
      for (let i = 0; i < kids; i++) sum += kid(i, p);
      return sum;
    }
  },
  blur: {
    // the mean of the field over a disc of `reach` metres: reads neighbours, so a pass
    name: "blur",
    args: [{ name: "field", type: "Length", role: "varying" }, arg("reach")],
    out: "Length",
    pass: true,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => {
      let sum = 0;
      for (let j = 0; j < TAPS; j++) {
        const [dx, dz] = tap(j, k[0]);
        sum += kid(0, [p[0] + dx, p[1] + dz]);
      }
      return sum / TAPS;
    }
  },
  peak: {
    // masses: the highest of many cones (Terrain's scatter, `how: max`)
    name: "peak",
    args: [arg("x"), arg("z"), arg("height"), arg("radius")],
    out: "Length",
    pass: false,
    nonlinear: false,
    bands: false,
    packed: false,
    cpu: ([x, z], k) => {
      let best = 0;
      for (let t = 0; t < k.length; t += 4) {
        const height = k[t + 2];
        if (height <= best) continue;
        const dx = x - k[t];
        const dz = z - k[t + 1];
        const radius = k[t + 3];
        const d2 = dx * dx + dz * dz;
        if (d2 < radius * radius) best = Math.max(best, height * (1 - Math.sqrt(d2) / radius));
      }
      return best;
    }
  },
  high: {
    // the highest of its fields
    name: "high",
    args: [{ name: "fields", type: "Length", role: "varying" }],
    out: "Length",
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, _k, kid, kids) => {
      let best = Number.NEGATIVE_INFINITY;
      for (let i = 0; i < kids; i++) best = Math.max(best, kid(i, p));
      return best;
    }
  },
  low: {
    // the lowest of its fields
    name: "low",
    args: [{ name: "fields", type: "Length", role: "varying" }],
    out: "Length",
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, _k, kid, kids) => {
      let best = Number.POSITIVE_INFINITY;
      for (let i = 0; i < kids; i++) best = Math.min(best, kid(i, p));
      return best;
    }
  },
  curve: {
    // Terrain's curve: the land raised to a power and its contrast stretched about the middle of `height`
    name: "curve",
    args: [{ name: "field", type: "Length", role: "varying" }, arg("power"), arg("contrast"), arg("height")],
    out: "Length",
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => {
      const [power, contrast, height] = k;
      const t = Math.max(kid(0, p) / height, 0) ** power;
      return (0.5 + (t - 0.5) * contrast) * height;
    }
  },
  sector: {
    // the field times a compass sector's factor (Terrain's `multiply` by a sector)
    name: "sector",
    args: [
      { name: "field", type: "Length", role: "varying" },
      arg("from"),
      arg("to"),
      arg("near"),
      arg("far"),
      arg("edge")
    ],
    out: "Length",
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => {
      const factor = sectorFactor(p[0], p[1], k);
      return factor === 0 ? 0 : kid(0, p) * factor;
    }
  },
  ridge: {
    // `height` along a polyline of places, falling to 0 at `radius` from it,
    // the fall taking `falloff` of the radius (Terrain's path)
    name: "ridge",
    args: [arg("radius"), arg("height"), arg("falloff"), arg("course")],
    out: "Length",
    pass: false,
    nonlinear: false,
    bands: false,
    packed: false,
    cpu: (p, k) => {
      const [radius, height, falloff] = k;
      return (1 - smooth(clamp01((polyDistance(p, k, 3) - radius * (1 - falloff)) / Math.max(radius * falloff, 1e-6)))) * height;
    }
  },
  gullies: {
    // Terrain's gullies (gullies.glsl, land.ts), ported: stripes down the fall line,
    // each finer octave following the slope of the land plus the octaves before it.
    // The slope is read at taps a fixed 20 m apart (the old read them at the level's texel);
    // an octave the store's texel cannot show is weighted out
    name: "gullies",
    args: [
      { name: "field", type: "Length", role: "varying" },
      arg("scale"),
      arg("octaves"),
      arg("gain"),
      arg("depth"),
      arg("sharpness"),
      arg("branching"),
      arg("slope"),
      arg("seed")
    ],
    out: "Length",
    pass: true,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => gullyAt((x, z) => kid(0, [x, z]), p[0], p[1], k)
  },
  erode: {
    // the lowest of the field under a ball of `radius` metres (Terrain's round, first half):
    // a pass reading neighbours on a lattice of metres
    name: "erode",
    args: [{ name: "field", type: "Length", role: "varying" }, arg("radius")],
    out: "Length",
    pass: true,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => ball(p, k[0], false, (x, z) => kid(0, [x, z]))
  },
  dilate: {
    // the highest of the field over a ball of `radius` metres (Terrain's round, second half)
    name: "dilate",
    args: [{ name: "field", type: "Length", role: "varying" }, arg("radius")],
    out: "Length",
    pass: true,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => ball(p, k[0], true, (x, z) => kid(0, [x, z]))
  },
  shore: {
    // the coast of a course (see `shore` above)
    name: "shore",
    args: [
      { name: "field", type: "Length", role: "varying" },
      arg("level"),
      arg("bank"),
      arg("beach"),
      arg("lip"),
      arg("depth"),
      arg("closed"),
      arg("course")
    ],
    out: "Length",
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => shore(kid(0, p), seaside(p, k.slice(SHORE_HEAD), k[5] === 1), k)
  },
  inland: {
    // how far inland of a course's coast a place stands, less `margin` (negative at sea and within the margin):
    // a meadow's `where` stands where it is positive
    name: "inland",
    args: [arg("margin"), arg("closed"), arg("course")],
    out: "Length",
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k) => -seaside(p, k.slice(INLAND_HEAD), k[1] === 1) - k[0]
  },
  within: {
    // `reach` less the distance from a place, or from the nearer edge of a course (either side of it): positive within
    name: "within",
    args: [arg("reach"), arg("places")],
    out: "Length",
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: ([x, z], k) => {
      const at = (j, c) => k[WITHIN_HEAD + WITHIN_STRIDE * j + c];
      const n = (k.length - WITHIN_HEAD) / WITHIN_STRIDE;
      let [best, half] = [Math.hypot(x - at(0, 0), z - at(0, 1)), at(0, 2)];
      for (let j = 0; j + 1 < n; j++) {
        const [ax, az, bx, bz] = [at(j, 0), at(j, 1), at(j + 1, 0), at(j + 1, 1)];
        const [dx, dz] = [bx - ax, bz - az];
        const f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / Math.max(dx * dx + dz * dz, 1e-9)));
        const d = Math.hypot(x - ax - f * dx, z - az - f * dz);
        if (d < best) [best, half] = [d, at(j, 2) + (at(j + 1, 2) - at(j, 2)) * f];
      }
      return k[0] - Math.abs(best - half);
    }
  },
  // The pointwise natives of the shares (a grass stand's `where`, `damping` and `lean`): computed on the CPU and
  // baked beside the land (scripts/bedrock-land.ts); never lowered to GLSL (lower says so). Their dimension, a Length
  // or a Number, is the Form value's (form/eval.ts), not the node's.
  calc: {
    // a + b, a - b or a * b of two fields at each place (k[0]: 0, 1 or 2)
    name: "calc",
    args: [arg("op"), { name: "a", type: "Length", role: "varying" }, { name: "b", type: "Length", role: "varying" }],
    out: "Length",
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => {
      const [a, b] = [kid(0, p), kid(1, p)];
      return k[0] === 0 ? a + b : k[0] === 1 ? a - b : a * b;
    }
  },
  distance: {
    // the distance from a place, in metres
    name: "distance",
    args: [arg("x"), arg("z")],
    out: "Length",
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: ([x, z], k) => Math.hypot(x - k[0], z - k[1])
  },
  smoothstep: {
    // 0 below lo, 1 above hi, smooth between, of a field
    name: "smoothstep",
    args: [arg("lo"), arg("hi"), { name: "field", type: "Length", role: "varying" }],
    out: "Length",
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => smooth(clamp01((kid(0, p) - k[0]) / (k[1] - k[0])))
  },
  disc: {
    // 1 within `radius` of a place, 0 outside
    name: "disc",
    args: [arg("x"), arg("z"), arg("radius")],
    out: "Length",
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: ([x, z], k) => Math.hypot(x - k[0], z - k[1]) <= k[2] ? 1 : 0
  },
  trench: {
    // a course's bed cut into the ground (see `trench` above); with no written levels it reads the ground's running
    // minimum down the course (a pass of its own)
    name: "trench",
    args: [{ name: "field", type: "Length", role: "varying" }, arg("fromGround"), arg("samples")],
    out: "Length",
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    shape: (k) => k[0] === 1 ? "low" : "written",
    cpu: (p, k, kid) => trench(p, k, (q) => kid(0, q))
  }
};
var INLAND_HEAD = 2;
var WITHIN_HEAD = 1;
var WITHIN_STRIDE = 3;
var FIELD_PRELUDE = (
  /* glsl */
  `${HASH}
uniform highp sampler2D uConstants;
float K(int i) { return texelFetch(uConstants, ivec2(i & 255, i >> 8), 0).r; }
float lat(int i, int j, uint salt) { return float(hash3(uint(i), uint(j), salt) >> 8) / 8388608.0 - 1.0; }
float band(vec2 q, uint salt) {
  vec2 c = floor(q); vec2 f = q - c; ivec2 i = ivec2(c);
  vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = mix(lat(i.x, i.y, salt), lat(i.x + 1, i.y, salt), w.x);
  float b = mix(lat(i.x, i.y + 1, salt), lat(i.x + 1, i.y + 1, salt), w.x);
  return mix(a, b, w.y);
}
// band at q, at d to its right and at d below it, d at most 1: the three stand in one cell, or a step into the next, so
// the corners they share are worked out once
vec3 band3(vec2 q, float d, uint salt) {
  vec2 c = floor(q); vec2 f = q - c; ivec2 i = ivec2(c);
  float a = lat(i.x, i.y, salt), b = lat(i.x + 1, i.y, salt);
  float e = lat(i.x, i.y + 1, salt), g = lat(i.x + 1, i.y + 1, salt);
  vec4 t = vec4(f, f + d);
  bvec2 next = greaterThanEqual(t.zw, vec2(1.0));
  t.zw -= vec2(next);
  vec4 w = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  vec3 v;
  v.x = mix(mix(a, b, w.x), mix(e, g, w.x), w.y);
  v.y = next.x ? mix(mix(b, lat(i.x + 2, i.y, salt), w.z), mix(g, lat(i.x + 2, i.y + 1, salt), w.z), w.y)
    : mix(mix(a, b, w.z), mix(e, g, w.z), w.y);
  v.z = next.y ? mix(mix(e, g, w.x), mix(lat(i.x, i.y + 2, salt), lat(i.x + 1, i.y + 2, salt), w.x), w.w)
    : mix(mix(a, b, w.x), mix(e, g, w.x), w.w);
  return v;
}
float smooth01(float t) { t = clamp(t, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
`
);

// src/landfall/grid.ts
var R0 = 2;
var REACH = 6e4;
var NT = 556;
var DU = 2 * Math.PI / NT;
var NU = 2 * Math.round(Math.log(1 + REACH / R0) / DU / 2);
var U_MAX = NU * DU;
var STRIDE = 1;
var MESH_COLS = NT / STRIDE;
var EXT_RADIUS = REACH;
var MESH_ROWS = Math.ceil(Math.log(1 + EXT_RADIUS / R0) / (DU * STRIDE)) + 1;
var MESH_STORE_ROWS = NU / STRIDE + 1;
var COLUMN_INDICES = (MESH_ROWS - 1) * 6;
var STONE_REACH = 44;

// src/landfall/output.ts
var GLOW_SEEN = (
  /* glsl */
  `
// the night's glow as the sky itself shows it, behind its stars: what the land's haze and the water's mirror see too
vec3 glowSeen(vec3 glow) { return 0.014 * glow; }
`
);
var OUTPUT = (
  /* glsl */
  `${GLOW_SEEN}vec3 output_(vec3 c, float exposure) {
  c = max(c * exposure, 0.0);
  const float K = 0.6;
  vec3 x = max(c - K, 0.0);
  c = min(c, vec3(K)) + (1.0 - K) * x / (x + (1.0 - K));
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  return c + (n - 0.5) / 255.0;
}
`
);

// src/landfall/sky/math.ts
var TOUCH = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
var CLOUDS_SIDE = 6e4;

// src/landfall/waves.ts
var WAVE_TILES = [7, 89, 11];

// src/landfall/water.ts
var WATER = (
  /* glsl */
  `${HASH}${RESOLVED}
#define uRain fr_weather.w
#define uCycle fr_seaFeel.w          // the time in the ripples' lives (a second each), wrapped on the CPU
const float TILE_RIPPLES = ${WAVE_TILES[0]}.0, TILE_WAVES = ${WAVE_TILES[1]}.0, TILE_RAPIDS = ${WAVE_TILES[2]}.0;
float wvN(vec2 p, uint stream) { return vnoise(p, streamSalt(WORLD, stream)); }
// The surface's slope at world place p (m) and in rough the variance of the slopes the pixel cannot see: the waves'
// picture (waves.ts), its ripples carried by the flow, and the waves the place itself makes (waters.ts). px, py: the
// pixel's steps on the surface; gust: the wind's share here, round 1.
uniform highp sampler2DArray uWaves;
vec2 surf(vec2 p, vec2 px, vec2 py, float fp, float gust, vec2 flow, out float rough) {
  float open, rapid, unseen = 0.0;
  vec2 placed = placedWaves(p, fp, open, rapid, unseen);
  open = mix(0.3, 1.0, open);
  vec2 a = WIND_DIR, b = vec2(-a.y, a.x);   // the picture's axes: along the wind and across it
  mat2 to = mat2(a.x, b.x, a.y, b.y);
  vec2 q = to * p, qx = to * px, qy = to * py, f = to * flow;
  vec4 big = textureGrad(uWaves, vec3(q / TILE_WAVES, 1.0), qx / TILE_WAVES, qy / TILE_WAVES);
  vec2 s = big.xy * open, all = big.zw * open * open;
  // the ripples ride the flow: two copies, each carried for its own second and born where it weighs nothing, their
  // weights' squares summing to 1 so nothing pulses; a slow offset of the ages keeps places from beating together
  float amp = open * gust + 0.3 * smoothstep(0.2, 1.8, length(flow));
  if (dot(flow, flow) < 4e-3) {   // (under 6 cm/s nothing is seen to be carried)
    // two readings, the second turned and larger, so the tile's repeat never lines up
    const mat2 TURN = mat2(0.8, -0.6, 0.6, 0.8);
    const float LARGER = 1.37 * TILE_RIPPLES;
    vec4 m = textureGrad(uWaves, vec3(q / TILE_RIPPLES, 0.0), qx / TILE_RIPPLES, qy / TILE_RIPPLES);
    vec4 l = textureGrad(uWaves, vec3(TURN * q / LARGER, 0.0), TURN * qx / LARGER, TURN * qy / LARGER);
    float w = 0.707 * amp;
    s += (m.xy + l.xy * TURN) * w; all += (m.zw + l.zw) * w * w;
  } else {
    float o = wvN(p * 0.04 + 5.3, S_RIPPLE_AGE);
    for (int k = 0; k < 2; k++) {
      float u = uCycle + 0.5 * float(k) + o, age = fract(u), w = sin(3.14159265 * age) * amp;
      vec2 born = vec2(0.37, 0.71) * float(k) + fract(floor(u) * vec2(0.618034, 0.754878));
      vec4 m = textureGrad(uWaves, vec3((q - f * (age - 0.5)) / TILE_RIPPLES + born, 0.0),
        qx / TILE_RIPPLES, qy / TILE_RIPPLES);
      s += m.xy * w; all += m.zw * w * w;
    }
  }
  if (rapid > 0.01) {   // the picture's third tile: waves that stay over the bed, rising and sinking, the river through them
    vec4 m = textureGrad(uWaves, vec3(q / TILE_RAPIDS, 2.0), qx / TILE_RAPIDS, qy / TILE_RAPIDS);
    s += m.xy * rapid; all += m.zw * rapid * rapid;
  }
  rough = max(0.5 * (all.x + all.y - dot(s, s)), 0.0) + unseen;   // the variance of the slope one way
  return placed + a * s.x + b * s.y;
}
`
);

// src/landfall/wind.ts
var WIND = (
  /* glsl */
  `${HASH}
#define uT fr_origin.w
#define WORLD uint(fr_world.x)   // the world's number: the wind's and the water's streams are its
#define WIND_DIR fr_wind.yz   // the mean wind's direction (unit, toward), in world x, z
// one gust octave at size metres along the wind and across metres across it, carried by (ci whole cells + cf) of its
// own cells, as far as fp
// resolves it; the share of its weight it drops is added to lost
float windOctave(float a, float c, float fp, float size, float across, int ci, float cf, float k, float weight,
                 uint stream, inout float lost) {
  float v = vnoiseS(vec2(a / size + k - cf, c / across + k), streamSalt(WORLD, stream), ivec2(-ci, 0));
  float share = (1.0 - smoothstep(0.5, 1.0, fp / size)) * (1.0 - smoothstep(0.5, 1.0, fp / across));
  lost += weight * (1.0 - share);
  return weight * mix(0.5, v, share);
}
vec2 wind(vec2 xz, float above, float footprint, out float unresolved) {
  float U = fr_wind.x, amount = fr_wind.w;
  vec2 wd = WIND_DIR;
  uint veerSalt = streamSalt(WORLD, S_WIND_VEER);
  float veer = 0.8 * (vnoiseS(xz * 0.008 + fr_gustFrac.w, veerSalt, ivec2(int(fr_gustInt.w))) - 0.5);
  float cv = cos(veer), sv = sin(veer);
  vec2 dir = vec2(wd.x * cv - wd.y * sv, wd.x * sv + wd.y * cv);
  vec2 wc = vec2(-wd.y, wd.x);
  float a = dot(xz, wd), c = dot(xz, wc);
  unresolved = 0.0;
  float g = windOctave(a, c, footprint, 21.0, 44.0, int(fr_gustInt.x), fr_gustFrac.x, 0.0, 0.48,
                       S_WIND_GUST_A, unresolved)
          + windOctave(a, c, footprint, 6.0, 12.0, int(fr_gustInt.y), fr_gustFrac.y, 3.0, 0.34,
                       S_WIND_GUST_B, unresolved)
          + windOctave(a, c, footprint, 2.2, 4.4, int(fr_gustInt.z), fr_gustFrac.z, 5.0, 0.18,
                       S_WIND_GUST_C, unresolved);
  g = clamp(0.5 + 1.35 * (g - 0.5), 0.0, 1.0);
  vec2 v = dir * (U * (1.0 - amount + 2.0 * amount * g));
  // FEATURES: terms of the lowered world.wind (a vortex, a source, a region's scale, a fade with the height
  // above) add to v here
  return v;
}
`
);

// src/landfall/shaders.ts
var HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${FRAME_GLSL}`;
var GRID = (
  /* glsl */
  `
const float STONE_REACH = ${STONE_REACH.toFixed(1)};   // metres from the eye that the small stones lie (stones.ts)
uniform highp sampler2D uStore;
#define R0 fr_grid.x
#define DU fr_grid.y
#define NU int(fr_grid.z)
#define NT int(fr_grid.w)
float gridS(float u) { return R0 * exp(u) * DU; }            // the store's texel size at u: (r + r0) * du
vec2 placeAt(float u, float th) { return fr_origin.xy + R0 * (exp(u) - 1.0) * vec2(cos(th), sin(th)); }
vec4 gridNode4(highp sampler2D t, int i, int j) { return texelFetch(t, ivec2(i, ((j % NT) + NT) % NT), 0); }
float gridNode(highp sampler2D t, int i, int j) { return gridNode4(t, i, j).r; }
float gridRead(highp sampler2D t, float u, float th) {         // bilinear over the nodes, the angle wrapped
  float x = u / DU; float y = th / DU;
  float fx = floor(x); float fy = floor(y); float tx = x - fx; float ty = y - fy;
  int i = int(fx); int j = int(fy); int i1 = min(i + 1, NU);
  return mix(mix(gridNode(t, i, j), gridNode(t, i1, j), tx), mix(gridNode(t, i, j + 1), gridNode(t, i1, j + 1), tx),
    ty);
}
vec4 gridRead4(highp sampler2D t, float u, float th) {          // the same bilinear read of a four-channel store
  float x = u / DU; float y = th / DU;
  float fx = floor(x); float fy = floor(y); float tx = x - fx; float ty = y - fy;
  int i = int(fx); int j = int(fy); int i1 = min(i + 1, NU);
  return mix(mix(gridNode4(t, i, j), gridNode4(t, i1, j), tx), mix(gridNode4(t, i, j + 1), gridNode4(t, i1, j + 1), tx),
    ty);
}
// a place's (u, theta) on the grid
vec2 polarOf(vec2 p) { vec2 d = p - fr_origin.xy; return vec2(log(1.0 + length(d) / R0), atan(d.y, d.x)); }
// where a node's texel is, in a texture of the grid's size
vec2 gridUV(float up, float th) { return vec2((up / DU + 0.5) / float(NU + 1), (th / DU + 0.5) / float(NT)); }
bool inStore(float up) { return up < float(NU) * DU; }
float storeNode(int i, int j) { return gridNode(uStore, i, j); }
float storeH(float u, float th) { return gridRead(uStore, u, th); }
`
);
var SHADOW = (
  /* glsl */
  `
uniform sampler2D uShadow;
// the light the clouds let through: of a point of the sun, and of the whole disc of the drawn sun
uniform highp sampler2DArray uCloudShadow;
// land: how far over the ground the light is seen from, and half the soft edge (metres); clouds: their share of the
// light, against the mean the light's own colour is already dimmed to (so over 1 in a gap)
// (trees: the share their crowns and trunks leave of the light on the ground under them)
struct Shadow { vec2 land; float clouds; float trees; };
const float CLOUDS_SIDE = ${CLOUDS_SIDE.toFixed(1)};   // metres
// (the sun is drawn many times its true width, and the light comes from the whole of what is drawn: a cloud over a part
// of it dims the land a little, softly, and only one that hides it all puts the land in its shadow)
float cloudsAt(vec3 p) {
  if (fr_clouds.z <= 0.0) return 1.0;
  vec2 q = p.xz - fr_sun.xz / max(fr_sun.y, 0.05) * (p.y - fr_eye.y);   // down the light's ray to the map's level
  vec2 at = (q - fr_clouds.xy) / CLOUDS_SIDE;
  float mean = fr_clouds.w, past = smoothstep(0.38, 0.5, max(abs(at.x), abs(at.y)));
  float t = mix(textureLod(uCloudShadow, vec3(at + 0.5, 1.0), 0.0).r, mean, past);
  return mix(1.0, t / mean, fr_clouds.z);
}
// p: the place, at the height its surface stands
Shadow shadowAt(vec3 p) {
  vec2 q = polarOf(p.xz);
  vec3 land = textureLod(uShadow, gridUV(min(q.x, float(NU) * DU), q.y), 0.0).xyz;
  return Shadow(land.xy, cloudsAt(p), land.z);
}
float landPast(Shadow s, float above) { return smoothstep(-s.land.y, s.land.y, above - s.land.x) * s.clouds; }
// on the ground and what stands low on it
float lightPast(Shadow s, float above) { return landPast(s, above) * s.trees; }
`
);
var FOG = { rise: 9, fade: 4.5, banks: 2.4, sky: 9.2 };
var LAND = (
  /* glsl */
  `
// the sky's light, linear, one row: sky, ground, horizon, the clear horizon,
// then the clear air's colour at AIR_N bearings (sky.ts)
uniform sampler2D uAmb;
uniform samplerCube uCube;   // the sky by bearing (x east, y up, z north), display-encoded: the sea's mirror
// the store's slope (dh/dr, dh/dt, metres per metre, in the polar basis) and cavity, a texel to a store node, bilinear
uniform sampler2D uShade;
const int AIR_N = 32;
// the sun on ground whose bumps (slope variance var) are too small to draw:
// Oren-Nayar's diffuse and the bumps' own shadow (land.frag.glsl lit)
float lit(vec3 n, vec3 l, vec3 v, float var) {
  float ci = dot(n, l);
  if (ci <= 0.0) return 0.0;
  if (var <= 1e-6) return ci;
  float A = 1.0 - 0.5 * var / (var + 0.33), B = 0.45 * var / (var + 0.09);
  // The projected light/view dot gives cos(phi) times both sines in the Oren-Nayar term.
  float nv = dot(n, v), cr = max(nv, 0.01);
  float azimuth = max(dot(l, v) - ci * nv, 0.0) / max(ci, cr);
  float diff = ci * (A + B * azimuth);
  float ci2 = ci * ci;
  float shadow = 0.4 * exp(-ci2 / (max(1.0 - ci2, 1e-6) * (var + 1e-3)));
  return diff * (1.0 - shadow);
}
// the sky's own light, one value for a pixel: from above, from the ground, and from the horizon away from the sun
struct SkyLight { vec3 above; vec3 below; vec3 horizon; vec3 horizonDir; };
SkyLight skyLight() {
  // the night's glow comes from overhead, half as much from the ground and the horizon: faces keep their form
  vec3 g = fr_glow.rgb;
  // (away from the sun by day and from the moon by night, turning as the night comes on: never at once)
  vec2 away = -mix(fr_sunAt.xz, fr_moonAt.xz, fr_glow.w);
  // Soft violet skylight in the shade while the low sun picks out warm edges.
  float twilight = 1.0 - smoothstep(0.04, 0.33, abs(fr_sunAt.y));
  vec3 above = texelFetch(uAmb, ivec2(0, 0), 0).rgb;
  above *= mix(vec3(1.0), vec3(1.025, 0.925, 1.16), twilight);
  return SkyLight(above + g, texelFetch(uAmb, ivec2(1, 0), 0).rgb + 0.5 * g,
    texelFetch(uAmb, ivec2(2, 0), 0).rgb + 0.5 * g, normalize(vec3(away.x, 0.4, away.y)));
}
// The light arriving at a surface that faces n: the one sum everything in the land is lit by. sun is the share of the
// direct light it takes (its angle, its shadow), open the share of the sky it sees.
vec3 lightOn(vec3 n, float sun, float open, SkyLight s) {
  return fr_light.rgb * 2.4 * sun + mix(s.below, s.above, 0.5 + 0.5 * n.y) * 0.9 * open
    + s.horizon * 0.45 * max(dot(n, s.horizonDir), 0.0);
}
// A rough solid surface (ground, rock): its slope variance, how sheltered it is, and the light its shadow lets past.
vec3 shade(vec3 albedo, vec3 n, vec3 v, float variance, float cavity, float past) {
  float sun = lit(n, fr_sun.xyz, v, variance) * past;
  return albedo * lightOn(n, sun, 0.75 + 0.35 * cavity, skyLight()) * (0.85 + 0.25 * cavity);
}
// haze.glsl: Koschmieder's law over the air's path, the air's colour toward a bearing the clear sky's own at the
// horizon
const float HAZE_TOP = 3000.0, HAZE_SCALE = 1500.0;
float airBelow(float h) { return h < HAZE_TOP ? h : HAZE_TOP + HAZE_SCALE * (1.0 - exp(-(h - HAZE_TOP) / HAZE_SCALE)); }
float hazeLength(vec3 vP) {
  float d = length(vP), a = fr_weather.y, b = fr_weather.y + vP.y;
  // A shallow veil settles into valleys. Integrate the linear falloff over the sight line
  // with its midpoint rule, clipping the segment above the layer first.
  float bottom = min(a, b), span = max(abs(a - b), 0.001);
  float fraction = clamp((480.0 - bottom) / span, 0.0, 1.0);
  float veil = fraction * clamp(1.0 - (bottom + 0.5 * fraction * span) / 480.0, 0.0, 1.0);
  // A much lower bank of mist burns away in the first hours after sunrise.
  float dawn = smoothstep(0.0, 0.32, fr_sunAt.x) * (1.0 - smoothstep(0.04, 0.30, abs(fr_sunAt.y)));
  float mist = dawn * (1.0 - smoothstep(12.0, 125.0, max(a, b)));
  d *= 1.0 + 4.5 * veil + 68.0 * mist;
  if (abs(a - b) < 1.0) return d * (a < HAZE_TOP ? 1.0 : exp(-(a - HAZE_TOP) / HAZE_SCALE));
  return d * abs(airBelow(a) - airBelow(b)) / abs(a - b);
}
vec3 airAt(vec3 d) {
  float u = atan(-d.z, d.x) / 6.2831853 * float(AIR_N) - 0.5, f = fract(u);
  int i0 = int(floor(u)), i1 = i0 + 1;
  i0 = (i0 % AIR_N + AIR_N) % AIR_N; i1 = (i1 % AIR_N + AIR_N) % AIR_N;
  vec3 clear = mix(texelFetch(uAmb, ivec2(4 + i0, 0), 0).rgb, texelFetch(uAmb, ivec2(4 + i1, 0), 0).rgb, f);
  vec3 cloudy = texelFetch(uAmb, ivec2(2, 0), 0).rgb, clearH = texelFetch(uAmb, ivec2(3, 0), 0).rgb;
  const vec3 L = vec3(0.2126, 0.7152, 0.0722);
  float dim = clamp(dot(cloudy, L) / max(dot(clearH, L), 1e-4), 0.0, 1.0);
  vec3 air = clear * dim;
  return mix(air, vec3(dot(air, L)), 0.6 * fr_weather.x);
}
${OUTPUT}
// The eye in the dark: its colour vision fades with the light that reaches it, and what is left leans blue. It goes by
// each place's own brightness, not the hour alone, so a lamp's pool keeps its colours in the middle of the night.
vec3 byNight(vec3 col) {
  if (fr_glow.w <= 0.0) return col;   // by day
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float dark = fr_glow.w * (1.0 - smoothstep(0.03, 0.3, lum));
  return mix(col, lum * vec3(0.6, 0.98, 1.8), 0.75 * dark);
}
// The fog the world opens in: pale, as fog is, lit by the whole sky, with only a little of the air's own colour. Its
// banks are a texture of the direction alone (the eye never moves), so land and sky at one edge wear the same one and
// no outline is cut out of it; three sizes of it drift at their own speeds.
float fogHash(ivec3 p) {
  uvec3 q = uvec3(p) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint h = (q.x ^ q.y ^ q.z) * 1597334673u;
  return float((h ^ (h >> 16)) & 0xffffu) / 65535.0;
}
float fogNoise(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  const ivec2 e = ivec2(0, 1);
  vec4 a = vec4(fogHash(i), fogHash(i + e.yxx), fogHash(i + e.xyx), fogHash(i + e.yyx));
  vec4 b = vec4(fogHash(i + e.xxy), fogHash(i + e.yxy), fogHash(i + e.xyy), fogHash(i + e.yyy));
  vec4 c = mix(a, b, f.z);
  vec2 d = mix(c.xz, c.yw, f.x);
  return mix(d.x, d.y, f.y);
}
// When the clearing reaches a place: by its distance, and by its height in the view. Distance alone clears a view in
// steps, as a view is not evenly deep (a meadow to 100 m, then a mountain at 9 km and nothing between); but along any
// bearing what is farther stands higher, so height carries the clearing up a mountain and on up the sky.
const float FOG_RISE = ${FOG.rise.toFixed(1)}, FOG_FADE = ${FOG.fade.toFixed(1)};
const float FOG_BANKS = ${FOG.banks.toFixed(1)};
float clearingAt(vec3 d, float far) {
  float near = 1.9 * log(max(far, 4.0) / 4.0), past = 6.12 + 0.45 * log(max(far, 100.0) / 100.0);
  return (far < 100.0 ? near : past) + FOG_RISE * pow(clamp(d.y, 0.0, 1.0), 0.8);
}
const float FOG_SKY = ${FOG.sky.toFixed(1)};   // the sky's share of it for distance: after the farthest land (8.1)
/** rgb: the fog's colour toward d (unit), w: the share it hides of what the clearing reaches at that moment */
vec4 fogAt(vec3 d, float when) {
  vec3 way = vec3(fr_wind.y, 0.0, fr_wind.z) * fr_fog.z;
  vec3 p = d * vec3(1.0, 2.6, 1.0);   // (banks lie flat)
  float n = 0.5 * fogNoise(p * 2.3 - way * 0.10 + 11.0)
    + 0.32 * fogNoise(p * 5.1 - way * 0.21 + vec3(0.0, 0.06 * fr_fog.z, 31.0))
    + 0.18 * fogNoise(p * 11.0 - way * 0.40 + vec3(0.0, 0.11 * fr_fog.z, 57.0));
  n = mix(0.5, smoothstep(0.2, 0.8, n), fr_fog.y);
  vec3 sky = 0.5 * (texelFetch(uAmb, ivec2(0, 0), 0).rgb + texelFetch(uAmb, ivec2(2, 0), 0).rgb);
  vec3 pale = mix(vec3(dot(sky, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.98, 1.0, 1.03), sky, 0.15) * 1.75;
  // thick banks let go later; each place takes FOG_FADE seconds, so its neighbours near and far are always part-way too
  float hidden = 1.0 - smoothstep(0.0, FOG_FADE, fr_fog.w - when - FOG_BANKS * (n - 0.5));
  vec3 own = pale * (0.9 + 0.2 * n) + glowSeen(fr_glow.rgb);
  if (fr_fogFrom.w > 0.0 && fr_fog.y < 0.999) {
    // at first it is the loading screen, to the eye: output_ undone (its curve over 0.6, its exposure)
    vec3 c = fr_fogFrom.rgb;
    c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
    vec3 over = clamp((c - 0.6) / 0.4, 0.0, 0.99);
    own = mix((min(c, 0.6) + 0.4 * over / (1.0 - over)) / fr_sun.w, own, fr_fog.y);
  }
  return vec4(own, hidden);
}
vec3 weathered(vec3 col, vec3 vP) {
  col = mix(byNight(col), airAt(vP) + glowSeen(fr_glow.rgb), 1.0 - exp(-fr_light.w * hazeLength(vP)));
  if (fr_fog.x <= 0.0) return col;
  float far = length(vP);
  vec4 fog = fogAt(vP / far, clearingAt(vP / far, far));
  return mix(col, fog.rgb, fog.w);
}
`
);
var ROCK_SKIN = (
  /* glsl */
  `${HASH}${RESOLVED}
void rockSkin(inout vec3 alb, inout vec3 n, vec3 m, float slow, float open, float low, float fp) {
  uint salt = streamSalt(uint(fr_meadow.x), S_ROCK_SPECK);
  vec4 none = vec4(0.0, 0.0, 0.0, 0.5), mid = none, fine = none, grain = none;
  float a = resolved(0.17, fp), b = resolved(0.03, fp), c = resolved(0.008, fp);
  if (a > 0.0) mid = mix(none, vnoise3Grad(m * 6.0, salt), a);
  if (b > 0.0) fine = mix(none, vnoise3Grad(m * 34.0, salt), b);
  if (c > 0.0) grain = mix(none, vnoise3Grad(m * 130.0, salt), c);
  vec3 stone_ = alb;
  alb *= mix(vec3(0.72, 0.64, 0.55), vec3(1.18, 1.16, 1.12), smoothstep(0.25, 0.75, 0.6 * slow + 0.4 * mid.w));
  float spots = 0.45 * slow + 0.35 * mid.w + 0.2 * fine.w;
  float lichen = smoothstep(0.5, 0.58, spots + 0.16 * (n.y - 0.45)) * smoothstep(0.3, 0.9, low);
  alb = mix(alb, stone_ * vec3(1.55, 1.62, 1.28), 0.75 * lichen);
  alb *= (0.8 + 0.4 * fine.w) * (0.8 + 0.4 * grain.w) * open * mix(0.6, 1.0, low);
  vec3 g = 0.22 * mid.xyz + 0.2 * fine.xyz + 0.16 * grain.xyz;
  n = normalize(n - g + n * dot(g, n));
}
`
);
var CLIFF = (
  /* glsl */
  `
// the cell q is in: which way its face tilts, and how far q is from the next cell (one number a cell, cut in three)
vec3 parts3(uint h) { return vec3(uvec3(h >> 2, h >> 12, h >> 22) & 1023u) / 1023.0 - 0.5; }
vec4 cellAt(vec3 q, uint salt) {
  ivec3 i = ivec3(floor(q - 0.5));
  vec3 from = vec3(i) + 0.5 - q;
  float near = 9.0, next = 9.0;
  uint own = 0u;
  uvec3 at = uvec3(i) * uvec3(0x8da6b343u, 0xd8163841u, 0xcb1ab31fu);
  for (int k = 0; k < 8; k++) {
    ivec3 c = ivec3(k & 1, (k >> 1) & 1, k >> 2);
    uvec3 u = at + uvec3(c) * uvec3(0x8da6b343u, 0xd8163841u, 0xcb1ab31fu);
    uint h = mix32(u.x ^ u.y ^ u.z ^ salt);
    vec3 d = from + vec3(c) + 0.8 * parts3(h);
    float dd = dot(d, d);
    if (dd < near) { next = near; near = dd; own = h; } else next = min(next, dd);
  }
  return vec4(parts3(mix32(own)), sqrt(next) - sqrt(near));
}
const mat3 LIE = mat3(0.86, 0.17, -0.48, -0.23, 0.97, -0.07, 0.45, 0.17, 0.87);   // the beds dip a little
vec4 breakAt(vec3 q, float size, int k, uint salt) {
  return cellAt(q / (size * vec3(1.3, 0.7, 1.1)) + 17.3 * float(k), salt);
}
// how far the blocks stand out of the rock at m, metres (never in), seen no finer than edge
float standsOut(vec3 m, float edge) {
  uint salt = streamSalt(uint(fr_meadow.x), S_ROCK_SHAPE);
  vec3 q = LIE * m;
  float size = 60.0, out_ = 0.0;
  for (int k = 0; k < 4; k++) {
    float share = resolved(size, edge);
    if (share <= 0.0) break;
    vec4 c = breakAt(q, size, k, salt);
    out_ += share * size * (k == 0 ? 0.03 : 0.13) * (0.5 + c.x) * smoothstep(0.0, 0.12, c.w);
    size *= 0.21;
    q = q.zxy;
  }
  return out_;
}
void cliff(inout vec3 alb, inout vec3 n, inout float cavity, vec3 m, float fp) {
  uint salt = streamSalt(uint(fr_meadow.x), S_ROCK_SHAPE);
  vec3 q = LIE * m, tilt = vec3(0.0);
  float size = 60.0, open = 1.0, slow = 0.0, all = 0.0;
  for (int k = 0; k < 4; k++) {
    float share = resolved(size, 4.0 * fp);
    if (share > 0.0) {
      vec4 c = breakAt(q, size, k, salt);
      tilt += share * (k < 3 ? 0.8 : 0.55) * c.xyz;
      float joint = 1.0 - smoothstep(0.0, 0.07 + 2.0 * fp / size, c.w);
      open *= 1.0 - share * (0.5 - 0.09 * float(k)) * joint * smoothstep(0.0, 0.3, c.y);
      slow += share * (c.x + c.z); all += share;
    }
    size *= 0.21;
    q = q.zxy;
  }
  float shown = resolved(4.0, fp), tone = shown > 0.0 ? mix(0.5, vnoise3(m / 4.0, salt), shown) : 0.5;
  slow = clamp(0.5 + 0.9 * (tone - 0.5) + 0.22 * slow / max(all, 1.0), 0.0, 1.0);
  n = normalize(n + tilt - n * dot(tilt, n));
  rockSkin(alb, n, m, slow, open, 1.0, fp);
  cavity -= 0.5 * (1.0 - open);
}
`
);
var BARE = (
  /* glsl */
  `
// drawn: the share of its stones that are drawn here (near the eye they are bodies)
void bareGround(inout vec3 alb, inout vec3 n, vec3 m, float drawn, float fp, float share, float litter) {
  uint salt = streamSalt(uint(fr_meadow.x), S_ROCK_SPECK);
  vec4 none = vec4(0.0, 0.0, 0.0, 0.5);
  float a = resolved(2.5, fp), b = resolved(0.4, fp), c = resolved(0.05, fp);
  vec4 wide = a > 0.0 ? mix(none, vnoise3Grad(m * 0.4, salt), a) : none;
  vec4 mid = b > 0.0 ? mix(none, vnoise3Grad(m * 2.5, salt), b) : none;
  vec4 fine = c > 0.0 ? mix(none, vnoise3Grad(m * 20.0, salt), c) : none;
  float turf = mix(0.5, smoothstep(0.38, 0.62, 0.5 * wide.w + 0.35 * mid.w + 0.15 * fine.w), max(a, b));
  vec3 col = mix(BARE_SOIL, BARE_TURF, turf) * (0.7 + 0.6 * fine.w) * (0.8 + 0.4 * mid.w);
  if (litter > 0.0) {
    // Moss on the hummocks, ochre needles in between. Two crossed grains catch the light.
    float moss = smoothstep(0.32, 0.71, 0.7 * mid.w + 0.3 * fine.w);
    vec3 duff = mix(vec3(0.138, 0.069, 0.026), vec3(0.065, 0.106, 0.019), moss);
    if (fp < 0.012) {
      vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * m.xz;
      float leaf = max(vnoise(q * vec2(14, 210), salt), vnoise(q * vec2(165, 17), salt));
      duff *= 1.0 + resolved(0.012, fp) * (smoothstep(0.69, 0.89, leaf) - 0.23);
    }
    col = mix(col, duff * (0.52 + 0.85 * fine.w), litter);
  }
  vec3 g = 0.12 * mid.xyz + 0.18 * fine.xyz;
  // the soil's own grain, and the crumbs that lie loose on it: here and there, of all sizes
  for (int k = 0; k < 2; k++) {
    float fine_ = k == 0 ? 0.018 : 0.006, seen = resolved(fine_, fp);
    if (seen <= 0.0) break;
    vec4 v = vnoise3Grad(m / fine_ + 3.3 * float(k), salt);
    col *= 1.0 + seen * 0.5 * (v.w - 0.5);
    g += seen * 0.22 * v.xyz;
  }
  float crumb = 0.06;
  for (int k = 0; k < 2; k++) {
    float seen = resolved(crumb, 2.0 * fp);
    if (seen > 0.0) {
      vec4 s = cellAt(m / crumb + 0.5 * fine.xyz + 5.7 * float(k), salt);
      float rim = 0.16 + 0.7 * (s.x + 0.5) + 0.3 * turf;   // how much of its cell it leaves bare: most leave all
      float body = smoothstep(rim, rim + 0.1, s.w), foot = smoothstep(rim - 0.14, rim, s.w) * (1.0 - body);
      col *= 1.0 + seen * (body * (0.22 + 0.5 * s.y) - 0.13 * foot);
      g -= seen * body * 0.9 * s.xyz;
    }
    crumb *= 0.35;
  }
  float size = 0.26;
  for (int k = 0; k < 2 && drawn > 0.0; k++) {
    float seen = resolved(size, 2.0 * fp);
    vec4 s = seen > 0.0 ? cellAt(m / (size * vec3(1.2, 0.8, 1.0)) + 9.1 * float(k), salt) : vec4(0.0);
    float lies = mix(0.05, step(0.33, s.x) * smoothstep(0.2, 0.32, s.w), seen) * drawn;
    col = mix(col, BARE_STONE * (0.8 + 0.4 * (s.y + 0.5) * seen) * (0.7 + 0.6 * fine.w), lies);
    float edge = smoothstep(0.04, 0.18, s.w) * (1.0 - smoothstep(0.18, 0.26, s.w));   // the shade at its foot
    col *= 1.0 - 0.35 * drawn * seen * step(0.33, s.x) * edge;
    g -= 0.7 * seen * lies * s.xyz;
    size *= 0.24;
  }
  alb = col;
  n = normalize(n - share * (g - n * dot(g, n)));
}
`
);
var SNOW = (
  /* glsl */
  `${HASH}${RESOLVED}
// the first layer by height: where it begins, metres over the sea (1e9: none)
float snowLine() {
  int o = int(fr_matter.x);
  for (int j = 0, n = int(K(o + 5)); j < n; j++) {
    int q = o + 6 + 8 * j;
    if (K(q) > 0.5) return K(q + 1) * (1.0 - 0.5 * K(q + 2));
  }
  return 1e9;
}
// streaks down the slope: noise drawn out along y, each size turned its own way so no lattice shows through them
vec4 streaks(vec3 m, float size, float seen, uint salt) {
  vec4 none = vec4(0.0, 0.0, 0.0, 0.5);
  if (seen <= 0.0) return none;
  float c = cos(size * 1.7), s = sin(size * 1.7);
  vec4 v = vnoise3Grad(vec3(c * m.x - s * m.z, 0.22 * m.y + 0.31 * m.x, s * m.x + c * m.z) / size, salt);
  return mix(none, vec4(c * v.x + s * v.z + 0.31 * v.y, 0.22 * v.y, c * v.z - s * v.x, v.w), seen);
}
// the height the layers are read at, in place of the ground's: the snow's own height there. g: the slope; hollow: the
// land's cavity (under 0 in a hollow); m: the place; fp: the pixel there, metres
float snowHeight(vec2 g, float above, float cavity, vec3 m, float fp) {
  float line = snowLine();
  if (above < 0.35 * line) return above;
  uint salt = streamSalt(uint(fr_meadow.x), S_SNOW);
  float steep = atan(length(g));
  float north = g.y / max(length(g), 1e-3) * smoothstep(0.1, 0.6, steep);   // 1: it faces north, -z
  vec4 a = streaks(m, 420.0, resolved(420.0, fp), salt), b = streaks(m + 91.0, 130.0, resolved(130.0, fp), salt);
  vec4 c = streaks(m + 37.0, 38.0, resolved(38.0, fp), salt), d = streaks(m + 11.0, 11.0, resolved(11.0, fp), salt);
  float broken = 1.1 * (a.w - 0.5) + 1.0 * (b.w - 0.5) + 0.65 * (c.w - 0.5) + 0.4 * (d.w - 0.5);
  float lies = above - line + 620.0 * broken - 420.0 * cavity + 170.0 * north;
  // off the steep it slides, whatever the height: the faces stay rock, and ledges and clefts in them hold some
  // (more the higher they are: it is colder, and falls more often)
  float high = clamp((above - line) / 1400.0, 0.0, 1.0);
  float holds = 1.0 - smoothstep(1.08, 1.38, steep - 0.42 * broken + 0.3 * cavity - 0.17 * high);
  lies = min(lies, mix(-260.0, 700.0, holds));
  return line + 7.0 * lies;   // (a clean edge, where the layer's own is soft over hundreds of metres)
}
void snowSkin(inout vec3 alb, inout vec3 n, inout float cavity, vec2 g, vec3 m, float fp) {
  uint salt = streamSalt(uint(fr_meadow.x), S_SNOW);
  float steep = smoothstep(0.45, 1.0, atan(length(g)));
  // flutes down the steep, drifts across the wind on the level
  vec4 a = streaks(m + 5.0, 90.0, resolved(90.0, fp), salt), b = streaks(m + 23.0, 27.0, resolved(27.0, fp), salt);
  vec4 c = streaks(m + 71.0, 8.0, resolved(8.0, fp), salt);
  vec2 w = fr_wind.yz;
  vec3 over = vec3(dot(m.xz, w) / 9.0, m.y / 14.0, dot(m.xz, vec2(-w.y, w.x)) / 40.0);
  float seen = resolved(9.0, fp);
  vec4 drift = seen > 0.0 ? mix(vec4(0.0, 0.0, 0.0, 0.5), vnoise3Grad(over, salt), seen) : vec4(0.0, 0.0, 0.0, 0.5);
  vec3 across = vec3(drift.x * w.x - drift.z * w.y, 0.0, drift.x * w.y + drift.z * w.x);
  vec3 bump = steep * (0.5 * a.xyz + 0.42 * b.xyz + 0.25 * c.xyz) + (1.0 - steep) * 0.22 * across;
  n = normalize(n - bump + n * dot(bump, n));
  float low = 0.5 * a.w + 0.3 * b.w + 0.2 * c.w;   // 0 in a flute, 1 on its rib; on the level there are none
  low = mix(0.5 + 0.35 * (drift.w - 0.5), low, steep);
  // packed and shaded snow is bluer and darker, the wind's crust warm and bright
  alb *= mix(vec3(0.70, 0.79, 0.90), vec3(1.03, 1.02, 1.0), smoothstep(0.25, 0.65, low));
  cavity -= 0.5 * (0.5 - low);
}
`
);
var MEADOW_EDGE = (
  /* glsl */
  `
float raggedCover(float cover, vec2 p, float fp) {
  if (cover <= 0.0 || cover >= 1.0) return cover;
  uint salt = streamSalt(uint(fr_meadow.x), S_MEADOW_PATCH);
  float v = 0.6 * vnoise(p * 0.9, salt) + 0.4 * vnoise(p * 3.1, salt) - 0.5;
  return clamp(cover + 4.5 * cover * (1.0 - cover) * v * resolved(0.8, fp), 0.0, 1.0);
}
`
);
var GROUND_SKINS = `${ROCK_SKIN}${CLIFF}${BARE}${SNOW}${MEADOW_EDGE}`;

// src/landfall/form/later.ts
var WORK = {
  mix: (a, b) => Number.isInteger(a) && Number.isInteger(b) ? hash3(a | 0, STREAM.TREE_SHAPE, b) : Number.NaN,
  share: (a) => Number.isNaN(a) ? a : (a >>> 0) / 4294967296,
  sure: (a) => {
    if (Number.isNaN(a))
      throw new FieldError("A test compares something that is not a number, as a root of less than 0");
    return a;
  },
  count: (a) => {
    if (!Number.isInteger(a) || a < 0 || a > MOST) throw new FieldError(`each counts 0 to ${MOST}, whole, not ${a}`);
    spend(a);
    return a;
  }
};
var ALL = 2e5;
var spent = 0;
function afresh() {
  spent = 0;
}
function spend(n) {
  spent += n;
  if (spent > ALL) throw new FieldError(`This makes more than ${ALL} things, or calls: make fewer, or give it an end`);
}
var MOST = 1e4;

// src/landfall/trees.ts
var draws = (number, part) => {
  const salt = hash3(number | 0, STREAM.TREE_SHAPE, part);
  let i = 0;
  return () => hash3(salt, STREAM.TREE_SHAPE, i++) / 4294967296;
};
var add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
var sub = (a, b) => add(a, b, -1);
var dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
var unit2 = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
var lerp = (a, b, t) => add(a, sub(b, a), t);
var WOOD = -1;
var BLADE = -2;
var ROOTED = -2;
var BOUGH = 1.1;
var LEAST = 35e-4;
var FINEST = 6e-5;
var PICTURES = 16;
var pictureOf = (first, length, which) => first + (length > BOUGH ? 2 : 0) + (which < 0.5 ? 0 : 1);
var packed = (d) => {
  const l = Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) || 1;
  let [x, z] = [d[0] / l, d[2] / l];
  if (d[1] < 0) [x, z] = [(1 - Math.abs(z)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (z < 0 ? -1 : 1)];
  return Math.round((x * 0.5 + 0.5) * 4095) * 4096 + Math.round((z * 0.5 + 0.5) * 4095);
};
function curved(knots, steps) {
  const way = knots.map(
    (_, i) => unit2(sub((knots[i + 1] ?? knots[i])[0], (knots[i - 1] ?? knots[i])[0]))
  );
  const out = [knots[0]];
  for (let i = 1; i < knots.length; i++) {
    const [p, w0] = knots[i - 1];
    const [q, w1] = knots[i];
    const long = Math.hypot(...sub(q, p));
    for (let k = 1; k <= steps; k++) {
      const u = k / steps;
      const bend = u * u * (3 - 2 * u);
      let at = lerp(p, q, bend);
      at = add(at, way[i - 1], long * u * (1 - u) ** 2);
      at = add(at, way[i], -long * u * u * (1 - u));
      out.push([at, w0 + (w1 - w0) * bend]);
    }
  }
  return out;
}
var LAST = 0.94;
var programs = /* @__PURE__ */ new Map();
function programIn(said) {
  const had = programs.get(said);
  if (had) return had;
  const run = new Function("one", "w", "pen", said);
  programs.set(said, run);
  return run;
}
var lengthOf = (p) => Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]);
var sound = (what, x) => {
  if (!(x >= 0 && x < Infinity)) throw new FieldError(`${what} is ${x}, and it must be 0 or more`);
};
var placeIn = (what, p) => {
  if (!Number.isFinite(p[0] + p[1] + p[2])) throw new FieldError(`${what} is ${p.join(", ")}, and that is no place`);
};
function build(t) {
  const out = [];
  const limbs = [];
  const far = Math.hypot(...t.foot);
  const next = draws(t.number, 3);
  const share = (metres) => LAST * Math.min(1, Math.max(0, metres / t.height));
  const strand = (knots, limb, born, matter, picture) => {
    let thick = 0;
    for (const [, wide] of knots) thick = Math.max(thick, wide);
    if (limb >= 0 && 2 * thick < FINEST * far) return;
    const line = curved(knots, thick > 2e-3 * far ? 4 : thick > 5e-4 * far ? 2 : 1);
    const way = line.map(
      (_, i) => unit2(sub((line[i + 1] ?? line[i])[0], (line[i - 1] ?? line[i])[0]))
    );
    let last = born(line[0][0]);
    let along = 0;
    for (let i = 1; i < line.length; i++) {
      const [a, w0] = line[i - 1];
      const [b, w1] = line[i];
      const from = last;
      last = Math.max(last, born(b));
      const run = sub(b, a);
      const [phase, on] = [packed(way[i]), way[i - 1]];
      const [grows, what] = [[share(from), share(last)], picture < 0 ? BLADE : WOOD];
      const bark = Math.max(0, picture);
      out.push({ at: a, way: run, w0, w1, picture: what, bark, matter, phase, on, limb, grows, along, away: 0 });
      along += lengthOf(run);
    }
  };
  const { height, width, crownBase, trunkWidth, number, slope } = t;
  const one = {
    ...{ ...t.look.given, ...t.given, height, width, crownBase, trunkWidth, number },
    ...{ finest: LEAST * far, climbEast: slope[0], climbSouth: slope[1] }
  };
  afresh();
  try {
    programIn(t.look.program)(one, WORK, {
      strand(knots, on, starts, pace, matter, picture, { holds, spreads }) {
        sound("The starts of a strand", starts);
        sound("The pace of a strand", pace);
        const line = knots.map(([at, wide]) => {
          placeIn("A place of a strand", at);
          sound("The width of a strand", wide);
          return [add(t.foot, at), wide / 2];
        });
        const [root, tip] = [line[0][0], line[line.length - 1][0]];
        const own = holds ? limbs.push({ base: root, long: lengthOf(sub(tip, root)), from: on }) - 1 : on;
        const born = spreads ? () => 0 : (p) => starts + pace * lengthOf(sub(p, root));
        strand(line, spreads ? ROOTED : own, born, matter, picture);
        return own;
      },
      shoot(where, toward, length, limb, starts, matter, picture, on) {
        sound("The length of a shoot", length);
        sound("The starts of a shoot", starts);
        placeIn("The where of a shoot", where);
        placeIn("The toward of a shoot", toward);
        const at = add(t.foot, where);
        const sight = unit2(at);
        const to = unit2(toward);
        const d = unit2(add(to, sight, -0.6 * dot(to, sight)));
        const born = share(starts);
        const way = [d[0] * length, d[1] * length, d[2] * length];
        const [w0, bark, grows] = [length / 2, 0, [born, born]];
        const [what, phase] = [pictureOf(4 * picture, length, next()), next()];
        out.push({ at, way, w0, w1: w0, picture: what, bark, matter, phase, on, limb, grows, along: 0, away: 0 });
      }
    });
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    const all = `Drawing the plant \u201C${t.look.name}\u201D, ${t.height.toFixed(2)} m high: ${why}`;
    if (e instanceof FieldError) throw new FieldError(all);
    throw new Error(`${all}.`, { cause: e });
  }
  return { pieces: out, limbs };
}
function plantOf(t) {
  const { pieces, limbs } = build(t);
  let [woody, out, up] = [0, 0, 0];
  const [fx, fy, fz] = t.foot;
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
var byDistance = (trees) => trees.map((t) => ({ t, far: Math.hypot(...t.foot) })).sort((a, b) => b.far - a.far).map(({ t }) => t);
function addLimbs(into, limbs) {
  for (const [k, l] of limbs.entries())
    into.push(...l.base, 64 * (l.from < 0 ? 0 : k - l.from) + Math.min(63, Math.max(0.1, l.long)));
}
var sizeAt = (growth) => growth ** 2.2 * (1 + 2.2 * (1 - growth));
var LATE = 0.8;
var TREES_GROW = 21;
var TREE_GROWS = TREES_GROW / (1 + LATE);
function startsOf(trees) {
  const wood = trees.map((t) => t.height * t.trunkWidth ** 2);
  const bySize = [...trees.keys()].sort((a, b) => wood[b] - wood[a]);
  const late = new Float32Array(trees.length);
  for (const [rank, i] of bySize.entries()) late[i] = LATE * rank / Math.max(1, trees.length - 1);
  return late;
}
var SIDE = 512;
function drawPicture(c, layer) {
  const broad = layer >= 4 && layer < 8;
  if (layer >= 8) {
    if (layer < 12) drawCedar(c, layer);
    else drawBirch(c, layer);
    return;
  }
  const r = draws(layer + 1, 9);
  const ink = (tint, nx, ny) => {
    const b = (v) => Math.round(255 * Math.min(1, Math.max(0, v)));
    return `rgb(${b(tint)},${b(0.5 + 0.5 * nx)},${b(0.5 + 0.5 * ny)})`;
  };
  const leaf = (x, y, a, long, tint) => {
    const [dx, dy] = [Math.cos(a), -Math.sin(a)];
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
        y + dy * long
      );
      c.closePath();
      c.fill();
    }
  };
  const twig = (x, y, a, long, wide) => {
    c.strokeStyle = ink(0.3, 0, 0);
    c.lineWidth = wide;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(a) * long, y - Math.sin(a) * long);
    c.stroke();
  };
  const dressed = (x, y, a, long, one) => {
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
  const shoot = (x, y, a, long, one) => {
    const sides = broad ? 6 : 5;
    for (let i = 0; i < sides; i++) {
      const f = 0.12 + 0.72 * (i + 0.7 * (r() - 0.5)) / sides;
      const b = a + (i % 2 ? 1 : -1) * (broad ? 0.6 + 0.35 * r() : 0.35 + 0.5 * r());
      dressed(
        x + Math.cos(a) * long * f,
        y - Math.sin(a) * long * f,
        b,
        long * (broad ? 0.42 : 0.3 + 0.2 * r()) * (1.1 - 0.6 * f),
        one
      );
    }
    dressed(x, y, a, long * 0.86, one);
  };
  const up = Math.PI / 2;
  const full = SIDE * (broad ? 0.135 : 0.125);
  c.lineCap = "round";
  if (layer % 4 < 2) {
    shoot(SIDE / 2, SIDE - 2, up, SIDE * 0.95, full);
    return;
  }
  twig(SIDE / 2, SIDE - 2, up, SIDE * 0.8, 4);
  for (let i = 0; i < 17; i++) {
    const f = 0.04 + 0.66 * i / 16;
    const b = up + (i % 2 ? 1 : -1) * (0.35 + 0.75 * r()) * (1.1 - 0.6 * f);
    shoot(SIDE / 2, SIDE * (1 - f), b, SIDE * 0.36 * (0.85 + 0.3 * r()), full * 0.34);
  }
}
var inkOf = (tint, nx, ny) => {
  const b = (v) => Math.round(255 * Math.min(1, Math.max(0, v)));
  return `rgb(${b(tint)},${b(0.5 + 0.5 * nx)},${b(0.5 + 0.5 * ny)})`;
};
var UP = Math.PI / 2;
var onward = ([x, y], a, long) => [x + Math.cos(a) * long, y - Math.sin(a) * long];
function boughOf(c, r, shoot) {
  c.strokeStyle = inkOf(0.3, 0, 0);
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(SIDE / 2, SIDE - 2);
  c.lineTo(SIDE / 2, SIDE * 0.2);
  c.stroke();
  for (let i = 0; i < 19; i++) {
    const f = 0.03 + 0.67 * i / 18;
    const b = UP + (i % 2 ? 1 : -1) * (0.35 + 0.75 * r()) * (1.1 - 0.6 * f);
    shoot([SIDE / 2, SIDE * (1 - f)], b, SIDE * 0.34 * (0.85 + 0.3 * r()));
  }
}
function drawCedar(c, layer) {
  const r = draws(layer + 1, 9);
  c.lineCap = "round";
  const cord = (p, a, bend, long, wide, ink) => {
    const [m, q] = [onward(p, a, 0.5 * long), onward(onward(p, a, 0.5 * long), a + bend, 0.5 * long)];
    c.strokeStyle = ink;
    c.lineWidth = wide;
    c.beginPath();
    c.moveTo(...p);
    c.quadraticCurveTo(...m, ...q);
    c.stroke();
  };
  const fan = (p, a, long) => {
    const [nx, ny] = [0.6 * (r() - 0.5), 0.6 * (r() - 0.5)];
    const deep = 0.22 + 0.3 * r();
    const wide = Math.max(1.3, 0.042 * long);
    cord(p, a, 0, long, 1.2 * wide, inkOf(deep * 0.8, nx, ny));
    const n = 7;
    for (let i = 0; i < n; i++) {
      const f = 0.1 + 0.86 * i / n;
      const side = i % 2 ? 1 : -1;
      const b = a + side * (0.78 - 0.25 * f);
      const reach = long * 0.46 * (1 - f) ** 0.7 * (0.8 + 0.4 * r());
      const from = onward(p, a, f * long);
      cord(from, b, -0.25 * side, reach, wide, inkOf(deep, nx, ny));
      for (let j = 1; j < 5; j++) {
        const g = j / 5;
        const turn = j % 2 ? 1 : -1;
        const ink = inkOf(deep + 0.3 * g + 0.35 * f + 0.12 * r(), nx + 0.15 * turn, ny);
        cord(onward(from, b, g * reach), b + 0.6 * turn, -0.2 * turn, reach * 0.42 * (1.15 - g), 0.95 * wide, ink);
      }
    }
  };
  const shoot = (p, a, long) => {
    cord(p, a, 0, 0.7 * long, Math.max(1, 0.012 * long), inkOf(0.25, 0, 0));
    for (let i = 0; i < 7; i++) {
      const f = 0.04 + 0.62 * i / 7;
      const b = a + (i % 2 ? 1 : -1) * (0.4 + 0.45 * r()) * (1.1 - 0.5 * f);
      fan(onward(p, a, f * long), b, long * (0.34 + 0.2 * r()) * (1.1 - 0.4 * f));
    }
    fan(onward(p, a, 0.5 * long), a, 0.48 * long);
  };
  if (layer % 4 < 2) shoot([SIDE / 2, SIDE - 2], UP, 0.98 * SIDE);
  else boughOf(c, r, shoot);
}
function drawBirch(c, layer) {
  const r = draws(layer + 1, 9);
  c.lineCap = "round";
  const line = (p, q, wide) => {
    c.strokeStyle = inkOf(0.3, 0, 0);
    c.lineWidth = wide;
    c.beginPath();
    c.moveTo(...p);
    c.lineTo(...q);
    c.stroke();
  };
  const leaf = (p, a, long, tint) => {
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
        const w = wide * (f < 0.34 ? Math.sin(UP * f / 0.34) ** 0.6 : 1 - ((f - 0.34) / 0.66) ** 1.55) * (i % 2 ? 1 : 0.9);
        c.lineTo(p[0] + dx * long * f + sx * w, p[1] + dy * long * f + sy * w);
      }
      c.closePath();
      c.fill();
    }
  };
  const twig = (p, a, long, one) => {
    line(p, onward(p, a, long), Math.max(1, 0.05 * one));
    const n = Math.max(3, Math.round(2.3 * long / one));
    for (let i = 0; i <= n; i++) {
      const b = a + (i === n ? 0 : (i % 2 ? 1 : -1) * (0.55 + 0.7 * r()));
      const from = onward(p, a, long * (i + 0.3 * r()) / n);
      const stalk = onward(from, b, 0.25 * one);
      line(from, stalk, 1);
      leaf(stalk, b + 0.4 * (r() - 0.5), one * (0.7 + 0.5 * r()), 0.5 + 0.5 * r());
    }
  };
  const shoot = (one) => (p, a, long) => {
    for (let i = 0; i < 6; i++) {
      const f = 0.1 + 0.7 * (i + 0.6 * (r() - 0.5)) / 6;
      const b = a + (i % 2 ? 1 : -1) * (0.5 + 0.4 * r());
      twig(onward(p, a, f * long), b, long * 0.4 * (1.1 - 0.5 * f), one);
    }
    twig(p, a, 0.84 * long, one);
  };
  const full = 0.115 * SIDE;
  if (layer % 4 < 2) shoot(full)([SIDE / 2, SIDE - 2], UP, 0.95 * SIDE);
  else boughOf(c, r, shoot(0.36 * full));
}
var SEEN_FROM = 0.04;
var tallEnough = (t) => t.height > SEEN_FROM * Math.hypot(...t.foot);
var crownOf = (t, size = 1) => {
  const deep = Math.max(0.05, (t.height - t.crownBase) / 2);
  const { crownTaper } = t.look;
  return [
    size * (t.crownBase + (1 - 0.2 * crownTaper) * deep),
    size * Math.max(0.05, (0.5 - 0.1 * crownTaper) * t.width),
    size * deep
  ];
};

// src/arising/radial.js
var columns;
var rings;
var du;
var r0;
var sea;
var clearance;
var blockSize = 16;
var blocks;
var heightCount;
var radiusStart;
var blockStart;
var sectorStart;
var gradientStart;
var horizonStart;
function readLayout(layout) {
  [columns, rings, r0, sea, clearance] = layout;
  du = 2 * Math.PI / columns;
  blocks = Math.ceil(rings / blockSize);
  heightCount = columns * (rings + 1);
  radiusStart = heightCount;
  blockStart = radiusStart + rings + 1;
  sectorStart = blockStart + columns * blocks;
  gradientStart = sectorStart + columns;
  horizonStart = gradientStart + 2 * heightCount;
}
var bins = 512;
var thresholds = Float64Array.from({ length: bins }, (_, i) => {
  const x = 2 * i / bins - 1;
  return 0.25 * x / (1 - Math.abs(x));
});

// src/arising/ground.js
var BINS = 1440;
var STEP = 2;
var REACH2 = 1024;
var FAR = 1.01;
var NEAR = Math.ceil(REACH2 / STEP);
var AT = Array.from({ length: NEAR + 140 }, (_, k) => k < NEAR ? (k + 1) * STEP : REACH2 * FAR ** (k + 1 - NEAR));
var MARGIN = 3e-3;
function ground(heights, eye, levels) {
  const rows = AT.map((d) => Math.min(Math.log1p(d / r0) / du, rings - 1e-6));
  function water(east, north) {
    if (!levels) return sea;
    const row = Math.min(rings, Math.round(Math.log1p(Math.hypot(east, north) / r0) / du));
    const column = (Math.round(Math.atan2(-north, east) / du) % columns + columns) % columns;
    return Math.max(sea, levels[row * columns + column]);
  }
  function heightAt(row, column) {
    const [i, j] = [Math.floor(row), Math.floor(column)];
    const [u, w] = [row - i, column - j];
    const [j0, j1] = [(j % columns + columns) % columns, ((j + 1) % columns + columns) % columns];
    const at = (r) => heights[r * columns + j0] * (1 - w) + heights[r * columns + j1] * w;
    return at(i) * (1 - u) + at(i + 1) * u;
  }
  function height(east, north) {
    const row = Math.min(Math.log1p(Math.hypot(east, north) / r0) / du, rings - 1e-6);
    return heightAt(row, Math.atan2(-north, east) / du);
  }
  const steepest = [];
  function steepestToward(b) {
    const rises = new Float32Array(AT.length);
    const column = -(b + 0.5) / BINS * (2 * Math.PI) / du;
    let most = Number.NEGATIVE_INFINITY;
    for (let k = 0; k < AT.length; k++) {
      rises[k] = most;
      if (AT[k] >= 3) most = Math.max(most, (heightAt(rows[k], column) - eye) / AT[k]);
    }
    return rises;
  }
  function hides(east, north, reach, top) {
    const away = Math.hypot(east, north);
    const near = away - reach;
    const beyond = Math.floor(Math.log(near / REACH2) / Math.log(FAR));
    const k = Math.min(AT.length - 1, near < REACH2 ? Math.floor(near / STEP) - 1 : NEAR - 1 + beyond);
    if (!(k >= 1)) return false;
    const rise = Math.max(top / Math.max(near, 1), top / (away + reach));
    const span = Math.ceil(reach / away / (2 * Math.PI) * BINS) + 1;
    const b0 = Math.floor(Math.atan2(north, east) / (2 * Math.PI) * BINS + BINS);
    for (let o = -span; o <= span; o++) {
      const b = ((b0 + o) % BINS + BINS) % BINS;
      steepest[b] ??= steepestToward(b);
      if (rise >= steepest[b][k] - MARGIN) return false;
    }
    return true;
  }
  return { eye, height, water, hides };
}

// src/arising/noise.js
var STREAM2 = {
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
  FIREFLY: 51
};
var NOISE = (
  /* wgsl */
  `
${Object.entries(STREAM2).map(([name, id]) => `const S_${name} = ${id}u;`).join("\n")}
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
fn vnoise(p: vec2f, salt: u32) -> f32 {
  let fl = floor(p);
  var f = p - fl;
  f = f * f * (3.0 - 2.0 * f);
  let i = vec2i(fl);
  return mix(mix(rand01(salt, vec3i(i, 0)), rand01(salt, vec3i(i + vec2i(1, 0), 0)), f.x),
    mix(rand01(salt, vec3i(i + vec2i(0, 1), 0)), rand01(salt, vec3i(i + vec2i(1, 1), 0)), f.x), f.y);
}
fn vnoise3(p: vec3f, salt: u32) -> f32 {
  let fl = floor(p);
  var f = p - fl;
  f = f * f * (3.0 - 2.0 * f);
  let i = vec3i(fl);
  let a = mix(mix(rand01(salt, i), rand01(salt, i + vec3i(1, 0, 0)), f.x),
    mix(rand01(salt, i + vec3i(0, 1, 0)), rand01(salt, i + vec3i(1, 1, 0)), f.x), f.y);
  let b = mix(mix(rand01(salt, i + vec3i(0, 0, 1)), rand01(salt, i + vec3i(1, 0, 1)), f.x),
    mix(rand01(salt, i + vec3i(0, 1, 1)), rand01(salt, i + vec3i(1, 1, 1)), f.x), f.y);
  return mix(a, b, f.z);
}
// the same noise (w) and its slope (xyz)
fn vnoise3Grad(p: vec3f, salt: u32) -> vec4f {
  let fl = floor(p);
  let f = p - fl;
  let u = f * f * (3.0 - 2.0 * f);
  let du = 6.0 * f * (1.0 - f);
  let i = vec3i(fl);
  var a: vec4f;   // the cell's corners, near and far in z
  var b: vec4f;
  for (var k = 0; k < 4; k++) {
    let c = i + vec3i(k & 1, k >> 1u, 0);
    a[k] = rand01(salt, c);
    b[k] = rand01(salt, c + vec3i(0, 0, 1));
  }
  let m = mix(a, b, u.z);
  let d = b - a;
  return vec4f(du.x * mix(m.y - m.x, m.w - m.z, u.y), du.y * mix(m.z - m.x, m.w - m.y, u.x),
    du.z * mix(mix(d.x, d.y, u.x), mix(d.z, d.w, u.x), u.y), mix(mix(m.x, m.y, u.x), mix(m.z, m.w, u.x), u.y));
}
// the share of a feature \`size\` metres wide that a sample \`footprint\` wide shows: whole at two footprints, none at one
fn resolved(size: f32, footprint: f32) -> f32 { return 1.0 - smoothstep(0.5, 1.0, footprint / size); }
`
);
var LATTICE = 256;
var LUMP = (
  /* wgsl */
  `
fn lump(p: vec2f) -> f32 {
  let i = floor(p);
  var f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return textureSampleLevel(lattice, smoothly, (i + f + 0.5) / ${LATTICE}.0, 0.0).r;
}`
);

// src/arising/bark-wgsl.js
var BARK_SIDE = 512;
var BARK_M2 = [0.8, 1.6];
var BARK = (
  /* wgsl */
  `${NOISE}
override which: u32 = 0;
struct Kind { ridges: vec4f, plates: vec4f, flakes: vec3f, grain: vec2f }
fn kindOf() -> Kind {
  if which == 0u { return Kind(vec4f(8, 3, 1.0, 0.2), vec4f(18, 19, 1.2, 0.26), vec3f(38, 44, 0.5), vec2f(60, 20)); }
  return Kind(vec4f(9, 2, 1.3, 0.3), vec4f(22, 11, 1.3, 0.34), vec3f(46, 30, 0.42), vec2f(90, 16));
}
fn saltOf(k: u32) -> u32 { return streamSalt(which * 16u + k, S_TREE_BARK); }
fn wrapped(c: vec2i, n: vec2i) -> vec3i { return vec3i(((c % n) + n) % n, 0); }
// noise that repeats after n cells
fn noiseAt(uv: vec2f, n: vec2f, k: u32) -> f32 {
  let p = uv * n;
  var f = fract(p);
  let c = vec2i(floor(p));
  let m = vec2i(n);
  let salt = saltOf(k);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(rand01(salt, wrapped(c, m)), rand01(salt, wrapped(c + vec2i(1, 0), m)), f.x),
    mix(rand01(salt, wrapped(c + vec2i(0, 1), m)), rand01(salt, wrapped(c + vec2i(1, 1), m)), f.x), f.y);
}
// plates that repeat after n: how far a place is from the crack round its own (0: in it), and the plate's number
fn plateAt(uv: vec2f, n: vec2f, k: u32) -> vec2f {
  let p = uv * n;
  let c = vec2i(floor(p));
  let salt = saltOf(k);
  var near = 9.0;
  var next = 9.0;
  var own = 0.0;
  for (var b = -1; b <= 1; b++) {
    for (var a = -1; a <= 1; a++) {
      let q = c + vec2i(a, b);
      let r = rand4(salt, wrapped(q, vec2i(n)));
      let d = length(vec2f(q) + r.xy - p);
      if d < near { next = near; near = d; own = r.z; } else { next = min(next, d); }
    }
  }
  return vec2f(next - near, own);
}
// marks across the birch, one to a cell at most: how far a place is inside one, 0 to 1. shape: half a cell's share it is
// long, how tall, how many cells have one, and how far its ends hang
fn marks(uv: vec2f, n: vec2f, shape: vec4f, k: u32) -> f32 {
  let p = uv * n;
  let c = vec2i(floor(p));
  let salt = saltOf(k);
  var most = 0.0;
  for (var b = -1; b <= 1; b++) {
    for (var a = -1; a <= 1; a++) {
      let q = c + vec2i(a, b);
      let r = rand4(salt, wrapped(q, vec2i(n)));
      if r.x > shape.z { continue; }
      let d = p - vec2f(q) - vec2f(0.5) - 0.7 * (r.yz - 0.5);
      let along = abs(d.x) / (shape.x * (0.3 + 0.7 * r.w));
      let over = abs(d.y + shape.w * abs(d.x)) / (shape.y * sqrt(max(1.0 - along * along, 0.0)) + 1e-4);
      most = max(most, (1.0 - smoothstep(0.6, 1.0, over)) * step(along, 1.0));
    }
  }
  return most;
}
// the cedar: long strips that lie along it, part and join; the furrows run where a stretched noise crosses its middle
fn strips(uv: vec2f) -> vec2f {
  let sway = vec2f(noiseAt(uv, vec2f(4.0, 3.0), 2u) - 0.5 + 0.35 * (noiseAt(uv, vec2f(9.0, 12.0), 3u) - 0.5), 0.0);
  let at = uv + 0.09 * sway;
  let wide = noiseAt(at, vec2f(20.0, 2.0), 0u);
  let fine = noiseAt(at, vec2f(48.0, 5.0), 1u);
  let thread = noiseAt(at, vec2f(120.0, 10.0), 4u);
  let furrow = smoothstep(0.02, 0.32, abs(wide - 0.5) * 2.0);
  let split = smoothstep(0.0, 0.3, abs(fine - 0.5) * 2.0);
  let high = (0.18 + 0.82 * furrow) * (0.55 + 0.45 * split) + 0.28 * (thread - 0.5);
  return vec2f(clamp(high, 0.0, 1.0), 0.45 * fine + 0.35 * noiseAt(uv, vec2f(12.0, 3.0), 5u) + 0.2 * thread);
}
// the birch: how high (black in its marks), and how much of the pink under its paper shows
fn paper(uv: vec2f) -> vec2f {
  let torn = vec2f(noiseAt(uv, vec2f(12.0, 20.0), 2u), noiseAt(uv, vec2f(9.0, 30.0), 3u)) - 0.5;
  let rough = noiseAt(uv, vec2f(40.0, 160.0), 0u);
  let at = uv + torn * vec2f(0.03, 0.006);
  // (fine short lines all over it, some longer; and where a limb was, a black scar whose ends hang)
  let short_ = marks(at, vec2f(13.0, 90.0), vec4f(0.42, 0.13, 0.5, 0.0), 4u);
  let long_ = marks(at, vec2f(4.0, 34.0), vec4f(0.5, 0.06, 0.34, 0.0), 5u);
  let scar = max(marks(at + 0.02 * vec2f(0.0, rough), vec2f(2.0, 5.0), vec4f(0.3, 0.12, 0.34, 0.5), 6u),
    0.8 * marks(at + 0.012 * vec2f(0.0, rough), vec2f(5.0, 14.0), vec4f(0.22, 0.16, 0.2, 0.3), 8u));
  // where a sheet has curled away: its edge stands up, and what is under it is pink
  let ragged = uv + torn * vec2f(0.10, 0.035);
  let curl = marks(ragged, vec2f(3.0, 6.0), vec4f(0.5, 0.26, 0.3, 0.1), 7u);
  let lip = marks(ragged - vec2f(0.012, 0.012), vec2f(3.0, 6.0), vec4f(0.5, 0.26, 0.3, 0.1), 7u);
  let high = 0.84 + 0.12 * rough - 0.3 * short_ - 0.42 * long_ - 0.85 * scar - 0.12 * curl + 0.14 * max(lip - curl, 0.0);
  return vec2f(clamp(high, 0.0, 1.0), curl * (1.0 - scar) * (0.6 + 0.4 * rough));
}
// how high the surface stands, and its colour's number
fn surface(uv: vec2f) -> vec2f {
  if which == 2u { return strips(uv); }
  if which == 3u { return paper(uv); }
  let kind = kindOf();
  let rough = noiseAt(uv, vec2f(60.0), 0u);
  let wide = noiseAt(uv, vec2f(5.0), 1u);
  let bend = vec2f(noiseAt(uv, vec2f(14.0, 10.0), 2u), noiseAt(uv, vec2f(14.0, 10.0), 3u)) - 0.5;
  let sway = vec2f(noiseAt(uv, vec2f(6.0, 8.0), 10u), noiseAt(uv, vec2f(6.0, 8.0), 11u)) - 0.5;
  let torn = 0.22 * (vec2f(rough, noiseAt(uv, vec2f(60.0), 4u)) - 0.5);
  let ridge = plateAt(uv + (kind.ridges.z * sway + 0.3 * bend + torn) / kind.ridges.xy, kind.ridges.xy, 12u);
  let by = (kind.plates.z * bend + torn) / kind.plates.xy;
  let plate = plateAt(uv + by, kind.plates.xy, 5u);
  let flake = plateAt(uv + 0.6 * by, kind.flakes.xy, 6u);
  // the furrows between the ridges go deepest; a ridge is rounded
  let furrow = smoothstep(0.0, kind.ridges.w * (0.7 + 0.6 * wide), ridge.x);
  // a crack across a ridge is deep here and closes there: a plate runs on into the next
  let open = 0.35 + 0.65 * smoothstep(0.3, 0.62, noiseAt(uv, vec2f(16.0, 14.0), 7u));
  let top = 1.0 - open * (1.0 - smoothstep(0.0, kind.plates.w, plate.x));
  // a plate is a pile of flakes: each ends in a small step
  let pile = 1.0 - kind.flakes.z * (0.7 * flake.y + 0.3 * (1.0 - smoothstep(0.0, 0.25, flake.x)));
  let h = (0.15 + 0.85 * furrow) * (0.42 + 0.58 * top) * pile * (0.75 + 0.25 * plate.y)
    + 0.10 * (noiseAt(uv, kind.grain, 8u) - 0.5) + 0.10 * (noiseAt(uv, vec2f(150.0, 170.0), 9u) - 0.5);
  return vec2f(clamp(h * 1.12, 0.0, 1.0), 0.4 * plate.y + 0.35 * flake.y + 0.25 * rough);
}
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let uv = at.xy / ${BARK_SIDE}.0;
  let e = 1.0 / ${BARK_SIDE}.0;
  let rise = vec2f(surface(uv + vec2f(e, 0.0)).x - surface(uv - vec2f(e, 0.0)).x,
    surface(uv + vec2f(0.0, e)).x - surface(uv - vec2f(0.0, e)).x);
  let slope = rise * array(0.03, 0.03, 0.016, 0.004)[which] / (2.0 * e * vec2f(${BARK_M2[0]}, ${BARK_M2[1]}));   // (how deep the cracks go, metres)
  return vec4f(0.5 - 0.5 * slope / sqrt(1.0 + dot(slope, slope)), surface(uv));
}`
);

// src/arising/mist.js
var SHELLS = 12;
var FIRST = 5;
var GROWS = 1.85;
var MIST = (
  /* wgsl */
  `${LUMP}
fn mistSwirl(p: vec2f, footprint: f32) -> f32 {
  return mix(0.5, lump(p / 90.0), resolved(90.0, footprint)) * 0.5
    + mix(0.5, lump(p / 31.0 + vec2f(75.2, 31.7)), resolved(31.0, footprint)) * 0.3
    + mix(0.5, lump(p / 9.0 + vec2f(151.0, 89.0)), resolved(9.0, footprint)) * 0.2;
}
/** how far the wind has taken it: half as fast as it blows */
fn mistMoved() -> vec2f { return 0.5 * windGone() * normalize(windAt(vec3f(0.0), 1e6).xz + vec2f(1e-6, 0.0)); }
/** how many times its own thinning height over its top the last of it is: a three thousandth is left */
const MIST_ENDS = 5.5;
/** how much of the light a metre of it takes there */
fn mistAt(at: vec3f, land: f32, moved: vec2f, footprint: f32) -> f32 {
  // it lies on the land, deeper in a hollow, and its top rises and falls; under it the fog is even, over it it thins
  let hollow = exp(-max(land - 4.0, 0.0) / 22.0);
  // the deepest it can be there, whatever its swirls: where even that holds next to none they are not worked out
  let most = (10.0 + 3.0 * mistNow()) * hollow;
  if most < 0.3 || at.y - max(land + most, -3.0) > MIST_ENDS * (0.7 + 0.35 * most) { return 0.0; }
  let n = mistSwirl(at.xz - moved + vec2f(0.6 * at.y), footprint);
  let deep = (1.0 + 9.0 * n * n + 3.0 * mistNow()) * hollow;
  let high = at.y - max(land + deep, -9.0 + 6.0 * n);
  return 0.016 * mistNow() * exp(-max(high, 0.0) / (0.7 + 0.35 * deep))
    * smoothstep(0.12, 0.6, n + 0.35 * mistNow()) * smoothstep(0.3, 2.5, deep);
}
/** the land under each place along one ray */
struct Under { azimuth: TerrainAzimuth, flat_: f32 }
fn underRay(way: vec3f) -> Under { return Under(terrainAzimuth(way.xz), length(way.xz)); }
fn landUnder(u: Under, d: f32) -> f32 {
  // (the height alone, straight from the grid: the rings go out evenly by this logarithm)
  let row = min(log(1.0 + d * u.flat_ / terrainR0) / terrainDu, f32(terrainRings) - 0.001);
  let i = u32(row);
  return max(mix(terrainRing(i, u.azimuth), terrainRing(i + 1u, u.azimuth), fract(row)), terrainSea);
}
/** the light it scatters: the sky's from all round, and the sun's, most of it onward */
fn mistLight(at: vec3f) -> vec3f {
  let onward = 0.16 + 0.9 * pow(max(dot(normalize(at), lightWay()), 0.0), 8.0);
  let colour = fill_evaluate(vec3f(0.0, 1.0, 0.0)) * 0.85 + direct_evaluate(vec3f(0.0)) * onward * 0.55;
  // (so near, the air before it is nothing that shows)
  if dot(at, at) < 2500.0 { return byNight(colour); }
  return weathered(colour, at);
}
/** all of it before a place: its light, and the share it hides */
fn mistBefore(at: vec3f) -> vec4f {
  let way = normalize(at);
  // (none lies so high up)
  let far = min(length(at), select(1e9, 60.0 / way.y, way.y > 0.0));
  if mistNow() <= 0.0 || far <= ${FIRST}.0 { return vec4f(0.0); }
  let moved = mistMoved();
  let many = log(far / ${FIRST}.0);
  let under = underRay(way);
  var thick = 0.0;
  for (var i = 0; i < 8; i++) {
    let d = ${FIRST}.0 * exp(many * (f32(i) + 0.5) / 8.0);
    thick += mistAt(way * d, landUnder(under, d), moved, pixelSize() * d) * d * many / 8.0;
  }
  return vec4f(mistLight(0.6 * at), 1.0 - exp(-thick));
}`
);
var SHELL = (
  /* wgsl */
  `
@group(1) @binding(0) var ground: texture_2d<f32>;
@group(1) @binding(1) var lattice: texture_2d<f32>;
@group(1) @binding(2) var smoothly: sampler;
struct Shell { @builtin(position) clip: vec4f, @location(0) @interpolate(flat) from_: f32, @location(1) @interpolate(flat) moved: vec2f }
@vertex fn mist_vs(@builtin(vertex_index) i: u32, @builtin(instance_index) shell: u32) -> Shell {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  // the farthest first
  let from_ = ${FIRST}.0 * pow(${GROWS}, f32(${SHELLS - 1}u - shell));
  return Shell(vec4f(xy[i], from_ / (from_ + 50.0), 1.0), from_, mistMoved());
}
@fragment fn mist_fs(s: Shell) -> @location(0) vec4f {
  let way = rayOf(s.clip.xy);
  let hit = abs(textureLoad(ground, vec2i(s.clip.xy), 0).x);
  let long = min(s.from_ * ${GROWS}, select(hit, 1e9, hit == 0.0)) - s.from_;
  // (nothing so high up holds any)
  if long <= 0.0 || min(way.y * s.from_, way.y * (s.from_ + long)) > 60.0 { return vec4f(0.0); }
  // each pixel looks at its own share of a step, so that no step is seen as an edge
  let start = fract(52.9829189 * fract(0.06711056 * s.clip.x + 0.00583715 * s.clip.y));
  let under = underRay(way);
  // (its least swirl is 9 m wide)
  let looks = clamp(i32(ceil(long / 5.0)), 1, 3);
  var thick = 0.0;
  for (var i = 0; i < looks; i++) {
    let d = s.from_ + long * (f32(i) + start) / f32(looks);
    thick += mistAt(way * d, landUnder(under, d), s.moved, pixelSize() * d);
  }
  let there = 1.0 - exp(-thick / f32(looks) * long);
  if there < 0.002 { return vec4f(0.0); }
  return vec4f(shown(mistLight(way * (s.from_ + 0.5 * long))) * there, there);
}`
);

// src/arising/plant-looks.js
var MATTERS = 4;
var ROW = 4 * (4 * MATTERS + 1);
var MOST2 = Math.floor(65536 / (4 * ROW));

// src/arising/plants-wgsl.js
var NOBODY = 4294967295;
var PLANT = (
  /* wgsl */
  `
struct Plant { foot: vec3f, height: f32, crown: vec4f, stem: vec4f }   // the crown: its middle over the foot, its radii, its look; the stem: its radius, 1 if it is drawn, the share of its leaves that are out, how tall it has grown (1: all it will)
fn turned(v: vec3f) -> vec3f { return vec3f(v.x, v.y, -v.z); }
// how much of the light a metre of crown takes (a wide crown is thinner stuff than a narrow one)
fn crownTakes(radii: vec3f) -> f32 { return min(0.5, 1.2 / radii.x); }
// the metres of a crown (an ellipsoid: its radii) a ray from p, measured from the crown's middle, goes through
fn crownAhead(p: vec3f, way: vec3f, radii: vec3f) -> f32 {
  let e = p / radii;
  let l = way / radii;
  let a = dot(l, l);
  let b = dot(e, l);
  let d2 = b * b - a * (dot(e, e) - 1.0);
  if d2 <= 0.0 { return 0.0; }
  let d = sqrt(d2);
  return max(0.0, (d - b) / a) - max(0.0, (-d - b) / a);
}`
);
var SHADE_WGSL = (
  /* wgsl */
  `${NOISE}${PLANT}
@group(1) @binding(0) var<storage, read> plants: array<Plant>;
/** a plant as tall as it has grown, its crown and its trunk with it */
fn grownPlant(number: u32) -> Plant {
  var plant = plants[number];
  let t = max(plant.stem.w, 0.001);
  plant.height *= t;
  plant.crown = vec4f(plant.crown.xyz * t, plant.crown.w);
  plant.stem.x *= t;
  return plant;
}
struct Shade { @builtin(position) at: vec4f, @location(0) @interpolate(flat) plant: u32 }
@vertex fn vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Shade {
  let plant = grownPlant(number);
  let foot = turned(plant.foot).xz;
  let hidden = vec4f(2.0, 2.0, 2.0, 1.0);
  return Shade(select(boxOf(foot, plant.crown.y + 0.5, plant.height, id), hidden, plant.stem.y == 0.0 || plant.stem.w <= 0.0), number);
}
@fragment fn fs(v: Shade) -> @location(0) vec4f {
  let texel = floor(v.at.xy);
  let plant = grownPlant(v.plant);
  let size = texelAt(texel);
  let l = turned(sun.xyz);
  let p = turned(groundOf(texel)) - plant.foot;
  let around = p - vec3f(0.0, plant.crown.x, 0.0);
  let radii = plant.crown.yzy;
  // (the box knows no slope: ground far over or under the foot is met where it is)
  let metres = crownAhead(around, l, radii);
  var past = 1.0;
  if metres > 0.0 {
    // where the ray goes through the crown's middle, across the light: the gaps there move with the light
    let at = around - l * dot(around, l);
    let ax = normalize(cross(l, vec3f(0.0, 0.0, 1.0)));
    let q = vec2f(dot(at, ax), dot(at, cross(l, ax)));
    let salt = streamSalt(u32(abs(plant.foot.x * 64.0)), S_TREE_SHADE);
    var gaps = 0.65 * vnoise(q * 1.7, salt) + 0.35 * vnoise(q * 4.3, salt);
    gaps = mix(0.5, gaps, 1.0 - smoothstep(0.2, 0.6, size));
    past = exp(-crownTakes(radii) * mix(0.18, 1.0, plant.stem.z) * metres * 2.2 * smoothstep(0.1, 0.9, gaps));
  }
  let level = max(length(l.xz), 1e-3);
  let way = l.xz / level;
  let along = dot(-p.xz, way);
  let aside = abs(dot(-p.xz, vec2f(-way.y, way.x)));
  let stem = plant.stem.x;
  if along > -stem && p.y + along * l.y / level < plant.height {
    let soft = 0.5 * size + 0.0047 * max(along, 0.0) / level;
    past *= 1.0 - min(1.0, stem / soft) * (1.0 - smoothstep(max(stem - soft, 0.0), stem + soft, aside));
  }
  return vec4f(past);
}`
);
var SWAY = (
  /* wgsl */
  `
struct Swing { by: vec4f, turn: vec4f }   // how far what it grows from carries its base, and how high (y) its trunk holds it; its own turn
`
);
var SWAY_WGSL = (
  /* wgsl */
  `${PLANT}${SWAY}
@group(1) @binding(0) var<storage, read> plants: array<Plant>;
@group(1) @binding(1) var<storage, read> limbs: array<vec4f>;    // its base; 64 x (limbs back to its parent) + length
@group(1) @binding(2) var<storage, read> owners: array<u32>;     // each limb's plant; ${NOBODY}: nothing shows it
@group(1) @binding(3) var<storage, read_write> winds: array<vec2f>;
@group(1) @binding(4) var<storage, read_write> swings: array<Swing>;
fn bends(long_: f32, phase: f32, w: vec2f) -> vec3f {
  let beat = clock() * 5.0 * pow(long_, -0.6) + phase;
  let rise = 0.6 + 0.4 * sin(0.31 * beat + 2.0 * phase);
  let swing = vec3f(sin(beat), 0.8 * sin(beat * 0.77 + 1.0), sin(beat * 0.91 + 2.0));
  return 0.0065 * pow(long_, -0.7) * (0.6 * vec3f(w.y, 0.0, -w.x) + 0.8 * length(w) * rise * swing);
}
@compute @workgroup_size(64) fn winds_cs(@builtin(global_invocation_id) id: vec3u) {
  if id.x >= arrayLength(&plants) { return; }
  let blown = windAt(turned(plants[id.x].foot), 2.0);
  winds[id.x] = vec2f(blown.x, -blown.z);
}
fn turnOf(limb: i32, plant: u32) -> vec3f {
  let l = limbs[limb].w;
  return bends(l - 64.0 * floor(l / 64.0), fract(f32(limb) * 0.618034) * 6.283, winds[plant]);
}
@compute @workgroup_size(64) fn swings_cs(@builtin(global_invocation_id) id: vec3u) {
  if id.x >= arrayLength(&owners) { return; }
  let plant = owners[id.x];
  if plant == ${NOBODY}u { return; }
  var limb = i32(id.x);
  var p = limbs[limb].xyz;
  var back = i32(floor(limbs[limb].w / 64.0));
  var by = vec3f(0.0);
  for (var i = 1; i < 12 && back > 0; i++) {
    limb -= back;
    let l = limbs[limb];
    back = i32(floor(l.w / 64.0));
    let r = p - l.xyz;
    by += cross(turnOf(limb, plant), r) * min(length(r) / (l.w - 64.0 * f32(back)), 1.5);
    p = l.xyz;
  }
  swings[id.x] = Swing(vec4f(by, p.y), vec4f(turnOf(i32(id.x), plant), 0.0));
}`
);
var LIT = (
  /* wgsl */
  `
// Packed small: half a million may be in view (looking wide over the forest), and a phone has little room. What a leaf's
// pixels read is look and light alone: a tree is many leaves deep, and each read counts.
struct Lit {
  a: vec3f,       // one end, from the Eye
  way: u32,       // in halves: from it to the other, x and y
  rest: u32,      // in halves: the way's z; foliage: a pixel's size there; wood, in bytes: where in the bark's picture it starts
  widths: u32,    // in halves: half its width at each end as it is drawn
  sideA: u32,     // the way across it at each end (wayIn)
  sideB: u32,     // (foliage: how far its middle is from the Eye, in the order they are listed)
  // first 32 x its bark's picture + its own picture + 2, and 128 x (wood: its plant; foliage: its share of a pixel, of 65535);
  // wood: its colour (paintIn), the air before it, and metres over the plant's foot at a and up its strand, each / 64;
  // foliage: how it lies (threeIn: toward the sun, up, and its length)
  look: vec4u,
  // colours; wood: the sun's light at each end, the sky's at each;
  // foliage: what it shows of the sun's, of the sky's, what of the sun's it lets through, and the air before it
  light: vec4u,
}
fn wayOf(piece: u32) -> vec3f { return vec3f(unpack2x16float(lit[piece].way), unpack2x16float(lit[piece].rest).x); }
// a colour in one word: nine bits each, with one power of two between them
fn paintIn(c: vec3f) -> u32 {
  let high = clamp(max(c.x, max(c.y, c.z)), 1e-6, 60000.0);
  let power = clamp(floor(log2(high)) + 1.0, -15.0, 16.0);
  let n = vec3u(clamp(c * exp2(9.0 - power) + 0.5, vec3f(0.0), vec3f(511.0)));
  return n.x | (n.y << 9u) | (n.z << 18u) | (u32(power + 15.0) << 27u);
}
fn paintOut(p: u32) -> vec3f {
  return vec3f(vec3u(p, p >> 9u, p >> 18u) & vec3u(511u)) * exp2(f32(p >> 27u) - 24.0);
}
/** Three numbers of at most LIES_MOST either way, ten bits each. */
const LIES_MOST = 1.33;
fn threeIn(v: vec3f) -> u32 {
  let n = vec3u(clamp(v * (511.0 / LIES_MOST) + 511.5, vec3f(0.0), vec3f(1022.0)));
  return n.x | (n.y << 10u) | (n.z << 20u);
}
fn threeOut(p: u32) -> vec3f { return (vec3f(vec3u(p, p >> 10u, p >> 20u) & vec3u(1023u)) - 511.0) * (LIES_MOST / 511.0); }
fn folded(e: vec2f) -> vec2f { return (1.0 - abs(e.yx)) * select(vec2f(-1.0), vec2f(1.0), e >= vec2f(0.0)); }
fn wayIn(d: vec3f) -> u32 {
  let e = d.xz / (abs(d.x) + abs(d.y) + abs(d.z));
  return pack2x16snorm(select(folded(e), e, d.y >= 0.0));
}
fn wayOut(p: u32) -> vec3f {
  let e = unpack2x16snorm(p);
  let y = 1.0 - abs(e.x) - abs(e.y);
  let q = select(folded(e), e, y >= 0.0);
  return normalize(vec3f(q.x, y, q.y));
}`
);
var LEAF_HIDES = 12;
var PLANTS_WGSL = (
  /* wgsl */
  `${NOISE}${LIT}
@group(1) @binding(0) var<storage, read> lit: array<Lit>;
@group(1) @binding(1) var foliage: texture_2d_array<f32>;
@group(1) @binding(2) var bark: texture_2d_array<f32>;
@group(1) @binding(3) var smoothly: sampler;
@group(1) @binding(4) var repeating: sampler;
@group(1) @binding(5) var<uniform> outline: array<vec4f, 64>;   // two corners each, eight a picture
@group(1) @binding(6) var<storage, read> places: array<u32>;    // where each piece of wood is among the lit
fn turned(v: vec3f) -> vec3f { return vec3f(v.x, v.y, -v.z); }

struct Corner {
  @builtin(position) @invariant position: vec4f,
  @location(0) at: vec3f,                        // foliage: in its picture; wood: across (metres), up the plant; how far from end a to end b
  @location(1) @interpolate(flat) piece: u32,
  @location(2) @interpolate(flat) picture: i32,  // (given, for a pixel to have it before it reads the piece)
}
/** A leaf is all at one depth, its middle's: the pieces are listed by that, so a leaf hides only what it would be painted
 * over (lit_cs keeps that order in the wind). By the depth of each pixel two that cross hid parts of each other against that order, in specks. */
fn leafDepth(number: u32) -> f32 {
  let far = bitcast<f32>(lit[number].sideB);
  return far / (far + 50.0);   // (clipOf)
}
fn pictureOf(number: u32) -> i32 { return i32(lit[number].look.x & 31u) - 2; }
fn outlineAt(picture: i32, id: u32) -> vec2f {
  let two = outline[4u * u32(picture) + id / 2u];
  return select(two.zw, two.xy, (id & 1u) == 0u);
}
/** A leaf's square is half empty, so where leaves are some pixels wide each is drawn in its picture's outline, eight corners
 * for a strip (plant-pieces.ts, outlineOf), let out by what the picture's smaller sizes blur. (As
 * clipOf leaves no depth to divide by, a picture is stretched flat over each triangle: eight corners follow it closer.) */
fn leafCorner(id: u32, number: u32) -> Corner {
  let l = &lit[number];
  let picture = pictureOf(number);
  if picture < 0 { return cornerOf(min(id, 3u), number); }
  let way = wayOf(number);
  let a = (*l).a;
  let wide = unpack2x16float((*l).widths).x;
  let ray = normalize(a + 0.5 * way);
  let small = min(2.0 * wide, length(way - ray * dot(way, ray))) / unpack2x16float((*l).rest).y;   // its shorter side, in pixels
  let from_ = outlineAt(picture, id) - 0.5;
  let uv = clamp(from_ + sign(from_) * 2.5 / max(small, 1.0), vec2f(-0.5), vec2f(0.5)) + 0.5;
  let at = a + way * (1.0 - uv.y) + wayOut((*l).sideA) * (2.0 * uv.x - 1.0) * wide;
  var clip = clipOf(turned(at));
  if clip.z < 1.0 { clip.z = leafDepth(number); }
  return Corner(clip, vec3f(uv, 1.0 - uv.y), number, picture);
}
@vertex fn leaf_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Corner { return leafCorner(id, number); }
fn cornerOf(id: u32, number: u32) -> Corner {
  let c = vec2f(select(1.0, -1.0, (id & 1u) == 0u), f32(id >> 1u));
  let l = &lit[number];
  let way = wayOf(number);
  let end = (*l).a + way * c.y;
  let wide = unpack2x16float((*l).widths)[id >> 1u];
  let picture = pictureOf(number);
  let side = wayOut(select((*l).sideB, (*l).sideA, c.y < 0.5 || picture >= 0));
  var across = c.x * wide;
  var uv = vec2f(0.5 + 0.5 * c.x, 1.0 - c.y);
  if picture < 0 {
    let px = pixelSize() * length((*l).a + 0.5 * way);
    across = c.x * (max(wide, 0.5 * px) + 0.5 * px);
    let up = 64.0 * unpack2x16snorm((*l).look.w);
    uv = vec2f(across, select(up.y + c.y * length(way), up.x + c.y * way.y, picture == -2));
  }
  var clip = clipOf(turned(end + side * across));
  if picture >= 0 && clip.z < 1.0 { clip.z = leafDepth(number); }
  return Corner(clip, vec3f(uv, c.y), number, picture);
}
@vertex fn vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Corner { return cornerOf(id, number); }
@vertex fn wood_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) k: u32) -> Corner { return cornerOf(id, places[k]); }
// What hides the leaves behind it: the depth of a leaf where it is whole, laid down before any leaf is lit. A tree is many
// leaves deep, and each was lit and then painted over. Only for leaves some pixels wide: a small one is whole nowhere.
@vertex fn hiding_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Corner {
  let l = &lit[number];
  let small = unpack2x16float((*l).widths).x < ${LEAF_HIDES}.0 * unpack2x16float((*l).rest).y;
  if small || pictureOf(number) < 0 { return Corner(vec4f(2.0, 2.0, 2.0, 1.0), vec3f(0.0), number, 0); }
  return leafCorner(id, number);
}
@fragment fn hiding(c: Corner) -> @location(0) vec4f {
  if textureSample(foliage, smoothly, c.at.xy, c.picture).a < WHOLE { discard; }
  return vec4f(0.0);   // (never written: the pipeline takes its depth alone, but Safari wants a colour)
}
/** what a pixel of wood reads of its piece */
struct Seen {
  uv: vec2f,
  picture: i32,
  tint: vec3f,
  widths: vec3f,       // half its width, a pixel, the share of it that is there
  sun: vec3f,          // both lights as they are after the air between, and the air's own
  sky: vec3f,
  air: vec3f,
  side: vec3f,
  up: vec3f,
  toEye: vec3f,
  skin: vec4f,         // where in the bark's picture it starts, which one, its number
  high: f32,           // metres over the plant's foot
}
fn seenAt(c: Corner) -> Seen {
  let l = &lit[c.piece];
  let t = c.at.z;
  let way = wayOf(c.piece);
  let look = (*l).look;
  let light = (*l).light;
  var v: Seen;
  v.uv = c.at.xy;
  v.picture = c.picture;
  v.tint = paintOut(look.y);
  v.sun = mix(paintOut(light.x), paintOut(light.y), t);
  v.sky = mix(paintOut(light.z), paintOut(light.w), t);
  v.air = paintOut(look.z);
  v.side = mix(wayOut((*l).sideA), wayOut((*l).sideB), t);
  let at = (*l).a + way * t;
  v.toEye = -normalize(at);
  v.up = cross(v.toEye, v.side);
  let px = pixelSize() * length((*l).a + 0.5 * way);
  let ends = unpack2x16float((*l).widths);
  let wide = mix(ends.x, ends.y, t);
  let least = max(wide, 0.5 * px);
  v.widths = vec3f(least, px, wide / least);
  v.high = 64.0 * unpack2x16snorm(look.w).x + t * way.y;
  v.skin = vec4f(unpack4x8unorm((*l).rest).zw, f32((look.x >> 5u) & 3u), f32(look.x >> 7u));
  return v;
}
// what is so much a leaf's is wholly its: what is behind it is not drawn
const WHOLE = 0.9;
// what a leaf shows: its light, and the share of the pixel it covers (it is lit alike all over, and lies one way: lit_cs)
fn leafSeen(piece: u32, texel: vec4f) -> vec4f {
  let look = lit[piece].look;
  let share = min(texel.a / WHOLE, 1.0) * f32(look.x >> 7u) / 65535.0;
  if share < 0.004 { return vec4f(0.0); }
  let light = lit[piece].light;
  let t = texel.rgb / max(texel.a, 1e-4);
  let f = vec3f(t.gb * 2.0 - 1.0, 1.0);
  let long = threeOut(look.w);
  let unit = inverseSqrt(max(0.64 * dot(f.xy, f.xy) + 2.0 * dot(f.xy, long.xy) + long.z, 1e-3));
  let face = dot(f, threeOut(look.y)) * unit;
  let up = dot(f, threeOut(look.z)) * unit;
  let col = (0.45 + 0.9 * t.r) * (paintOut(light.x) * max(0.85 * face + 0.15, 0.0) + paintOut(light.y) * (0.85 + 0.3 * up))
    + paintOut(light.z) * t.r * (0.6 - 0.4 * face);
  return vec4f(finished(col, paintOut(light.w)), share);
}
fn woodShare(v: Seen) -> f32 {
  var rim = v.widths.x;
  if v.picture == -1 && v.widths.x > 4.0 * v.widths.y {
    // its outline is the bark's: in at the furrows, out at the plates
    let q = vec2f(sign(v.uv.x) * 1.5708 * v.widths.x, v.uv.y) / vec2f(${BARK_M2[0]}, ${BARK_M2[1]});
    rim -= min(0.03, 0.14 * v.widths.x) * (1.0 - textureSampleLevel(bark, repeating, q + v.skin.xy, i32(v.skin.z), 2.0).z);
  }
  return clamp((rim - abs(v.uv.x)) / v.widths.y + 0.5, 0.0, 1.0) * v.widths.z;
}
fn woodSeen(v: Seen, skin: vec4f, closer: vec4f) -> vec3f {
  let sunward = turned(lightWay());
  let x = clamp(v.uv.x / v.widths.x, -1.0, 1.0);
  let round_ = sqrt(max(1.0 - x * x, 0.0));
  var n = normalize(normalize(v.side) * x + normalize(v.toEye) * round_);
  if v.picture == -2 {
    // a blade is thin: what does not light its face comes through it (low in the clump the others shade it)
    return v.tint * smoothstep(-0.9, 1.3, v.uv.y)
      * (v.sun * (0.35 + 0.5 * abs(dot(n, sunward))) + v.sky * (0.85 + 0.25 * n.y));
  }
  // bark: its ridges, plates and cracks, lit by the way they face (bark-wgsl.js)
  let q = vec2f(asin(x) * v.widths.x, v.uv.y);
  let f = (skin.xy - 0.5) * 2.0 + (closer.xy - 0.5) * 0.7;
  let high = skin.z;
  let stout = smoothstep(0.02, 0.12, v.widths.x);
  let along = normalize(v.up);
  let about = normalize(v.side) * round_ - normalize(v.toEye) * x;
  n = normalize(n * 0.75 + (about * f.x + along * f.y) * mix(0.6, 1.15, stout));
  // grey plates, some paler, rust where they have flaked, near black in the furrows; lichen, and moss low down
  let salt = streamSalt(u32(v.skin.w), S_TREE_BARK);
  let patch_ = vnoise(q * vec2f(5.0, 3.2) + 9.0, salt);
  let tone = skin.w + 0.5 * (closer.w - 0.5);
  if v.skin.z > 2.5 {
    // a birch: chalk white, black in its marks, pink where a sheet has curled away; greyer and rough at its foot, and
    // its young wood brown
    var paper = mix(vec3f(0.04, 0.034, 0.03), v.tint * (0.86 + 0.28 * patch_), smoothstep(0.2, 0.75, high));
    paper = mix(paper, vec3f(0.54, 0.35, 0.25), 0.75 * skin.w);
    let old = 1.0 - smoothstep(0.1, 1.0, v.high + 1.3 * (patch_ - 0.5));
    paper = mix(paper, vec3f(0.085, 0.072, 0.062) * (0.5 + closer.z), 0.4 * old * stout);
    paper = mix(vec3f(0.095, 0.062, 0.045), paper, smoothstep(0.014, 0.042, v.widths.x));
    return paper * (v.sun * max(dot(n, sunward), 0.0) + v.sky * (0.85 + 0.25 * n.y));
  }
  // (the pine's flakes and the cedar's are the redder)
  let rust = select(vec3f(0.150, 0.112, 0.076), vec3f(0.200, 0.112, 0.074), v.skin.z != 1.0);
  var col = v.tint * (0.66 + 0.7 * skin.w);
  col = mix(col, rust, 0.7 * smoothstep(0.52, 0.8, tone) * (1.0 - smoothstep(0.45, 0.75, high)));
  col *= 0.6 + 0.8 * closer.z;
  let lichen = smoothstep(0.5, 0.72, patch_ + 0.35 * (closer.z - 0.5)) * smoothstep(0.4, 0.7, high);
  col = mix(col, vec3f(0.255, 0.275, 0.240), 0.5 * lichen * stout);
  let moss = (1.0 - smoothstep(0.0, 0.75, v.high + 1.1 * (patch_ - 0.5))) * smoothstep(0.1, 0.8, n.y + 0.9 * patch_);
  col = mix(col, vec3f(0.125, 0.140, 0.016) * (0.6 + 0.8 * closer.z), 0.85 * moss * stout);
  col *= mix(vec3f(0.22, 0.170, 0.135), vec3f(1.12), smoothstep(0.05, 0.62, high));
  return col * (v.sun * max(dot(n, sunward), 0.0) + v.sky * (0.85 + 0.25 * n.y));
}
struct Skin { skin: vec4f, closer: vec4f }
const BARK_SHARP = 0.6155722;   // 2^-0.7: the bark is read a little finer than its pixels
fn barkAt(v: Seen) -> vec2f {
  let q = vec2f(asin(clamp(v.uv.x / max(v.widths.x, 1e-6), -1.0, 1.0)) * v.widths.x, v.uv.y);
  return q / vec2f(${BARK_M2[0]}, ${BARK_M2[1]}) + v.skin.xy;
}
@diagnostic(off, derivative_uniformity) fn skinOf(v: Seen) -> Skin {
  let at = barkAt(v);
  let which = i32(v.skin.z);
  return Skin(textureSampleBias(bark, repeating, at, which, -0.7), textureSample(bark, repeating, at * 3.3 + 0.37, which));
}
fn finished(col: vec3f, air: vec3f) -> vec3f { return shown(byNight(col) + air); }
// the solid wood, which hides what is behind it; its edges and its thin twigs are blended after
@fragment fn solid(c: Corner) -> @location(0) vec4f {
  let v = seenAt(c);
  let s = skinOf(v);
  if woodShare(v) <= 0.99 { discard; return vec4f(0.0); }
  return vec4f(finished(woodSeen(v, s.skin, s.closer), v.air), 1.0);
}
// (it blends and writes no depth, so a pixel with nothing to show gives nothing and stops there: a good part of a leaf's
// square is empty. Leaf or wood is the same over a whole piece, so a texture read behind that branch has its neighbours)
@fragment @diagnostic(off, derivative_uniformity) fn blended(c: Corner) -> @location(0) vec4f {
  var col: vec3f;
  var share: f32;
  if c.picture >= 0 {
    let texel = textureSample(foliage, smoothly, c.at.xy, c.picture);
    if texel.a < 0.004 { return vec4f(0.0); }
    let seen = leafSeen(c.piece, texel);
    share = seen.a;
    col = seen.rgb;
  } else {
    let v = seenAt(c);
    let on = barkAt(v);
    let x = dpdx(on);
    let y = dpdy(on);
    share = woodShare(v);
    // (what is whole is drawn already: only an edge or a thin twig goes on)
    if share > 0.99 || share < 0.004 { return vec4f(0.0); }
    let which = i32(v.skin.z);
    let s = Skin(textureSampleGrad(bark, repeating, on, which, x * BARK_SHARP, y * BARK_SHARP),
      textureSampleGrad(bark, repeating, on * 3.3 + 0.37, which, x * 3.3, y * 3.3));
    col = finished(woodSeen(v, s.skin, s.closer), v.air);
  }
  return vec4f(col * share, share);
}`
);

// src/arising/standing.ts
var withLooks = (plants, looks) => plants.map((one) => ({ ...one, given: one.given ?? {}, look: looks[one.look], looks: one.look }));
function suits(p, h, level, height) {
  const { x, z } = p;
  const s = Math.max(1, 0.02 * Math.hypot(x, z));
  const steep = Math.hypot(height(x + s, z) - height(x - s, z), height(x, z + s) - height(x, z - s));
  if (steep >= 2 * s) return false;
  const over = h - level;
  return over > p.look.aboveWater[0] && over < p.look.aboveWater[1];
}
function standing(plants, land) {
  const height = (x, z) => land.height(x, -z);
  const out = [];
  for (const p of plants) {
    const { x, z } = p;
    const h = height(x, z);
    const level = land.water(x, -z);
    if (!p.written && !suits(p, h, level, height)) continue;
    const foot = p.look.aboveWater[0] < 0 ? Math.max(h, level - 0.04) : h;
    out.push({
      ...p,
      foot: [x, foot - land.eye, z],
      slope: [(height(x + 1, z) - height(x - 1, z)) / 2, (height(x, z + 1) - height(x, z - 1)) / 2]
    });
  }
  return out;
}

// src/arising/plant-pieces.ts
var PIECE_FLOATS = 16;
var AGES = 8191;
var Packed = class {
  data = new Float32Array(PIECE_FLOATS * 65536);
  // (the picture's number, and when the piece starts and is done, share one word: plants-wgsl.js, bornAt)
  words = new Uint32Array(this.data.buffer);
  count = 0;
  /** @param plant its number @param limb the number of the first of its plant's limbs */
  add(p, plant, limb) {
    const k = PIECE_FLOATS * this.count++;
    if (k === this.data.length) {
      const more = new Float32Array(2 * k);
      more.set(this.data);
      this.data = more;
      this.words = new Uint32Array(more.buffer);
    }
    const { data } = this;
    const { at, way, on, grows } = p;
    for (let n = 0; n < 3; n++) {
      data[k + n] = at[n];
      data[k + 3 + n] = way[n];
      data[k + 12 + n] = on[n];
    }
    data[k + 6] = p.w0;
    data[k + 7] = p.w1;
    this.words[k + 8] = p.picture + 2 + 32 * age(grows[0]) + 32 * (AGES + 1) * age(grows[1]) >>> 0;
    data[k + 9] = p.phase;
    data[k + 10] = plant;
    data[k + 11] = p.limb >= 0 ? p.limb + limb : p.limb;
    data[k + 15] = p.along % 64 + 64 * p.bark + 256 * p.matter;
  }
  whole() {
    return this.data.slice(0, PIECE_FLOATS * this.count);
  }
};
var age = (share) => Math.round(Math.min(1, Math.max(0, Math.fround(share))) * AGES);
function ownersOf(limbs, pieces) {
  const owners = new Uint32Array(Math.max(1, limbs.length / 4)).fill(NOBODY);
  for (let at = 0; at < pieces.length; at += PIECE_FLOATS) {
    const limb = pieces[at + 11];
    if (limb >= 0) owners[limb] = pieces[at + 10];
  }
  for (let limb = owners.length - 1; limb > 0; limb--) {
    const back = Math.floor((limbs[4 * limb + 3] ?? 0) / 64);
    if (back > 0 && owners[limb] !== NOBODY) owners[limb - back] = owners[limb];
  }
  return owners;
}
function layPlants(plants, land, { at, of }) {
  let [hidden, turn] = [0, 0];
  const order = byDistance(standing(plants, land));
  const [first, firstWood] = [new Uint32Array(order.length + 1), new Uint32Array(order.length + 1)];
  const reach = new Float32Array(2 * order.length);
  const pieces = new Packed();
  const wood = [];
  const limbs = [];
  for (const [i, t] of order.entries()) {
    if (turn++ % of === at) {
      const wide = 0.6 * t.width + 0.15 * t.height;
      if (!tallEnough(t) && land.hides(t.foot[0], -t.foot[2], wide, t.foot[1] + 1.1 * t.height)) hidden++;
      else {
        const built = plantOf(t);
        const base = limbs.length / 4;
        addLimbs(limbs, built.limbs);
        for (const p of built.pieces) {
          if (p.picture < 0) wood.push(pieces.count);
          pieces.add(p, i, base);
        }
        reach.set([built.out, built.up], 2 * i);
      }
    }
    first[i + 1] = pieces.count;
    firstWood[i + 1] = wood.length;
  }
  const data = pieces.whole();
  const starts = startsOf(order);
  return {
    pieces: data,
    first,
    wood: Uint32Array.from(wood),
    firstWood,
    limbs: limbs.length ? new Float32Array(limbs) : new Float32Array(4),
    owners: ownersOf(limbs, data),
    plants: Float32Array.from(
      // (what stands is what was asked for, with its foot: standing.ts)
      order.flatMap((t, i) => {
        const drawn = first[i] === first[i + 1] ? 0 : 1;
        return [...t.foot, t.height, ...crownOf(t), t.looks, t.trunkWidth / 2, drawn, 1, 1];
      })
    ),
    reach,
    starts,
    late: starts.reduce((most, x) => Math.max(most, x), 0),
    sizes: Float32Array.from({ length: 4097 }, (_, i) => sizeAt(i / 4096)),
    hidden
  };
}
function foliage() {
  const outlines = [];
  const leaves = Array.from({ length: PICTURES }, (_, i) => {
    const canvas = new OffscreenCanvas(SIDE, SIDE);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("The leaves' pictures: the browser gave no 2D canvas. Reload the page.");
    drawPicture(context, i);
    outlines.push(...outlineOf(context.getImageData(0, 0, SIDE, SIDE).data, i));
    return canvas.transferToImageBitmap();
  });
  return { leaves, outlines: new Float32Array(outlines) };
}
function outlineOf(data, picture) {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  let [least, most, under, over] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let y = 0; y < SIDE; y++) {
    let first = 0;
    while (first < SIDE && data[4 * (y * SIDE + first) + 3] === 0) first++;
    if (first === SIDE) continue;
    let last = SIDE - 1;
    while (data[4 * (y * SIDE + last) + 3] === 0) last--;
    left = Math.min(left, first);
    right = Math.max(right, last + 1);
    top = Math.min(top, y);
    bottom = y + 1;
    least = Math.min(least, first + y);
    most = Math.max(most, last + y + 2);
    under = Math.min(under, first - y - 1);
    over = Math.max(over, last + 1 - y);
  }
  if (right < left) throw new Error(`Leaf picture ${picture} is empty: nothing was painted on it.`);
  const corners = [
    [right, most - right],
    [most - bottom, bottom],
    [right, right - over],
    [bottom + under, bottom],
    [top + over, top],
    [left, left - under],
    [least - top, top],
    [left, least - left]
  ];
  return corners.flat().map((x) => x / SIDE);
}
self.onmessage = (event) => {
  const start = performance.now();
  const { plants, looks, layout, heights, eye, water, share, pictures: paints } = event.data;
  readLayout(layout);
  const laid = layPlants(withLooks(plants, looks), ground(heights, eye, water), share);
  const pictures = paints ? foliage() : void 0;
  const answer = { laid, ...pictures && { foliage: pictures }, ms: performance.now() - start };
  const arrays = [
    laid.pieces,
    laid.first,
    laid.wood,
    laid.firstWood,
    laid.limbs,
    laid.owners,
    laid.plants,
    laid.reach,
    laid.starts,
    laid.sizes,
    ...pictures ? [pictures.outlines] : []
  ];
  const transfer = [...arrays.map((a) => a.buffer), ...pictures?.leaves ?? []];
  self.postMessage(answer, { transfer });
};
