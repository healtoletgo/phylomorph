// src/landfall/form/diagnostics.ts
var REGISTRY = {
  "unexpected-character": "A character that is not part of the language.",
  "unterminated-string": "A string that is never closed.",
  "unknown-unit": "A number followed by a unit the language does not have.",
  "bad-number": "A number that cannot be read.",
  "bad-bearing": "A compass word that is not one of the 16, or a bad fraction.",
  "syntax-error": "The text does not fit the grammar here.",
  "not-yet": "A form of expression this version of the language does not have.",
  "no-scene": "The document ends without a final expression: nothing to show.",
  "unknown-name": "A name that is bound nowhere in scope.",
  "no-member": "A member (input, output or part) that the form does not have.",
  "dimension-mismatch": "Quantities of different dimensions combined.",
  "type-mismatch": "A value of the wrong type for where it is used.",
  "not-a-place": "A place literal that is a region (a span or a wildcard) where one place is wanted.",
  "bad-call": "A call of something that is not a function, or with the wrong arguments.",
  "bad-range": "A range whose ends differ in dimension or are out of order.",
  "bad-index": "An index that is not a whole number inside the list.",
  "unknown-input": "An override of a name the prototype does not accept.",
  "output-override": "An override written for an output, which is read-only.",
  "omit-unknown": "An omit of a part that is not inherited.",
  "duplicate-name": "Two declarations of one name in one block.",
  "not-a-form": "A body written after something that is not a form.",
  "no-self": "self written where there is no receiving form.",
  "unknown-type": "A type name the language does not have.",
  "unbound-input": "A required input that has no value.",
  cycle: "Members that depend on each other in a loop.",
  "not-lowerable": "A field expression the GPU cannot compute: only fields, summed, may stand where a field is wanted."
};
var WARNINGS = /* @__PURE__ */ new Set([]);
var DiagError = class extends Error {
  diag;
  constructor(d) {
    super(`${d.code}: ${d.message}`);
    this.diag = d;
  }
};
function diag(code, span, message, help) {
  if (!(code in REGISTRY)) throw new Error(`unregistered diagnostic code ${code}`);
  return { code, severity: WARNINGS.has(code) ? "warning" : "error", span, message, help };
}
function fail(code, span, message, help) {
  throw new DiagError(diag(code, span, message, help));
}
function formatDiagnostic(d) {
  return `${d.span.line}:${d.span.col} ${d.code}: ${d.message}
  ${d.help}`;
}
function nearest(name, known2) {
  let best = null;
  let bestD = 3;
  for (const k of known2) {
    const d = editDistance(name, k);
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  }
  return best;
}
function editDistance(a, b) {
  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        (prev[j] ?? 0) + 1,
        (cur[j - 1] ?? 0) + 1,
        (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    prev = cur;
  }
  return prev[n] ?? 0;
}

// src/arising/mistake.ts
var Mistake = class extends Error {
};

// src/arising/body-layers.js
var BODY_LAYERS = (
  /** @type {const} */
  ["bones", "meridians", "chakras", "roots"]
);

// src/arising/looks.js
var LOOKS = (
  /** @type {const} */
  ["none", "ink", "outline", "glow"]
);

// src/arising/values.js
var VALUES = {
  pan: { is: "angle", from: -360, to: 360, eg: "pan = 10\xB0", unit: "\xB0" },
  tilt: { is: "angle", from: -90, to: 90, eg: "tilt = 10\xB0", unit: "\xB0" },
  fov: { is: "angle", from: 1, to: 179, eg: "fov = 40\xB0", unit: "\xB0" },
  date: { is: "day", eg: 'date = "2026-06-21"' },
  hour: { is: "none", from: 0, to: 24, eg: "hour = 10" },
  cumulus: { is: "none", from: 0, to: 1, eg: "cumulus = 0.3" },
  windSpeed: { is: "speed", from: 0, to: 60, eg: "windSpeed = 5m/s", unit: " m/s" },
  windFrom: { is: "angle", from: 0, to: 360, eg: "windFrom = 270\xB0", unit: "\xB0" },
  windGust: { is: "none", from: 0, to: 1, eg: "windGust = 0.3" },
  visibility: { is: "length", from: 100, to: 1e6, eg: "visibility = 40km", per: 1e3, unit: " km" },
  aurora: { is: "none", from: 0, to: 1, eg: "aurora = 0.3" },
  mist: { is: "none", from: 0, to: 1, eg: "mist = 0.3" },
  grown: { is: "none", from: 0, to: 1, eg: "grown = 1" },
  moons: { is: "whole", eg: "moons = 2" },
  style: { is: LOOKS, eg: 'style = "ink"', as: "look" },
  layers: { is: BODY_LAYERS, many: true, eg: 'layers = ["bones"]' },
  pose: { is: "pose", eg: 'pose = "lotus"', as: "poses" }
};
var AIR = (
  /** @type {const} */
  [
    "cumulus",
    "windSpeed",
    "windFrom",
    "windGust",
    "visibility",
    "aurora",
    "mist"
  ]
);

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
var MAX_OCTAVES = 24;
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
  const low2 = runLows.get(k) ?? [];
  runLows.set(k, low2);
  while (low2.length <= j) {
    const q = low2.length;
    const g = land([k[TRENCH_HEAD + TRENCH_STRIDE * q], k[TRENCH_HEAD + TRENCH_STRIDE * q + 1]]);
    low2.push(q === 0 ? g : Math.min(low2[q - 1], g));
  }
  return low2[j];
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
      let sum2 = 0;
      for (let t = 0; t < k.length; t += 4) {
        const [scale, amp, octaves, seed] = k.slice(t, t + 4);
        for (let o = 0; o < octaves; o++) {
          const lambda = scale / 2 ** o;
          sum2 += amp * GAIN ** o * band(x / lambda, z / lambda, seed * 64 + o >>> 0);
        }
      }
      return sum2;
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
      let sum2 = 0;
      for (let t = 0; t < k.length; t += 4) {
        const [cx, cz, height, radius] = k.slice(t, t + 4);
        sum2 += height * Math.max(0, 1 - Math.hypot(x - cx, z - cz) / radius);
      }
      return sum2;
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
      let sum2 = 0;
      for (let i = 0; i < kids; i++) sum2 += kid(i, p);
      return sum2;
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
      let sum2 = 0;
      for (let j = 0; j < TAPS; j++) {
        const [dx, dz] = tap(j, k[0]);
        sum2 += kid(0, [p[0] + dx, p[1] + dz]);
      }
      return sum2 / TAPS;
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
var SINGLE_HEAD = {
  blur: 1,
  inland: INLAND_HEAD,
  within: WITHIN_HEAD,
  shore: SHORE_HEAD,
  trench: TRENCH_HEAD,
  curve: 3,
  sector: 5,
  ridge: 3,
  gullies: 8,
  calc: 1,
  distance: 2,
  smoothstep: 2,
  disc: 3,
  erode: 1,
  dilate: 1
};
function make(kind, k, kids) {
  const n = natives[kind];
  const head = SINGLE_HEAD[kind];
  const uniforms = n.args.filter((a) => a.role === "uniform").length;
  if (kind === "add" ? k.length !== 0 : n.packed ? k.length === 0 || k.length % uniforms !== 0 : head !== void 0 && (k.length < head || (kind === "shore" || kind === "ridge" || kind === "inland") && (k.length - head < 4 || (k.length - head) % 2 !== 0) || kind === "trench" && (k.length - head < 2 * TRENCH_STRIDE || (k.length - head) % TRENCH_STRIDE !== 0) || kind === "within" && (k.length === head || (k.length - head) % WITHIN_STRIDE !== 0) || kind !== "within" && kind !== "shore" && kind !== "ridge" && kind !== "inland" && kind !== "trench" && k.length !== head))
    throw new FieldError(
      `${n.name}: expects ${n.packed ? `a multiple of ${uniforms}` : kind === "shore" || kind === "ridge" || kind === "inland" || kind === "trench" ? "its settings and at least two knots" : "its settings"}, got ${k.length} constants`
    );
  for (const [i, v] of k.entries())
    if (!Number.isFinite(v))
      throw new FieldError(
        `${n.name}: argument "${n.args[i]?.name ?? `knot ${i - SHORE_HEAD}`}" is not a finite number (${v})`
      );
  if (kind === "add" && kids.length === 0) throw new FieldError("add: needs at least one term");
  return { kind, k, kids };
}
var noise = (a) => {
  if (!Number.isInteger(a.octaves) || a.octaves < 1 || a.octaves > MAX_OCTAVES)
    throw new FieldError(`noise: octaves must be a whole number from 1 to ${MAX_OCTAVES}, got ${a.octaves}`);
  if (!(a.scale > 0)) throw new FieldError(`noise: scale must be positive, got ${a.scale}`);
  return make("noise", [a.scale, a.amp, a.octaves, a.seed], []);
};
var cone = (a) => {
  if (!(a.radius > 0)) throw new FieldError(`cone: radius must be positive, got ${a.radius}`);
  return make("cone", [a.x, a.z, a.height, a.radius], []);
};
var flat = (height) => make("flat", [height], []);
var OPS = { "+": 0, "-": 1, "*": 2 };
var calc = (op, a, b) => make("calc", [OPS[op]], [a, b]);
var distanceOf = (x, z) => make("distance", [x, z], []);
var smoothstepOf = (lo, hi, field) => {
  if (!(hi > lo)) throw new FieldError(`smoothstep: hi must be over lo, got ${lo} and ${hi}`);
  return make("smoothstep", [lo, hi], [field]);
};
var discOf = (x, z, radius) => {
  if (!(radius > 0)) throw new FieldError(`disc: radius must be over 0, got ${radius} m`);
  return make("disc", [x, z, radius], []);
};
var peak = (cones) => {
  if (cones.length === 0) throw new FieldError("peak: needs at least one cone");
  for (const c of cones) if (!(c.radius > 0)) throw new FieldError(`peak: radius must be positive, got ${c.radius}`);
  return make(
    "peak",
    cones.flatMap((c) => [c.x, c.z, c.height, c.radius]),
    []
  );
};
var high = (...fields) => {
  if (fields.length === 0) throw new FieldError("high: needs at least one field");
  return make("high", [], fields);
};
var low = (...fields) => {
  if (fields.length === 0) throw new FieldError("low: needs at least one field");
  return make("low", [], fields);
};
var curve = (field, a) => {
  if (!(a.height > 0)) throw new FieldError(`curve: height must be positive, got ${a.height} m`);
  return make("curve", [a.power, a.contrast, a.height], [field]);
};
var sector = (field, a) => make("sector", [a.from, a.to, a.near, a.far, a.edge], [field]);
var ridge = (a) => {
  if (!(a.radius > 0)) throw new FieldError(`ridge: radius must be positive, got ${a.radius} m`);
  if (a.knots.length < 2) throw new FieldError(`ridge: a ridge needs at least two places, got ${a.knots.length}`);
  return make("ridge", [a.radius, a.height, a.falloff, ...a.knots.flat()], []);
};
var bump = (a) => {
  if (!(a.radius > 0)) throw new FieldError(`pin: radius must be positive, got ${a.radius}`);
  return make("bump", [a.x, a.z, a.delta, a.radius], []);
};
var blur = (field, reach) => {
  if (!(reach > 0)) throw new FieldError(`blur: reach must be positive, got ${reach} m`);
  return make("blur", [reach], [field]);
};
var gullies = (field, a) => {
  if (!(a.scale > 0)) throw new FieldError(`gullies: scale must be positive, got ${a.scale} m`);
  if (!Number.isInteger(a.octaves) || a.octaves < 1 || a.octaves > 8)
    throw new FieldError(`gullies: octaves must be a whole number from 1 to 8, got ${a.octaves}`);
  return make("gullies", [a.scale, a.octaves, a.gain, a.depth, a.sharpness, a.branching, a.slope, a.seed], [field]);
};
var round = (field, radius) => {
  if (!(radius > 0)) throw new FieldError(`round: radius must be positive, got ${radius} m`);
  return make("dilate", [radius], [make("erode", [radius], [field])]);
};
var shoreOf = (field, c) => {
  if (!(c.bank > 0)) throw new FieldError(`coast: bank must be positive, got ${c.bank} m`);
  if (c.knots.length < 2) throw new FieldError(`coast: a course needs at least two places, got ${c.knots.length}`);
  return make("shore", [c.level, c.bank, c.beach, c.lip, c.depth, c.closed ? 1 : 0, ...c.knots.flat()], [field]);
};
var inlandOf = (c, margin) => {
  if (c.knots.length < 2) throw new FieldError(`inland: a course needs at least two places, got ${c.knots.length}`);
  return make("inland", [margin, c.closed ? 1 : 0, ...c.knots.flat()], []);
};
var withinOf = (knots, reach, widths, closed = false) => {
  if (!(reach > 0)) throw new FieldError(`within: its reach must be over 0, got ${reach} m`);
  const back = closed ? 0 : knots.length - 1;
  const loop = closed ? [...knots, knots[0]] : knots;
  const wide = (i) => widths?.[i < knots.length ? i : back] ?? 0;
  const line2 = loop.length === 1 ? loop.map(([x, z]) => [x, z, 0, 0]) : sampleCourse(loop, PIECES);
  const k = line2.flatMap(([x, z, i, f]) => [x, z, (wide(i) + (wide(i + 1) - wide(i)) * f) / 2]);
  return make("within", [reach, ...k], []);
};
function mostOf(n) {
  const k = n.k;
  if (n.kind === "flat" || n.kind === "within") return k[0];
  if (n.kind === "cone") return Math.max(0, k[2]);
  if (n.kind === "noise") {
    let most = 0;
    for (let i = 0; i < k.length; i += 4) most += 2 * Math.abs(k[i + 1]);
    return most;
  }
  if (n.kind === "add") return n.kids.reduce((sum2, kid) => sum2 + mostOf(kid), 0);
  if (n.kind === "high") return Math.max(...n.kids.map(mostOf));
  if (n.kind === "low") return Math.min(...n.kids.map(mostOf));
  return Infinity;
}
function boxOf(n, spare = 0) {
  const k = n.k;
  if (n.kind === "within") {
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = WITHIN_HEAD; i < k.length; i += WITHIN_STRIDE) {
      const r = k[0] + spare + k[i + 2];
      const [x, z] = [k[i], k[i + 1]];
      box[0] = Math.min(box[0], x - r);
      box[1] = Math.min(box[1], z - r);
      box[2] = Math.max(box[2], x + r);
      box[3] = Math.max(box[3], z + r);
    }
    return box;
  }
  if (n.kind === "add")
    for (const [i, kid] of n.kids.entries()) {
      const others = n.kids.reduce((sum2, o, j) => i === j ? sum2 : sum2 + mostOf(o), 0);
      const box = Number.isFinite(others) ? boxOf(kid, spare + others) : void 0;
      if (box) return box;
    }
  if (n.kind === "low") {
    const boxes = n.kids.map((kid) => boxOf(kid, spare)).filter((b) => b !== void 0);
    if (!boxes.length) return void 0;
    return boxes.reduce((a, b) => [
      Math.max(a[0], b[0]),
      Math.max(a[1], b[1]),
      Math.min(a[2], b[2]),
      Math.min(a[3], b[3])
    ]);
  }
  if (n.kind === "high") {
    const boxes = n.kids.map((kid) => boxOf(kid, spare));
    return boxes.reduce(
      (a, b) => a && b ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : void 0
    );
  }
  return void 0;
}
var PIECES = 4;
var trenchOf = (field, reaches) => {
  if (reaches.length < 2) throw new FieldError(`trench: a course needs at least two places, got ${reaches.length}`);
  const written = reaches.filter((r) => r.level !== void 0).length;
  if (written !== 0 && written !== reaches.length)
    throw new FieldError(
      `trench: ${written} of ${reaches.length} places write a level; write all of them or none (none takes the ground's)`
    );
  const dense = sampleCourse(
    reaches.map((r) => [r.x, r.z]),
    PIECES
  );
  const k = [written === 0 ? 1 : 0, dense.length];
  for (const [x, z, i, f] of dense) {
    const a = reaches[i];
    const b = reaches[Math.min(i + 1, reaches.length - 1)];
    const mix = (u, v) => u + (v - u) * f;
    k.push(
      x,
      z,
      mix(a.width, b.width) / 2,
      mix(a.depth, b.depth),
      mix(a.valleyWidth, b.valleyWidth) / 2,
      mix(a.level ?? 0, b.level ?? 0)
    );
  }
  return make("trench", k, [field]);
};
function sampleCourse(pts, pieces) {
  const at = (i) => pts[i];
  const lerp2 = (a, b, t) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t
  ];
  const out = [[at(0)[0], at(0)[1], 0, 0]];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p1 = at(i);
    const p2 = at(i + 1);
    const p0 = i > 0 ? at(i - 1) : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
    const p3 = i + 2 < pts.length ? at(i + 2) : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
    const t1 = Math.sqrt(Math.max(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), 1e-3));
    const t2 = t1 + Math.sqrt(Math.max(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), 1e-3));
    const t3 = t2 + Math.sqrt(Math.max(Math.hypot(p3[0] - p2[0], p3[1] - p2[1]), 1e-3));
    for (let j = 1; j <= pieces; j++) {
      const f = j / pieces;
      const t = t1 + (t2 - t1) * f;
      const a1 = lerp2(p0, p1, t / t1);
      const a2 = lerp2(p1, p2, (t - t1) / (t2 - t1));
      const a3 = lerp2(p2, p3, (t - t2) / (t3 - t2));
      const q = lerp2(lerp2(a1, a2, t / t2), lerp2(a2, a3, (t - t1) / (t3 - t1)), (t - t1) / (t2 - t1));
      out.push([q[0], q[1], j === pieces ? i + 1 : i, j === pieces ? 0 : f]);
    }
  }
  return out;
}
var heightMemo = /* @__PURE__ */ new Map();
var heightAtPlace = (field, x, z) => {
  const key = `${valueHash(field)}@${x},${z}`;
  let h = heightMemo.get(key);
  if (h === void 0) {
    if (heightMemo.size >= 4096) heightMemo.clear();
    h = evalField(field, [x, z]);
    heightMemo.set(key, h);
  }
  return h;
};
var pin = (field, pins) => pins.length === 0 ? field : add(
  field,
  ...pins.map(
    (p) => bump({ x: p.x, z: p.z, delta: p.height - heightAtPlace(field, p.x, p.z), radius: p.radius })
  )
);
var add = (...terms) => {
  const flatTerms = terms.flatMap((t) => t.kind === "add" ? t.kids : [t]);
  const kinds = Object.keys(natives).filter((kind) => natives[kind].packed);
  const packed2 = kinds.map((kind) => ({ kind, k: flatTerms.filter((t) => t.kind === kind).flatMap((t) => t.k) })).filter((g) => g.k.length > 0).map((g) => make(g.kind, g.k, []));
  const rest = flatTerms.filter((t) => !natives[t.kind].packed);
  const all = [...packed2, ...rest];
  if (all.length === 1) return all[0];
  return make("add", [], all);
};
function cyrb53(s) {
  let h1 = 3735928559;
  let h2 = 1103547991;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ h1 >>> 16, 2246822507) ^ Math.imul(h2 ^ h2 >>> 13, 3266489909);
  h2 = Math.imul(h2 ^ h2 >>> 16, 2246822507) ^ Math.imul(h1 ^ h1 >>> 13, 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
}
var values = /* @__PURE__ */ new WeakMap();
function valueHash(n) {
  let h = values.get(n);
  if (h === void 0) {
    h = cyrb53(`${n.kind}[${n.k.join(",")}](${n.kids.map(valueHash).join(",")})`);
    values.set(n, h);
  }
  return h;
}
var passMemo = /* @__PURE__ */ new Map();
var passMemoSize = 0;
var PASS_MEMO_MAX = 3e6;
function evalField(n, place) {
  const nat = natives[n.kind];
  const run = () => nat.cpu(place, n.k, (i, p) => evalField(n.kids[i], p), n.kids.length);
  if (!nat.pass) return run();
  const hash = valueHash(n);
  let at = passMemo.get(hash);
  if (!at) {
    at = /* @__PURE__ */ new Map();
    passMemo.set(hash, at);
  }
  const key = `${Math.round(place[0] * 1e4)},${Math.round(place[1] * 1e4)}`;
  const seen = at.get(key);
  if (seen !== void 0) return seen;
  const v = run();
  if (passMemoSize >= PASS_MEMO_MAX) {
    passMemo.clear();
    passMemoSize = 0;
    passMemo.set(hash, at);
  }
  at.set(key, v);
  passMemoSize++;
  return v;
}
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

// src/landfall/lay.ts
var MOST_CELLS = 2e5;
function lay(p) {
  const box = boxOf(p.where);
  if (!box) return "boundless";
  const [i0, j0, i1, j1] = box.map((v) => Math.floor(v / p.spacing));
  if (i1 < i0 || j1 < j0) return [];
  if ((i1 - i0 + 1) * (j1 - j0 + 1) > MOST_CELLS) return "too many";
  const out = [];
  for (let i = i0; i <= i1; i++)
    for (let j = j0; j <= j1; j++) {
      const number = hash3(hash3(p.number | 0, STREAM.POPULATION, i), STREAM.POPULATION, j) >>> 1;
      const draw = (k) => hash3(number, STREAM.POPULATION, k) / 4294967296;
      const x = (i + 0.5 + 0.8 * (draw(0) - 0.5)) * p.spacing;
      const z = (j + 0.5 + 0.8 * (draw(1) - 0.5)) * p.spacing;
      if (evalField(p.where, [x, z]) <= p.edge * draw(2)) continue;
      out.push({ x, z, scale: p.scale[0] + (p.scale[1] - p.scale[0]) * draw(3), number });
    }
  return out;
}

