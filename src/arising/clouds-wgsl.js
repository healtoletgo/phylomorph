// The fair-weather cumulus of Landfall's sky (src/landfall/sky/sky: pass/low.glsl, clouds.glsl, cloudlight.glsl) in WGSL.
// The model is takustaqu/atmosphere's (MIT, src/arising/LICENSE-sky), whose reasons stand beside the original. This is
// what is left of it for a sky whose only cloud is cumulus, drawn dry and with no storm: the terms the other genera, the
// rain and the lightning bring are nothing here and left out. Its colours are the screen's, as there: a cloud is laid over
// the picture as the screen shows it.

import { LUMP } from './noise.js';

/** the fair-weather cumulus as a field over the sky's plane: what the sky and the shadows both read */
const FIELD = /* wgsl */ `
struct Air { drift: f32, change: f32, wind: f32, cover: f32, cumulus: f32, haze: f32, spare: vec2f }
@group(1) @binding(0) var<uniform> air: Air;
@group(1) @binding(1) var lattice: texture_2d<f32>;
@group(1) @binding(2) var smoothly: sampler;

const ALT_LOW = 0.95;
const FBM_MAX = 0.96875;   // the most five octaves come to
const CU_ENV = 0.45;
const CU_L = 2.0;
const CU_ALT = ALT_LOW * 2.5 / CU_L;
const CU_STR = 1.15;
const CU_K = 1.0;
const CU_KF = 2.0;
const CU_LEAN = 0.35;
const CU_M = 0.15;
const CU_W = 0.06;
const CU_BACK = 1.0;
const CU_BACK_DAY = 1.3;
const CU_FR = 0.16;
const CU_FTAIL = 0.10;
const CU_FV = 0.36;
const CU_SOFT = 0.07;

// GLSL's smoothstep, whose edges may fall as well as rise
fn step_(a: f32, b: f32, x: f32) -> f32 {
  let t = clamp((x - a) / (b - a), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}
${LUMP}
// the same, blended here (the sampler's few steps would rule a fibre with terraces)
fn fine(p: vec2f) -> f32 {
  let i = floor(p);
  var f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  let c = vec2i(i);
  let a = textureLoad(lattice, c & vec2i(255), 0).r;
  let b = textureLoad(lattice, (c + vec2i(1, 0)) & vec2i(255), 0).r;
  let d = textureLoad(lattice, (c + vec2i(0, 1)) & vec2i(255), 0).r;
  let e = textureLoad(lattice, (c + vec2i(1, 1)) & vec2i(255), 0).r;
  return mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
}
fn finer(p: vec2f) -> vec2f { return p * 2.03 + vec2f(17.3, 9.1); }
// the sum of the first octaves
fn sum(at: vec2f, octaves: i32) -> f32 {
  var p = at;
  var v = 0.0;
  var a = 0.5;
  for (var i = 0; i < octaves; i++) {
    v += a * lump(p);
    p = finer(p);
    a *= 0.5;
  }
  return v;
}
fn fbm(p: vec2f) -> f32 { return sum(p, 5); }
fn fbm4(p: vec2f) -> f32 { return sum(p, 4); }
// the same five in two parts: the three coarsest (and in y the same with the third at twice its weight), and the other two
fn coarse3(a: vec2f) -> vec2f {
  let b = finer(a);
  let v = 0.5 * lump(a) + 0.25 * lump(b);
  let n = lump(finer(b));
  return vec2f(v + 0.125 * n, v + 0.25 * n);
}
fn fine2(a: vec2f) -> f32 {
  let p = finer(finer(finer(a)));
  return 0.0625 * lump(p) + 0.03125 * lump(finer(p));
}
fn fbm2(p: vec2f) -> f32 { return lump(p) * 0.667 + lump(p * 2.03 + vec2f(17.3, 9.1)) * 0.333; }
fn drifting() -> vec2f { return vec2f(air.change * 0.33, -air.change * 0.21); }

fn cuLump(q: vec2f) -> f32 { return 0.28 + step_(0.35, 0.80, lump(q * 0.9 + 31.7)) * 0.85; }
/** what is smooth of a cloud at a place of one of its planes: how far the place is pushed, the noise it is pushed to, its
 * lump, its detail's three coarsest octaves (coarse3); and nearer the sun the noise, the lump and the detail again */
struct Plane { push: vec2f, base: f32, top: f32, detail: vec2f, toward: f32, topL: f32, detailL: f32 }
fn detailAt(q: vec2f) -> vec2f { return q * 3.3 + 17.0 + drifting(); }
// the most the field can come to there, whatever its detail
fn mostOf(base: f32, top: f32) -> f32 { return mix((base * 0.64 + FBM_MAX * 0.36 - 0.5) * 2.2 + 0.5, top, CU_ENV); }
fn planeAt(cuv: vec2f, churn: f32, ldir: vec2f, clear: f32, lit: bool) -> Plane {
  let push = (0.30 + churn * 0.34) * vec2f(fbm4(cuv * 1.6 + air.change), fbm4(cuv * 1.6 - air.change * 0.8));
  let q = cuv + push;
  var p = Plane(push, fbm(q), cuLump(q), vec2f(0.0), 0.0, 0.0, 0.0);
  if (mostOf(p.base, p.top) <= clear) { return p; }
  p.detail = coarse3(detailAt(q));
  if (lit) {
    let ql = q + ldir * 0.16;
    p.toward = fbm(ql);
    p.topL = cuLump(ql);
    p.detailL = coarse3(detailAt(ql)).x;
  }
  return p;
}
struct Field { d: vec4f, q: vec2f, form: f32 }   // the field with its lumps, how lit, its detail, the field without them
fn cuField(cuv: vec2f, p: Plane, ldir: vec2f, edge: f32, clear: f32, lit: bool) -> Field {
  let q = cuv + p.push;
  let middle = (p.base * 0.64 + 0.47 * 0.36 - 0.5) * 2.2 + 0.5;
  let most = mostOf(p.base, p.top);
  if (most <= clear) { return Field(vec4f(most, 0.0, 0.47, middle), q, 0.0); }
  let inner = step_(edge + 0.08, edge + 0.30, mix(middle, p.top, CU_ENV)) * 0.8;
  let detail = p.detail.x + fine2(detailAt(q));
  let own = p.base * 0.64 + mix(detail, 0.47, inner) * 0.36;
  let field = (own - 0.5) * 2.2 + 0.5;
  let whole = mix(field, p.top, CU_ENV);
  // (without its lumps it comes to what a field left early says, or a cloud would be cut off along that line)
  let bare = mix(middle, field, step_(clear, clear + 0.12, most));
  if (!lit || whole <= clear) { return Field(vec4f(whole, 0.0, detail, bare), q, 0.0); }
  let toward = p.toward * 0.64 + mix(p.detailL + fine2(detailAt(q + ldir * 0.16)), 0.47, inner) * 0.36;
  let sunlit = clamp(mix((own - toward) * 2.2, p.top - p.topL, CU_ENV) * 1.2, -1.0, 1.0);
  return Field(vec4f(whole, sunlit, detail, bare), q, (p.detail.y - 0.5) * 2.3 + (p.top - p.topL) * 0.8);
}
// how full the sky is there: lumps begin over it
fn edgeAt(plane: vec2f) -> f32 {
  let patchy = fbm2(plane * 0.045 + 61.0) - 0.5;
  return 0.88 - air.cumulus * 0.52 + patchy * 0.34 * (1.0 - step_(0.55, 0.9, air.cumulus));
}
`;