// src/landfall/scatter.ts
var SCATTER_CAP = 2e3;
var VARIANTS = 8;
var rngOf = (seed) => {
  let a = seed * 2654435761 + 12345 >>> 0;
  return () => {
    a = a + 1831565813 >>> 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
};
function scatterCones(m) {
  const seed = m.number * 1000003 + 99;
  const cs = m.spacing;
  const [d0, d1] = [m.near, m.far];
  const span = m.to >= m.from ? m.to - m.from : m.to + 360 - m.from;
  const give = Math.round(5 + 295 * m.evenness);
  const need = 0.4 + 0.6 * m.evenness;
  const slack = d1 - d0 < 1e-6 ? cs / 2 : 0;
  const reach = Math.min(40, Math.ceil((d1 + slack) / cs) + 1);
  const cells = [];
  for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) cells.push([i, j, i * i + j * j]);
  cells.sort((p, q) => p[2] - q[2] || p[1] - q[1] || p[0] - q[0]);
  const pts = [];
  const vsel = [];
  const grid = /* @__PURE__ */ new Map();
  const gk = (i, j) => i * 65536 + j;
  for (const [ci, cj] of cells) {
    if (pts.length >= SCATTER_CAP) throw new Error(`scatter: more than ${SCATTER_CAP} masses; give them more spacing`);
    const rnd = rngOf(seed + ci * 73856093 + cj * 19349663);
    let fails = 0;
    for (let t = 0; t < give * 4 + 10 && fails < give; t++) {
      const x = (ci + rnd()) * cs;
      const z = (cj + rnd()) * cs;
      rnd();
      const pick = rnd();
      const r = Math.hypot(x, z);
      if (r < d0 - slack || r > d1 + slack) continue;
      if (span < 360 && ((Math.atan2(z, x) * 180 / Math.PI - m.from) % 360 + 360) % 360 > span) continue;
      const gi = Math.floor(x / cs);
      const gj = Math.floor(z / cs);
      let ok = true;
      for (let dj = -1; dj <= 1 && ok; dj++)
        for (let di = -1; di <= 1 && ok; di++) {
          const near = grid.get(gk(gi + di, gj + dj));
          if (near)
            for (let k = 0; k < near.length && ok; k++) {
              const p = pts[near[k]];
              const gap = need * cs;
              ok = (x - p[0]) ** 2 + (z - p[1]) ** 2 >= gap * gap;
            }
        }
      if (ok) {
        const g = gk(gi, gj);
        const list = grid.get(g) ?? [];
        grid.set(g, list);
        list.push(pts.length);
        pts.push([x, z]);
        vsel.push(pick);
        fails = 0;
      } else fails++;
    }
  }
  const variants = Array.from({ length: VARIANTS }, (_, v) => {
    const rnd = rngOf(0 * 1000003 + 0 * 131 + (v + 1) * 7919 + 17);
    const radius = m.radius[0] + rnd() * (m.radius[1] - m.radius[0]);
    const height = Math.round(m.height[0] + rnd() * (m.height[1] - m.height[0]));
    return { radius, height };
  });
  return pts.map(([x, z], i) => {
    const v = variants[Math.floor(vsel[i] * VARIANTS)];
    return { x, z, height: v.height, radius: v.radius };
  });
}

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
var SUMS = {
  add: (a, b) => `${a} + ${b}`,
  sub: (a, b) => `${a} - ${b}`,
  mul: (a, b) => `${a} * ${b}`,
  div: (a, b) => `${a} / ${b}`,
  neg: (a) => `-${a}`,
  high: (...a) => `Math.max(${a.join()})`,
  low: (...a) => `Math.min(${a.join()})`,
  whole: (a) => `Math.round(${a})`,
  sin: (a) => `Math.sin((${a} * Math.PI) / 180)`,
  cos: (a) => `Math.cos((${a} * Math.PI) / 180)`,
  power: (a, b) => `${a} ** ${b}`,
  pick: (test, a, b) => `${test} ? ${a} : ${b}`
};
var known = /* @__PURE__ */ new Map();
function sumOf(op) {
  const had = known.get(op);
  if (had) return had;
  const write = SUMS[op];
  const names2 = write.length === 0 ? ["...a"] : ["a", "b", "c"].slice(0, write.length);
  const sum2 = new Function(...names2, `return ${write(...names2)}`);
  known.set(op, sum2);
  return sum2;
}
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
var NESTED = 60;
var MOST = 1e4;
var loops = [];
var block = (head = "") => ({ head, lines: [], made: /* @__PURE__ */ new Map() });
var namesIn = (code) => code.match(/\bv\d+\b/g) ?? [];
function textOf({ head, lines }) {
  const users = /* @__PURE__ */ new Map();
  const use = (used, by) => {
    for (const n of used) users.set(n, (users.get(n) ?? /* @__PURE__ */ new Set()).add(by));
  };
  const all = (one) => "uses" in one ? one.uses : [...namesIn(one.head), ...one.lines.flatMap(all)];
  const kept = [];
  for (const one of lines.toReversed()) {
    if ("uses" in one && one.name) {
      const by = users.get(one.name);
      if (!by) continue;
      const [only] = by;
      if (by.size === 1 && only && "head" in only && only.head.startsWith("if") && !namesIn(only.head).includes(one.name)) {
        only.lines.unshift(one);
        use(one.uses, only);
        continue;
      }
    }
    use(all(one), one);
    kept.push(one);
  }
  const text = kept.reverse().map((one) => "uses" in one ? one.code : textOf(one));
  return head ? `${head}{${text.join("\n")}}` : text.join("\n");
}
var names = 0;
var unsettled = false;
var notSettled = () => {
  unsettled = true;
};
var OPEN = "This number is known only as each one is made, and what it is given to needs it now";
var Unknown = class {
  t = "num";
  dim;
  code;
  deep;
  constructor(code, dim, deep2) {
    this.code = code;
    this.dim = dim;
    this.deep = deep2;
  }
  get v() {
    notSettled();
    throw new FieldError(OPEN);
  }
};
var unknown = (code, dim, deep2) => new Unknown(code, dim, deep2);
var codeOf = (n) => n.code ?? (n.v < 0 ? `(${n.v})` : `${n.v}`);
var line = (code, deep2) => {
  const { lines, made } = loops[deep2];
  const had = made.get(code);
  if (had) return had;
  const name = `v${names++}`;
  lines.push({ name, code: `const ${name}=${code};`, uses: namesIn(code) });
  made.set(code, name);
  return name;
};
function worked(op, dim, ...of) {
  if (of.every((n) => n.code === void 0)) {
    const sum2 = op in WORK ? WORK[op] : sumOf(op);
    const v = sum2(...of.map((n) => n.v));
    if (Number.isNaN(v)) throw new FieldError(`${op} of ${of.map((n) => n.v).join(" and ")} is not a number`);
    return { t: "num", v, dim };
  }
  const deep2 = Math.max(...of.map((n) => n.deep ?? 0));
  const code = op in WORK ? `w.${op}(${of.map(codeOf).join()})` : SUMS[op](...of.map(codeOf));
  return unknown(line(code, deep2), dim, deep2);
}
var open = (code, ...of) => ({
  t: "bool",
  code: `(${code})`,
  deep: Math.max(...of.map((one) => one.deep ?? 0)),
  get v() {
    notSettled();
    throw new FieldError(OPEN);
  }
});
var compared = (op, a, b) => open(`w.sure(${codeOf(a)})${op}w.sure(${codeOf(b)})`, a, b);
var testOf = (a) => a.code ?? `${a.v}`;
var both = (a, b) => open(`${testOf(a)}&&${testOf(b)}`, a, b);
var not = (a) => open(`!${testOf(a)}`, a);
function settled(v) {
  if (v.t !== "either") return v;
  const { code = "", deep: deep2 = 0 } = v.test;
  const pick = (a, b) => worked("pick", a.dim, unknown(code, "none", deep2), a, b);
  const yes = settled(v.yes());
  if (yes.t !== "num" && yes.t !== "place") return v;
  const no = settled(v.no());
  if (yes.t === "num" && no.t === "num" && yes.dim === no.dim) return pick(yes, no);
  if (yes.t !== "place" || no.t !== "place") return v;
  const [p, q] = [partsOf(yes), partsOf(no)];
  return placed(pick(p[0], q[0]), pick(p[1], q[1]), pick(p[2] ?? metres(0), q[2] ?? metres(0)));
}
function placed(x, z, h) {
  if ([x, z, h].every((n) => n?.code === void 0)) return { t: "place", x: x.v, z: z.v, h: h?.v };
  const refuse = () => {
    notSettled();
    throw new FieldError(OPEN);
  };
  return Object.defineProperties({ t: "place", of: [x, z, h] }, {
    x: { get: refuse },
    z: { get: refuse },
    h: { get: refuse }
  });
}
var metres = (v) => ({ t: "num", v, dim: "length" });
var partsOf = (p) => p.of ?? [metres(p.x), metres(p.z), p.h === void 0 ? void 0 : metres(p.h)];
var writing = () => loops.length > 0;
function counted(count, make2, items) {
  const list = { t: "list", counted: { t: "many", count, make: make2 } };
  let had;
  return Object.defineProperty(list, "items", { get: () => had ??= items() });
}
var inside = (head, write) => {
  if (loops.length > NESTED)
    throw new FieldError(
      `Lists and ifs are more than ${NESTED} deep: a function must end by numbers known from the start`
    );
  const deep2 = loops.push(block(head)) - 1;
  try {
    write(deep2);
    loops[deep2 - 1]?.lines.push(loops[deep2]);
  } finally {
    loops.length = deep2;
  }
};
function through(v, one, kept) {
  if (v.t === "list" && v.counted) {
    const [back, before] = [kept(), unsettled];
    unsettled = false;
    try {
      through(v.counted, one, kept);
      return;
    } catch (e) {
      if (!unsettled || !(e instanceof FieldError || e instanceof DiagError)) throw e;
      back();
    } finally {
      unsettled ||= before;
    }
    for (const item of v.items) through(item, one, kept);
  } else if (v.t === "list") for (const item of v.items) through(item, one, kept);
  else if (v.t === "many") {
    const i = `v${names++}`;
    const { make: make2, count } = v;
    const head = `for(let ${i}=0,n=w.count(${codeOf(count)});${i}<n;${i}++)`;
    inside(head, (deep2) => through(make2(unknown(i, "none", deep2)), one, kept));
  } else if (v.t === "either") {
    inside(`if(${testOf(v.test)})`, () => through(v.yes(), one, kept));
    inside(`if(!${testOf(v.test)})`, () => through(v.no(), one, kept));
  } else one(v);
}
var doing = (code) => void loops[loops.length - 1].lines.push({ code, uses: namesIn(code) });
function programOf(given2, write) {
  if (loops.length > 0) throw new Error("A program is being written inside another.");
  loops = [block()];
  names = 0;
  afresh();
  try {
    write(Object.fromEntries(Object.entries(given2).map(([n, dim]) => [n, unknown(line(`one.${n}`, 0), dim, 0)])));
    return textOf(loops[0]);
  } finally {
    loops = [];
  }
}

// src/landfall/trees.ts
var draws = (number, part) => {
  const salt = hash3(number | 0, STREAM.TREE_SHAPE, part);
  let i = 0;
  return () => hash3(salt, STREAM.TREE_SHAPE, i++) / 4294967296;
};
var add2 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
var sub = (a, b) => add2(a, b, -1);
var dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
var unit2 = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
var lerp = (a, b, t) => add2(a, sub(b, a), t);
var WOOD = -1;
var BLADE = -2;
var ROOTED = -2;
var BOUGH = 1.1;
var LEAST = 35e-4;
var FINEST = 6e-5;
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
      at = add2(at, way[i - 1], long * u * (1 - u) ** 2);
      at = add2(at, way[i], -long * u * u * (1 - u));
      out.push([at, w0 + (w1 - w0) * bend]);
    }
  }
  return out;
}
var LAST = 0.94;
var BARK_PICTURES = ["pine bark", "plain bark", "cedar bark", "birch bark"];
var SHOOT_PICTURES = ["needles", "leaves", "sprays", "small leaves"];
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
  const share = (metres2) => LAST * Math.min(1, Math.max(0, metres2 / t.height));
  const strand = (knots, limb, born, matter, picture) => {
    let thick = 0;
    for (const [, wide] of knots) thick = Math.max(thick, wide);
    if (limb >= 0 && 2 * thick < FINEST * far) return;
    const line2 = curved(knots, thick > 2e-3 * far ? 4 : thick > 5e-4 * far ? 2 : 1);
    const way = line2.map(
      (_, i) => unit2(sub((line2[i + 1] ?? line2[i])[0], (line2[i - 1] ?? line2[i])[0]))
    );
    let last = born(line2[0][0]);
    let along = 0;
    for (let i = 1; i < line2.length; i++) {
      const [a, w0] = line2[i - 1];
      const [b, w1] = line2[i];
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
        const line2 = knots.map(([at, wide]) => {
          placeIn("A place of a strand", at);
          sound("The width of a strand", wide);
          return [add2(t.foot, at), wide / 2];
        });
        const [root, tip] = [line2[0][0], line2[line2.length - 1][0]];
        const own = holds ? limbs.push({ base: root, long: lengthOf(sub(tip, root)), from: on }) - 1 : on;
        const born = spreads ? () => 0 : (p) => starts + pace * lengthOf(sub(p, root));
        strand(line2, spreads ? ROOTED : own, born, matter, picture);
        return own;
      },
      shoot(where, toward, length, limb, starts, matter, picture, on) {
        sound("The length of a shoot", length);
        sound("The starts of a shoot", starts);
        placeIn("The where of a shoot", where);
        placeIn("The toward of a shoot", toward);
        const at = add2(t.foot, where);
        const sight = unit2(at);
        const to = unit2(toward);
        const d = unit2(add2(to, sight, -0.6 * dot(to, sight)));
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
var LATE = 0.8;
var TREES_GROW = 21;
var TREE_GROWS = TREES_GROW / (1 + LATE);
var UP = Math.PI / 2;

// src/landfall/form/lex.ts
var COMPASS = [
  "N",
  "NNE",
  "NE",
  "ENE",
  "E",
  "ESE",
  "SE",
  "SSE",
  "S",
  "SSW",
  "SW",
  "WSW",
  "W",
  "WNW",
  "NW",
  "NNW"
];
var UNITS = {
  mm: [1e-3, "length"],
  cm: [0.01, "length"],
  m: [1, "length"],
  km: [1e3, "length"],
  "\xB0": [1, "angle"],
  "m/s": [1, "speed"],
  s: [1, "time"]
};
var OPS3 = ["..", "=>", "&&", "||", "==", "!=", "<=", ">="];
var OPS1 = "+-*/!=<>.,;:()[]{}";
var isDigit = (c) => c !== void 0 && c >= "0" && c <= "9";
var isAlpha = (c) => c !== void 0 && /[A-Za-z_]/.test(c);
function lex(src) {
  const toks = [];
  const stack = [];
  let i = 0;
  let line2 = 1;
  let lineStart = 0;
  const span = (s, e) => ({
    start: s,
    end: e,
    line: line2,
    col: s - lineStart + 1
  });
  const readNumber = (at) => {
    const m = /^\d+(\.\d+)?/.exec(src.slice(at));
    if (!m) fail("bad-number", span(at, at + 1), "Expected a number.", "Write digits, for example 12m.");
    let j = at + m[0].length;
    let v = Number(m[0]);
    let dim = "none";
    const u = /^[A-Za-z°]+/.exec(src.slice(j));
    if (u) {
      let unit3 = u[0];
      if (unit3 === "m" && src.startsWith("/s", j + 1) && !isAlpha(src[j + 3])) unit3 = "m/s";
      const spec = UNITS[unit3];
      if (!spec)
        fail(
          "unknown-unit",
          span(j, j + u[0].length),
          `Unknown unit "${u[0]}".`,
          "Units are mm cm m km, \xB0 (angle), m/s and s."
        );
      v *= spec[0];
      dim = spec[1];
      j += unit3.length;
    }
    return { v, dim, end: j };
  };
  const readQty = (at) => {
    let neg = false;
    let j = at;
    if (src[j] === "-") {
      neg = true;
      j++;
    }
    const r = readNumber(j);
    return { v: neg ? -r.v : r.v, dim: r.dim, end: r.end };
  };
  const readInterval = (at, want) => {
    if (src[at] === "*") return { iv: null, end: at + 1 };
    const a = readQty(at);
    if (a.dim !== want)
      fail(
        "dimension-mismatch",
        span(at, a.end),
        `Expected a ${want} here, found ${a.dim}.`,
        `Write the number with a ${want} unit, for example ${want === "length" ? "12m" : "3\xB0"}.`
      );
    if (src.startsWith("..", a.end)) {
      const b = readQty(a.end + 2);
      if (b.dim !== want)
        fail(
          "dimension-mismatch",
          span(a.end + 2, b.end),
          `Expected a ${want} here, found ${b.dim}.`,
          "Both ends of a range need the same unit kind."
        );
      return { iv: { lo: a.v, hi: b.v }, end: b.end };
    }
    return { iv: { lo: a.v, hi: a.v }, end: a.end };
  };
  const readBearing = (at) => {
    if (isDigit(src[at])) {
      const r = readNumber(at);
      if (r.dim !== "angle")
        fail(
          "bad-bearing",
          span(at, r.end),
          "A bearing written as a number needs degrees.",
          "Write 247.5\xB0, or a compass word (WSW)."
        );
      return { deg: r.v, end: r.end };
    }
    let j = at;
    while (/[A-Z]/.test(src[j] ?? "")) j++;
    const word = src.slice(at, j);
    const idx = COMPASS.indexOf(word);
    if (idx < 0)
      fail(
        "bad-bearing",
        span(at, Math.max(j, at + 1)),
        `"${word}" is not a compass word.`,
        `Use one of ${COMPASS.join(" ")}, then optionally .fraction of the next step (NNE.5).`
      );
    let frac = 0;
    if (src[j] === "." && isDigit(src[j + 1])) {
      const m = /^\.\d+/.exec(src.slice(j));
      frac = Number(`0${m?.[0]}`);
      j += m?.[0].length ?? 0;
    }
    return { deg: (idx + frac) * 22.5, end: j };
  };
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "	" || c === "\r") {
      i++;
    } else if (c === "\n") {
      const top = stack[stack.length - 1];
      if ((top === void 0 || top === "{") && toks[toks.length - 1]?.k !== "nl")
        toks.push({ k: "nl", span: span(i, i + 1) });
      i++;
      line2++;
      lineStart = i;
    } else if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
    } else if (isDigit(c)) {
      const r = readNumber(i);
      toks.push({ k: "num", v: r.v, dim: r.dim, span: span(i, r.end) });
      i = r.end;
    } else if (c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== '"' && src[j] !== "\n") j += src[j] === "\\" && src[j + 1] !== "\n" ? 2 : 1;
      if (src[j] !== '"')
        fail("unterminated-string", span(i, j), "This string is never closed.", 'Add a closing " on the same line.');
      const written = src.slice(i + 1, j).replace(/\\(.)/g, (said, one, at) => {
        const means = { n: "\n", '"': '"', "\\": "\\" }[one];
        return means ?? fail(
          "unexpected-character",
          span(i + 1 + at, i + 3 + at),
          `A string has no "${said}".`,
          'Write \\n for a new line, \\" for a quote or \\\\ for a backslash.'
        );
      });
      toks.push({ k: "str", v: written, span: span(i, j + 1) });
      i = j + 1;
    } else if (c === "@") {
      const start = i;
      let j = i + 1;
      let bearing;
      if (src[j] === "*") {
        bearing = null;
        j++;
      } else {
        const a = readBearing(j);
        j = a.end;
        let hi = a.deg;
        if (src.startsWith("..", j)) {
          const b = readBearing(j + 2);
          hi = b.deg;
          j = b.end;
        }
        bearing = { lo: a.deg, hi };
      }
      if (src[j] !== "/")
        fail(
          "syntax-error",
          span(j, j + 1),
          "Expected / after the bearing.",
          "A polar literal is @bearing/distance/elevation."
        );
      const d = readInterval(j + 1, "length");
      j = d.end;
      let elevation;
      if (src[j] === "/") {
        const e = readInterval(j + 1, "length");
        elevation = e.iv;
        j = e.end;
      }
      toks.push({ k: "polar", bearing, distance: d.iv, elevation, span: span(start, j) });
      i = j;
    } else if (isAlpha(c)) {
      let j = i;
      while (isAlpha(src[j]) || isDigit(src[j])) j++;
      const word = src.slice(i, j);
      if (COMPASS.includes(word) && src[j] === "." && isDigit(src[j + 1])) {
        const b = readBearing(i);
        toks.push({ k: "num", v: b.deg, dim: "angle", span: span(i, b.end) });
        i = b.end;
      } else {
        toks.push({ k: "name", v: word, span: span(i, j) });
        i = j;
      }
    } else {
      const two = src.slice(i, i + 2);
      if (OPS3.includes(two)) {
        toks.push({ k: "op", v: two, span: span(i, i + 2) });
        i += 2;
      } else if (OPS1.includes(c)) {
        if (c === "(" || c === "[" || c === "{") stack.push(c);
        if (c === ")" || c === "]" || c === "}") stack.pop();
        toks.push({ k: "op", v: c, span: span(i, i + 1) });
        i++;
      } else {
        fail(
          "unexpected-character",
          span(i, i + 1),
          `Unexpected character "${c}".`,
          "Remove it, or check the spelling."
        );
      }
    }
  }
  toks.push({ k: "eof", span: span(src.length, src.length) });
  return toks;
}

// src/landfall/form/parse.ts
var BIN = {
  "&&": 2,
  "<": 4,
  "<=": 4,
  ">": 4,
  ">=": 4,
  "..": 5,
  "+": 6,
  "-": 6,
  "*": 7,
  "/": 7
};
var NOT_YET = ["||", "==", "!="];
var KEYWORDS = ["let", "input", "output", "part", "omit", "if", "then", "else"];
var join = (a, b) => ({ ...a, end: b.end });
function parse(src) {
  return new Parser(lex(src)).document();
}
var Parser = class {
  toks;
  i = 0;
  constructor(toks) {
    this.toks = toks;
  }
  get tok() {
    return this.toks[this.i];
  }
  peek(n = 1) {
    return this.toks[Math.min(this.i + n, this.toks.length - 1)];
  }
  isOp(v, t = this.tok) {
    return t.k === "op" && t.v === v;
  }
  isName(v, t = this.tok) {
    return t.k === "name" && t.v === v;
  }
  describe(t) {
    return t.k === "eof" ? "the end" : t.k === "nl" ? "a new line" : t.k === "op" || t.k === "name" ? `"${t.v}"` : t.k;
  }
  expect(v, why) {
    const t = this.tok;
    if (!this.isOp(v))
      fail("syntax-error", t.span, `Expected "${v}" ${why}, found ${this.describe(t)}.`, `Write "${v}" here.`);
    this.i++;
    return t;
  }
  atEof() {
    return this.tok.k === "eof";
  }
  skipNl() {
    while (this.tok.k === "nl") this.i++;
  }
  skipSeps() {
    while (this.tok.k === "nl" || this.isOp(";")) this.i++;
  }
  name(what) {
    const t = this.tok;
    if (t.k !== "name")
      fail("syntax-error", t.span, `Expected ${what}, found ${this.describe(t)}.`, "Write a name here.");
    this.i++;
    return { v: t.v, span: t.span };
  }
  document() {
    const lets = [];
    this.skipSeps();
    const start = this.tok.span;
    while (this.isName("let")) {
      const s = this.tok.span;
      this.i++;
      const n = this.name("a name after let");
      this.expect("=", "after the name");
      this.skipNl();
      const expr = this.expr(0);
      lets.push({ name: n.v, expr, span: join(s, expr.span) });
      this.skipSeps();
    }
    let scene = null;
    if (this.tok.k !== "eof") {
      scene = this.expr(0);
      this.skipSeps();
      if (!this.atEof())
        fail(
          "syntax-error",
          this.tok.span,
          `Unexpected ${this.describe(this.tok)} after the scene.`,
          "A document is lets, then one final expression."
        );
    }
    return { lets, scene, span: start };
  }
  type() {
    const n = this.name("a type");
    let arg2;
    if (this.isOp("<")) {
      this.i++;
      arg2 = this.type();
      this.expect(">", "to close the type");
    }
    return { name: n.v, arg: arg2, span: n.span };
  }
  /** whether nothing is left to read */
  ended() {
    return this.tok.k === "eof";
  }
  body() {
    const open2 = this.expect("{", "to open the body");
    const decls = [];
    this.skipSeps();
    while (!this.isOp("}")) {
      if (this.tok.k === "eof") fail("syntax-error", open2.span, 'This "{" is never closed.', 'Add a "}".');
      decls.push(this.decl());
      if (!this.isOp("}") && this.tok.k !== "nl" && !this.ended() && !this.isOp(";"))
        fail(
          "syntax-error",
          this.tok.span,
          `Expected a new line or ";" after the declaration, found ${this.describe(this.tok)}.`,
          'End each declaration with a new line or ";".'
        );
      this.skipSeps();
    }
    const close = this.tok;
    this.i++;
    return { decls, span: join(open2.span, close.span) };
  }
  decl() {
    const t = this.tok;
    if (t.k !== "name")
      fail(
        "syntax-error",
        t.span,
        `Expected a declaration, found ${this.describe(t)}.`,
        "Declarations are input, output, part, let, omit, or name = value."
      );
    const s = t.span;
    if (t.v === "input") {
      this.i++;
      const n = this.name("an input name");
      this.expect(":", "before the type");
      const type = this.type();
      let def;
      if (this.isOp("=")) {
        this.i++;
        this.skipNl();
        def = this.expr(0);
      }
      return { k: "input", name: n.v, type, default: def, span: s };
    }
    if (t.v === "output") {
      this.i++;
      const n = this.name("an output name");
      this.expect(":", "before the type");
      const type = this.type();
      this.expect("=", "before the value");
      this.skipNl();
      return { k: "output", name: n.v, type, expr: this.expr(0), span: s };
    }
    if (t.v === "part" || t.v === "let") {
      this.i++;
      const n = this.name(`a name after ${t.v}`);
      this.expect("=", "after the name");
      this.skipNl();
      return { k: t.v, name: n.v, expr: this.expr(0), span: join(s, n.span) };
    }
    if (t.v === "omit") {
      this.i++;
      const n = this.name("a part name after omit");
      return { k: "omit", name: n.v, span: join(s, n.span) };
    }
    this.i++;
    this.expect("=", `after "${t.v}" (an override is name = value)`);
    this.skipNl();
    return { k: "override", name: t.v, expr: this.expr(0), span: s };
  }
  isLambdaAhead() {
    const t = this.tok;
    if (t.k === "name" && this.isOp("=>", this.peek())) return [t.v];
    if (this.isOp("(")) {
      const names2 = [];
      let j = 1;
      for (; ; ) {
        const a = this.peek(j);
        if (a.k !== "name") return null;
        names2.push(a.v);
        const b = this.peek(j + 1);
        if (this.isOp(",", b)) {
          j += 2;
          continue;
        }
        if (this.isOp(")", b) && this.isOp("=>", this.peek(j + 2))) return names2;
        return null;
      }
    }
    return null;
  }
  expr(min) {
    const params = this.isLambdaAhead();
    if (params) {
      const s = this.tok.span;
      while (!this.isOp("=>")) this.i++;
      this.i++;
      this.skipNl();
      const body = this.expr(0);
      return { k: "lambda", params, body, span: join(s, body.span) };
    }
    let l = this.unary();
    for (; ; ) {
      const t = this.tok;
      if (t.k !== "op") break;
      if (NOT_YET.includes(t.v))
        fail(
          "not-yet",
          t.span,
          `"${t.v}" is not in this version of the language.`,
          "Use && and ! and the comparisons < <= > >=."
        );
      const p = BIN[t.v];
      if (p === void 0 || p < min) break;
      this.i++;
      this.skipNl();
      const r = this.expr(p + 1);
      l = t.v === ".." ? { k: "range", lo: l, hi: r, span: join(l.span, r.span) } : { k: "binary", op: t.v, l, r, span: join(l.span, r.span) };
    }
    return l;
  }
  unary() {
    const t = this.tok;
    if (t.k === "op" && (t.v === "-" || t.v === "!")) {
      this.i++;
      const arg2 = this.unary();
      return { k: "unary", op: t.v, arg: arg2, span: join(t.span, arg2.span) };
    }
    return this.postfix();
  }
  postfix() {
    let e = this.primary();
    for (; ; ) {
      const t = this.tok;
      if (this.isOp(".")) {
        this.i++;
        const n = this.name("a member name after .");
        e = { k: "member", obj: e, name: n.v, span: join(e.span, n.span) };
      } else if (this.isOp("(")) {
        this.i++;
        const args = [];
        while (!this.isOp(")")) {
          args.push(this.expr(0));
          if (this.isOp(",")) this.i++;
          else break;
        }
        const c = this.expect(")", "to close the call");
        e = { k: "call", fn: e, args, span: join(e.span, c.span) };
      } else if (this.isOp("[")) {
        this.i++;
        const index = this.expr(0);
        const c = this.expect("]", "to close the index");
        e = { k: "index", obj: e, index, span: join(e.span, c.span) };
      } else if (this.isOp("{")) {
        const body = this.body();
        e = { k: "derive", base: e, body, span: join(e.span, body.span) };
      } else {
        void t;
        return e;
      }
    }
  }
  /** if a then b else c: only the side it takes is worked out */
  choice() {
    const s = this.tok.span;
    const side = (word) => {
      this.skipNl();
      const t = this.tok;
      if (t.k !== "name" || t.v !== word)
        fail("syntax-error", t.span, `Expected "${word}", found ${this.describe(t)}.`, "Write if a then b else c.");
      this.i++;
      this.skipNl();
      return this.expr(0);
    };
    const [test, yes, no] = [side("if"), side("then"), side("else")];
    return { k: "if", test, yes, no, span: join(s, no.span) };
  }
  primary() {
    const t = this.tok;
    switch (t.k) {
      case "num":
        this.i++;
        return { k: "num", v: t.v, dim: t.dim, span: t.span };
      case "str":
        this.i++;
        return { k: "str", v: t.v, span: t.span };
      case "polar":
        this.i++;
        return { k: "polar", bearing: t.bearing, distance: t.distance, elevation: t.elevation, span: t.span };
      case "name": {
        if (KEYWORDS.includes(t.v)) {
          if (t.v === "if") return this.choice();
          fail("syntax-error", t.span, `"${t.v}" is a keyword and cannot be used as a value.`, "Pick another name.");
        }
        this.i++;
        if (t.v === "true" || t.v === "false") return { k: "bool", v: t.v === "true", span: t.span };
        if (t.v === "self") return { k: "self", span: t.span };
        return { k: "name", name: t.v, span: t.span };
      }
      case "op": {
        if (t.v === "(") {
          this.i++;
          const e = this.expr(0);
          this.expect(")", "to close the parenthesis");
          return e;
        }
        if (t.v === "[") {
          this.i++;
          const items = [];
          while (!this.isOp("]")) {
            items.push(this.expr(0));
            if (this.isOp(",")) this.i++;
            else break;
          }
          const c = this.expect("]", "to close the list");
          return { k: "list", items, span: join(t.span, c.span) };
        }
        if (t.v === "{") {
          this.i++;
          const fields = [];
          this.skipSeps();
          while (!this.isOp("}")) {
            const n = this.name("a field name");
            this.expect("=", "after the field name");
            const value = this.expr(0);
            fields.push({ name: n.v, value, span: n.span });
            if (!this.isOp("}") && this.tok.k !== "nl" && !this.isOp(";"))
              fail(
                "syntax-error",
                this.tok.span,
                `Expected ";" or "}" after the field, found ${this.describe(this.tok)}.`,
                'End each field with ";".'
              );
            this.skipSeps();
          }
          const c = this.tok;
          this.i++;
          return { k: "record", fields, span: join(t.span, c.span) };
        }
        break;
      }
      case "nl":
      case "eof":
        break;
    }
    fail(
      "syntax-error",
      t.span,
      `Expected a value, found ${this.describe(t)}.`,
      "Write a number, name, @polar literal, list or call here."
    );
  }
};

// src/landfall/form/rounds.ts
var MOST2 = 100;
function posesIn(leaf, person, lengthOf2 = () => 0) {
  const all = [];
  const play = (one) => {
    if ("change" in one) {
      const pose = one.change.poses?.[person];
      if (pose) all.push({ pose, lasts: 0 });
    } else if ("score" in one) {
      const times = one.score.repeat === "forever" ? 1 : one.score.repeat;
      const before = all.length;
      for (let i = 0; i < times && (i === 0 || all.length > before) && all.length <= MOST2; i++)
        one.score.contents.forEach(play);
    } else {
      const last = all.at(-1);
      if (last) last.lasts += lengthOf2(one);
    }
  };
  play(leaf);
  return all;
}
var begunIn = (leaves) => leaves.flatMap((one) => "menu" in one ? begunIn(one.menu) : [one]);
function roundOf(leaves, person, opens, other) {
  const all = begunIn(leaves).map((leaf) => posesIn(leaf, person).map(({ pose }) => pose));
  const longest = all.reduce((a, poses) => poses.length > a.length ? poses : a, []);
  const first = Math.max(0, longest.indexOf(opens));
  const turned = [opens, ...longest.slice(first), ...longest.slice(0, first)];
  const round2 = turned.filter((pose, i) => i === 0 || pose !== turned[i - 1]);
  if (round2.length > 1 && round2.at(-1) === round2[0]) round2.pop();
  for (const pose of all.flat()) if (!round2.includes(pose)) other(pose, round2);
  return round2;
}