/** The light the clouds let by (sky/sky/shadow.glsl): a square of the land, SIDE metres across, with the Eye in its middle. */
export const CLOUD_SHADE = /* wgsl */ `${FIELD}
struct Fall { sun: vec4f, disc: vec4f, at: vec4f }   // its way and strength; the drawn disc's axes on the square; its middle
@group(2) @binding(0) var<uniform> fall: Fall;
@group(2) @binding(1) var made: texture_2d<f32>;
@group(2) @binding(2) var clamped: sampler;
const SIDE = 60000.0;
const HIGH = 1500.0;   // metres: the cumulus's base
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
fn planeOver(land: vec2f, high: f32, alt: f32, wind: f32) -> vec2f {
  return (land + fall.sun.xz / max(fall.sun.y, 0.05) * high) / high * alt + vec2f(wind, wind * 0.15);
}
// toward a point of the sun
@fragment fn point_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let land = (pixel.xy / 256.0 - 0.5) * SIDE;
  let churn = clamp(air.wind * 0.9, 0.0, 1.0);
  let ramp = (0.08 + 0.14) * 0.6;
  let edge = edgeAt(planeOver(land, HIGH, ALT_LOW * 2.5, air.drift * 0.7));
  let stretch = vec2f(1.0 / CU_STR, 1.0);
  let cuv = planeOver(land, HIGH, CU_ALT, air.drift / CU_L) * stretch;
  let tuv = (planeOver(land, HIGH * (1.0 + CU_K), CU_ALT * (1.0 + CU_K), air.drift / CU_L)
    + vec2f(CU_LEAN * CU_K * CU_ALT, 0.0)) * stretch;
  let clear = edge - vec2f(CU_M + 0.01, CU_SOFT + 0.05);
  let up = vec2f(0.0, 1.0);
  let below = cuField(cuv, planeAt(cuv, churn, up, clear.x, false), up, edge, clear.x, false);
  let over = cuField(tuv, planeAt(tuv, churn, up, clear.y, false), up, edge, clear.y, false);
  var hmax = max(below.d.x, edge - CU_M) - edge;
  for (var k = 1; k < 4; k++) {
    let u = f32(k) / 3.0;
    let lk = cuLump(mix(below.q, over.q, u));
    hmax = max(hmax, mix(mix(below.d.w, over.d.w, u), lk, CU_ENV) - edge - CU_W * u * u);
  }
  return vec4f(1.0 - 0.92 * step_(-CU_SOFT - 0.01, ramp - CU_SOFT, hmax) * step_(0.02, 0.30, air.cumulus));
}
// toward the whole disc as it is drawn, many times the sun's true width (shader.ts, DISC_FRAGMENT)
@fragment fn disc_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let uv = pixel.xy / 128.0;
  var sum = 0.0;
  var all = 0.0;
  for (var i = -12; i <= 12; i++) {
    for (var j = -4; j <= 4; j++) {
      let q = vec2f(f32(i) / 12.0, f32(j) / 4.0);
      let w = max(1.0 - dot(q, q), 0.0);
      sum += w * textureSampleLevel(made, clamped, uv + q.x * fall.disc.xy + q.y * fall.disc.zw, 0.0).r;
      all += w;
    }
  }
  return vec4f(sum / all);
}
`;
/** The same light on the ground, written into the shadow map (after shadow.js's code, whose ground it reads). */
export const CLOUD_FALL = /* wgsl */ `
struct Fall { sun: vec4f, disc: vec4f, at: vec4f }
@group(1) @binding(0) var<uniform> fall: Fall;
@group(1) @binding(1) var made: texture_2d<f32>;
@group(1) @binding(2) var clamped: sampler;
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
@fragment fn fall_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let p = groundOf(floor(pixel.xy));
  // down the light's ray to the square's level, the Eye's
  let at = (p.xz - fall.sun.xz / max(fall.sun.y, 0.05) * p.y - fall.at.xy) / 60000.0;
  // (past the square, what the clouds let by on the whole)
  let past = smoothstep(0.38, 0.5, max(abs(at.x), abs(at.y)));
  return vec4f(mix(1.0, mix(textureSampleLevel(made, clamped, at + 0.5, 0.0).r, fall.at.z, past), fall.sun.w));
}
`;