// src/landfall/form/eval.ts
var num = (v, dim = "none") => ({ t: "num", v, dim });
var DIMS = {
  length: "a length",
  angle: "an angle",
  speed: "a speed",
  time: "a time",
  none: "a plain number"
};
function unknownYet(what) {
  notSettled();
  return what;
}
var ROUND = "Put the if, or the each, round the whole strand or shoot.";
var isOpen = (v) => v.t === "many" || v.t === "either";
var describe = (v) => v.t === "num" ? DIMS[v.dim] : v.t === "obj" ? "an object" : v.t === "fn" || v.t === "native" ? "a function" : v.t === "field" ? "a field" : v.t === "place" ? "a place" : v.t === "range" ? "a range" : v.t === "colors" ? "a range of colors" : v.t === "course" ? "a course" : v.t === "matter" ? "a matter" : v.t === "color" ? "a color" : v.t === "str" ? "text" : v.t === "bool" ? "a yes/no" : v.t === "many" ? unknownYet("a list counted only as each one is made") : v.t === "either" ? unknownYet("an if settled only as each one is made") : "a list";
var newObj = (base) => ({ t: "obj", base, members: /* @__PURE__ */ new Map(), cache: /* @__PURE__ */ new Map(), busy: /* @__PURE__ */ new Set() });
function layerOf(o, name) {
  for (let l = o; l; l = l.base) {
    const m = l.members.get(name);
    if (m !== void 0) return m && l;
  }
  return null;
}
var lookup = (o, name) => layerOf(o, name)?.members.get(name) ?? null;
var isUnder = (o, under) => {
  for (let l = o.base; l; l = l.base) if (l === under) return true;
  return false;
};
function memberNames(o) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (let l = o; l; l = l.base)
    for (const n of l.members.keys())
      if (!seen.has(n)) {
        seen.add(n);
        if (lookup(o, n)) out.push(n);
      }
  return out;
}
var KINDS = {
  Number: (v) => v.t === "num" && v.dim === "none",
  Length: (v) => v.t === "num" && v.dim === "length",
  Angle: (v) => v.t === "num" && v.dim === "angle",
  Speed: (v) => v.t === "num" && v.dim === "speed",
  Time: (v) => v.t === "num" && v.dim === "time",
  Text: (v) => v.t === "str",
  Bool: (v) => v.t === "bool",
  Field: (v) => v.t === "field" || v.t === "num" && v.dim === "none",
  List: (v) => v.t === "list" || v.t === "many" || v.t === "either",
  Place: (v) => v.t === "place",
  Range: (v) => v.t === "range",
  Course: (v) => v.t === "course",
  Matter: (v) => v.t === "matter",
  Color: (v) => v.t === "color",
  Colors: (v) => v.t === "colors",
  Form: (v) => v.t === "obj"
};
function checkType(t, v, at) {
  const ok = KINDS[t.name];
  if (!ok)
    fail("unknown-type", t.span, `"${t.name}" is not a type.`, `The types are ${Object.keys(KINDS).join(", ")}.`);
  if (!ok(v)) {
    if (t.name === "Field") notLowerable(v, at);
    fail(
      "type-mismatch",
      at,
      `Expected ${t.name}, found ${describe(v)}.`,
      isOpen(v) ? ROUND : `Write ${t.name === "Length" ? "a number with a unit, like 5000m" : `a ${t.name}`} here.`
    );
  }
}
function notLowerable(v, at) {
  fail(
    "not-lowerable",
    at,
    `${describe(v)} cannot stand where a field is wanted: the GPU computes only fields (noise, cone, flat, blur, shore) and their sums.`,
    "Build the value from the field natives (noise, cone, flat, blur, shore, ...) and + or sum([...])."
  );
}
var asField = (v, at) => v.t === "field" ? v.node : notLowerable(v, at);
var nativesByName;
var natives2 = () => nativesByName ??= new Map(NATIVES);
function namesIn2(env) {
  const known2 = [];
  for (let e = env; e; e = e.parent) {
    if (e.self) known2.push(...memberNames(e.self));
    if (e.vars) known2.push(...e.vars.keys());
  }
  return known2;
}
var NOWHERE = { start: 0, end: 0, line: 1, col: 1 };
function callable(env, name) {
  const built = natives2().get(name);
  if (built?.t !== "native") return void 0;
  const other = (v) => v !== built && (v?.t === "fn" || v?.t === "native");
  for (let e = env; e; e = e.parent) {
    if (other(e.vars?.get(name))) return void 0;
    if (e.self && !e.self.busy.has(name) && lookup(e.self, name)?.expr && other(read(e.self, name, NOWHERE)))
      return void 0;
  }
  return built;
}
function resolve(env, name, at) {
  let loop;
  let inherited;
  for (let e = env; e; e = e.parent) {
    const v = e.vars?.get(name);
    if (v && !(inherited && natives2().get(name) === v)) return v;
    if (e.self) {
      const wrote = layerOf(e.self, name);
      const m = wrote?.members.get(name);
      if (m && e.self.busy.has(name)) loop ??= e.self;
      else if (m && wrote && m.kind === "let" && e.layer && isUnder(e.layer, wrote)) inherited ??= e.self;
      else if (m) return read(e.self, name, at);
    }
  }
  if (inherited ?? loop) return read(inherited ?? loop, name, at);
  const guess = nearest(name, namesIn2(env));
  return fail(
    "unknown-name",
    at,
    `"${name}" is not defined here.`,
    guess ? `Did you mean "${guess}"?` : "Define it with let, input or part."
  );
}
var nobody = () => ({ used: /* @__PURE__ */ new Set(), from: /* @__PURE__ */ new Map(), now: [], checking: false });
var asking = nobody();
var askedOf = /* @__PURE__ */ new WeakMap();
function note(m) {
  const by = asking.now.at(-1);
  if (by) {
    const had = asking.from.get(by);
    if (had) had.add(m);
    else asking.from.set(by, /* @__PURE__ */ new Set([m]));
  } else if (!asking.checking) asking.used.add(m);
}
function read(o, name, at) {
  const m = lookup(o, name);
  if (m) note(m);
  const hit = o.cache.get(name);
  if (hit) return hit;
  if (!m)
    return fail(
      "no-member",
      at,
      `This form has no member "${name}".`,
      `Its members are ${memberNames(o).join(", ") || "(none)"}.`
    );
  if (o.busy.has(name)) return fail("cycle", m.span, `"${name}" depends on itself.`, "Break the loop.");
  if (m.expr === void 0)
    return fail(
      "unbound-input",
      at,
      `The input "${name}" has no value.`,
      `Give it a default, or write ${name} = value where the form is used.`
    );
  o.busy.add(name);
  asking.now.push(m);
  try {
    let v = evalExpr(m.expr, { self: o, layer: layerOf(o, name) ?? o, parent: m.env });
    if (m.type) v = settled(v);
    if (m.type) checkType(m.type, v, m.expr.span);
    o.cache.set(name, v);
    return v;
  } finally {
    asking.now.pop();
    o.busy.delete(name);
  }
}
var sameDim = (a, b) => a.dim === b.dim;
var stepped = (op, a, b) => placed(
  worked(op, "length", a[0], b[0]),
  worked(op, "length", a[1], b[1]),
  a[2] || b[2] ? worked(op, "length", a[2] ?? num(0, "length"), b[2] ?? num(0, "length")) : void 0
);
function arith(op, left, right, span) {
  const [l, r] = [settled(left), settled(right)];
  if (l.t === "field" && r.t === "field" && op === "+" && l.dim === "length" && r.dim === "length")
    return { t: "field", dim: "length", node: add(l.node, r.node) };
  if (l.t === "field" || r.t === "field") {
    if (op !== "+" && op !== "-" && op !== "*")
      fail(
        "not-lowerable",
        span,
        `"${op}" of ${describe(l)} and ${describe(r)} is not a field operation.`,
        "Fields take + - and *."
      );
    const lift = (v, other) => {
      if (v.t === "field") return v;
      if (v.t === "num" && (v.dim === "none" || v.dim === "length")) return { t: "field", dim: v.dim, node: flat(v.v) };
      return fail(
        "type-mismatch",
        span,
        `"${op}" needs a field and a number, found ${describe(v)} beside ${describe(other)}.`,
        "Write a plain number or a length."
      );
    };
    const [a, b] = [lift(l, r), lift(r, l)];
    if (op === "*" && a.dim !== "none" && b.dim !== "none")
      fail(
        "dimension-mismatch",
        span,
        `Cannot multiply ${describe(l)} by ${describe(r)}.`,
        "One side of a product must be a plain number."
      );
    if (op !== "*" && a.dim !== b.dim)
      fail(
        "dimension-mismatch",
        span,
        `Cannot ${op === "+" ? "add" : "subtract"} ${describe(l)} and ${describe(r)}.`,
        "Give both sides the same unit."
      );
    return { t: "field", dim: op === "*" && a.dim === "none" ? b.dim : a.dim, node: calc(op, a.node, b.node) };
  }
  if (l.t === "bool" && r.t === "bool" && op === "&&")
    return l.code ?? r.code ? both(l, r) : { t: "bool", v: l.v && r.v };
  for (const [step, times] of [
    [l, r],
    [r, l]
  ])
    if (op === "*" && step?.t === "place" && times?.t === "num" && times.dim === "none") {
      const [x, z, h] = partsOf(step).map((n) => n && worked("mul", "length", n, times));
      return placed(x, z, h);
    }
  if (l.t === "place" && r.t === "place" && (op === "+" || op === "-"))
    return stepped(op === "+" ? "add" : "sub", partsOf(l), partsOf(r));
  if (l.t !== "num" || r.t !== "num")
    return fail(
      "type-mismatch",
      span,
      `"${op}" needs two numbers, found ${describe(l)} and ${describe(r)}.`,
      "Use numbers here."
    );
  const same = sameDim(l, r);
  switch (op) {
    case "+":
    case "-":
      if (!same)
        fail(
          "dimension-mismatch",
          span,
          `Cannot ${op === "+" ? "add" : "subtract"} ${describe(l)} and ${describe(r)}.`,
          "Give both sides the same unit."
        );
      return worked(op === "+" ? "add" : "sub", l.dim, l, r);
    case "*":
      if (l.dim !== "none" && r.dim !== "none")
        fail(
          "dimension-mismatch",
          span,
          `Cannot multiply ${describe(l)} by ${describe(r)}.`,
          "One side of a product must be a plain number."
        );
      return worked("mul", l.dim === "none" ? r.dim : l.dim, l, r);
    case "/":
      if (r.dim !== "none" && !same)
        fail(
          "dimension-mismatch",
          span,
          `Cannot divide ${describe(l)} by ${describe(r)}.`,
          "Divide by a plain number or by the same unit."
        );
      return worked("div", same ? "none" : l.dim, l, r);
    default: {
      if (!same)
        fail(
          "dimension-mismatch",
          span,
          `Cannot compare ${describe(l)} with ${describe(r)}.`,
          "Give both sides the same unit."
        );
      if (l.code ?? r.code) return compared(op, l, r);
      const v = op === "<" ? l.v < r.v : op === "<=" ? l.v <= r.v : op === ">" ? l.v > r.v : l.v >= r.v;
      return { t: "bool", v };
    }
  }
}
var DEEPEST = 200;
var DEEPEST_WRITTEN = 60;
var deep = 0;
function applied(f, args, at) {
  if (args.length !== f.params.length)
    fail(
      "bad-call",
      at,
      `This function takes ${f.params.length} argument${f.params.length === 1 ? "" : "s"}, got ${args.length}.`,
      `Write ${f.params.join(", ")}.`
    );
  const deepest = writing() ? DEEPEST_WRITTEN : DEEPEST;
  if (deep >= deepest) {
    notSettled();
    fail("cycle", at, `Functions call each other more than ${deepest} deep here.`, "Give it an end, with if.");
  }
  deep++;
  try {
    spend(1);
    return evalExpr(f.body, { vars: new Map(f.params.map((p, i) => [p, args[i]])), parent: f.env });
  } catch (e) {
    if (e instanceof FieldError) fail("bad-call", at, `${e.message}.`, "Check what this function is given.");
    throw e;
  } finally {
    deep--;
  }
}
function evalExpr(e, env) {
  switch (e.k) {
    case "num":
      return num(e.v, e.dim);
    case "str":
      return { t: "str", v: e.v };
    case "bool":
      return { t: "bool", v: e.v };
    case "name":
      return resolve(env, e.name, e.span);
    case "self": {
      for (let f = env; f; f = f.parent) if (f.self) return f.self;
      return fail("no-self", e.span, '"self" is written where there is no form.', "Use self inside a form body.");
    }
    case "member": {
      const o = evalExpr(e.obj, env);
      if (o.t !== "obj") return fail("no-member", e.span, `${describe(o)} has no members.`, "Only forms have members.");
      const m = lookup(o, e.name);
      if (m?.kind === "let")
        return fail(
          "no-member",
          e.span,
          `"${e.name}" is a let: it is local to its form.`,
          "Make it an output or a part to read it from outside."
        );
      return read(o, e.name, e.span);
    }
    case "call": {
      const f = e.fn.k === "name" && callable(env, e.fn.name) || evalExpr(e.fn, env);
      const args = e.args.map((a) => evalExpr(a, env));
      if (f.t === "native") {
        try {
          return f.call(
            args.map(settled),
            e.args.map((a) => a.span),
            e.span
          );
        } catch (err) {
          if (err instanceof FieldError) fail("bad-call", e.span, err.message, `Check the arguments of ${f.name}.`);
          throw err;
        }
      }
      if (f.t === "fn") return applied(f, args, e.span);
      return fail("bad-call", e.span, `${describe(f)} cannot be called.`, "Call a function.");
    }
    case "if": {
      const test = evalExpr(e.test, env);
      if (test.t !== "bool")
        return fail("type-mismatch", e.test.span, `Expected a yes/no, found ${describe(test)}.`, "Write a < b.");
      if (test.code) return { t: "either", test, yes: () => evalExpr(e.yes, env), no: () => evalExpr(e.no, env) };
      return evalExpr(test.v ? e.yes : e.no, env);
    }
    case "index": {
      const l = evalExpr(e.obj, env);
      const i = settled(evalExpr(e.index, env));
      if (l.t !== "list") return fail("bad-index", e.span, `${describe(l)} cannot be indexed.`, "Index a list.");
      if (i.t !== "num" || !Number.isInteger(i.v) || i.v < 0 || i.v >= l.items.length)
        return fail(
          "bad-index",
          e.index.span,
          `The index must be a whole number from 0 to ${l.items.length - 1}.`,
          "Use an index inside the list."
        );
      return l.items[i.v];
    }
    case "unary": {
      const a = settled(evalExpr(e.arg, env));
      if (a.t === "field") return notLowerable(a, e.span);
      if (e.op === "-" && a.t === "num") return worked("neg", a.dim, a);
      if (e.op === "!" && a.t === "bool") return a.code ? not(a) : { t: "bool", v: !a.v };
      return fail(
        "type-mismatch",
        e.span,
        `"${e.op}" cannot apply to ${describe(a)}.`,
        "Use a number (or a yes/no for !)."
      );
    }
    case "binary":
      return arith(e.op, evalExpr(e.l, env), evalExpr(e.r, env), e.span);
    case "lambda":
      return { t: "fn", params: e.params, body: e.body, env };
    case "list":
      return { t: "list", items: e.items.map((i) => evalExpr(i, env)) };
    case "record": {
      const o = newObj(null);
      for (const f of e.fields) {
        if (o.members.has(f.name))
          fail("duplicate-name", f.span, `"${f.name}" is written twice in this record.`, "Write each field once.");
        o.members.set(f.name, { kind: "input", expr: f.value, span: f.span, env });
      }
      return o;
    }
    case "derive": {
      const base = evalExpr(e.base, env);
      if (base.t !== "obj")
        return fail(
          "not-a-form",
          e.base.span,
          `A body can follow a form, not ${describe(base)}.`,
          'Write a form before the "{".'
        );
      return extend(base, e.body, env);
    }
    case "polar": {
      const one = (iv, what) => {
        if (iv === null)
          fail(
            "not-a-place",
            e.span,
            `A place has one ${what}, this has "*".`,
            `Write one ${what} (a region takes a distribution later).`
          );
        if (iv && iv.lo !== iv.hi)
          fail("not-a-place", e.span, `A place has one ${what}, this spans ${iv.lo}..${iv.hi}.`, `Write one ${what}.`);
        return iv?.lo;
      };
      const bearing = one(e.bearing, "bearing");
      const distance = one(e.distance, "distance");
      if (bearing === void 0 || distance === void 0)
        return fail(
          "not-a-place",
          e.span,
          "A place needs a bearing and a distance.",
          "Write @bearing/distance or @bearing/distance/height."
        );
      const b = bearing * Math.PI / 180;
      const h = one(e.elevation, "height");
      return { t: "place", x: distance * Math.sin(b), z: -distance * Math.cos(b), h };
    }
    case "range": {
      const lo = evalExpr(e.lo, env);
      const hi = evalExpr(e.hi, env);
      if (lo.t === "color" && hi.t === "color") return { t: "colors", lo: lo.rgb, hi: hi.rgb };
      if (lo.t !== "num" || hi.t !== "num")
        return fail(
          "type-mismatch",
          e.span,
          `A range runs between two numbers or two colors, found ${describe(lo)} and ${describe(hi)}.`,
          "Write 1m..5m, or one color(...)..another."
        );
      if (lo.dim !== hi.dim)
        return fail(
          "dimension-mismatch",
          e.span,
          `The ends of a range need one unit, found ${DIMS[lo.dim]} and ${DIMS[hi.dim]}.`,
          "Give both ends the same unit."
        );
      if (lo.v > hi.v)
        return fail(
          "bad-range",
          e.span,
          `The range ends before it begins (${lo.v}..${hi.v}).`,
          "Write the smaller end first."
        );
      return { t: "range", lo: lo.v, hi: hi.v, dim: lo.dim };
    }
  }
}
function extend(base, body, env) {
  const o = newObj(base);
  const written = /* @__PURE__ */ new Set();
  for (const d of body.decls) {
    if (written.has(d.name))
      fail("duplicate-name", d.span, `"${d.name}" is declared twice in this body.`, "Declare each name once.");
    written.add(d.name);
    declare(o, base, d, env);
  }
  return o;
}
function declare(o, base, d, env) {
  const known2 = () => memberNames(base);
  switch (d.k) {
    case "input":
      o.members.set(d.name, { kind: "input", type: d.type, expr: d.default, span: d.span, env });
      return;
    case "output":
      o.members.set(d.name, { kind: "output", type: d.type, expr: d.expr, span: d.span, env });
      return;
    case "part":
    case "let":
      o.members.set(d.name, { kind: d.k, expr: d.expr, span: d.span, env });
      return;
    case "omit":
      if (!lookup(base, d.name)) {
        const g = nearest(d.name, known2());
        fail(
          "omit-unknown",
          d.span,
          `"${d.name}" is not a member of the form, so there is nothing to omit.`,
          g ? `Did you mean "${g}"?` : "Omit a member the form has."
        );
      }
      o.members.set(d.name, null);
      return;
    case "override": {
      const m = lookup(base, d.name);
      if (!m) {
        const g = nearest(d.name, known2());
        fail(
          "unknown-input",
          d.span,
          `The form has no input "${d.name}".`,
          g ? `Did you mean "${g}"?` : known2().length > 0 ? `Its inputs are ${known2().join(", ")}.` : "It has no inputs: write its name alone, with no { }."
        );
      }
      if (m.kind !== "input")
        fail(
          "output-override",
          d.span,
          `"${d.name}" is ${m.kind === "output" ? "an output, which is read-only" : `a ${m.kind}, which is not settable`}.`,
          "Set an input."
        );
      o.members.set(d.name, { kind: "input", type: m.type, expr: d.expr, span: d.span, env });
      return;
    }
  }
}
function native(name, sig, build2) {
  return {
    t: "native",
    name,
    call(args, spans, at) {
      if (args.length !== sig.length)
        fail(
          "bad-call",
          at,
          `${name} takes ${sig.length} arguments, got ${args.length}.`,
          `Write ${name}(${sig.length} values).`
        );
      const vs = args.map((a, i) => {
        const want = sig[i];
        if (a.t !== "num")
          return fail(
            "type-mismatch",
            spans[i],
            `Argument ${i + 1} of ${name} must be a number, found ${describe(a)}.`,
            "Write a number."
          );
        if (a.dim !== want)
          return fail(
            "dimension-mismatch",
            spans[i],
            `Argument ${i + 1} of ${name} must be ${DIMS[want]}, found ${DIMS[a.dim]}.`,
            want === "length" ? "Write a length, like 5000m." : "Write a plain number."
          );
        return a.v;
      });
      return { t: "field", dim: "length", node: build2(vs) };
    }
  };
}
var sum = {
  t: "native",
  name: "sum",
  call(args, spans, at) {
    const l = args[0];
    if (args.length !== 1 || l?.t !== "list")
      return fail("bad-call", at, "sum takes one list of fields.", "Write sum([a, b, ...]).");
    if (l.items.length === 0) return fail("bad-call", at, "sum of an empty list.", "Give sum at least one field.");
    return { t: "field", dim: "length", node: add(...l.items.map((v) => asField(v, spans[0]))) };
  }
};
var WANTED = {
  length: "a length",
  none: "a plain number",
  angle: "an angle",
  colors: "a color or a range of colors",
  "share or colors": "a plain number, a color or a range of either"
};
function checkArgs(name, a, spans, at, ws, optional = 0) {
  if (a.length > ws.length || a.length < ws.length - optional)
    fail(
      "bad-call",
      at,
      `${name} takes ${ws.length - optional === ws.length ? ws.length : `${ws.length - optional} to ${ws.length}`} arguments, got ${a.length}.`,
      `Check the arguments of ${name}.`
    );
  a.forEach((v, i) => {
    const w = ws[i];
    const ok = w === "length" || w === "none" || w === "angle" ? v.t === "num" && v.dim === w : w === "field" ? v.t === "field" && v.dim === "length" : w === "bool" ? v.t === "bool" : w === "range" ? v.t === "range" : w === "place" ? v.t === "place" : w === "course" ? v.t === "course" : w === "matter" ? v.t === "matter" : w === "color" || w === "colors" ? v.t === "color" || v.t === "colors" && w === "colors" : w === "share or colors" ? v.t === "color" || v.t === "colors" || (v.t === "num" || v.t === "range") && v.dim === "none" : w === "list" ? v.t === "list" : v.t === "obj";
    if (!ok) {
      if (w === "field" && v.t !== "field") notLowerable(v, spans[i]);
      if (w === "field")
        fail(
          "dimension-mismatch",
          spans[i],
          `Argument ${i + 1} of ${name} must be a field of lengths, found ${describe(v)}.`,
          "Give a field of lengths here."
        );
      fail(
        "type-mismatch",
        spans[i],
        `Argument ${i + 1} of ${name} must be ${WANTED[w] ?? `a ${w}`}, found ${describe(v)}.`,
        w === "length" ? "Write a length, like 40m." : `Write ${WANTED[w] ?? `a ${w}`}.`
      );
    }
  });
  return a;
}
var nn = (v) => v.v;
var fn = (name, ws, optional, call) => [
  name,
  { t: "native", name, call: (a, spans, at) => call(checkArgs(name, a, spans, at, ws, optional), spans, at) }
];
var objParts = (o) => {
  const layers = [];
  for (let l = o; l; l = l.base) layers.unshift(l);
  const seen = [];
  for (const l of layers) for (const n of l.members.keys()) if (!seen.includes(n)) seen.push(n);
  return seen.filter((n) => lookup(o, n)?.kind === "part");
};
var layered = (a, by, at) => {
  const under = a[0];
  return { ...under, layers: [...under.layers, { by, at, softness: nn(a[3]), matter: a[1] }] };
};
function oklch(l, c, h) {
  const a = c * Math.cos(h * Math.PI / 180);
  const b = c * Math.sin(h * Math.PI / 180);
  const l3 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m3 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s3 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3
  ];
  const enc = (x) => Math.min(1, Math.max(0, x <= 31308e-7 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
  return [enc(lin[0]), enc(lin[1]), enc(lin[2])];
}
function summitsOf(list, span) {
  const out = [];
  for (const it of list.items) {
    if (it.t !== "obj") continue;
    const w = lookup(it, "where") ? read(it, "where", span) : void 0;
    if (w?.t === "place" && w.h !== void 0) out.push(w);
  }
  return out;
}
var terrainAngle = (bearing) => ((bearing + 270) % 360 + 360) % 360;
function splineThrough(pts, pieces = 12) {
  const at = (i) => pts[i];
  const out = [at(0)];
  const mix = (a, b, t) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t
  ];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p1 = at(i);
    const p2 = at(i + 1);
    const p0 = i > 0 ? at(i - 1) : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
    const p3 = i + 2 < pts.length ? at(i + 2) : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
    const t1 = Math.sqrt(Math.max(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), 1e-3));
    const t2 = t1 + Math.sqrt(Math.max(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), 1e-3));
    const t3 = t2 + Math.sqrt(Math.max(Math.hypot(p3[0] - p2[0], p3[1] - p2[1]), 1e-3));
    for (let j = 1; j <= pieces; j++) {
      const t = t1 + (t2 - t1) * (j / pieces);
      const a1 = mix(p0, p1, t / t1);
      const a2 = mix(p1, p2, (t - t1) / (t2 - t1));
      const a3 = mix(p2, p3, (t - t2) / (t3 - t2));
      out.push(mix(mix(a1, a2, t / t2), mix(a2, a3, (t - t1) / (t3 - t1)), (t - t1) / (t2 - t1)));
    }
  }
  return out;
}
var linear = (rgb) => rgb.map((x) => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
var encoded = (rgb) => rgb.map((x) => x <= 31308e-7 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
function endsOf(v) {
  if (v?.t === "color") return [linear(v.rgb), linear(v.rgb)];
  if (v?.t === "colors") return [linear(v.lo), linear(v.hi)];
  const [lo, hi] = v?.t === "range" ? [v.lo, v.hi] : [nn(v), nn(v)];
  return [
    [lo, lo, lo],
    [hi, hi, hi]
  ];
}
var rangeOf = (v) => [v.lo, v.hi];
function extreme(name, of, l, at) {
  const [first] = l.items;
  if (!first) return fail("bad-call", at, `${name} of an empty list.`, `Give ${name} at least one value.`);
  if (l.items.some((v) => v.t === "field"))
    return { t: "field", dim: "length", node: of(...l.items.map((v) => asField(v, at))) };
  for (const v of l.items)
    if (v.t !== "num" || v.dim !== first.dim)
      fail("type-mismatch", at, `${name} found ${describe(first)} beside ${describe(v)}.`, "Use one unit, or fields.");
  return worked(name, first.dim, ...l.items);
}
var NATIVES = [
  [
    "noise",
    native(
      "noise",
      ["length", "length", "none", "none"],
      ([scale, amp, octaves, seed]) => noise({ scale, amp, octaves, seed })
    )
  ],
  [
    "cone",
    native(
      "cone",
      ["length", "length", "length", "length"],
      ([x, z, height, radius]) => cone({ x, z, height, radius })
    )
  ],
  ["flat", native("flat", ["length"], ([h]) => flat(h))],
  ["sum", sum],
  // the height above `level` of the tallest summit in a list of forms
  fn("tallest", ["list", "length"], 0, (a, spans) => ({
    t: "num",
    v: Math.max(...summitsOf(a[0], spans[0]).map((p) => p.h - nn(a[1])), 0),
    dim: "length"
  })),
  fn("high", ["list"], 0, (a, spans) => extreme("high", high, a[0], spans[0])),
  // where all of some fields hold: the lowest of them
  fn("low", ["list"], 0, (a, spans) => extreme("low", low, a[0], spans[0])),
  fn("curve", ["field", "none", "none", "length"], 0, (a) => ({
    t: "field",
    dim: "length",
    node: curve(a[0].node, { power: nn(a[1]), contrast: nn(a[2]), height: nn(a[3]) })
  })),
  // a field times a compass sector: bearings in degrees clockwise from north, the ring near..far, rising over `edge`
  fn("sector", ["field", "angle", "angle", "length", "length", "length"], 0, (a) => ({
    t: "field",
    dim: "length",
    node: sector(a[0].node, { from: nn(a[1]), to: nn(a[2]), near: nn(a[3]), far: nn(a[4]), edge: nn(a[5]) })
  })),
  // the masses of a range: Terrain's scatter of cones over the sector,
  // standing where the summits do (their distances widened by reachIn and
  // reachOut), of a height that is a share of the tallest summit above `level`
  fn(
    "scatter",
    [
      "list",
      "length",
      "angle",
      "angle",
      "length",
      "length",
      "length",
      "none",
      "none",
      "range",
      "range",
      "length",
      "length"
    ],
    0,
    (a, spans) => {
      const [summits, level, from, to, near, far, spacing, evenness, number, radius, share, reachIn, reachOut] = [
        summitsOf(a[0], spans[0]),
        nn(a[1]),
        nn(a[2]),
        nn(a[3]),
        nn(a[4]),
        nn(a[5]),
        nn(a[6]),
        nn(a[7]),
        nn(a[8]),
        rangeOf(a[9]),
        rangeOf(a[10]),
        nn(a[11]),
        nn(a[12])
      ];
      const tallest = Math.max(...summits.map((p) => p.h - level), 0);
      if (tallest <= 0)
        fail(
          "bad-call",
          spans[0],
          "The range has no summit above the sea, so its masses have no height.",
          "Give the range a part with a place whose height is above the sea."
        );
      const dist = summits.map((p) => Math.hypot(p.x, p.z));
      const cones = scatterCones({
        near: Math.max(near, Math.min(...dist, far) - reachIn),
        far: Math.min(far, Math.max(...dist, 0) + reachOut),
        from: terrainAngle(from),
        to: terrainAngle(to),
        spacing,
        evenness,
        number,
        radius,
        height: [share[0] * tallest, share[1] * tallest]
      });
      if (cones.length === 0)
        fail(
          "bad-call",
          spans[0],
          "The range lays no masses between its summits.",
          "Widen its sector or its distances."
        );
      return { t: "field", dim: "length", node: high(flat(0), peak(cones)) };
    }
  ),
  // the crest from the summits (east to west by Terrain's angle) to the saddle, at the lowest summit's height
  fn("crest", ["list", "place", "length", "none", "length"], 0, (a, spans) => {
    const saddle = a[1];
    const summits = summitsOf(a[0], spans[0]).filter((p) => !(p.x === saddle.x && p.z === saddle.z));
    if (summits.length === 0)
      fail(
        "bad-call",
        spans[0],
        "The ridge has no summits to join to the saddle.",
        "Give the range parts with a height."
      );
    const bearing = (p) => (Math.atan2(p.x, -p.z) * 180 / Math.PI + 360) % 360;
    const order = [...summits].sort((p, q) => terrainAngle(bearing(q)) - terrainAngle(bearing(p)));
    const level = nn(a[4]);
    const knots = splineThrough([...order, saddle].map((p) => [p.x, p.z]));
    const base = ridge({
      radius: nn(a[2]),
      falloff: nn(a[3]),
      height: Math.min(...summits.map((p) => p.h - level)),
      knots
    });
    return { t: "field", dim: "length", node: base };
  }),
  fn("blur", ["field", "length"], 0, (a) => ({
    t: "field",
    dim: "length",
    node: blur(a[0].node, nn(a[1]))
  })),
  // a course: its places, each a place or a form that writes its `where` and, beside it,
  // the lengths the course carries at that knot
  fn("course", ["list", "bool"], 1, (a, spans) => {
    const l = a[0];
    const names2 = [];
    const lengths = [];
    const knots = l.items.map((v, i) => {
      if (v.t === "place") {
        names2.push([]);
        lengths.push({});
        return [v.x, v.z];
      }
      const where = v.t === "obj" && lookup(v, "where") ? read(v, "where", spans[0]) : void 0;
      if (v.t !== "obj" || where?.t !== "place")
        return fail(
          "type-mismatch",
          spans[0],
          `Item ${i + 1} of a course must be a place or a form with a place in its "where", found ${describe(v)}.`,
          "Write places like @N/100m."
        );
      const own = {};
      for (const n of memberNames(v)) {
        if (n === "where") continue;
        const m = read(v, n, spans[0]);
        if (m.t === "num" && m.dim === "length") own[n] = m.v;
      }
      names2.push(Object.keys(own).sort());
      lengths.push(own);
      return [where.x, where.z];
    });
    if (knots.length < 2)
      fail(
        "bad-call",
        spans[0],
        `A course needs at least two places, got ${knots.length}.`,
        "Write two or more places."
      );
    const first = names2[0];
    names2.forEach((n, i) => {
      if (n.join() !== first.join())
        fail(
          "bad-call",
          spans[0],
          `Item ${i + 1} of the course writes ${n.join(", ") || "no values"}, but item 1 writes ${first.join(", ") || "none"}.`,
          "Write the same values at every place of a course."
        );
    });
    const values2 = {};
    for (const n of first) values2[n] = lengths.map((o) => o[n]);
    return { t: "course", knots, closed: a[1] ? a[1].v : false, values: values2 };
  }),
  fn("shore", ["field", "course", "length", "length", "none", "length", "length"], 0, (a) => {
    const c = a[1];
    return {
      t: "field",
      dim: "length",
      node: shoreOf(a[0].node, {
        knots: c.knots,
        closed: c.closed,
        level: nn(a[2]),
        bank: nn(a[3]),
        beach: nn(a[4]),
        lip: nn(a[5]),
        depth: nn(a[6])
      })
    };
  }),
  fn("inland", ["course", "length"], 0, (a) => {
    const c = a[0];
    return { t: "field", dim: "length", node: inlandOf({ knots: c.knots, closed: c.closed }, nn(a[1])) };
  }),
  // `reach` less the distance from a place, or from a course's nearer edge (a line, where no place writes a width)
  fn("distance", ["place"], 0, (a) => ({
    t: "field",
    dim: "length",
    node: distanceOf(a[0].x, a[0].z)
  })),
  fn("disc", ["place", "length"], 0, (a, spans) => {
    const [c, r] = [a[0], nn(a[1])];
    if (!(r > 0))
      fail("bad-call", spans[1], `disc needs a radius over 0, got ${r} m.`, "Write a length, like 5m.");
    return { t: "field", dim: "none", node: discOf(c.x, c.z, r) };
  }),
  [
    "smoothstep",
    {
      t: "native",
      name: "smoothstep",
      call: (a, spans, at) => {
        const f = a[2];
        if (a.length !== 3 || f?.t !== "field")
          return fail("bad-call", at, "smoothstep takes lo, hi and a field.", "Write smoothstep(0m, 50cm, field).");
        for (const k of [0, 1]) {
          const v = a[k];
          if (v.t !== "num" || v.dim !== f.dim)
            fail(
              "dimension-mismatch",
              spans[k],
              `Argument ${k + 1} of smoothstep must be ${f.dim === "none" ? "a plain number" : "a length"} like its field, found ${describe(v)}.`,
              f.dim === "none" ? "Write a plain number." : "Write a length, like 50cm."
            );
        }
        const [lo, hi] = [nn(a[0]), nn(a[1])];
        if (!(hi > lo))
          fail(
            "bad-call",
            spans[1],
            `smoothstep needs hi over lo, got ${lo} and ${hi}.`,
            "Write the low end first."
          );
        return { t: "field", dim: "none", node: smoothstepOf(lo, hi, f.node) };
      }
    }
  ],
  [
    "within",
    {
      t: "native",
      name: "within",
      call: (a, spans, at) => {
        const of = a[0]?.t === "place" ? "place" : "course";
        checkArgs("within", a, spans, at, [of, "length"]);
        const [c, reach] = [a[0], nn(a[1])];
        if (!(reach > 0))
          fail(
            "bad-call",
            spans[1],
            `within needs a reach over 0, got ${reach} m.`,
            "Write a length, like 4m."
          );
        return {
          t: "field",
          dim: "length",
          node: c.t === "place" ? withinOf([[c.x, c.z]], reach) : withinOf(c.knots, reach, c.values["width"], c.closed)
        };
      }
    }
  ],
  fn("gullies", ["field", "length", "none", "none", "length", "none", "none", "angle", "none"], 0, (a) => ({
    t: "field",
    dim: "length",
    node: gullies(a[0].node, {
      scale: nn(a[1]),
      octaves: nn(a[2]),
      gain: nn(a[3]),
      depth: nn(a[4]),
      sharpness: nn(a[5]),
      branching: nn(a[6]),
      slope: nn(a[7]),
      seed: nn(a[8])
    })
  })),
  fn("round", ["field", "length"], 0, (a) => ({
    t: "field",
    dim: "length",
    node: round(a[0].node, nn(a[1]))
  })),
  fn("matter", ["colors", "none", "share or colors"], 0, ([color, roughness, transmission], spans, at) => {
    if (endsOf(transmission).flat().some((x) => !(x >= 0 && x <= 1)))
      fail(
        "type-mismatch",
        spans[2] ?? at,
        "A transmission is a share of the light, from 0 to 1.",
        "Write a number from 0 to 1."
      );
    const plain = color?.t === "color" && transmission?.t === "num";
    const made = { t: "matter", roughness: nn(roughness), layers: [] };
    if (plain) return { ...made, color: color.rgb, transmission: transmission.v };
    const ends = { color: endsOf(color), transmission: endsOf(transmission) };
    return { ...made, color: encoded(ends.color[0]), transmission: ends.transmission[0][1], ends };
  }),
  // `under` with `over` laid on it where the ground is steeper than the angle, or higher above the sea than the length,
  // over the softness (a share of it)
  fn("steeper", ["matter", "matter", "angle", "none"], 0, (a) => layered(a, "slope", nn(a[2]) * Math.PI / 180)),
  fn("higher", ["matter", "matter", "length", "none"], 0, (a) => layered(a, "height", nn(a[2]))),
  fn("color", ["none", "none", "angle", "none"], 0, (a) => ({ t: "color", rgb: oklch(nn(a[0]), nn(a[1]), nn(a[2])) })),
  fn("parts", ["obj"], 0, (a, spans) => {
    const o = a[0];
    return { t: "list", items: objParts(o).map((n) => read(o, n, spans[0])) };
  }),
  // hold the ground to the height each listed form's `where` states (a place with no height stands on the ground:
  // nothing to hold)
  fn("pinned", ["field", "list"], 0, (a, spans) => {
    const pins = [];
    const visit = (it) => {
      if (it.t !== "obj") return;
      const w = lookup(it, "where") ? read(it, "where", spans[1]) : void 0;
      if (w?.t !== "place") {
        for (const n of objParts(it)) visit(read(it, n, spans[1]));
        return;
      }
      if (w.h === void 0) return;
      const r = lookup(it, "radius") ? read(it, "radius", spans[1]) : void 0;
      if (r?.t !== "num" || r.dim !== "length")
        fail(
          "no-member",
          spans[1],
          "A form that states a height in its place holds the ground by a radius, and this has none.",
          "Give it a radius: a length."
        );
      pins.push({ x: w.x, z: w.z, height: w.h, radius: r.v });
    };
    for (const it of a[1].items) visit(it);
    return { t: "field", dim: "length", node: pin(a[0].node, pins) };
  }),
  // cut the bed of each listed form's `course` into the ground: its width, depth and valleyWidth at each place,
  // and its level (written at every place, or none: the ground's running minimum down it)
  fn("trenched", ["field", "list"], 0, (a, spans) => {
    let node = a[0].node;
    for (const it of a[1].items) {
      const c = it.t === "obj" && lookup(it, "course") ? read(it, "course", spans[1]) : void 0;
      if (it.t !== "obj" || c?.t !== "course")
        fail(
          "type-mismatch",
          spans[1],
          `A river to cut must be a form with a course, found ${describe(it)}.`,
          "List forms like river { course = ... }."
        );
      const course = c;
      const v = (name, i) => {
        const own = course.values[name]?.[i];
        if (own !== void 0) return own;
        const d = lookup(it, name) ? read(it, name, spans[1]) : void 0;
        if (d?.t !== "num" || d.dim !== "length")
          fail(
            "no-member",
            spans[1],
            `A river's ${name} is written at each place of its course or once on the river, and this has neither.`,
            `Write ${name} = ... in each place, or on the river.`
          );
        return d.v;
      };
      const level = course.values["level"];
      const reaches = course.knots.map(([x, z], i) => ({
        x,
        z,
        width: v("width", i),
        depth: v("depth", i),
        valleyWidth: v("valleyWidth", i),
        level: level?.[i]
      }));
      try {
        node = trenchOf(node, reaches);
      } catch (e) {
        if (e instanceof FieldError) fail("bad-call", spans[1], e.message, "Check the river's course.");
        throw e;
      }
    }
    return { t: "field", dim: "length", node };
  }),
  // so many things, each made from its number: 0, 1, 2 ...
  [
    "each",
    {
      t: "native",
      name: "each",
      call([n, make2], _spans, at) {
        if (n?.t !== "num" || n.dim !== "none" || make2?.t !== "fn")
          return fail("bad-call", at, "each takes a number and a function.", "Write each(3, (i) => ...).");
        if (n.code) return { t: "many", count: n, make: (i) => applied(make2, [i], at) };
        const { v } = worked("count", "none", n);
        const things = () => Array.from({ length: v }, (_, i) => applied(make2, [num(i)], at));
        return writing() ? counted(n, (i) => applied(make2, [i], at), things) : { t: "list", items: things() };
      }
    }
  ],
  // a number from 0 to 1, always the same for the same numbers: a thing's own, then which part and which of its draws
  [
    "random",
    {
      t: "native",
      name: "random",
      call(args, _spans, at) {
        const [own, ...rest] = args.map(
          (v) => v.t === "num" && v.dim === "none" && (v.code !== void 0 || Number.isInteger(v.v)) ? v : fail(
            "bad-call",
            at,
            `random takes whole numbers, found ${v.t === "num" ? v.v : describe(v)}.`,
            "Write random(number, 1)."
          )
        );
        if (!own || !rest[0])
          return fail("bad-call", at, "random takes two numbers or more.", "Write random(number, 1).");
        return worked(
          "share",
          "none",
          rest.reduce((h, n) => worked("mix", "none", h, n), own)
        );
      }
    }
  ],
  fn("whole", ["none"], 0, ([a]) => worked("whole", "none", a)),
  fn("power", ["none", "none"], 0, ([a, b]) => worked("power", "none", a, b)),
  fn("cos", ["angle"], 0, ([a]) => worked("cos", "none", a)),
  // a place worked out: @bearing/distance/height, from numbers
  fn("place", ["angle", "length", "length"], 1, ([b, d, h]) => {
    const [bearing, away] = [b, d];
    const z = worked("mul", "length", away, worked("cos", "none", bearing));
    return placed(worked("mul", "length", away, worked("sin", "none", bearing)), worked("neg", "length", z), h);
  }),
  ["object", newObj(null)]
];
function readWritten(o, n, at) {
  try {
    return read(o, n, at);
  } catch (e) {
    if (e instanceof DiagError && e.diag.code === "unbound-input" && !o.members.has(n))
      return fail("unbound-input", at, e.diag.message, e.diag.help);
    throw e;
  }
}
function check(o, at, seen = /* @__PURE__ */ new Set()) {
  if (seen.has(o)) return;
  seen.add(o);
  for (const n of memberNames(o)) {
    const m = lookup(o, n);
    if (m.expr === void 0) continue;
    if (n === "touched" && !o.members.has(n)) continue;
    if ((n === "contents" || n === "trunkWidth" || m.kind === "let") && kindOf(o) === "plant") continue;
    const v = readWritten(o, n, at);
    if (v.t === "obj") check(v, m.span, seen);
    else if (v.t === "list") {
      for (const it of v.items) if (it.t === "obj") check(it, m.span, seen);
    }
  }
}
var documents = /* @__PURE__ */ new WeakSet();
var libraryNames = /* @__PURE__ */ new WeakMap();
var holders = /* @__PURE__ */ new WeakSet();
function straysIn(scene) {
  const its = askedOf.get(scene);
  if (!its) throw new Error("straysIn: the scene must come from evaluate.");
  const reached = /* @__PURE__ */ new Set();
  const next = [...its.used];
  for (let m = next.pop(); m; m = next.pop()) {
    if (reached.has(m)) continue;
    reached.add(m);
    next.push(...its.from.get(m) ?? []);
  }
  const written = ({ env }) => {
    for (let e = env; e; e = e.parent) if (documents.has(e)) return true;
    return false;
  };
  const [unread, matters] = [[], []];
  const told2 = /* @__PURE__ */ new Set();
  const stray = (m, path) => {
    if (!told2.has(m)) unread.push({ path, span: m.span, part: m.kind === "part" });
    told2.add(m);
  };
  const seen = /* @__PURE__ */ new Set();
  const walk = (o, path) => {
    if (seen.has(o)) return;
    seen.add(o);
    for (const n of memberNames(o)) {
      const m = lookup(o, n);
      if (!m.expr || m.kind === "let" || m.kind === "output") continue;
      if (!reached.has(m)) {
        if (written(m) || holders.has(o) && m.kind === "input") stray(m, `${path}${n}`);
        continue;
      }
      const v = o.cache.get(n);
      const inside2 = v?.t === "obj" && m.kind === "part" && o !== scene && !holders.has(o) ? memberNames(v) : [];
      const said = inside2.map((it) => lookup(v, it)).filter((it) => it.expr && it.kind !== "let" && written(it));
      if (said.length > 0 && !said.some((it) => reached.has(it))) stray(m, `${path}${n}`);
      else if (v?.t === "obj") walk(v, `${path}${n}.`);
      else if (v?.t === "list") {
        for (const [i, it] of v.items.entries()) if (it.t === "obj") walk(it, `${path}${n}[${i}].`);
      } else if (v?.t === "matter" && written(m) && !told2.has(m)) {
        told2.add(m);
        const names2 = [];
        let usual;
        for (let l = o; l; l = l.base) {
          const name = libraryNames.get(l);
          if (name === void 0) continue;
          names2.push(name);
          if (!usual && lookup(l, n)?.expr) usual = read(l, n, m.span);
        }
        if (usual?.t === "matter")
          matters.push({ path: `${path}${n}`, span: m.span, madeFrom: names2, name: n, matter: v, usual });
      }
    }
  };
  walk(scene, "");
  return { unread, matters };
}
var sceneSpans = /* @__PURE__ */ new WeakMap();
var preludeScores = /* @__PURE__ */ new WeakMap();
var libraries = /* @__PURE__ */ new Map();
function libraryOf(prelude) {
  const had = libraries.get(prelude ?? "");
  if (had) return had;
  const env = { vars: new Map(NATIVES), parent: null };
  if (prelude !== void 0) {
    let pre;
    try {
      pre = parse(prelude);
      for (const l of pre.lets) {
        const v = evalExpr(l.expr, env);
        env.vars?.set(l.name, v);
        const kind = THINGS.find((k) => k === l.name);
        if (kind && v.t === "obj") thingForms.set(v, kind);
        if (l.name === "flower" && v.t === "obj") flowerForms.add(v);
        if (v.t === "obj") library.add(v);
        if (v.t === "obj" && !libraryNames.has(v)) libraryNames.set(v, l.name);
        const piece = PIECES2.find((k) => k === l.name);
        if (piece && v.t === "obj") pieceForms.set(v, piece);
        const leaf = LEAVES.find((k) => k === l.name);
        if (leaf && v.t === "obj") leafForms.set(v, leaf);
        const named = NAMES.find((k) => k === l.name);
        if (named && v.t === "obj") namedForms.set(v, named);
      }
    } catch (e) {
      if (e instanceof DiagError) throw new Error(`prelude.form ${formatDiagnostic(e.diag)}`, { cause: e });
      throw e;
    }
  }
  libraries.set(prelude ?? "", env);
  return env;
}
function evaluate(src, overrides = {}, prelude) {
  afresh();
  asking = nobody();
  const doc = parse(src);
  const parent = libraryOf(prelude);
  const env = { vars: /* @__PURE__ */ new Map(), parent };
  documents.add(env);
  const scores = parent.vars?.get("scores");
  for (const l of doc.lets) env.vars?.set(l.name, evalExpr(l.expr, env));
  if (!doc.scene) fail("no-scene", doc.span, "The document has no final expression.", "End it with the form to show.");
  let scene = evalExpr(doc.scene, env);
  if (scene.t !== "obj")
    return fail(
      "not-a-form",
      doc.scene.span,
      `The scene must be a form, found ${describe(scene)}.`,
      "End the document with a form."
    );
  const names2 = Object.keys(overrides);
  if (names2.length) {
    const decls = names2.map((name) => {
      const x = overrides[name];
      return {
        k: "override",
        name,
        expr: { k: "num", v: x.v, dim: x.dim, span: doc.scene?.span },
        span: doc.scene?.span
      };
    });
    scene = extend(scene, { decls, span: doc.scene.span }, env);
  }
  asking.checking = true;
  check(scene, doc.scene.span);
  asking.checking = false;
  askedOf.set(scene, asking);
  sceneSpans.set(scene, doc.scene.span);
  if (scores) preludeScores.set(scene, scores);
  return scene;
}
var numberOf = (o, path, at) => {
  const v = given(o, "number", at);
  if (v?.t === "num") return v.v;
  return Number.parseInt(cyrb53(path).slice(-7), 16) % 1000003;
};
var worldValue = (o, name, t, at) => {
  const v = read(o, name, at);
  return v.t === t ? v : fail("type-mismatch", at, `"${name}" must be ${t}, found ${describe(v)}.`, `Check ${name}.`);
};
var whitewaterOf = (v, at) => {
  if (!(lookup(v, "from") && lookup(v, "to") && lookup(v, "width") && lookup(v, "bend") && lookup(v, "cover")))
    return void 0;
  const from = worldValue(v, "from", "place", at);
  const to = worldValue(v, "to", "place", at);
  const width = worldValue(v, "width", "num", at).v;
  const bend = worldValue(v, "bend", "num", at).v;
  const cover = worldValue(v, "cover", "num", at).v;
  if (width <= 0 || cover < 0 || cover > 1 || from.x === to.x && from.z === to.z)
    fail(
      "type-mismatch",
      at,
      "A whitewater stroke needs a positive width, different endpoints and cover from 0 to 1.",
      "Set from, to, width and cover on the whitewater stroke."
    );
  return { from: [from.x, from.z], to: [to.x, to.z], width, bend, cover };
};
var wrongIn = (v, kind, path, at) => (n, what, write) => fail("type-mismatch", v.members.get(n)?.span ?? at, `The ${kind} "${path}" needs ${what}.`, `Write ${write}.`);
var given = (v, n, at) => lookup(v, n)?.expr ? read(v, n, at) : void 0;
var THINGS = ["rock", "person", "seed", "plant"];
var thingForms = /* @__PURE__ */ new WeakMap();
var PIECES2 = ["strand", "shoot"];
var pieceForms = /* @__PURE__ */ new WeakMap();
var LEAVES = [
  "breathing",
  "becoming",
  "walking",
  "bell",
  "attending",
  "passing",
  "heart",
  "silence",
  "score",
  "menu"
];
var NAMED = {
  ...{ sun: "placed", moon: "placed", stars: "placed", flowers: "placed" },
  // (nowhere until a becoming lays them)
  ...{ circle: "laid", words: "laid" }
};
var NAMES = Object.keys(NAMED);
var isPlaced = (one) => NAMED[one] === "placed";
var namedForms = /* @__PURE__ */ new WeakMap();
var library = /* @__PURE__ */ new WeakSet();
function regionsOf(v, at, o = EYE) {
  return regionsIn(v, at).map((one) => one.r < 1e6 ? { ...one, x: one.x + o.x, z: one.z + o.z } : one);
}
function profileOf(v, at) {
  if (kindOf(v) || !lookup(v, "radius") || !lookup(v, "height") || !lookup(v, "where")) return;
  if (objParts(v).length)
    return fail(
      "type-mismatch",
      at,
      "A form with a radius and a height is a round thing itself, so it cannot carry parts.",
      "Write its radius and height in a part of their own, beside the others."
    );
  const h = given(v, "height", at);
  const radius = given(v, "radius", at);
  const span = lookup(v, "radius")?.span ?? at;
  if (h?.t !== "num" || h.dim !== "length" || !Number.isFinite(h.v) || h.v <= 0)
    return fail("type-mismatch", at, "A round form needs a positive height.", "Write height = 1m.");
  if (!radius || radius.t === "fn" && radius.params.length !== 1)
    return fail("type-mismatch", span, "Give a radius or a function of one height.", "Write radius = (y) => 2cm.");
  const radii = Array.from({ length: 129 }, (_, i) => {
    const y = h.v * i / 128;
    const r = radius.t === "fn" ? evalExpr(radius.body, {
      vars: /* @__PURE__ */ new Map([[radius.params[0], { t: "num", dim: "length", v: y }]]),
      parent: radius.env
    }) : radius;
    if (r.t !== "num" || r.dim !== "length" || !Number.isFinite(r.v) || r.v < 0)
      return fail(
        "type-mismatch",
        span,
        `At a height of ${Number(y.toPrecision(3))} m the radius must be a length of 0 or more, and it is ${r.t === "num" && r.dim === "length" ? `${Number(r.v.toPrecision(3))} m` : describe(r)}.`,
        "Write a formula that stays at 0 or over, as radius = (y) => 2cm."
      );
    return r.v;
  });
  const width = 2 * Math.max(...radii);
  if (!width) return fail("type-mismatch", span, "Every radius is zero.", "Give the form some width, as radius = 2cm.");
  return { height: h.v, width, radii };
}
function regionsIn(v, at) {
  const has = (n) => lookup(v, n)?.expr ? read(v, n, at) : void 0;
  const metres2 = (n) => {
    const x = has(n);
    return x?.t === "num" && x.dim === "length" ? x.v : void 0;
  };
  const course = has("course");
  if (course?.t === "course" && lookup(v, "depth")) {
    const own = course.values;
    const wide = own["width"] ?? course.knots.map(() => metres2("width") ?? 6);
    return course.knots.slice(1).flatMap(([x1, z1], i) => {
      const [x0, z0] = course.knots[i];
      const [w0, w1] = [wide[i], wide[i + 1]];
      const many = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / Math.max(w0, w1));
      return Array.from({ length: many }, (_, k) => {
        const t = (k + 0.5) / many;
        return { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, r: 1.2 * (w0 + (w1 - w0) * t), on: "water" };
      });
    });
  }
  if (lookup(v, "relief"))
    return objParts(v).flatMap((n) => {
      const one = read(v, n, at);
      return one.t === "obj" ? regionsOf(one, at) : [];
    });
  if (lookup(v, "level") && !lookup(v, "where") && !lookup(v, "shoreline")) return [{ x: 0, z: 0, r: 1e6, on: "sea" }];
  if (lookup(v, "of")) {
    const { plants, rocks } = membersOf(v, "where it is", at);
    return [...plants, ...rocks].map(standing);
  }
  if (has("height")?.t === "field") return [{ x: 0, z: 0, r: 1e6, on: "land" }];
  const where = has("where");
  const carries = carriesFrom(v, at);
  if (where?.t === "place" && !carries) {
    const profile = profileOf(v, at);
    if (profile) return [standing({ x: where.x, z: where.z, ...profile })];
    const height = metres2("height");
    const radius = metres2("radius");
    if (height === void 0) return radius === void 0 ? [] : [{ x: where.x, z: where.z, r: radius, on: "land" }];
    return [standing({ x: where.x, z: where.z, height, width: metres2("width") ?? height })];
  }
  return objParts(v).flatMap((n) => {
    const one = read(v, n, at);
    return one.t === "obj" ? regionsOf(one, at, carries) : [];
  });
}
var EYE = { x: 0, z: 0 };
function carriesFrom(v, at) {
  if (kindOf(v) || lookup(v, "of") || objParts(v).length === 0 || !lookup(v, "where")?.expr) return void 0;
  const w = read(v, "where", at);
  return w.t === "place" && w.h === void 0 ? { x: w.x, z: w.z } : void 0;
}
var standing = (one) => ({
  ...{ x: one.x, z: one.z, r: (one.width ?? one.height) / 2, on: one.height }
});
var whose = /* @__PURE__ */ new WeakMap();
var carriedAt = /* @__PURE__ */ new WeakMap();
function carry(o, at, from = EYE) {
  for (const n of objParts(o)) {
    const v = read(o, n, at);
    if (v.t !== "obj") continue;
    carriedAt.set(v, [...carriedAt.get(v) ?? [], from]);
    const own = carriesFrom(v, at);
    carry(v, at, own ? { x: from.x + own.x, z: from.z + own.z } : from);
  }
}
function takesPart(v) {
  for (let l = v; l; l = l.base) {
    const named = namedForms.get(l);
    if (named) return named;
  }
  if (kindOf(v) !== "person") return void 0;
  const thing = { person: -1 };
  whose.set(thing, v);
  return thing;
}
var flowerForms = /* @__PURE__ */ new WeakSet();
var isFlower = (v) => flowerForms.has(v) || v.base !== null && isFlower(v.base);
var leafForms = /* @__PURE__ */ new WeakMap();
var kindOf = (v) => {
  for (let l = v; l; l = l.base) {
    const kind = thingForms.get(l);
    if (kind) return kind;
  }
  return void 0;
};
function plainIn(m, what, at) {
  if (m.ends)
    fail(
      "type-mismatch",
      at,
      `${what} takes one color and a plain transmission.`,
      "Write let mine = matter(color(0.5, 0.05, 90\xB0, 1), 0.8, 0) above the world, and mine here. Ranges are for plants and rocks."
    );
  for (const l of m.layers) plainIn(l.matter, what, at);
  return m;
}
var matterIn = (o, n, what, at) => plainIn(worldValue(o, n, "matter", at), what, o.members.get(n)?.span ?? at);
function bareIn(o, n, what, at) {
  if (!lookup(o, n))
    fail(
      "unbound-input",
      at,
      `${what} is not said.`,
      `Write input ${n}: Matter = plain in it, or make it from ground.`
    );
  const m = matterIn(o, n, what, at);
  if (m.layers.length || m.transmission !== 0)
    fail(
      "type-mismatch",
      o.members.get(n)?.span ?? at,
      `${what} takes one matter that lets no light by.`,
      `Write ${n} = mine, with let mine = matter(color(0.54, 0.04, 80\xB0, 1), 0.9, 0) above the world.`
    );
  return m;
}
function ownIn(m, number, at) {
  const { ends, ...rest } = m;
  const layers = m.layers.map((l) => ({ ...l, matter: ownIn(l.matter, number, at) }));
  if (!ends) return { ...m, layers };
  const [least, most] = ends.transmission;
  if ((/* @__PURE__ */ new Set([...least, ...most])).size > 1)
    fail("type-mismatch", at, "A rock takes a plain transmission.", "Write a plain number, such as 0.");
  const share = number * 0.618034 % 1;
  const [lo, hi] = ends.color;
  return { ...rest, layers, color: encoded(lo.map((x, i) => x + share * (hi[i] - x))) };
}
var MORE = 2;
var endedOf = (m) => m.ends ?? { color: [linear(m.color), linear(m.color)], transmission: endsOf(num(m.transmission)) };
var alike = (a, b) => JSON.stringify(a) === JSON.stringify(b);
var FLOWERS_MOST = 12;
function flowersIn(grass, path, at) {
  const wrongList = wrongIn(grass, "grass", path, at);
  const list = given(grass, "flowers", at);
  if (list?.t !== "list" || list.items.length > FLOWERS_MOST)
    return wrongList("flowers", `a list of flowers, at most ${FLOWERS_MOST}`, "flowers = [poppy, cornflower]");
  return list.items.map((v, i) => {
    if (v.t !== "obj" || !isFlower(v))
      return wrongList(
        "flowers",
        `each of its flowers made from flower, not ${describe(v)}`,
        "flowers = [poppy, cornflower]"
      );
    const own = grass.members.get("flowers")?.span ?? at;
    const wrong = wrongIn(v, "flower", `${path}.flowers[${i}]`, own);
    const share = (n, range, eg) => between(v, n, range, "none", own, wrong, `${n} = ${eg}`);
    const matter = (n) => {
      const m = given(v, n, own);
      const eg = `${n} = mine, with let mine = matter(color(0.63, 0.2, 35\xB0, 1), 0.8, 0.9) above the world`;
      if (m?.t !== "matter" || m.layers.length) return wrong(n, `${n} made of one matter`, eg);
      if (!m.ends) return { color: [linear(m.color), linear(m.color)], transmission: m.transmission };
      if (new Set(m.ends.transmission.flat()).size > 1) return wrong(n, `${n} with a plain transmission`, eg);
      return { color: m.ends.color, transmission: m.ends.transmission[0][0] };
    };
    const petalCount = share("petalCount", [1, 10], "5");
    if (!Number.isInteger(petalCount)) return wrong("petalCount", "a whole number of petals", "petalCount = 5");
    return {
      petalCount,
      petalWidth: share("petalWidth", [0.01, 4], "0.85"),
      cup: between(v, "cup", [0, 90], "angle", own, wrong, "cup = 20\xB0"),
      width: between(v, "width", [1e-3, 1], "length", own, wrong, "width = 6cm"),
      middleWidth: share("middleWidth", [0, 1], "0.2"),
      petals: matter("petals"),
      middle: matter("middle")
    };
  });
}
function bladesOf(v, path, at) {
  const m = matterIn(v, "matter", "Grass", at);
  return m.layers.length ? wrongIn(
    v,
    "grass",
    path,
    lookup(v, "matter")?.span ?? at
  )(
    "matter",
    "one matter for its blades, with nothing lying on it",
    "matter = mine, with let mine = matter(color(0.47, 0.09, 125\xB0, 1), 0.8, 0.9) above the world"
  ) : m;
}
function standOf(v, path, at) {
  const rg = (n) => {
    const r = read(v, n, at);
    return r.t === "range" ? [r.lo, r.hi] : fail("type-mismatch", at, `"${n}" must be a range, found ${describe(r)}.`, `Write ${n} = 10cm..36cm.`);
  };
  const share = (n) => {
    const r = read(v, n, lookup(v, n)?.span ?? at);
    const sp = lookup(v, n)?.span ?? at;
    const node = r.t === "num" && r.dim === "none" ? flat(r.v) : r.t === "field" && r.dim === "none" ? r.node : fail(
      "dimension-mismatch",
      sp,
      `${path}.${n} must be a share (a plain number or a field of plain numbers), found ${describe(r)}.`,
      n === "where" ? "Write smoothstep(0m, 50cm, <a field of lengths>) to make a share of a length." : "Write a number from 0 to 1, or a field of them."
    );
    return node;
  };
  return {
    path,
    height: rg("height"),
    // (read when asked for: not every page draws these, and what nobody asks for is told, straysIn)
    get tuftWidth() {
      return rg("tuftWidth");
    },
    number: numberOf(v, path, at),
    matter: bladesOf(v, path, at),
    flowers: flowersIn(v, path, at),
    where: share("where"),
    get damping() {
      return share("damping");
    },
    get lean() {
      return share("lean");
    }
  };
}
function thingOf(v, path, at, spot, from = EYE) {
  const kind = kindOf(v);
  if (!kind) return void 0;
  const wrong = wrongIn(v, kind, path, at);
  const stands = () => {
    if (spot) return spot;
    const w = given(v, "where", at);
    if (w?.t !== "place" || w.h !== void 0)
      return wrong("where", "a place on the ground, with no height of its own", "where = @N/10m");
    return { x: from.x + w.x, z: from.z + w.z };
  };
  const metres2 = (n, write) => {
    const x2 = given(v, n, at);
    return x2?.t === "num" && x2.dim === "length" && x2.v > 0 ? x2.v : wrong(n, `a ${n} in metres, over 0`, write);
  };
  const { x, z } = stands();
  if (kind === "person") return { person: personOf(v, x, z, at, wrong) };
  if (kind === "seed") {
    if (!given(v, "touched", at)) wrong("touched", "touched, for it is there to be touched", "touched = bell {}");
    return { seed: { x, z } };
  }
  const number = numberOf(v, path, at);
  const height = metres2("height", "height = 1m");
  if (kind === "rock") return { rock: { x, z, height, width: metres2("width", "width = 1m"), number } };
  const crownBase = given(v, "crownBase", at);
  if (crownBase?.t !== "num" || crownBase.dim !== "length" || !(crownBase.v >= 0))
    return wrong("crownBase", "a crownBase in metres, 0 or more", "crownBase = 1m");
  if (crownBase.v >= height)
    wrong(
      "crownBase",
      `its crown to begin below its top: crownBase is ${crownBase.v} m, and height ${height} m`,
      `crownBase = ${Number((height / 4).toPrecision(2))}m`
    );
  const { look, given: own, trunkWidth } = madeOf(v, at, wrong);
  const one = {
    kind,
    x,
    z,
    height,
    width: metres2("width", "width = 1m"),
    crownBase: crownBase.v,
    number,
    look,
    given: own
  };
  const plant = { ...one, trunkWidth: trunkWidth(one) };
  tried(plant, at);
  return { plant, trunkWidth };
}
var drawnOnce = /* @__PURE__ */ new Map();
var REMEMBERED = 2e3;
var remembered = 0;
function tried(plant, at) {
  const { look, x, z, height, width, crownBase, number, given: its } = plant;
  const had = drawnOnce.get(look.program) ?? /* @__PURE__ */ new Set();
  const one = JSON.stringify([look.given, its, x, z, height, width, crownBase, number]);
  if (had.has(one)) return;
  try {
    plantOf({ ...plant, foot: [x, -1.7, z], slope: [0, 0] });
  } catch (e) {
    if (e instanceof FieldError)
      fail(
        "bad-call",
        at,
        `${e.message}.`,
        "Look at the places, widths, lengths and counts its strands and shoots are given."
      );
    throw e;
  }
  if (++remembered > REMEMBERED) {
    drawnOnce.clear();
    remembered = 0;
  }
  drawnOnce.set(look.program, had.add(one));
}
var OWN = ["height", "width", "crownBase", "trunkWidth"];
function matterOf(o, n, from) {
  const m = read(o, n, from);
  return m.t === "matter" && !m.layers.length ? endedOf(m) : fail(
    "type-mismatch",
    lookup(o, n)?.span ?? from,
    `The ${n} is ${describe(m)}, and must be one matter.`,
    isOpen(m) ? ROUND : "Use matter()."
  );
}
function piecesFrom(from, foliage) {
  const others = [];
  const kept = () => {
    const many = others.length;
    return () => {
      others.length = many;
    };
  };
  const matter = (o, solid) => {
    const its = lookup(o, "matter")?.expr ? matterOf(o, "matter", from) : foliage;
    const at_ = lookup(o, "matter")?.span ?? from;
    if (solid && its.transmission.flat().some((x) => x !== 0))
      fail(
        "type-mismatch",
        at_,
        "A strand lets no light by, and its matter does.",
        "Write a matter whose last part is 0."
      );
    if (alike(its, foliage)) return 0;
    const known2 = others.findIndex((one) => alike(one, its));
    if (known2 >= 0) return 2 + known2;
    if (others.length === MORE)
      fail(
        "not-yet",
        at_,
        `A plant is of its foliage and ${MORE} more matters at most.`,
        "Let some of them be the same."
      );
    return 1 + others.push(its);
  };
  const picture = (o, known2) => {
    const x = lookup(o, "picture")?.expr ? read(o, "picture", from) : void 0;
    const which = x?.t === "str" ? known2.indexOf(x.v) : -1;
    if (x && which < 0)
      fail(
        "type-mismatch",
        lookup(o, "picture")?.span ?? from,
        `There is no picture ${x.t === "str" ? `"${x.v}"` : `by ${describe(x)}`} here.`,
        isOpen(x) ? ROUND : `Write one of ${known2.map((one) => `"${one}"`).join(", ")}.`
      );
    return which;
  };
  const number = (o, n, dim) => {
    const x = settled(read(o, n, from));
    if (x.t !== "num" || x.dim !== dim)
      return fail(
        "type-mismatch",
        lookup(o, n)?.span ?? from,
        `Expected ${DIMS[dim]}, found ${describe(x)}.`,
        "Give one."
      );
    return codeOf(x);
  };
  const place = (o, n) => {
    const p = settled(read(o, n, from));
    if (p.t !== "place")
      return fail(
        "type-mismatch",
        lookup(o, n)?.span ?? from,
        `Expected a place, found ${describe(p)}.`,
        "Use place()."
      );
    const [x, z, h] = partsOf(p);
    return `[${[x, h ?? num(0), z].map(codeOf).join()}]`;
  };
  let limbs = 0;
  const draw = (one, limb) => {
    let piece;
    for (let l = one.t === "obj" ? one : null; l && !piece; l = l.base) piece = pieceForms.get(l);
    if (one.t !== "obj" || !piece)
      return fail(
        "type-mismatch",
        from,
        `A plant is made of strands and shoots, not ${describe(one)}.`,
        "Write strand {...}."
      );
    if (piece === "shoot") {
      const which = picture(one, SHOOT_PICTURES);
      const how2 = [number(one, "starts", "length"), matter(one, false), which, place(one, "outward")].join();
      doing(
        `pen.shoot(${place(one, "where")},${place(one, "toward")},${number(one, "length", "length")},${limb},${how2});`
      );
      return;
    }
    const line2 = read(one, "through", from);
    if (line2.t === "many" || line2.t === "either")
      fail("type-mismatch", from, `A strand's places can't be ${describe(line2)}.`, "Count them by a plain number.");
    if (line2.t !== "list" || line2.items.length < 2)
      return fail(
        "type-mismatch",
        from,
        "A strand runs through two places or more.",
        "through = [{ where; width }, ...]"
      );
    const all = (l) => l.items.flatMap((k) => k.t === "list" ? all(k) : [k]);
    const knots = all(line2).map(
      (k) => k.t === "obj" ? `[${place(k, "where")},${number(k, "width", "length")}]` : fail("type-mismatch", from, `A strand runs through { where; width }, not ${describe(k)}.`, "Give both.")
    );
    const spreads = read(one, "spreads", from);
    if (spreads.t === "bool" && spreads.code) notSettled();
    if (spreads.t !== "bool" || spreads.code)
      return fail(
        "type-mismatch",
        from,
        "Whether a strand spreads is true or false, from the start.",
        "spreads = true"
      );
    if (spreads.v && (one.members.has("starts") || one.members.has("pace")))
      fail(
        "type-mismatch",
        from,
        "A strand that spreads is there from the start.",
        "Write no starts and no pace in it."
      );
    const inside2 = read(one, "contents", from);
    const holds = inside2.t !== "list" || inside2.items.length > 0;
    const held = holds ? `limb${limbs++}` : limb;
    const how = [number(one, "starts", "length"), number(one, "pace", "none"), matter(one, true)];
    how.push(`${picture(one, BARK_PICTURES)}`, `{holds:${holds},spreads:${spreads.v}}`);
    doing(`${holds ? `const ${held}=` : ""}pen.strand([${knots.join()}],${limb},${how.join()});`);
    through(inside2, (x) => draw(x, held), kept);
  };
  return { draw, number, others, kept };
}
var programsOf = /* @__PURE__ */ new WeakMap();
var PROGRAMS = 8;
function writtenOnce(v, open2, foliage, write) {
  const contents = lookup(v, "contents");
  const names2 = memberNames(v).filter((n) => !(n in open2)).sort();
  const same = JSON.stringify([open2, names2, foliage]);
  const had = programsOf.get(contents) ?? [];
  const shared = had.find(
    (kin) => kin.same === same && [...kin.members].every(([n, member]) => lookup(v, n) === member)
  );
  if (shared) return shared.of;
  const reads = /* @__PURE__ */ new Set();
  const of = write(reads);
  const mine = names2.filter((n) => reads.has(n) || n !== "where" && n !== "touched");
  const one = { same, members: new Map(mine.map((n) => [n, lookup(v, n)])), of };
  programsOf.set(contents, [one, ...had].slice(0, PROGRAMS));
  return of;
}
function madeOf(v, at, wrong) {
  const list = lookup(v, "contents");
  if (!list?.expr)
    return wrong("contents", "contents: the strands and shoots it is made of", "contents = [strand {...}]");
  if (given(v, "finest", at))
    wrong("finest", "no finest written: it is given one, by how far off it stands", "no finest in it");
  if (lookup(v, "slope"))
    wrong("slope", "no slope of its own: it is given one, how steep the ground is where it stands", "another name");
  const from = list.span;
  const text = (n) => {
    const x = given(v, n, at);
    return x?.t === "str" ? x.v : wrong(n, `"${n}" to be text`, `${n} = "Reed"`);
  };
  const share = (n) => between(v, n, [0, 1], "none", at, wrong, `${n} = 1`);
  const water = given(v, "aboveWater", at);
  if (water?.t !== "range" || water.dim !== "length")
    return wrong("aboveWater", "a range of heights over the water", "aboveWater = 0.1m..100m");
  const own = memberNames(v).sort().flatMap((n) => {
    if (n === "number" || n === "contents" || n === "trunkWidth") return [];
    const x = lookup(v, n)?.kind === "input" ? given(v, n, at) : void 0;
    if (x?.t === "num" && !Number.isFinite(x.v))
      return wrong(n, `"${n}" to be a number, and it is ${x.v}`, `${n} = 1`);
    return x?.t === "num" ? [[n, x]] : [];
  });
  const foliage = matterOf(v, "foliage", from);
  const autumn = matterOf(v, "autumn", from);
  const { draw, number, others, kept } = piecesFrom(from, foliage);
  const written = (left, reads, write) => programOf(left, (known2) => {
    const one = newObj(v);
    const give = (n, x) => {
      one.members.set(n, { kind: "input", span: from, env: { parent: null } });
      one.cache.set(n, x);
    };
    for (const [n, x] of Object.entries(known2)) give(n, x);
    const { climbEast, climbSouth } = known2;
    if (climbEast && climbSouth)
      give("slope", {
        t: "native",
        name: "slope",
        call(args, spans, called) {
          const [bearing] = checkArgs("slope", args, spans, called, ["angle"]);
          const south = worked("mul", "none", climbSouth, worked("cos", "none", bearing));
          return worked("sub", "none", worked("mul", "none", climbEast, worked("sin", "none", bearing)), south);
        }
      });
    write(one);
    for (const n of one.cache.keys()) if (!(n in known2) && n !== "slope") reads.add(n);
  });
  const open2 = { number: "none", ...Object.fromEntries(own.map(([n, x]) => [n, x.dim])) };
  const numbers = (lengths) => Object.fromEntries(
    own.filter(([n, x]) => !OWN.includes(n) && x.dim === "length" === lengths).map(([n, x]) => [n, x.v])
  );
  try {
    const every = { ...open2, trunkWidth: "length", finest: "length", climbEast: "none", climbSouth: "none" };
    const { trunk, program, more } = writtenOnce(v, open2, foliage, (reads) => {
      const wide = written(open2, reads, (one) => doing(`return ${number(one, "trunkWidth", "length")};`));
      return {
        trunk: new Function("one", "w", wide),
        program: written(every, reads, (one) => through(read(one, "contents", from), (x) => draw(x, "-1"), kept)),
        more: others
      };
    });
    const trunkWidth = ({ look: kin, given: its, height, width, crownBase, number: random }) => {
      const x = trunk({ ...kin.given, ...its, height, width, crownBase, number: random }, WORK);
      return x >= 0 && x < Infinity ? x : wrong("trunkWidth", `a trunkWidth of 0 or more, and it is ${x}`, "trunkWidth = 20cm");
    };
    const look = {
      ...{ name: text("name"), aboveWater: [water.lo, water.hi], crownTaper: share("crownTaper") },
      ...{ needleLitter: share("needleLitter"), leafFall: share("leafFall"), program, given: numbers(false) },
      // (its autumn is its own foliage: it does not turn)
      ...{ foliage, ...!alike(autumn, foliage) && { autumn }, more }
    };
    return { look, given: numbers(true), trunkWidth };
  } catch (e) {
    if (e instanceof FieldError) return fail("bad-call", from, `${e.message}.`, "Work it out from what is known.");
    throw e;
  }
}
var between = (v, n, [lo, hi], dim, at, wrong, write) => {
  const x = given(v, n, at);
  return x?.t === "num" && x.dim === dim && x.v >= lo && x.v <= hi ? x.v : wrong(
    n,
    `${n} from ${lo} to ${hi}${{ none: "", angle: "\xB0", speed: " m/s", length: " m", time: " s" }[dim]}`,
    write
  );
};
var AGES = [1, 90];
function personOf(v, x, z, at, wrong) {
  const pose = valueIn(v, "pose", at, wrong);
  if (lookup(v, "number")) wrong("number", "no number, as nothing about them is drawn by one", "no number in it");
  const matter = (n) => {
    const m = given(v, n, at);
    return m?.t === "matter" ? plainIn(m, `A person's ${n}`, v.members.get(n)?.span ?? at) : wrong(n, `${n} made of a matter`, `${n} = matter(color(0.6, 0.05, 60\xB0, 1), 0.8, 0)`);
  };
  return {
    ...{ x, z, pose, round: [pose] },
    facing: between(v, "facing", [-360, 360], "angle", at, wrong, "facing = 90\xB0"),
    age: between(v, "age", AGES, "none", at, wrong, "age = 30"),
    ...{ skin: matter("skin"), clothes: matter("clothes") }
  };
}
var laidBefore = /* @__PURE__ */ new Map();
var LAID = 64;
function laidOnce(asked) {
  const key = JSON.stringify(asked, (_, v) => typeof v === "number" && !Number.isFinite(v) ? String(v) : v);
  const laid = laidBefore.get(key) ?? lay(asked);
  laidBefore.delete(key);
  laidBefore.set(key, laid);
  if (laidBefore.size > LAID) laidBefore.delete(laidBefore.keys().next().value);
  return laid;
}
function membersOf(v, path, at) {
  const wrong = wrongIn(v, "population", path, at);
  const of = given(v, "of", at);
  const written = "something that stands in a place: a rock, a tree or another plant";
  if (of?.t !== "obj") return wrong("of", written, "of = rock { height = 40cm; width = 70cm }");
  if (lookup(of, "of")) return wrong("of", written, "of = rock { height = 40cm; width = 70cm }");
  for (const n of ["where", "number"])
    if (lookup(of, n)?.expr)
      wrong("of", `to give each its own ${n}, so what it is of may not write one`, `no ${n} in it`);
  if (given(of, "touched", at))
    wrong("of", "nothing touched in it, for what is many can\u2019t answer a touch yet", "no touched in it");
  const thing = thingOf(of, `${path}.of`, v.members.get("of")?.span ?? at, { x: 0, z: 0 });
  if (thing && ("person" in thing || "seed" in thing))
    return wrong(
      "of",
      `${written}; a person or a seed is written on its own`,
      "part someone = person { ... } for each"
    );
  if (!thing) return wrong("of", written, "of = rock { height = 40cm; width = 70cm }");
  const where = given(v, "where", at);
  if (where?.t !== "field") return wrong("where", "a field to stand in", "where = within(@N/100m, 30m)");
  const gap = given(v, "spacing", at);
  if (gap?.t !== "num" || gap.dim !== "length" || !(gap.v > 0))
    return wrong("spacing", "a spacing in metres, over 0", "spacing = 10m");
  const edge = given(v, "edge", at);
  if (edge?.t !== "num" || edge.dim !== "length" || edge.v < 0)
    return wrong("edge", "an edge in metres, 0 or more", "edge = 10m");
  const scale = given(v, "scale", at);
  if (scale?.t !== "range" || scale.dim !== "none" || !(scale.lo > 0))
    return wrong("scale", "a range of plain numbers over 0 to scale by", "scale = 0.7..1.3");
  const laid = laidOnce({
    where: where.node,
    spacing: gap.v,
    edge: edge.v,
    scale: [scale.lo, scale.hi],
    number: numberOf(v, path, at)
  });
  if (laid === "boundless")
    return wrong("where", "a field that ends somewhere", "where = within(@N/100m, 30m), or a sum with one in it");
  if (laid === "too many")
    return wrong("spacing", `fewer than ${MOST_CELLS} places to look in`, "a wider spacing, or a smaller where");
  if (laid.length === 0) return wrong("where", "room for one at least", "a wider where, or a smaller spacing");
  if ("rock" in thing) {
    const grown = ({ x, z, number, scale: by }) => ({
      ...{ ...thing.rock, x, z, number, height: thing.rock.height * by, width: thing.rock.width * by }
    });
    return { of, plants: [], rocks: laid.map(grown) };
  }
  const { plant, trunkWidth } = thing;
  const plants = laid.map(({ x, z, number, scale: by }) => {
    const [height, width, crownBase] = [plant.height * by, plant.width * by, plant.crownBase * by];
    const its = Object.fromEntries(Object.entries(plant.given).map(([n, length]) => [n, length * by]));
    const one = { ...plant, x, z, number, height, width, crownBase, given: its };
    return { ...one, trunkWidth: trunkWidth(one) };
  });
  const bySize = plants.toSorted((a, b) => a.height - b.height);
  for (const one of /* @__PURE__ */ new Set([bySize[0], bySize.at(-1)])) if (one) tried(one, at);
  return { of, rocks: [], plants };
}
var dayOf = (v, at, wrong) => {
  const date = given(v, "date", at);
  const day = date?.t === "str" && /^\d{4}-\d{2}-\d{2}$/.test(date.v) ? Date.parse(date.v) : Number.NaN;
  if (date?.t !== "str" || !Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== date.v)
    return wrong("date", "a day of the calendar", 'date = "2026-06-21"');
  return date.v;
};
function wholeOf(v, n, least, at, wrong) {
  const x = given(v, n, at);
  if (x?.t !== "num" || x.dim !== "none" || !Number.isInteger(x.v) || x.v < least)
    return wrong(n, `"${n}" to be a whole number, ${least} or more`, `${n} = ${Math.max(2, least)}`);
  return x.v;
}
function secondsOf(v, n, at, wrong) {
  const x = given(v, n, at);
  return x?.t === "num" && x.dim === "time" && x.v > 0 ? x.v : wrong(n, `"${n}" to be a time over 0 s`, `${n} = 4s`);
}
function valueIn(v, n, at, wrong) {
  const { is: is2, many, from = 0, to = 0, eg } = VALUES[n];
  if (is2 === "day") return dayOf(v, at, wrong);
  if (is2 === "whole") return wholeOf(v, n, 0, at, wrong);
  const x = given(v, n, at);
  if (is2 === "pose") return x?.t === "str" ? x.v : wrong(n, "the name of a pose", eg);
  if (is2 === "none" || is2 === "angle" || is2 === "speed" || is2 === "length")
    return between(v, n, [from, to], is2, at, wrong, eg);
  const known2 = is2.map((one) => `"${one}"`).join(", ");
  const all = many && x?.t === "list" ? x.items : x ? [x] : [];
  const words = all.map((one) => one.t === "str" ? one.v : "");
  if (many !== (x?.t === "list" || void 0) || !words.every((one) => is2.includes(one)))
    return wrong(n, many ? `a list, of any of ${known2}` : `"${n}" to be one of ${known2}`, eg);
  return many ? words : words[0];
}
var numbersOf = (v, names2, at, wrong) => Object.fromEntries(names2.map((n) => [n, valueIn(v, n, at, wrong)]));
var viewOf = (v, at, wrong) => numbersOf(v, ["pan", "tilt", "fov"], at, wrong);
function changeOf(v, at, wrong) {
  const has = Object.keys(VALUES).filter((n) => lookup(v, n));
  const gives = has.filter((n) => lookup(v, n)?.expr);
  const eg = VALUES[has[0]]?.eg;
  if (!gives.length) wrong(has[0], `one of its values: ${has.join(", ")}`, eg);
  const change = Object.fromEntries(
    gives.map((n) => {
      const { as = n, per } = VALUES[n];
      const x = valueIn(v, n, at, wrong);
      return [as, n === "pose" ? { [-1]: x } : per ? x / per : x];
    })
  );
  whose.set(change, v);
  return change;
}
function touchedIn(v, path, at) {
  const it = given(v, "touched", at);
  if (!it) return {};
  const wrong = (written) => wrongIn(v, "thing", path, at)("touched", written, "touched = bell {}");
  const leaf = leafOf(it);
  if (it.t !== "obj" || !leaf) return wrong(`touched to be a menu, or one of ${MAY}`);
  const name = nameOf(it, at) ?? path;
  return { touched: { name, ...givenBy(it, leaf, name, `${path}: ${name}`, at) } };
}
function menuOf(v, path, at) {
  const list = given(v, "contents", at);
  const wrong = wrongIn(v, "menu", path, at);
  const eg = 'contents = [view { name = "North"; pan = 0\xB0 }]';
  if (list?.t !== "list" || !list.items.length) return wrong("contents", "one leaf or more", eg);
  return list.items.map((item) => namedLeaf(item, (written) => wrong("contents", written, eg), path, at));
}
function leafForm(item) {
  for (let l = item.t === "obj" ? item : null; l; l = l.base) {
    const leaf = leafForms.get(l);
    if (leaf) return leaf;
  }
  return void 0;
}
var leafOf = (item) => leafForm(item) ?? (item.t === "obj" && Object.keys(VALUES).some((n) => lookup(item, n)) ? "change" : void 0);
var PLAYED = LEAVES.filter((one) => one !== "menu").join(", ");
var MAY = `${PLAYED}, or what gives another value to one of ${Object.keys(VALUES).join(", ")}`;
function scoresIn(list, owner, at) {
  const eg = 'Write scores = [breathing { name = "Ten breaths" }].';
  const wrong = (written) => fail("type-mismatch", at, `The scores of ${owner} need ${written}.`, eg);
  if (list === void 0) return [];
  if (list.t !== "list") return wrong(`a list, not ${describe(list)}`);
  return list.items.map(
    (item) => leafForm(item) === "menu" ? wrong("no menu, which cannot be played") : namedLeaf(item, wrong, "scores", at)
  );
}
function playingIn(scene) {
  const own = lookup(scene, "playing");
  if (!own) return [];
  const eg = 'Write playing = [breathing { name = "Three breaths"; count = 3 }].';
  const wrong = (written) => fail("type-mismatch", own.span, `What the world opens with (playing) needs ${written}.`, eg);
  return worldValue(scene, "playing", "list", own.span).items.map((item) => {
    const leaf = leafOf(item);
    if (leaf === "change" || leaf === "menu")
      wrong(`what goes on for a time, and a ${leaf} does not; a score can hold one, unless it is a menu`);
    return namedLeaf(item, wrong, "playing", own.span);
  });
}
function nameOf(item, at) {
  const said = lookup(item, "name")?.expr ? given(item, "name", at) : void 0;
  return said?.t === "str" && said.v.trim() ? said.v : void 0;
}
function namedLeaf(item, wrong, path, at) {
  const leaf = leafOf(item);
  if (item.t !== "obj" || !leaf) return wrong(`each leaf to be one of ${LEAVES.join(", ")}`);
  const name = nameOf(item, at) ?? wrong(`a name for each leaf (a ${leaf} has none)`);
  return { name, ...givenBy(item, leaf, name, `${path}: ${name}`, at) };
}
function scoreOf(v, path, at, wrong) {
  const eg = "contents = [bell {}, silence { duration = 30s }]";
  const [list, repeat] = [given(v, "contents", at), given(v, "repeat", at)];
  if (list?.t !== "list" || !list.items.length) return wrong("contents", "one leaf or more", eg);
  const contents = list.items.map((item, i) => {
    const leaf = leafOf(item);
    if (item.t !== "obj" || !leaf || leaf === "menu") {
      return wrong("contents", `each part to be one of ${MAY}${leaf === "menu" ? ", and no menu" : ""}`, eg);
    }
    const name = nameOf(item, at);
    const part = givenBy(item, leaf, name ?? `part ${i + 1}`, `${path}: ${name ?? `part ${i + 1}`}`, at);
    return { ...name && { name }, ...part };
  });
  const forever = repeat?.t === "num" && repeat.v === Number.POSITIVE_INFINITY;
  return { contents, repeat: forever ? "forever" : wholeOf(v, "repeat", 1, at, wrong) };
}
function shownBy(one, all) {
  const cm2 = (metres2) => Math.round(metres2 * 100) / 100 + 0;
  const regions = all.map(({ x, z, r, on }) => ({
    ...{ x: cm2(x), z: cm2(z), r: cm2(r), on: typeof on === "number" ? cm2(on) : on }
  }));
  const shown = { shown: regions };
  whose.set(shown, one);
  return shown;
}
var PLACED = "a course and a depth, a level, a place with a height or a radius, or parts that have them";
function shownAt(one, at) {
  const all = (carriedAt.get(one) ?? [EYE]).flatMap((o) => regionsOf(one, at, o));
  return all.length > 0 ? shownBy(one, all) : void 0;
}
var wordsRegion = ({ text, x, z, height }) => {
  const letters = Math.max(...text.split("\n").map((line2) => line2.length));
  return { x, z, r: 0.4 * height * letters + 0.3, on: height };
};
var SETTINGS = {
  bell: {},
  silence: { duration: "time" },
  walking: { count: "whole", interval: "time" },
  breathing: { count: "whole", inhale: "time", exhale: "time" },
  attending: { breaths: "whole", inhale: "time", exhale: "time" },
  passing: { rate: "rate" },
  heart: {
    interval: [0.5, 1.5, "time", "1s"],
    variability: [0, 0.1, "time", "0.06s"],
    coherence: [0, 1, "none", "0.9"]
  }
};
function settingsOf(v, leaf, at, wrong) {
  const each = Object.entries(SETTINGS[leaf]);
  const all = each.map(([n, is2]) => {
    if (is2 === "whole") return [n, wholeOf(v, n, 1, at, wrong)];
    if (is2 === "time") return [n, secondsOf(v, n, at, wrong)];
    if (typeof is2 !== "string") return [n, between(v, n, [is2[0], is2[1]], is2[2], at, wrong, `${n} = ${is2[3]}`)];
    const x = given(v, n, at);
    if (x?.t === "num" && x.dim === "none" && Number.isFinite(x.v) && x.v !== 0) return [n, x.v];
    return wrong(n, `"${n}" to be a number that is not 0: seconds of the day for each second`, `${n} = 1000`);
  });
  return Object.fromEntries(all);
}
function givenBy(item, leaf, name, path, at) {
  const own = wrongIn(item, leaf, path, at);
  if (leaf === "change") return { change: changeOf(item, at, own) };
  if (leaf === "menu") return { menu: menuOf(item, path, at) };
  if (leaf === "score") return { score: scoreOf(item, path, at, own) };
  if (leaf === "attending") {
    const written = given(item, "on", at);
    const of = `a form it can tell the place of (by ${PLACED}), ${NAMES.filter(isPlaced).join(", ")} or a view`;
    const no = () => own("on", `a list of one form or more, each of them ${of}`, "on = [river, flowers]");
    if (written?.t !== "list" || !written.items.length) return no();
    const on = written.items.map((one) => {
      if (one.t !== "obj") return no();
      const taken = takesPart(one);
      if (taken === "words" && lookup(one, "where")?.expr) {
        const stands = standingWords(one, "on", at, carriedAt.get(one)?.[0] ?? EYE);
        return stands ? shownBy(one, [wordsRegion(stands)]) : no();
      }
      if (taken) return typeof taken === "object" || isPlaced(taken) ? taken : no();
      if (lookup(one, "pan")) return { view: viewOf(one, at, own) };
      return shownAt(one, at) ?? no();
    });
    return { attending: { on, ...settingsOf(item, leaf, at, own) } };
  }
  if (leaf === "becoming") {
    const thing = (n) => {
      const one = given(item, n, at);
      const taken = one?.t === "obj" ? takesPart(one) : void 0;
      if (one?.t === "obj" && taken === "words") {
        const eg = `${n} = words { text = "Just this" }`;
        if (lookup(one, "where")?.expr) {
          const stands = standingWords(one, n, at, carriedAt.get(one)?.[0] ?? EYE);
          if (n === "to" || !stands)
            return own(n, "words without a where: nothing can become those that stand in the scene yet", eg);
          return shownBy(one, [wordsRegion(stands)]);
        }
        for (let l = one; l && !namedForms.has(l); l = l.base)
          for (const more of ["height", "matter"])
            if (l.members.has(more))
              return own(n, `words with a text alone: those hung before you have no ${more}`, eg);
        const text = given(one, "text", at);
        if (text?.t === "str" && text.v.trim()) return { words: text.v };
        return own(n, "words that say something", `${n} = words { text = "Just this" }`);
      }
      if (taken) return taken;
      const stood2 = one?.t === "obj" ? shownAt(one, at) : void 0;
      if (stood2) return stood2;
      return own(n, `something it can tell the place of (by ${PLACED}), or ${NAMES.join(", ")}`, `${n} = flowers`);
    };
    const [from, to] = [thing("from"), thing("to")];
    const who = (one) => typeof one !== "object" ? one : "words" in one ? one.words : whose.get(one);
    const same = typeof from === typeof to && who(from) === who(to);
    if (same) fail("type-mismatch", at, `The leaf "${name}" would become what it is.`, "Write another thing for to.");
    return { becoming: { from, to } };
  }
  return { [leaf]: settingsOf(item, leaf, at, own) };
}
function inViews({ pan, tilt, fov }, name, same, views, at) {
  if (!views.some((v) => same(v) && v.pan === pan && v.tilt === tilt && v.fov === fov))
    fail(
      "type-mismatch",
      at,
      `The leaf "${name}" has a view the world does not list.`,
      "Write it once with let, and put it in views too."
    );
}
function listed(leaves, views, people, sky, at) {
  for (const leaf of leaves) {
    const name = leaf.name ?? "a part of a score";
    const nowhere = (what, write) => {
      const problem = `The leaf "${name}" names a ${what} that stands nowhere in the world.`;
      return fail("type-mismatch", at, problem, `Write ${write}.`);
    };
    if ("menu" in leaf) listed(leaf.menu, views, people, sky, at);
    if ("score" in leaf) listed(leaf.score.contents, views, people, sky, at);
    if ("change" in leaf) {
      changed(leaf.change, name, people, sky, at);
      const { pan, tilt, fov } = leaf.change;
      if (views && [pan, tilt, fov].some((x) => x !== void 0))
        inViews({ pan, tilt, fov }, name, (v) => !leaf.name || v.name === leaf.name, views, at);
    }
    const things = "becoming" in leaf ? Object.values(leaf.becoming) : "attending" in leaf ? leaf.attending.on : [];
    for (const thing of things) {
      if (typeof thing !== "object" || "words" in thing) continue;
      if ("shown" in thing) {
        if (!carriedAt.has(whose.get(thing))) nowhere("form", "the name of a part, such as river");
        continue;
      }
      if ("view" in thing) {
        if (views) inViews(thing.view, name, () => true, views, at);
        continue;
      }
      const form = whose.get(thing);
      thing.person = form ? people.indexOf(form) : -1;
      if (thing.person < 0) nowhere("person", "the name of a part that is a person, such as someone");
    }
  }
}
function standsAs(v, things) {
  for (let l = v; l; l = l.base) if (things.includes(l)) return l;
  return void 0;
}
function changed(change, name, people, sky, at) {
  const v = whose.get(change);
  const one = change.poses && standsAs(v, people);
  const eg = 'Write a part that is a person, and their pose: someone { pose = "tree" }.';
  if (change.poses && !one) fail("type-mismatch", at, "The one given a pose stands nowhere in the world.", eg);
  if (v === one) fail("type-mismatch", at, "This is a person as they are, which changes nothing.", eg);
  for (let l = v; l && l !== one && l !== sky && !library.has(l); l = l.base)
    for (const [n, member] of l.members)
      if (n !== "name" && !VALUES[n])
        fail(
          "not-yet",
          member?.span ?? at,
          `The leaf "${name}" gives another ${n}, which can't be changed as yet.`,
          `Take ${n} out. What can be is ${Object.keys(VALUES).join(", ")}.`
        );
  if (one) change.poses = { [people.indexOf(one)]: change.poses?.[-1] };
}
var noWay = (at) => (pose, has) => fail(
  "not-yet",
  at,
  `Nothing brings them to the pose "${pose}" yet. Their poses are ${[...new Set(has)].join(", ")}.`,
  "Write one of those, or put it in the longest of the scores that give them poses."
);
var stood = /* @__PURE__ */ new WeakMap();
function madeFrom(made) {
  let base = made;
  while (base.k === "derive") base = base.base;
  return base.k === "name" || base.k === "member" ? base.name : void 0;
}
function additionOf(v, made, at) {
  if (made.k !== "derive" || leafForm(v) || !lookup(v, "where")) return void 0;
  const adds = madeFrom(made) ?? "thing";
  const [text, height] = [
    takesPart(v) === "words" ? given(v, "text", at) : void 0,
    lookup(v, "height") && given(v, "height", at)
  ];
  const metres2 = height && height.t === "num" && height.dim === "length" ? height.v : 1;
  return {
    ...{ adds, text: text?.t === "str" ? text.v : null, placed: lookup(v, "where")?.expr !== void 0 },
    height: takesPart(v) === "words" && !saysHeight(v) ? null : metres2
  };
}
function saysHeight(v) {
  for (let l = v; l && !namedForms.has(l); l = l.base) if (l.members.get("height")?.expr) return true;
  return false;
}
function isNamed(scene, name) {
  if (lookup(scene, name)) return true;
  for (let e = lookup(scene, "weather")?.env ?? null; e; e = e.parent)
    if (e.vars?.has(name) || e.self && lookup(e.self, name)) return true;
  return false;
}
function readLine(scene, now, line2) {
  afresh();
  const { lets, scene: said, span } = parse(line2);
  const eg = "Write a leaf, such as weather { mist = 0.6 } or moment { hour = 21 }.";
  if (lets[0]) fail("not-yet", lets[0].span, "A line said to a scene is one expression, with no let.", eg);
  if (!said) return fail("no-scene", span, "The line says nothing.", eg);
  const world = stood.get(scene);
  if (!world) throw new Error("readLine: the world must be read by worldOf first.");
  const part = lookup(scene, "weather");
  const authored = part ? read(scene, "weather", part.span) : void 0;
  if (!part || authored?.t !== "obj") return fail("no-member", said.span, "This scene has no weather to change.", eg);
  const weather = newObj(authored);
  for (const [name, v] of Object.entries(now)) {
    const { is: is2, per = 1 } = VALUES[name];
    const expr = { k: "num", v: v * per, dim: is2, span: part.span };
    weather.members.set(name, { ...lookup(authored, name), expr });
  }
  scene.cache.set("weather", weather);
  try {
    const v = evalExpr(said, { self: scene, parent: part.env });
    const changes = v.t === "obj" && standsAs(v, world.people);
    const adds = v.t === "obj" && !changes && additionOf(v, said, said.span);
    if (adds) return adds;
    const leaf = leafOf(v);
    if (v.t !== "obj" || !leaf || leaf === "menu") {
      return fail(
        "type-mismatch",
        said.span,
        `What is said to a scene is a thing that stands in it, or one of ${MAY}; this is ${describe(v)}.`,
        eg
      );
    }
    const name = nameOf(v, said.span) ?? madeFrom(said) ?? leaf;
    const one = { name, ...givenBy(v, leaf, name, "line", said.span) };
    listed([one], null, world.people, world.sky, said.span);
    for (const [i, its] of world.rounds.entries())
      for (const { pose } of posesIn(one, i)) if (!its.includes(pose)) noWay(said.span)(pose, its);
    return one;
  } finally {
    scene.cache.set("weather", authored);
  }
}
function standsIn(scene, part, at) {
  const own = wrongIn(scene, "world", "world", at);
  const says = (name) => wrongIn(part(scene, name), name, name, at);
  return {
    eyeHeight: between(scene, "eyeHeight", [0.1, 1e3], "length", at, own, "eyeHeight = 1.7m"),
    latitude: between(scene, "latitude", [-90, 90], "angle", at, own, "latitude = 45\xB0"),
    weather: !lookup(scene, "weather") ? void 0 : numbersOf(part(scene, "weather"), AIR, at, says("weather")),
    // (a world that says no growth is full grown)
    growth: lookup(scene, "growth") ? numbersOf(part(scene, "growth"), ["grown"], at, says("growth")) : { grown: 1 },
    moons: numbersOf(part(scene, "sky"), ["moons"], at, says("sky")).moons,
    opening: !lookup(scene, "opening") ? void 0 : {
      ...numbersOf(part(scene, "opening"), ["hour"], at, says("opening")),
      date: dayOf(part(scene, "opening"), at, says("opening"))
    }
  };
}
function placedProfile(v, path, own, from) {
  const profile = profileOf(v, own);
  if (profile) {
    const where = given(v, "where", own);
    if (where?.t !== "place" || where.h !== void 0)
      fail("type-mismatch", own, `Give ${path} a place on the ground.`, "Write where = @N/10m.");
    const number = numberOf(v, `${path}`, own);
    return {
      ...profile,
      x: from.x + where.x,
      z: from.z + where.z,
      number,
      matter: ownIn(matterIn(v, "matter", path, own), number, own)
    };
  }
  return void 0;
}
function standingWords(v, path, own, from) {
  if (takesPart(v) !== "words") return void 0;
  const eg = `part ${path.split(".").at(-1)} = words { text = "Just this"; where = @N/10m }`;
  const wrong = (n, needs) => fail(
    "type-mismatch",
    lookup(v, n)?.expr ? lookup(v, n)?.span ?? own : own,
    `The ${n} of "${path}" must be ${needs}.`,
    `Write ${eg}.`
  );
  const [text, where, tall] = [given(v, "text", own), given(v, "where", own), given(v, "height", own)];
  if (text?.t !== "str" || !text.v.trim()) return wrong("text", "words that say something");
  if (tall?.t !== "num" || tall.dim !== "length" || !(tall.v > 0)) return wrong("height", "a length over 0");
  if (where?.t !== "place" || where.h !== void 0) return wrong("where", "a place on the ground, for them to stand");
  const [x, z] = [from.x + where.x, from.z + where.z];
  if (Math.hypot(x, z) < 0.5) return wrong("where", "half a metre or more away from you");
  return {
    text: text.v,
    x,
    z,
    height: tall.v,
    matter: bareIn(v, "matter", `The matter of "${path}"`, own)
  };
}
function viewsIn(scene, at) {
  const vat = lookup(scene, "views")?.span ?? at;
  const viewList = lookup(scene, "views") ? worldValue(scene, "views", "list", at).items : [];
  return viewList.map((v) => {
    if (v.t !== "obj")
      return fail(
        "type-mismatch",
        vat,
        `A view must be a form, found ${describe(v)}.`,
        'Write view { name = "...", pan = ..., tilt = ..., fov = ... }.'
      );
    const g = (n) => {
      const x = lookup(v, n) ? read(v, n, vat) : void 0;
      return x?.t === "num" ? x.v : fail(
        "unbound-input",
        vat,
        `A view has no number "${n}"${x ? `, found ${describe(x)}` : ""}.`,
        `Write ${n} = ... in the view.`
      );
    };
    const nm = lookup(v, "name") ? read(v, "name", vat) : void 0;
    if (nm?.t !== "str") fail("unbound-input", vat, "A view has no name.", 'Write name = "..." in the view.');
    return { name: nm.v, pan: g("pan"), tilt: g("tilt"), fov: g("fov") };
  });
}
function leavesOf(scene, touches, people, peopleForms, sky, at) {
  const views = viewsIn(scene, at);
  const own = lookup(scene, "scores");
  const scores = {
    anywhere: scoresIn(preludeScores.get(scene), "the prelude", at),
    here: scoresIn(own ? read(scene, "scores", at) : void 0, "the world", own?.span ?? at)
  };
  const playing = playingIn(scene);
  for (const leaves of [scores.anywhere, scores.here, playing, touches]) listed(leaves, views, peopleForms, sky, at);
  const begun = [...scores.here, ...playing, ...touches];
  for (const [i, one] of people.entries()) one.round = roundOf(begun, i, one.pose, noWay(at));
  return { views, scores, playing };
}
function worldOf(scene, sceneSpan) {
  afresh();
  asking = askedOf.get(scene) ?? asking;
  const at = sceneSpan ?? sceneSpans.get(scene) ?? { start: 0, end: 0, line: 1, col: 1 };
  const part = (o, name) => {
    const v = read(o, name, at);
    return v.t === "obj" ? v : fail("type-mismatch", at, `"${name}" must be a form, found ${describe(v)}.`, `Write part ${name} = ... .`);
  };
  const get = (o, name, t) => worldValue(o, name, t, at);
  const ground = part(scene, "ground");
  const ocean = part(scene, "ocean");
  const sky = part(scene, "sky");
  const read1 = /* @__PURE__ */ new Set(["coast", "ground", "ocean", "sky", "river", "weather", "opening", "growth"]);
  const notDrawn = [];
  const rocks = [];
  const words = [];
  const whitewater = [];
  const people = [];
  const peopleForms = [];
  const seeds = [];
  const touches = [];
  const plants = [];
  const populations = [];
  const plain = (o, what) => matterIn(o, "matter", what, at);
  const itsMatter = (v) => {
    const m = given(v, "matter", at);
    return m?.t === "matter" ? m : get(ground, "matter", "matter");
  };
  const stands = [];
  const unread = (o, path, from = EYE) => {
    for (const n of objParts(o)) {
      const v = read(o, n, at);
      if (path === "" && read1.has(n)) continue;
      if (v.t !== "obj") {
        notDrawn.push(`${path}${n}`);
        continue;
      }
      const alone = (what) => {
        if (from !== EYE)
          fail(
            "type-mismatch",
            lookup(o, n)?.span ?? at,
            `"${path}${n}" is ${what}, which an object with a place can't carry yet.`,
            "Write it as a part of the world, with its own place."
          );
      };
      if (lookup(v, "relief")) {
        alone("a range of hills");
        continue;
      }
      const stroke = whitewaterOf(v, at);
      if (stroke !== void 0) {
        alone("white water");
        whitewater.push(stroke);
        continue;
      }
      const own = lookup(o, n)?.span ?? at;
      if (isFlower(v))
        fail(
          "type-mismatch",
          own,
          `"${path}${n}" is a flower, which grows in grass and not by itself.`,
          "Write its let above the world, and its name in the flowers of the grass."
        );
      if (lookup(v, "of")) {
        const laid = membersOf(v, `${path}${n}`, own);
        const moved = (one) => ({ ...one, x: one.x + from.x, z: one.z + from.z });
        const many = { ...laid, plants: laid.plants.map(moved), rocks: laid.rocks.map(moved) };
        rocks.push(...many.rocks.map((r) => ({ ...r, matter: ownIn(itsMatter(many.of), r.number, own) })));
        if (!many.rocks.length) populations.push({ name: `${path}${n}`, plants: many.plants });
        continue;
      }
      if (lookup(v, "tuftWidth") && lookup(v, "where")) {
        alone("a meadow");
        stands.push(standOf(v, `${path}${n}`, at));
        continue;
      }
      const touch = touchedIn(v, `${path}${n}`, own);
      if (touch.touched) touches.push(touch.touched);
      const said = standingWords(v, `${path}${n}`, own, from);
      if (said) {
        words.push({ ...said, ...touch });
        continue;
      }
      const profile = placedProfile(v, `${path}${n}`, own, from);
      if (profile) {
        rocks.push({ ...profile, ...touch });
        continue;
      }
      const thing = thingOf(v, `${path}${n}`, own, void 0, from);
      if (thing) {
        if ("plant" in thing) plants.push({ ...thing.plant, ...touch });
        else if ("person" in thing) {
          people.push({ ...thing.person, ...touch });
          peopleForms.push(v);
        } else if ("seed" in thing) seeds.push({ ...thing.seed, ...touch });
        else rocks.push({ ...thing.rock, ...touch, matter: ownIn(itsMatter(v), thing.rock.number, own) });
        continue;
      }
      if (touch.touched)
        fail(
          "not-yet",
          lookup(v, "touched")?.span ?? own,
          `"${path}${n}" can't answer a touch: nothing of its own is drawn.`,
          "Write touched on one of its parts, such as a rock, or make it a seed."
        );
      const carries = carriesFrom(v, at);
      if (carries) {
        holders.add(v);
        unread(v, `${path}${n}.`, { x: from.x + carries.x, z: from.z + carries.z });
        continue;
      }
      const where = lookup(v, "where") ? read(v, "where", at) : void 0;
      if (where && objParts(v).length > 0)
        fail(
          "type-mismatch",
          own,
          `"${path}${n}" has parts to carry, and its where is not a place on the ground.`,
          "Write a place with no height, as where = @N/10m."
        );
      if (where?.t === "place" && where.h !== void 0) alone("a pin of the ground");
      if (where?.t === "place" && where.h !== void 0 && path.startsWith("ground.")) continue;
      if (where?.t === "place") notDrawn.push(`${path}${n}`);
      else if (objParts(v).length === 0) notDrawn.push(`${path}${n}`);
      else {
        holders.add(v);
        unread(v, `${path}${n}.`, from);
      }
    }
  };
  carry(scene, at);
  unread(scene, "");
  unread(ground, "ground.");
  const rivers = lookup(ground, "rivers") ? get(ground, "rivers", "list").items : [];
  const first = rivers[0];
  const { views, scores, playing } = leavesOf(scene, touches, people, peopleForms, sky, at);
  stood.set(scene, { people: peopleForms, rounds: people.map((one) => one.round), sky });
  return {
    river: first?.t === "obj" && lookup(first, "matter") ? plain(first, "A river") : void 0,
    notDrawn,
    rocks,
    whitewater,
    people,
    words,
    seeds,
    ...standsIn(scene, part, at),
    plants,
    populations,
    meadow: stands[0],
    stands,
    views,
    scores,
    playing,
    height: get(ground, "height", "field").node,
    matter: plain(ground, "The ground"),
    soil: bareIn(ground, "soil", "The ground's soil", at),
    pebbles: bareIn(ground, "pebbles", "The ground's pebbles", at),
    sea: get(ocean, "level", "num").v,
    ocean: plain(ocean, "The sea"),
    get air() {
      return plain(sky, "The air");
    },
    get horizon() {
      return get(sky, "horizon", "color").rgb;
    },
    get zenith() {
      return get(sky, "zenith", "color").rgb;
    }
  };
}

// src/arising/drawn.ts
var USES = {
  ground: { layers: 2 },
  river: { roughness: true, transmission: true },
  ocean: { roughness: true, transmission: true },
  rock: { roughness: true },
  words: { roughness: true },
  grass: { transmission: true },
  flower: { transmission: true },
  plant: { transmission: true }
};
function undrawn(scene) {
  const { unread, matters } = straysIn(scene);
  const told2 = unread.map(({ path, span, part }) => ({
    ...{ path, line: span.line, col: span.col, problem: `Nothing draws ${path}.` },
    help: part ? "Write it as a part of the world, with its own place, or take it out." : "Take it out."
  }));
  const through2 = (m) => JSON.stringify(m.ends?.transmission ?? m.transmission);
  for (const { path, span, madeFrom: madeFrom2, matter, usual } of matters) {
    const uses2 = USES[madeFrom2.find((name) => USES[name]) ?? ""] ?? {};
    const wrong = (problem, help) => {
      told2.push({ path, line: span.line, col: span.col, problem, help });
    };
    const compare = (m, had, of) => {
      if (!uses2.roughness && m.roughness !== had.roughness)
        wrong(`Nothing draws the roughness of ${of} yet.`, `Write ${had.roughness} for it, as the form has.`);
      if (!uses2.transmission && through2(m) !== through2(had))
        wrong(`Nothing draws the light ${of} lets through yet.`, `Write ${through2(had)} for it, as the form has.`);
    };
    compare(matter, usual, path);
    const most = uses2.layers ?? 0;
    if (matter.layers.length > most)
      wrong(
        most ? `${path} has ${matter.layers.length} matters lying on it, and ${most} can be drawn there yet.` : `${path} has another matter lying on it, and nothing draws that yet.`,
        most ? `Leave ${most}.` : "Write one matter(...)."
      );
    else
      for (const [i, one] of matter.layers.entries())
        compare(one.matter, usual.layers[i]?.matter ?? one.matter, `what lies on ${path}`);
  }
  return told2;
}
var cm = (n) => Math.round(n * 100) / 100;
var rounded = (thing) => Object.fromEntries(Object.entries(thing).map(([key, value]) => [key, typeof value === "number" ? cm(value) : value]));
var wordsDrawn = ({ matter, ...one }) => ({
  ...{ ...rounded(one), colour: matter.color, roughness: matter.roughness }
});
function rockDrawn({ matter, ...rock }) {
  if (matter.transmission > 0)
    throw new Mistake(
      `A ${rock.radii ? "round thing" : "rock"} ${rock.height} m high is made of matter that lets light through, and nothing draws that yet. Write 0 for its transmission: matter(color(...), 0.7, 0).`
    );
  if (matter.layers.length > 0)
    throw new Mistake(
      `A ${rock.radii ? "round thing" : "rock"} ${rock.height} m high has another matter lying on its own, and nothing draws that yet. Write one matter(...) for it.`
    );
  return { ...rounded(rock), colour: matter.color, roughness: matter.roughness };
}
function plantDrawn({ look, given: given2, kind: _, trunkWidth, ...plant }) {
  const five = (ends) => ends.map((c) => c.map((x) => Number(x.toPrecision(5))));
  const matter = ({ color, transmission }) => ({
    ...{ color: five(color), transmission: five(transmission) }
  });
  const { foliage, autumn, more, ...rest } = look;
  return {
    ...rounded(plant),
    ...{ trunkWidth: Number(trunkWidth.toFixed(4)), ...Object.keys(given2).length > 0 && { given: rounded(given2) } },
    look: { ...rest, foliage: matter(foliage), ...autumn && { autumn: matter(autumn) }, more: more.map(matter) }
  };
}

// src/arising/said-lines.js
var madeOf2 = (line2) => line2.replace(/^\s*part\s+\w+\s*=\s*/, "");
function uses(text, name) {
  const all = lex(text);
  return all.filter((one, i) => one.k === "name" && one.v === name && !is(all[i - 1], ".") && !is(all[i + 1], "="));
}
var is = (tok, sign) => tok?.k === "op" && tok.v === sign;
var mentions = (text, name) => uses(text, name).length > 0;
function renamed(text, name, to) {
  let out = text;
  for (const { span } of uses(text, name).reverse()) out = out.slice(0, span.start) + to + out.slice(span.end);
  return out;
}
function sourceOf({ name, line: line2, before = [] }, drawn = true) {
  const all = [...before.map((one) => one.line), line2].map(madeOf2);
  let first = all.length - 1;
  while (first > 0 && mentions(all[first], name)) first--;
  return all.slice(first).map((made, i, { length }) => {
    const its = i === length - 1 ? `${drawn ? "part" : "let"} ${name}` : `let ${name}_${i}`;
    return `${its} = ${i === 0 ? made : renamed(made, name, `${name}_${i - 1}`)}
`;
  }).join("");
}

// src/arising/reader.js
function without(all, less) {
  const had = /* @__PURE__ */ new Map();
  for (const one of less.map((it) => told(it))) had.set(one, (had.get(one) ?? 0) + 1);
  return all.filter((one) => {
    const key = told(one);
    const left = had.get(key) ?? 0;
    if (left > 0) had.set(key, left - 1);
    return left === 0;
  });
}
var looks = /* @__PURE__ */ new Map();
var numbered = /* @__PURE__ */ new WeakMap();
function numberOf2(look) {
  const had = numbered.get(look);
  if (had !== void 0) return had;
  const said = JSON.stringify(look);
  const number = looks.get(said) ?? looks.size;
  looks.set(said, number);
  numbered.set(look, number);
  return number;
}
var told = (thing) => JSON.stringify(thing, (key, value) => key === "look" && value?.program ? numberOf2(value) : value);
var mistake = (problem, help) => new DiagError(diag("not-yet", { start: 0, end: 0, line: 1, col: 1 }, problem, help));
function createReader(source, library2) {
  const end = source.lastIndexOf("}");
  function reading(lines) {
    const scene = evaluate(source.slice(0, end) + lines + source.slice(end), {}, library2);
    const world = (
      /** @type {any} */
      worldOf(scene)
    );
    return { lines, scene, world, undrawn: undrawn(scene) };
  }
  const base = reading("");
  const known2 = Object.fromEntries(Object.entries(base.world).map(([name, value]) => [name, told(value)]));
  let latest = base;
  function sceneWith(parts, hidden) {
    const lines = parts.map((part) => sourceOf(part, part.name !== hidden)).join("");
    if (lines === "") return base;
    if (lines !== latest.lines) latest = reading(lines);
    return latest;
  }
  return {
    /** What a line says in the scene with these parts: a leaf, or a thing it adds.
     * @param {Part[]} parts @param {Weather} now @param {string} line @returns {any} */
    line: (parts, now, line2) => readLine(sceneWith(parts).scene, now, line2),
    /** Whether the scene with these parts has the name already. @param {Part[]} parts @param {string} name */
    named: (parts, name) => isNamed(sceneWith(parts).scene, name),
    /** What the layers draw besides the file's when it has these parts; what no layer takes yet is a mistake.
     * @param {Part[]} parts @returns {Added} */
    added(parts) {
      const { world, undrawn: all } = sceneWith(parts);
      const last = parts.at(-1)?.name;
      const stray = all.find((one) => !base.undrawn.some((had) => had.path === one.path));
      if (stray) throw mistake(stray.problem, stray.help);
      for (const [name, value] of Object.entries(world)) {
        if (name === "words" || name === "rocks" || name === "plants" || told(value) === known2[name]) continue;
        if (name === "notDrawn")
          throw mistake(`Nothing draws \u201C${last}\u201D.`, "Write words, a rock, a plant, or a form with a radius.");
        const what = name === "people" ? "A person" : `What changes the scene\u2019s ${name}`;
        throw mistake(`${what} can\u2019t be added while the scene runs yet.`, `Write it in the scene\u2019s file: ${last}.`);
      }
      return {
        words: without(world.words, base.world.words).map(wordsDrawn),
        rocks: without(world.rocks, base.world.rocks).map(rockDrawn),
        plants: without(world.plants, base.world.plants).map(plantDrawn)
      };
    },
    /** What one of these parts draws by itself. @param {Part[]} parts @param {string} name @returns {any[]} */
    own(parts, name) {
      const [{ world }, { world: rest }] = [sceneWith(parts), sceneWith(parts, name)];
      return [
        ...without(world.words, rest.words).map(wordsDrawn),
        ...without(world.rocks, rest.rocks).map(rockDrawn),
        ...without(world.plants, rest.plants).map(plantDrawn)
      ];
    }
  };
}

// src/arising/reader-worker.js
var reader = null;
self.onmessage = ({ data: { id, ask, of } }) => {
  try {
    if (ask === "open") reader = createReader(of[0], of[1]);
    self.postMessage({ id, answer: ask === "open" ? null : reader[ask](...of) });
  } catch (error) {
    const kind = error instanceof DiagError ? { diag: error.diag } : { mistake: error instanceof Mistake };
    self.postMessage({
      id,
      wrong: {
        ...kind,
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : ""
      }
    });
  }
};