/** pixels, each way, between the places where what is smooth of a cloud is worked out (broad_fs) */
export const EVERY = 4;

export const CLOUDS = /* wgsl */ `${FIELD}
@group(2) @binding(0) var hits: texture_2d<f32>;
@group(2) @binding(1) var broad0: texture_2d<f32>;   // (Broad, as broad_fs left it)
@group(2) @binding(2) var broad1: texture_2d<f32>;
@group(2) @binding(3) var broad2: texture_2d<f32>;
@group(2) @binding(4) var broad3: texture_2d<f32>;
// one of a fibre's three grains: turned, sheared, and gone where the picture cannot hold it
fn grain(p: vec2f, turn: vec2f, scale: vec2f, seed: vec2f) -> f32 {
  let r = vec2f(turn.x * p.x - turn.y * p.y, turn.y * p.x + turn.x * p.y) * scale;
  return fine(vec2f(r.x + 0.38 * r.y, r.y) + seed) - 0.5;
}
fn held(scale: vec2f, foot: vec2f) -> f32 {
  return step_(2.0, 5.0, min(1.0 / (scale.x * foot.x), 1.0 / (scale.y * foot.y)));
}
fn cuFibre(p: vec2f, foot: vec2f, bend: f32, ripple: bool) -> vec3f {
  let u = vec2f(p.x, p.y + bend * 1.45 + 0.05 * sin(p.x * 3.3 + p.y * 1.7 + bend * 11.0)
    + 0.012 * sin(p.x * 9.1 - p.y * 4.3 + bend * 23.0));
  let f0 = vec2f(1.2, 17.0);
  let f1 = vec2f(2.0, 47.0);
  let f2 = vec2f(3.2, 125.0);
  let h = vec3f(held(f0, foot), held(f1, foot), held(f2, foot));
  let w = vec3f(0.26, 0.38, 0.46) * h;
  var v = 0.0;
  if (h.x > 0.0) { v += w.x * grain(u, vec2f(0.990, -0.139), f0, vec2f(17.3, 9.1)); }
  if (h.y > 0.0) { v += w.y * grain(u, vec2f(0.994, 0.105), f1, vec2f(34.6, 18.2)); }
  if (h.z > 0.0) { v += w.z * grain(u, vec2f(0.984, -0.176), f2, vec2f(51.9, 27.3)); }
  v *= 0.62 / sqrt(max(dot(w, w), 0.015));
  var r = 0.0;
  let rows = vec2f(58.0, 5.0);
  if (ripple) {
    let k = held(rows, foot);
    if (k > 0.0) { r = k * grain(vec2f(p.x + bend * 0.7, u.y), vec2f(0.91, -0.42), rows, vec2f(53.1, 29.7)); }
  }
  return vec3f(0.5 + v, step_(0.0, 0.5, h.x + h.y), 0.5 + r * 1.3);
}
// the ragged pieces a growing lump sheds
fn cloudField(cuv: vec2f, churn: f32, ldir: vec2f, edge: f32, ramp: f32, clear: f32) -> vec3f {
  let q = cuv + (0.30 + churn * 0.34) * vec2f(fbm(cuv * 1.6 + air.change), fbm(cuv * 1.6 - air.change * 0.8));
  let drift = drifting();
  let base = fbm(q);
  let most = (base * 0.72 + FBM_MAX * 0.28 - 0.5) * 2.2 + 0.5;
  if (most <= clear) { return vec3f(0.0, 0.0, most); }
  let whole = (base * 0.72 + fbm(q * 3.3 + 17.0 + drift) * 0.28 - 0.5) * 2.2 + 0.5;
  var lit = 0.0;
  if (whole > clear) {
    let ql = q + ldir * 0.16;
    lit = clamp((whole - fbm(ql) * 0.72 - fbm(ql * 3.3 + 17.0 + drift) * 0.28) * 2.5, -1.0, 1.0);
  }
  return vec3f(step_(edge - 0.01, edge + ramp, whole), lit, whole);
}
fn planeUV(rd: vec3f, up: f32, alt: f32, wind: f32) -> vec2f { return rd.xz / up * alt + vec2f(wind, wind * 0.15); }
fn planeFoot(rd: vec3f, up: f32, alt: f32) -> vec2f {
  let level = normalize(rd.xz + vec2f(1e-5));
  return pixelSize() * alt / up * sqrt(1.0 + (1.0 / (up * up) - 1.0) * level * level);
}
fn apart(a: vec3f, b: vec3f, squash: f32) -> f32 {
  let s = vec3f(1.0, squash, 1.0);
  return acos(clamp(dot(normalize(a * s), normalize(b * s)), -1.0, 1.0));
}
fn corona(a: f32) -> vec3f {
  let d = a * 57.2958;
  var c = vec3f(0.86, 0.92, 1.0);
  c = mix(c, vec3f(1.10, 0.55, 0.32), step_(1.3, 2.2, d) * (1.0 - step_(2.6, 3.4, d)));
  c = mix(c, vec3f(0.50, 0.95, 0.95), step_(2.8, 3.5, d) * (1.0 - step_(3.8, 4.4, d)));
  c = mix(c, vec3f(1.05, 0.50, 0.60), step_(4.0, 4.6, d) * (1.0 - step_(5.0, 5.8, d)));
  return mix(vec3f(1.0), c, exp(-d / 6.0));
}
/** what lights a cloud: worked out once a pixel */
struct Lit {
  day: f32, sunset: f32, gloom: f32, sunLimb: f32, sunForward: f32,
  cloudSun: vec3f, ambient: vec3f, glow: vec3f, sun: vec3f, shade: vec3f, moon: vec3f,
  moonForward: f32, corona: vec3f,
}
fn litBy(rd: vec3f, sun: vec3f) -> Lit {
  var l: Lit;
  l.day = step_(-0.17, 0.14, sun.y);
  l.sunset = step_(0.35, 0.02, abs(sun.y));
  l.gloom = air.wind * 0.7;
  l.cloudSun = mix(vec3f(1.05, 1.0, 0.95), vec3f(1.15, 0.50, 0.22), l.sunset)
    * mix(vec3f(1.0), vec3f(1.0, 0.72, 0.58), step_(0.02, -0.06, sun.y));
  // from the drawn disc's edge (celestial.ts, CORONA_LIMB)
  let angle = acos(clamp(dot(rd, sun), -1.0, 1.0));
  l.sunLimb = max(angle - 1.05 / sqrt(sunFalloff()), 0.0);
  l.sunForward = l.day * step_(-0.02, 0.08, sun.y) * (exp(-l.sunLimb / 0.10) + exp(-l.sunLimb / 0.20) * 0.40)
    * step_(0.30, 0.18, l.sunLimb);
  let up = step_(-0.035, 0.015, sun.y);
  l.ambient = mix(vec3f(0.035, 0.045, 0.07), vec3f(0.68, 0.73, 0.82), l.day);
  l.glow = vec3f(0.30, 0.17, 0.13) * l.sunset * (1.0 - l.day) * (1.0 - up * 0.7);
  l.sun = l.cloudSun * max(l.day, l.sunset * 0.9) * up;
  l.shade = (l.ambient + l.glow) * vec3f(0.50, 0.54, 0.64) + vec3f(0.02, 0.03, 0.05);
  // the moon's: a full one high up gives all of it, and one that has set leaves the stars' own (pass/moon.glsl)
  let moon = step_(-0.03, 0.03, moonWay().y) * moonPhase();
  l.moon = vec3f(0.10, 0.12, 0.18) * (1.0 - l.day) * mix(0.3, 1.0, moon);
  l.moonForward = 0.0;
  if (moon * (1.0 - l.day) > 0.0) {
    // what a thin cloud before it carries on forward, from its edge so that no spot shows within it
    let limb = max(acos(clamp(dot(rd, moonWay()), -1.0, 1.0)) - moonRadius(), 0.0);
    l.moonForward = moon * (1.0 - l.day) * (exp(-limb / 0.03) * 1.6 + exp(-limb / 0.13) * 0.65 + exp(-limb / 0.40) * 0.12);
    l.corona = corona(limb);
  }
  return l;
}
fn cloudColor(l: Lit, den: f32, lit: f32, thick: f32) -> vec3f {
  let diffuse = step_(0.55, 0.95, air.cover);
  let litE = lit * (1.0 - diffuse * 0.75);
  var c = l.ambient + l.glow + l.sun * (0.42 + 0.45 * litE);
  let sh = thick * (0.62 - diffuse * 0.28) * (0.75 + 0.25 * (1.0 - litE));
  c = mix(c, l.shade, clamp(sh, 0.0, 0.85));
  c += l.moon * (0.3 + 0.4 * litE);
  let whole = clamp(thick, 0.0, 1.0);
  // near the moon a thin cloud is a lamp, bright at its edges, and its thick middle stands dark
  if (l.moonForward > 0.0) {
    c += vec3f(0.80, 0.84, 0.92) * l.corona * l.moonForward * (1.0 - whole * 0.85) * (1.0 - den * 0.45);
  }
  let forward = l.sunForward * 0.6 * (1.0 - l.gloom);
  if (forward > 0.0) {
    // the colours of a thin edge near the sun
    let fringe = step_(0.04, 0.30, den) * (1.0 - step_(0.55, 0.95, den)) * (1.0 - whole * 0.6);
    let phase = l.sunLimb * 1.5 + (1.0 - den) * 3.4 + thick * 0.8;
    let wide = 1.5 + 4.2 * abs(fract(phase) * 2.0 - 1.0);
    let hue = mix(corona(l.sunLimb), corona(wide / 57.2958), step_(0.015, 0.05, l.sunLimb));
    let tint = max(mix(vec3f(1.0), hue / max(dot(hue, vec3f(0.30, 0.59, 0.11)), 0.1), 2.2), vec3f(0.0));
    let through = (1.0 - whole * 0.85) * (1.0 - den * 0.45);
    c = mix(c, l.cloudSun * 0.94 * tint, clamp(forward * fringe * through * 1.7, 0.0, 0.85));
  }
  c += l.cloudSun * den * (1.0 - den) * 4.0 * max(litE, 0.0) * (1.0 - diffuse) * 0.35 * max(l.day, l.sunset * 0.5);
  return mix(c, vec3f(0.09, 0.10, 0.12) + vec3f(0.10) * l.day, l.gloom * 0.85);
}

/** where a way meets the cumulus: the plane of its base, and the one its climb reaches */
struct Slab { base: vec2f, high: vec2f, climb: f32 }
fn slabToward(rd: vec3f, up: f32) -> Slab {
  let wob = air.wind * 0.01 * vec2f(sin(air.drift * 10.0 + rd.y * 8.0), cos(air.drift * 7.4 + rd.x * 6.0));
  let stretch = vec2f(1.0 / CU_STR, 1.0);
  let k = min(CU_K, CU_KF / max(length(rd.xz) / up * CU_ALT, 1e-3));
  let lean = vec2f(CU_LEAN * k * CU_ALT, 0.0);
  return Slab((planeUV(rd, up, CU_ALT, air.drift / CU_L) + wob) * stretch,
    (planeUV(rd, up, CU_ALT * (1.0 + k), air.drift / CU_L) + wob + lean) * stretch, k);
}
// Most of a cloud is smooth: where its smallest lump is BROAD_PIXELS wide or more it is worked out at every EVERY-th pixel
// each way (broad_fs), so at three places a lump or more, and blended between them, and a pixel adds only its two finest octaves; nearer the horizon, where the
// lumps are finer, all of it is worked out at each pixel.
const BROAD_FINEST = 17.0;   // lumps a unit of the plane, the last octave of its noise (its detail's third has 14)
const EVERY = ${EVERY};
const BROAD_PIXELS = 3.0 * f32(EVERY);
fn broadWidth(rd: vec3f, up: f32) -> f32 {
  let foot = planeFoot(rd, up, CU_ALT * 2.0);
  return 1.0 / (BROAD_FINEST * max(foot.x, foot.y));
}
/** what is smooth of the clouds toward a way: the base's plane, the climb's, and what is between them */
struct Broad {
  @location(0) low: vec4f,     // the base's push, its noise; how full the sky is there
  @location(1) high: vec4f,    // the climb's push, its noise, and that nearer the sun
  @location(2) lumps: vec4f,   // the base's, the climb's, that nearer the sun, and a third of the way up
  @location(3) detail: vec4f,  // the base's, the climb's two (coarse3), and that nearer the sun
}
/** spare: how far under what shows the detail is still worked out, for the pixels blended from it */
fn broadAt(rd: vec3f, up: f32, slab: Slab, ldir: vec2f, spare: f32) -> Broad {
  let churn = clamp(air.wind * 0.9, 0.0, 1.0);
  let edge = edgeAt(planeUV(rd, up, ALT_LOW * 2.5, air.drift * 0.7));
  let b = planeAt(slab.base, churn, ldir, edge - CU_M - 0.01 - spare, false);
  let t = planeAt(slab.high, churn, ldir, edge - CU_SOFT - 0.05 - spare, true);
  let third = cuLump(mix(slab.base + b.push, slab.high + t.push, 1.0 / 3.0));
  return Broad(vec4f(b.push, b.base, edge), vec4f(t.push, t.base, t.toward), vec4f(b.top, t.top, t.topL, third),
    vec4f(b.detail.x, t.detail, t.detailL));
}
fn sunSide(sun: vec3f) -> vec2f { return normalize(sun.xz + vec2f(1e-4)); }
@fragment fn broad_fs(@builtin(position) p: vec4f) -> Broad {
  let rd = rayOf(p.xy * f32(EVERY));
  let up = max(rd.y, 0.03);
  // (some way past the line, for the pixels that blend across it)
  if (rd.y <= 0.0 || broadWidth(rd, up) < BROAD_PIXELS * 0.8) { discard; return Broad(); }
  // where land is before every pixel that blends it, nothing
  let first = EVERY * vec2i(p.xy) - EVERY / 2;
  let last = vec2i(textureDimensions(hits)) - 1;
  var sky = false;
  for (var i = 0; i < 4 * EVERY * EVERY && !sky; i++) {
    sky = textureLoad(hits, clamp(first + vec2i(i % (2 * EVERY), i / (2 * EVERY)), vec2i(0), last), 0).x == 0.0;
  }
  if (!sky) { discard; return Broad(); }
  return broadAt(rd, up, slabToward(rd, up), sunSide(sunWay()), 0.15);
}

/** the clouds toward a way: their colour, times what they cover; the share of the sky they let by; and how much of the sky's
 * own colour the haze lays over them (the sky is worked out only where there is a cloud: most of it has none) */
struct Seen { colour: vec3f, through: f32, hazed: f32 }
fn cloudsToward(rd: vec3f, sun: vec3f, pixel: vec2f) -> Seen {
  var cC = vec3f(0.0);
  var cT = 1.0;
  var cH = 0.0;
  let up = max(rd.y, 0.03);
  let cu = air.cumulus;
  if (rd.y <= 0.0 || cu <= 0.02) { return Seen(cC, cT, cH); }
  let churn = clamp(air.wind * 0.9, 0.0, 1.0);
  let ldir = sunSide(sun);
  let solid = step_(0.02, 0.30, cu);
  let ramp = (0.08 + 0.14 * (1.0 - up) + 0.14) * 0.6;
  // a slab: its base, and the climb above it
  let slab = slabToward(rd, up);
  let cuK = slab.climb;
  let cuv = slab.base;
  let tuv = slab.high;
  var broad: Broad;
  if (broadWidth(rd, up) >= BROAD_PIXELS) {
    let size = vec2f(textureDimensions(broad0));
    let at = clamp(pixel / f32(EVERY), vec2f(0.5), size - 0.5) / size;   // (the sampler repeats)
    broad = Broad(textureSampleLevel(broad0, smoothly, at, 0.0), textureSampleLevel(broad1, smoothly, at, 0.0),
      textureSampleLevel(broad2, smoothly, at, 0.0), textureSampleLevel(broad3, smoothly, at, 0.0));
  } else {
    broad = broadAt(rd, up, slab, ldir, 0.0);
  }
  let edge = broad.low.w;
  let lumps = broad.lumps;
  let detail = broad.detail;
  let below = cuField(cuv, Plane(broad.low.xy, broad.low.z, lumps.x, detail.xx, 0.0, 0.0, 0.0), ldir, edge,
    edge - CU_M - 0.01, false);
  let over = cuField(tuv, Plane(broad.high.xy, broad.high.z, lumps.y, detail.yz, broad.high.w, lumps.z, detail.w), ldir, edge,
    edge - CU_SOFT - 0.05, true);
  let low = max(below.d.x, edge - CU_M);
  let tl = over.d;
  let h0 = low - edge;
  var hmax = h0;
  // its lump a third of the way up, two thirds, and at the top
  let lm = lumps.w;
  let lt = lumps.y;
  let climb = vec3f(lm, cuLump(mix(below.q, over.q, 2.0 / 3.0)), lt);
  for (var k = 0; k < 3; k++) {
    let u = f32(k + 1) / 3.0;
    hmax = max(hmax, mix(mix(below.d.w, tl.w, u), climb[k], CU_ENV) - edge - CU_W * u * u);
  }
  if (hmax <= -CU_FR - 0.05) { return Seen(cC, cT, cH); }
  let l = litBy(rd, sun);
  let uHit = clamp(-h0 / max(hmax - h0, 0.02), 0.0, 1.0);
  let sunAng = acos(clamp(dot(rd, sun), -1.0, 1.0));
  // with the sun behind it a cloud is dark within and bright at its rim
  let dayW = step_(0.30, 0.50, sun.y);
  let gate = step_(-0.05, 0.03, sun.y) * (1.0 - step_(0.55, 0.95, air.cover));
  let away = apart(rd, sun, mix(0.5, 1.0, step_(0.15, 0.60, sun.y)));
  let reach = mix(CU_BACK, CU_BACK_DAY, dayW);
  let back = (1.0 - step_(0.30, reach, away)) * gate;
  let backD = (1.0 - step_(0.70, reach, away)) * gate;
  var shade = vec3f(0.0);
  var rim = vec3f(0.0);
  if (back > 0.0) {
    shade = mix(l.shade, l.ambient + l.glow, 0.40) + l.moon * 0.3;
    rim = mix(l.cloudSun, vec3f(1.0, 0.86, 0.58), 0.35 * l.sunset) * (1.45 + 0.6 * exp(-sunAng * 5.0));
  }
  var den = step_(-CU_SOFT - 0.01, ramp - CU_SOFT, hmax);
  if (den < 0.97 && l.gloom < 1.0) {
    let fp = mix(cuv, tuv, 1.0 / 3.0);
    let bend = fine(vec2f(fp.x * 1.05, fp.y * 1.25 - air.change * 0.014) + vec2f(23.1, 88.3)) - 0.5;
    let fray = step_(-0.08, 0.22, bend);
    if (fray > 0.0) {
      let falls = cuLump(mix(below.q, over.q, 1.0 / 3.0) - vec2f(0.40, 0.06)) - lm;
      let env = step_(-CU_FR, 0.02, hmax + CU_FTAIL * max(falls, 0.0));
      if (env > 0.14) {
        let fb = cuFibre(fp, planeFoot(rd, up, CU_ALT * (1.0 + cuK / 3.0)), bend, env < 0.7);
        let rp = 0.70 * (1.0 - step_(0.25, 0.70, env));
        let tex = fb.x * mix(1.0, 0.72 + 0.56 * fb.z, rp);
        let hold = fb.y * fray * mix(0.55, 1.0, step_(-0.20, 0.12, falls));
        let thin = max(0.97 - den, 0.0) * (1.0 - step_(0.0, 0.16, hmax));
        let lo = 0.56 - 0.50 * env;
        let veil = max(env * sqrt(env) - 0.05, 0.0) * (0.18 + 0.82 * step_(lo, lo + 0.48, tex))
          * CU_FV * mix(0.8, 1.2, back) * hold * (1.0 - l.gloom);
        den = 1.0 - (1.0 - den * mix(1.0, 0.12 + 0.88 * step_(0.08, 0.92, tex), thin * hold)) * (1.0 - veil);
      }
    }
  }
  // the air between: the far ones go into the sky they stand before
  let hazy = 1.0 - exp(-(0.35 + 0.40 * air.haze) * 0.05 / up);
  let faded = step_(0.03, 0.12, rd.y);
  if (den > 0.0) {
    let az = dot(normalize(rd.xz + vec2f(1e-5)), ldir);
    let side = (1.0 - step_(0.35, 0.85, sun.y)) * (1.0 - step_(0.15, 0.65, rd.y));
    let undW = dayW * gate;
    let undF = step_(-0.02 - 0.13 * undW, 0.04 + 0.10 * undW, h0);
    let thick = step_(0.0, 0.40, hmax);
    let tau = (14.0 * max(hmax + CU_SOFT, 0.0) + 0.2) * (1.0 + (tl.z - 0.47) * 1.6 * thick);
    let hg = 0.64 / pow(1.36 - 1.2 * cos(sunAng), 1.5);
    let forward = tau * exp(-tau) * hg * gate * (1.0 - l.gloom);
    let deep = 1.0 - exp(-tau / 2.6);
    let opq = step_(0.25, 0.85, den);
    let shadeF = (1.0 - step_(0.12, 0.55, uHit)) * mix(0.20, 0.90, thick) * opq
      * (1.0 - 0.6 * max(-az, 0.0) * step_(0.05, 0.25, sun.y));
    let crease = (1.0 - step_(0.30, 0.50, tl.z)) * step_(0.4, 0.8, uHit) * thick;
    let there = step_(edge - CU_SOFT - 0.05, edge - CU_SOFT + 0.02, tl.x);
    let steep = clamp(tl.y * 3.0, -1.0, 1.0);
    var wlit = (tl.y + steep * 1.6 * (1.0 - az * az) * side * 0.5) * there - az * 0.30 * side + 0.30 - crease * 0.45;
    wlit = mix(wlit, -0.35, shadeF);
    let thickB = step_(0.10, 0.55, h0) * mix(0.50, 0.90, step_(0.35, 0.75, cu));
    let under = step_(0.30, 0.02, sun.y);
    let blit = mix(0.30, mix(-0.35, 0.45, under), opq);
    let bsh = mix(0.15, 1.0, thickB) * (1.0 - 0.8 * under) * opq;
    var c = cloudColor(l, den, mix(wlit, blit, undF), mix(shadeF * 0.95 + thick * 0.12 + crease * 0.25, bsh, undF));
    if (back > 0.0) {
      var dA = 0.0;
      var dB = 0.0;
      if (dayW * backD > 0.0) {
        let near = step_(0.10, 0.40, up);
        let form = over.form * there;
        let lowly = step_(-0.6, 0.1, lm - lt + form * 0.25);
        let foot = lowly * step_(-0.02, 0.50, hmax + form * 0.06);
        let crest = 0.83 + 0.45 * max(form, form * mix(0.5, 1.0, lowly)) - 0.14 * thick;
        let bottom = mix(0.42, 0.08, step_(0.45, 1.1, lm));
        let T = clamp(mix(crest, bottom, foot * mix(0.55, 1.0, near)), 0.0, 1.0);
        let M = mix(0.86, 1.0, T) * deep;
        dA = 0.62 * (1.0 - deep) + 0.60 * T * M;
        dB = mix(mix(1.0, 0.70, near), 0.52, T) * M;
      }
      let dark = mix(rim * 0.62, shade * mix(1.05, 0.88, thick), deep);
      c = mix(c, mix(dark, rim * dA + shade * dB, dayW), mix(back * back * mix(0.7, 1.0, deep), backD, dayW));
    }
    c += mix(l.cloudSun, rim, back * 0.5) * forward * 0.22 * max(l.day, l.sunset);
    let a = den * solid * faded * 0.97;
    cC = c * (1.0 - hazy) * a;
    cH = hazy * a;
    cT = 1.0 - a;
  }
  let shed = step_(edge - CU_M, edge - 0.07, low) * (1.0 - step_(edge - 0.01, edge + 0.08, low));
  if (shed > 0.0) {
    let fedge = 0.80 - cu * 0.20;
    let fl = cloudField(cuv * 2.4 + 51.7, churn * 1.2, ldir, fedge - CU_SOFT, ramp, fedge - CU_SOFT - 0.01);
    let a = fl.x * shed * solid * faded * 0.9;
    if (a > 0.0) {
      var c = cloudColor(l, fl.x, fl.y * 0.6 + 0.2, step_(fedge, fedge + 0.35, fl.z) * 0.4);
      if (back > 0.0) { c = mix(c, rim * mix(1.0, 0.85, fl.x), back); }
      cC = mix(cC, c * (1.0 - hazy), a);
      cH = mix(cH, hazy, a);
      cT *= 1.0 - a;
    }
  }
  return Seen(cC, cT, cH);
}
@vertex fn clouds_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
fn linear(c: vec3f) -> vec3f {
  return select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c < vec3f(0.04045));
}
fn encoded(c: vec3f) -> vec3f {
  return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c < vec3f(0.0031308));
}
// the brightest whites eased, as Landfall's sky ends (tonemap: a knee at 0.8, the screen's white over it)
fn eased(c: vec3f) -> vec3f {
  let l = linear(max(c, vec3f(0.0)));
  let high = max(l - 0.8, vec3f(0.0));
  return encoded(min(l, vec3f(0.8)) + 0.2 * high / (0.2 + high));
}
// how much brighter than the screen's white the sun's disc is (pass/sun.glsl): what lets it burn through a thin cloud
fn blaze(rd: vec3f, sun: vec3f) -> f32 {
  let angle = acos(clamp(dot(rd, sun), -1.0, 1.0));
  let clear = clamp(1.0 - air.cover * 0.75 - air.wind * 0.7 * 0.95, 0.0, 1.0);
  let disc = 12.0 * clear * clamp(exp(-angle * angle * sunFalloff() / (sunDisc() * sunDisc())) * 2.2, 0.0, 1.0);
  return max(encoded(vec3f(disc)).x - 1.0, 0.0);
}
@fragment fn clouds_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let onIt = pictureAt(pixel.xy);
  let way = rayOf(onIt);
  // (a discard alone does not end the work: the pixel goes on to its return and is thrown away there)
  if (textureLoad(hits, vec2i(onIt), 0).x != 0.0 || way.y <= 0.0) { discard; return vec4f(0.0); }
  let seen = cloudsToward(way, sunWay(), onIt);
  let covered = 1.0 - seen.through;
  if (covered < 0.002) { discard; return vec4f(0.0); }
  let own = eased((seen.colour + shown(skyAt(way)) * seen.hazed) / covered) * covered;
  return vec4f(own + blaze(way, sunWay()) * seen.through, seen.through);
}`;
