// The land by ray: the first surface in the baked height store (log-polar about the fixed eye, made from
// Landfall's Form by scripts/bedrock-land.ts) is shaded with Landfall's ground matter and light, and sees
// Landfall's air: the sky (scripts/bedrock-sky.ts, by naga, included below) and the haze it shares with the land.
//CONSTS
struct U {
  look: vec4<f32>,    // yaw, pitch, tan(fov / 2), aspect
  view: vec4<f32>,    // centre pixel width on the projection plane, sea level, rock softness, snow softness
  sun: vec4<f32>,     // direction the land's light comes from (the sun's and the moon's summed, sun.ts)
  base: vec4<f32>,    // the ground's colour (sRGB)
  rock: vec4<f32>,    // rgb, the slope it begins at
  snow: vec4<f32>,    // rgb, the height above the sea it begins at
  light: vec4<f32>,   // the light's colour (linear), the air's extinction a metre
  glow: vec4<f32>,    // the night's glow from overhead (linear), how far the night goes (0..1)
  air: vec4<f32>,     // the output's exposure, cloud cover, gloom, the site's Bortle class
  sk: vec4<f32>,      // day (0..1), star night (0..1), sunset (0..1), the Milky Way's strength
  sunsky: vec4<f32>,  // the sun's direction in the sky's axes (x east, y up, z north), the disc's core falloff
  moon: vec4<f32>,    // the moon's direction in the sky's axes, its angular radius
  moonseen: vec4<f32>,// the moon's disc colour (linear)
  eq0: vec4<f32>,     // the stars' frame (horizon to equatorial), by column
  eq1: vec4<f32>,
  eq2: vec4<f32>,
  misc: vec4<f32>,    // the clock (seconds), two reserved values, benchmark flags
  cache: vec4<f32>,   // samples per radian, samples per revolution, cache mode, reserved
  pages: vec4<i32>,   // unwrapped tile origin and directory size
  jobs: vec4<u32>,    // response and resolve jobs' offsets in pendingTiles
  coarse: vec4<i32>,  // the resident coarse level: its first word in samples, its rows, its lowest row
}
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> g: array<f32>;
// the sky's light as the land reads it (air.wgsl's amb_main writes it when the sky moves): above, below, the horizon,
// the clear horizon, then the clear air's colour at 32 bearings from +X turning to +Z (Landfall's uAmb row)
@group(0) @binding(2) var<storage, read_write> amb: array<vec4<f32>, 36>;
// the land's horizon table, made once by mx_main: a column of the store (an azimuth) holds, for each ring going out, the
// steepest rise (height over the eye, over the distance) the land reaches by that ring's far edge, never less than a ring's
// before it. The first ring whose entry reaches the ray's slope is a lower bound for the first possible hit.
@group(0) @binding(5) var<storage, read_write> mx: array<f32>;
// First ring in each slope bin or higher, then conservative block maxima (stored as f32 bits).
@group(0) @binding(6) var<storage, read_write> inverse: array<u32>;
@group(0) @binding(7) var<storage, read_write> samples: array<u32>;
@group(0) @binding(8) var<storage, read> pendingTiles: array<vec4<i32>>;
@group(0) @binding(9) var<storage, read_write> crest: array<f32>;
@group(0) @binding(10) var mwTex: texture_2d<f32>; // the Milky Way's baked noise (mwbake.wgsl)
@group(0) @binding(11) var mwSampler: sampler;
@group(1) @binding(0) var panorama: texture_2d<f32>;
@group(1) @binding(1) var resolvedOut: texture_storage_2d<rgba8unorm, write>;
@group(2) @binding(0) var resolvedIn: texture_2d<f32>;
@group(2) @binding(1) var resolvedSampler: sampler;
//SKY
//TAIL
const NEAR = 0.3;
const FAR = 60000.0;
const EYE_HEIGHT = 1.7;
const SUN_COLOR = vec3<f32>(1.0, 0.92, 0.78);

fn lin(c: vec3<f32>) -> vec3<f32> { return pow(c, vec3<f32>(2.2)); }

fn node(i: i32, j: i32) -> f32 {
  return g[STORE + u32(i) * u32(NT) + u32(((j % NT) + NT) % NT)];
}

// the store's height at a place, bilinear over the nodes (the angle wrapped), the sea's flat where the ground is under it
fn ground(x: f32, z: f32) -> f32 {
  let uu = min(log(1.0 + length(vec2<f32>(x, z)) / R0), f32(NU) * DU);
  let a = uu / DU;
  let b = atan2(z, x) / DU;
  let fa = floor(a);
  let fb = floor(b);
  let tx = a - fa;
  let ty = b - fb;
  let i = i32(fa);
  let j = i32(fb);
  let i1 = min(i + 1, NU);
  // the angle's two nodes wrapped once (not a modulo each): j0 in 0..NT, j1 the next, back to 0 after the last
  let j0 = ((j % NT) + NT) % NT;
  let j1 = select(j0 + 1, 0, j0 + 1 == NT);
  let r0 = STORE + u32(i) * u32(NT);
  let r1 = STORE + u32(i1) * u32(NT);
  return mix(mix(g[r0 + u32(j0)], g[r1 + u32(j0)], tx), mix(g[r0 + u32(j1)], g[r1 + u32(j1)], tx), ty);
}
fn height(x: f32, z: f32) -> f32 { return max(ground(x, z), u.view.y); }

// A grass stand's shares at a place (where, damping, lean; each 0..1): block 1 + s of the grid buffer, three 10-bit
// shares to a word (scripts/bedrock-land.ts), bilinear like the height.
fn shareWord(base: u32, i: i32, j: i32) -> vec3<f32> {
  let w = bitcast<u32>(g[base + u32(i) * u32(NT) + u32(j)]);
  return vec3<f32>(vec3<u32>(w & 1023u, (w >> 10u) & 1023u, (w >> 20u) & 1023u)) / 1023.0;
}
fn standShares(s: u32, x: f32, z: f32) -> vec3<f32> {
  let uu = min(log(1.0 + length(vec2<f32>(x, z)) / R0), f32(NU) * DU);
  let a = uu / DU;
  let b = atan2(z, x) / DU;
  let fa = floor(a);
  let fb = floor(b);
  let tx = a - fa;
  let ty = b - fb;
  let i = i32(fa);
  let i1 = min(i + 1, NU);
  let j0 = ((i32(fb) % NT) + NT) % NT;
  let j1 = select(j0 + 1, 0, j0 + 1 == NT);
  let base = STORE + (1u + s) * u32(NT) * u32(NU + 1);
  return mix(mix(shareWord(base, i, j0), shareWord(base, i1, j0), tx), mix(shareWord(base, i, j1), shareWord(base, i1, j1), tx), ty);
}

const AIR_N = 32;
const LUMA = vec3<f32>(0.2126, 0.7152, 0.0722);

fn encode(c: vec3<f32>) -> vec3<f32> {
  return mix(c * 12.92, 1.055 * pow(c, vec3<f32>(1.0 / 2.4)) - 0.055, step(vec3<f32>(0.0031308), c));
}
// the sun's, the moon's and the stars' light need the sky's own tonemap (light.glsl, headroom 1) before the output's
fn skyTonemap(c0: vec3<f32>) -> vec3<f32> {
  let c = max(c0, vec3<f32>(0.0));
  let hi = max(c - 0.8, vec3<f32>(0.0));
  return min(c, vec3<f32>(0.8)) + 0.2 * hi / (0.2 + hi);
}
fn glowSeen(glow: vec3<f32>) -> vec3<f32> { return 0.014 * glow; }

// Landfall's output transform (output.ts): exposure, the shoulder over 0.6, sRGB, a dither
fn displayColor(c0: vec3<f32>) -> vec3<f32> {
  let c1 = max(c0 * u.air.x, vec3<f32>(0.0));
  let k = 0.6;
  let x = max(c1 - vec3<f32>(k), vec3<f32>(0.0));
  let c = min(c1, vec3<f32>(k)) + (1.0 - k) * x / (x + (1.0 - k));
  return encode(c);
}
fn dither(c: vec3<f32>, at: vec2<f32>) -> vec3<f32> {
  let n = fract(52.9829189 * fract(dot(at, vec2<f32>(0.06711056, 0.00583715))));
  return c + (n - 0.5) / 255.0;
}

// the sky in a direction d (land axes), linear light as Landfall's sky screen shows it: the gradient and the weather's wash
// (gradient.glsl), the sun's disc and halo (pass/sun.glsl), the stars and Milky Way (stars.glsl), the moon's disc, the glow
fn skyAt(d: vec3<f32>, px: f32) -> vec3<f32> {
  let flags = u32(u.misc.w);
  if ((flags & 1u) != 0u) { return vec3<f32>(0.2); } // the benchmark's stage skip: no sky
  let rd = vec3<f32>(d.x, d.y, -d.z);
  let dayF = u.sk.x;
  let sunsetF = u.sk.z;
  let cover = u.air.y;
  let gloom = u.air.z;
  let sunDir = u.sunsky.xyz;
  var c = L(airDisp(rd, sunDir, dayF, sunsetF, cover, gloom));
  let sunEl = sunDir.y;
  let sunClear = clamp(1.0 - cover * 0.75 - gloom * 0.95, 0.0, 1.0);
  let sunVis = smoothstep(-0.06, 0.06, sunEl) * sunClear;
  let sunAng = acos(clamp(dot(rd, sunDir), -1.0, 1.0));
  if (sunClear > 0.0 && sunEl > -0.2) {
    let sunCol = L(mix(vec3<f32>(1.0, 0.98, 0.92), vec3<f32>(1.05, 0.6, 0.3), sunsetF));
    let core = clamp(exp(-sunAng * sunAng * u.sunsky.w) * 2.2, 0.0, 1.0);
    let low = smoothstep(0.14, -0.02, sunEl);
    let disc = SUN_LUM * mix(vec3<f32>(1.0), L(vec3<f32>(1.0, 0.86, 0.62)) * 0.7, low);
    c = mix(c, disc, core * sunClear);
    c += sunCol * (exp(-sunAng * 4.0) * 0.22 * sunVis * HALO_LUM);
  }
  let grain = (flags & 1024u) == 0u;
  let milkyWay = select(u.sk.w, 0.0, (flags & 4096u) != 0u);
  if (u.sk.y > 0.0 && (grain || milkyWay >= 0.001)) {
    var baked = vec2<f32>(1.0, 0.0);
    if (milkyWay >= 0.001) {
      baked = textureSampleLevel(mwTex, mwSampler, mwUv(rd, u.eq0.xyz, u.eq1.xyz, u.eq2.xyz), 0.0).rg;
    }
    c += starsAt(rd, u.eq0.xyz, u.eq1.xyz, u.eq2.xyz, u.sk.y, cover, gloom, u.air.w, milkyWay, px, u.misc.x, grain, baked);
  }
  // the moon's disc: moon.ts's, a sphere seen from here, lit by the sun's light (Lommel-Seeliger, the regolith's law: flat at
  // full, a soft terminator), earthshine on the dark side; no face map yet, so its albedo is flat. moonseen.x: how much of
  // the disc the horizon, the eclipse and the cloud let through (air.ts)
  let moonAng = acos(clamp(dot(rd, u.moon.xyz), -1.0, 1.0));
  let mR = u.moon.w;
  let moonKeep = u.moonseen.x * clamp(1.0 - cover * 0.9 - gloom, 0.0, 1.0);
  if ((flags & 2048u) == 0u && moonKeep > 0.0 && moonAng < mR * 1.6) {
    let md = u.moon.xyz;
    let right = normalize(cross(vec3<f32>(0.0, 1.0, 0.0), md) + vec3<f32>(1e-6, 0.0, 0.0));
    let up = cross(md, right);
    let muv = vec2<f32>(dot(rd, right), dot(rd, up)) / mR;
    let r = length(muv);
    let cov = clamp((1.0 - r) * mR / max(px, 1e-5) + 0.5, 0.0, 1.0); // px: a pixel's angle
    let rc = min(r, 1.0);
    let mu = sqrt(max(1.0 - rc * rc, 0.0));
    let m = muv * (rc / max(r, 1e-4));
    let nrm = right * m.x + up * m.y - md * mu;
    let mu0 = dot(nrm, sunDir);
    let phase = (1.0 - dot(sunDir, md)) * 0.5;
    let nightF = 1.0 - dayF;
    var ls = max(mu0, 0.0) * 2.0 / max(mu0 + mu, 1e-3);
    ls *= 1.0 + 0.5 * smoothstep(0.7, 1.0, phase);
    let shine = L(vec3<f32>(0.62, 0.68, 0.78)) * 0.012 * (1.4 - phase) * 2.6 * nightF;
    let faceCol = L(vec3<f32>(1.0, 0.97, 0.90)) * ls * 2.6 * 0.34 * mix(0.55, 1.0, nightF);
    c = mix(c, c + shine + faceCol, cov * moonKeep);
  }
  c = L(encode(skyTonemap(c)));
  return c + glowSeen(u.glow.rgb);
}

// ---- the land's light (shaders.ts LAND: skyLight, lightOn, lit; haze.glsl: hazeLength, airAt; byNight) ----
struct SkyLight { above: vec3<f32>, below: vec3<f32>, horizon: vec3<f32>, horizonDir: vec3<f32> }
fn skyLight() -> SkyLight {
  let g = u.glow.rgb;
  let sunAt = vec3<f32>(u.sunsky.x, u.sunsky.y, -u.sunsky.z);
  let moonAt = vec3<f32>(u.moon.x, u.moon.y, -u.moon.z);
  let away = -mix(sunAt.xz, moonAt.xz, u.glow.w);
  let twilight = 1.0 - smoothstep(0.04, 0.33, abs(sunAt.y));
  let above = amb[0].rgb * mix(vec3<f32>(1.0), vec3<f32>(1.025, 0.925, 1.16), twilight);
  return SkyLight(above + g, amb[1].rgb + 0.5 * g, amb[2].rgb + 0.5 * g, normalize(vec3<f32>(away.x, 0.4, away.y)));
}
fn lightOn(n: vec3<f32>, sun: f32, open: f32, s: SkyLight) -> vec3<f32> {
  return u.light.rgb * 2.4 * sun + mix(s.below, s.above, 0.5 + 0.5 * n.y) * 0.9 * open
    + s.horizon * 0.45 * max(dot(n, s.horizonDir), 0.0);
}
const HAZE_TOP = 3000.0;
const HAZE_SCALE = 1500.0;
fn airBelow(h: f32) -> f32 {
  return select(HAZE_TOP + HAZE_SCALE * (1.0 - exp(-(h - HAZE_TOP) / HAZE_SCALE)), h, h < HAZE_TOP);
}
fn hazeLength(vP: vec3<f32>, eyeAbove: f32) -> f32 {
  var d = length(vP);
  let a = eyeAbove;
  let b = eyeAbove + vP.y;
  let bottom = min(a, b);
  let span = max(abs(a - b), 0.001);
  let fraction = clamp((480.0 - bottom) / span, 0.0, 1.0);
  let veil = fraction * clamp(1.0 - (bottom + 0.5 * fraction * span) / 480.0, 0.0, 1.0);
  let sunAtX = u.sunsky.x;
  let sunAtY = u.sunsky.y;
  let dawn = smoothstep(0.0, 0.32, sunAtX) * (1.0 - smoothstep(0.04, 0.30, abs(sunAtY)));
  let mist = dawn * (1.0 - smoothstep(12.0, 125.0, max(a, b)));
  d *= 1.0 + 4.5 * veil + 68.0 * mist;
  if (abs(a - b) < 1.0) { return d * select(exp(-(a - HAZE_TOP) / HAZE_SCALE), 1.0, a < HAZE_TOP); }
  return d * abs(airBelow(a) - airBelow(b)) / abs(a - b);
}
fn airAt(d: vec3<f32>) -> vec3<f32> {
  let uu = atan2(-d.z, d.x) / 6.2831853 * f32(AIR_N) - 0.5;
  let f = fract(uu);
  let i0 = ((i32(floor(uu)) % AIR_N) + AIR_N) % AIR_N;
  let i1 = (i0 + 1) % AIR_N;
  let clear = mix(amb[4 + i0].rgb, amb[4 + i1].rgb, f);
  let dim = clamp(dot(amb[2].rgb, LUMA) / max(dot(amb[3].rgb, LUMA), 1e-4), 0.0, 1.0);
  let air = clear * dim;
  return mix(air, vec3<f32>(dot(air, LUMA)), 0.6 * u.air.y);
}
fn byNight(col: vec3<f32>) -> vec3<f32> {
  if (u.glow.w <= 0.0) { return col; }
  let lum = dot(col, LUMA);
  let dark = u.glow.w * (1.0 - smoothstep(0.03, 0.3, lum));
  return mix(col, lum * vec3<f32>(0.6, 0.98, 1.8), 0.75 * dark);
}
fn weathered(col: vec3<f32>, vP: vec3<f32>, eyeAbove: f32) -> vec3<f32> {
  return mix(byNight(col), airAt(vP) + glowSeen(u.glow.rgb), 1.0 - exp(-u.light.w * hazeLength(vP, eyeAbove)));
}

// the ambient light of the sky, written when the sky moves: Landfall's AMB shader, over the same gradient (no cube)
@compute @workgroup_size(36) fn amb_main(@builtin(local_invocation_index) i: u32) {
  let sunDir = u.sunsky.xyz;
  var c = vec3<f32>(0.0);
  let dayF = u.sk.x;
  let sunsetF = u.sk.z;
  if (i < 2u) {
    let sg = select(-1.0, 1.0, i == 0u);
    for (var j = 0; j < 6; j++) { for (var k = 0; k < 8; k++) {
      let y = (f32(j) + 0.5) / 6.0;
      let r = sqrt(1.0 - y * y);
      let a = (f32(k) + 0.5 * f32(j & 1)) * 0.7853982;
      c += lin(airDisp(vec3<f32>(r * cos(a), sg * y, r * sin(a)), sunDir, dayF, sunsetF, u.air.y, u.air.z));
    } }
    c = c / 48.0;
  } else if (i < 4u) {
    // the horizon's band, 2.5 to 12.5 degrees up (the clear horizon is the same: this sky holds no cloud)
    for (var j = 0; j < 3; j++) { for (var k = 0; k < 8; k++) {
      let e = (f32(j) + 0.5) * 0.0872665;
      let a = (f32(k) + 0.5 * f32(j & 1)) * 0.7853982;
      c += lin(airDisp(vec3<f32>(cos(e) * cos(a), sin(e), cos(e) * sin(a)), sunDir, dayF, sunsetF, u.air.y, u.air.z));
    } }
    c = c / 24.0;
  } else {
    let a = (f32(i) - 4.0 + 0.5) * 6.2831853 / f32(AIR_N);
    let e = 0.035;
    c = lin(airDisp(vec3<f32>(cos(e) * cos(a), sin(e), cos(e) * sin(a)), sunDir, dayF, sunsetF, 0.0, u.air.z));
  }
  amb[i] = vec4<f32>(c, 1.0);
}

struct VOut { @builtin(position) pos: vec4<f32>, @location(0) ndc: vec2<f32> }
@vertex fn vs(@builtin(vertex_index) i: u32) -> VOut {
  let p = vec2<f32>(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0;
  var o: VOut;
  o.pos = vec4<f32>(p, 0.0, 1.0);
  o.ndc = p;
  return o;
}

// The table's reach: a ring's inner and outer radius.
fn ringR(i: i32) -> f32 { return R0 * (exp(f32(i) * DU) - 1.0); }

const BLOCK_COUNT = (u32(NU) + BLOCK_RINGS - 1u) / BLOCK_RINGS;

fn slopeBin(slope: f32) -> u32 {
  let x = slope / (1.0 + abs(slope));
  return min(u32((0.5 + 0.5 * x) * f32(BIN_COUNT)), BIN_COUNT - 1u);
}

fn blockOffset(j: u32) -> u32 { return u32(NT) * BIN_COUNT + j * BLOCK_COUNT; }

@compute @workgroup_size(64) fn mx_main(@builtin(global_invocation_id) id: vec3<u32>) {
  let j = i32(id.x);
  if (j >= NT) { return; }
  let j1 = select(j + 1, 0, j + 1 == NT);
  let eyeY = node(0, 0) + EYE_HEIGHT;
  var m = -1.0e30;
  var blockMax = m;
  var landMax = m;
  var bin = 0u;
  var r0 = 0.0;
  var h0 = max(node(0, j), node(0, j1));
  for (var i = 0; i < NU; i++) {
    let h1 = max(node(i + 1, j), node(i + 1, j1));
    let r1 = ringR(i + 1);
    // The surface cannot exceed its highest corner (or sea level). Use whichever radius gives the larger slope.
    let height = max(h0, h1);
    let e = max(height, SEA) - eyeY;
    let rise = max(e / max(r0, 1.0e-3), e / r1);
    if (height > SEA) { landMax = max(landMax, rise); }
    m = max(m, rise);
    mx[id.x * u32(NU) + u32(i)] = m;
    blockMax = max(blockMax, rise);
    if ((u32(i) + 1u) % BLOCK_RINGS == 0u || i + 1 == NU) {
      inverse[blockOffset(id.x) + u32(i) / BLOCK_RINGS] = bitcast<u32>(blockMax);
      blockMax = -1.0e30;
    }
    let reached = slopeBin(m);
    while (bin <= reached) {
      inverse[id.x * BIN_COUNT + bin] = u32(i);
      bin++;
    }
    h0 = h1;
    r0 = r1;
  }
  // The height remains constant beyond the last node. Below-eye land has its
  // highest slope at the far clip because its slope approaches zero with distance.
  if (h0 > SEA && r0 <= FAR) {
    let e = h0 - eyeY;
    landMax = max(landMax, max(e / r0, e / FAR));
  }
  crest[id.x] = landMax;
  while (bin < BIN_COUNT) {
    inverse[id.x * BIN_COUNT + bin] = u32(NU);
    bin++;
  }
}

struct Azimuth { j0: u32, j1: u32, weight: f32 }

fn azimuth(angle: f32) -> Azimuth {
  let a = angle / DU;
  let j = i32(floor(a));
  let j0 = u32(((j % NT) + NT) % NT);
  return Azimuth(j0, (j0 + 1u) % u32(NT), fract(a));
}

fn ringHeight(i: i32, a: Azimuth) -> f32 {
  let row = STORE + u32(i) * u32(NT);
  return mix(g[row + a.j0], g[row + a.j1], a.weight);
}

fn firstRing(j: u32, slope: f32, seeded: bool) -> i32 {
  let col = j * u32(NU);
  if (mx[col + u32(NU - 1)] < slope) { return NU; }
  var lo = 0u;
  var hi = u32(NU) - 1u;
  if (seeded) {
    let bin = slopeBin(slope);
    let base = j * BIN_COUNT;
    lo = inverse[base + bin];
    if (bin + 1u < BIN_COUNT) {
      hi = min(hi, inverse[base + bin + 1u]);
    }
  }
  while (lo < hi) {
    let mid = (lo + hi) / 2u;
    if (mx[col + mid] >= slope) { hi = mid; } else { lo = mid + 1u; }
  }
  return i32(lo);
}

fn flatHit(eyeY: f32, slope: f32, y: f32, lo: f32, hi: f32) -> f32 {
  if (fma(slope, lo, eyeY - y) <= 0.0) { return lo; }
  if (slope < 0.0) {
    let r = (y - eyeY) / slope;
    if (r <= hi) { return max(lo, r); }
  }
  return -1.0;
}

fn ringGap(eyeY: f32, slope: f32, r: f32, r0: f32, h0: f32, dh: f32) -> f32 {
  let u01 = clamp(log((r + R0) / (r0 + R0)) / DU, 0.0, 1.0);
  return fma(slope, r, fma(-dh, u01, eyeY - h0));
}

// The fixed azimuth makes terrain linear in log radius in each ring. The ray is linear in radius.
// Their gap has at most one interior minimum, where slope = (h1 - h0) / (DU * (r + R0)).
fn cellHit(
  eyeY: f32, slope: f32, r0: f32, r1: f32, h0: f32, h1: f32, lo0: f32, hi0: f32,
) -> f32 {
  let dh = h1 - h0;
  var lo = lo0;
  var hi = hi0;
  var gapLo = fma(slope, lo, eyeY - h0);
  if (lo > r0) { gapLo = ringGap(eyeY, slope, lo, r0, h0, dh); }
  if (gapLo <= 0.0) { return lo; }
  var gapHi = fma(slope, hi, eyeY - h1);
  if (hi < r1) { gapHi = ringGap(eyeY, slope, hi, r0, h0, dh); }
  if (gapHi > 0.0) {
    if (dh <= 0.0 || slope <= 0.0) { return -1.0; }
    let bottom = dh / (DU * slope) - R0;
    if (bottom <= lo || bottom >= hi || ringGap(eyeY, slope, bottom, r0, h0, dh) > 0.0) { return -1.0; }
    hi = bottom;
  }
  for (var n = 0; n < 16; n++) {
    let mid = 0.5 * (lo + hi);
    if (ringGap(eyeY, slope, mid, r0, h0, dh) <= 0.0) { hi = mid; } else { lo = mid; }
  }
  return hi;
}

fn terrainHit(d: vec3<f32>, eyeY: f32, angle: f32) -> f32 {
  let hl = length(d.xz);
  if (hl == 0.0) { return flatHit(eyeY, d.y, max(node(0, 0), u.view.y), NEAR, FAR); }
  let slope = d.y / hl;
  let rNear = NEAR * hl;
  let rFar = FAR * hl;
  let water = flatHit(eyeY, slope, u.view.y, rNear, rFar);
  let limit = select(rFar, water, water >= 0.0);
  let a = azimuth(angle);
  // Leave room for the rounding of the precomputed bound. Near vertical up rays cannot reach
  // terrain in ring zero because the height there is below the eye.
  let bound = slope - max(abs(slope) * 1.0e-6, 1.0e-8);
  var base = max(firstRing(a.j0, bound, true), i32(floor(log(1.0 + rNear / R0) / DU)));
  while (base < NU) {
    let block = u32(base) / BLOCK_RINGS;
    let end = min(i32((block + 1u) * BLOCK_RINGS), NU);
    var r0 = ringR(base);
    if (r0 > limit) { break; }
    if (bitcast<f32>(inverse[blockOffset(a.j0) + block]) >= bound) {
      var h0 = ringHeight(base, a);
      for (var i = base; i < end; i++) {
        let r1 = ringR(i + 1);
        let h1 = ringHeight(i + 1, a);
        if (r1 >= rNear) {
          let r = cellHit(eyeY, slope, r0, r1, h0, h1, max(rNear, r0), min(limit, r1));
          if (r >= 0.0) { return r / hl; }
        }
        if (r1 >= limit) { return select(-1.0, water / hl, water >= 0.0); }
        r0 = r1;
        h0 = h1;
      }
    }
    base = end;
  }
  // The height sampler holds the outer node constant over the final part of the far clip.
  let edge = ringR(NU);
  if (edge <= limit) {
    let r = flatHit(eyeY, slope, ringHeight(NU, a), max(rNear, edge), limit);
    if (r >= 0.0) { return r / hl; }
  }
  return select(-1.0, water / hl, water >= 0.0);
}

const ATLAS_COLUMNS = 32u; // visibility.rs ATLAS_COLUMNS
const TILE_STRIDE = TILE + 1u; // The right and upper gutters keep four taps in one tile.

fn atlasOrigin(slot: i32) -> vec2<u32> {
  let index = u32(slot);
  return vec2<u32>(index % ATLAS_COLUMNS, index / ATLAS_COLUMNS) * TILE_STRIDE;
}

fn isSea(p: vec2<f32>) -> bool { return ground(p.x, p.y) <= u.view.y; }

fn rayAngle(d: vec3<f32>) -> f32 {
  if (dot(d.xz, d.xz) > 0.0) { return atan2(d.z, d.x); }
  return 0.0;
}

fn packColor(color: vec3<f32>) -> u32 {
  let c = vec3<u32>(round(clamp(color, vec3<f32>(0.0), vec3<f32>(1.0)) * 1023.0));
  return c.x | (c.y << 10u) | (c.z << 20u);
}

fn unpackColor(bits: u32) -> vec3<f32> {
  return vec3<f32>(vec3<u32>(bits, bits >> 10u, bits >> 20u) & vec3<u32>(1023u)) / 1023.0;
}

// The original march remains available for benchmark and picture comparisons.
fn marchHit(d: vec3<f32>, eye: vec3<f32>) -> f32 {
  let hl = max(length(d.xz), 1.0e-6);
  let ring = firstRing(azimuth(atan2(d.z, d.x)).j0, d.y / hl, false);
  if (ring == NU) { return -1.0; }
  var t = max(NEAR, 0.99 * ringR(ring) / hl);
  var before = t;
  for (var n = 0; n < 1800; n++) {
    let p = eye + d * t;
    let gap = p.y - height(p.x, p.z);
    if (gap < 0.0) {
      var lo = before;
      var hi = t;
      for (var step = 0; step < 14; step++) {
        let mid = 0.5 * (lo + hi);
        let q = eye + d * mid;
        if (q.y - height(q.x, q.z) < 0.0) { hi = mid; } else { lo = mid; }
      }
      return 0.5 * (lo + hi);
    }
    if (d.y > 0.0 && p.y > 4000.0) { break; }
    before = t;
    t += max(gap * 0.4, t * 0.002 + 0.015);
    if (t > FAR) { break; }
  }
  return -1.0;
}

// `tone` and `cover`: the grass stands' colour and how much of the ground they hold, over the base, rock and snow
struct LandSurface { n: vec3<f32>, rock: f32, snow: f32, tone: vec3<f32>, cover: f32 }

fn landSurface(p: vec3<f32>, t: f32, px: f32) -> LandSurface {
  // the normal over the pixel's own footprint (and at least a store texel), so far land is filtered
  let r = length(p.xz);
  let w = max(t * px * 1.5, 0.9 * (r + R0) * DU);
  // the bands finer than the store's texel, at this pixel's footprint (Form's own tail: its slope bends the normal,
  // its height moves the snow's edge), so near ground is not smooth and far ground stays filtered
  let fp = max(t * px, 0.02);
  var tail = vec4<f32>(0.0);
  if ((u32(u.misc.w) & 2u) == 0u) { tail = groundTail(p.xz, (r + R0) * DU, fp); } // (bit 2: the benchmark's skip of the fine relief)
  let sx = (height(p.x - w, p.z) - height(p.x + w, p.z)) / (2.0 * w) - (tail.y - tail.x) / fp;
  let sz = (height(p.x, p.z - w) - height(p.x, p.z + w)) / (2.0 * w) - (tail.z - tail.x) / fp;
  let n = normalize(vec3<f32>(sx, 1.0, sz));
  let slope = acos(clamp(n.y, -1.0, 1.0));
  let above = p.y + tail.x - u.view.y;
  let wr = smoothstep(u.rock.w * (1.0 - u.view.z), u.rock.w * (1.0 + u.view.z), slope);
  let ws = smoothstep(u.snow.w * (1.0 - u.view.w), u.snow.w, above);
  // each stand lies over those before it by its `where`
  var tone = vec3<f32>(0.0);
  var cover = 0.0;
  for (var k = 0u; k < STANDS; k++) {
    let sh = standShares(k, p.x, p.z);
    // the first stand is the one the blades draw: its ground is the dropped share of that same meadow, so its tone is the
    // blades' mean colour here (gr_meadowTone), at the pose its painted lean rests in; the others keep their own tone
    let own = select(STAND_TONES[k], pow(gr_meadowTone(p, gr_tilt(sh.z, sh.y, vec2<f32>(0.0))), vec3<f32>(1.0 / 2.2)), k == 0u);
    tone = mix(tone, own, sh.x);
    cover = cover + sh.x * (1.0 - cover);
  }
  return LandSurface(n, wr, ws, tone, cover);
}

// the ground's colour, display-encoded then linear: base, rock by slope, snow by height, grass where the stands are
// (not on rock or snow)
fn albedoOf(s: LandSurface) -> vec3<f32> {
  let ground = mix(mix(u.base.xyz, u.rock.xyz, s.rock), u.snow.xyz, s.snow);
  return lin(mix(ground, s.tone, s.cover * (1.0 - s.rock) * (1.0 - s.snow)));
}

fn shadeLand(s: LandSurface) -> vec3<f32> {
  let albedo = albedoOf(s);
  let sunFace = max(dot(s.n, u.sun.xyz), 0.0);
  return albedo * lightOn(s.n, sunFace, 0.925, skyLight()) * 0.975;
}

fn shadeSea(d: vec3<f32>, px: f32) -> vec3<f32> {
  let refl = vec3<f32>(d.x, abs(d.y) + 0.02, d.z);
  let fresnel = 0.04 + 0.96 * pow(1.0 - clamp(abs(d.y), 0.0, 1.0), 5.0);
  return mix(amb[0].rgb * 0.35, skyAt(normalize(refl), px), clamp(fresnel + 0.25, 0.0, 1.0));
}

// A compiled diffuse response fits in two words. Half distance reaches
// FAR. Keep two 9-bit normal coordinates and 10 bits per linear channel.
fn packResponse(s: LandSurface, t: f32) -> vec2<u32> {
  let oct = s.n.xz / dot(abs(s.n), vec3<f32>(1.0));
  let n = vec2<u32>(round(oct * 255.0 + 255.0));
  let albedo = albedoOf(s);
  let normal = n.x | (n.y << 9u);
  return vec2<u32>(pack2x16float(vec2<f32>(t, 0.0)) | (normal << 16u),
                   packColor(albedo) | ((normal >> 16u) << 30u));
}

fn normalOf(lo: u32, hi: u32) -> vec2<f32> {
  let normal = (lo >> 16u) | ((hi >> 30u) << 16u);
  return vec2<f32>(vec2<u32>(normal, normal >> 9u) & vec2<u32>(511u)) / 255.0 - 1.0;
}

fn illuminate(oct: vec2<f32>, albedo: vec3<f32>) -> vec3<f32> {
  let n = normalize(vec3<f32>(oct.x, max(0.0, 1.0 - abs(oct.x) - abs(oct.y)), oct.y));
  return albedo * lightOn(n, max(dot(n, u.sun.xyz), 0.0), 0.925, skyLight()) * 0.975;
}

fn viewDirection(ndc: vec2<f32>) -> vec3<f32> {
  let yaw = u.look.x;
  let pitch = u.look.y;
  let fwd = vec3<f32>(sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch));
  let right = vec3<f32>(cos(yaw), 0.0, sin(yaw));
  let up = cross(right, fwd);
  return normalize(fwd + ndc.x * u.look.z * u.look.w * right + ndc.y * u.look.z * up);
}

fn pixelWidth(ndc: vec2<f32>) -> f32 {
  // A square pixel subtends less sky towards the corners. Its solid angle is
  // centre width squared times cos(theta)^3. Filter all signals at this width.
  let plane = ndc * vec2<f32>(u.look.w, 1.0) * u.look.z;
  let cosine = inverseSqrt(1.0 + dot(plane, plane));
  return u.view.x * cosine * sqrt(cosine);
}

fn tileDirection(tile: vec2<i32>, local: vec2<u32>) -> vec3<f32> {
  var coords = tile * i32(TILE) + vec2<i32>(local);
  coords.x %= i32(u.cache.y);
  let angles = vec2<f32>(coords) / u.cache.x;
  let horizontal = cos(angles.y);
  return vec3<f32>(sin(angles.x) * horizontal, sin(angles.y), -cos(angles.x) * horizontal);
}

@compute @workgroup_size(8, 8) fn surface_main(@builtin(global_invocation_id) id: vec3<u32>) {
  if (any(id.xy >= vec2<u32>(TILE_STRIDE))) { return; }
  let tile = pendingTiles[u.jobs.x + id.z];
  let d = tileDirection(tile.xy, id.xy);
  let eyeY = node(0, 0) + EYE_HEIGHT;
  let t = terrainHit(d, eyeY, rayAngle(d));
  // Zero is sky, negative depth is sea, positive depth is land.
  var response = vec2<u32>(0u);
  if (t >= 0.0) {
    let v = d * t;
    if (isSea(v.xz)) {
      response.x = pack2x16float(vec2<f32>(-t, 0.0));
    } else {
      let surface = landSurface(v + vec3<f32>(0.0, eyeY, 0.0), t, 1.0 / u.cache.x);
      response = packResponse(surface, t);
    }
  }
  let index = u32(tile.z) + 2u * (id.y * TILE_STRIDE + id.x);
  samples[index] = response.x;
  samples[index + 1u] = response.y;
}

@compute @workgroup_size(8, 8) fn cache_main(@builtin(global_invocation_id) id: vec3<u32>) {
  if (any(id.xy >= vec2<u32>(TILE_STRIDE))) { return; }
  let tile = pendingTiles[u.jobs.y + id.z];
  let local = id.y * TILE_STRIDE + id.x;
  let index = u32(tile.z) + 2u * local;
  // The atlas can resolve daylight sky or sea without a terrain page.
  var t = 0.0;
  if (tile.z == -2) {
    let d = tileDirection(tile.xy, id.xy);
    if (d.y < 0.0) {
      let plane = (u.view.y - node(0, 0) - EYE_HEIGHT) / d.y;
      if (plane >= NEAR && plane <= FAR) { t = -plane; }
    }
  } else {
    t = unpack2x16float(samples[index]).x;
  }
  let daylight = u.sk.y == 0.0;
  var color = vec3<f32>(0.0);
  var kind = 0.0;
  if (t > 0.0) {
    kind = 1.0;
    let d = tileDirection(tile.xy, id.xy);
    let eyeAbove = node(0, 0) + EYE_HEIGHT - u.view.y;
    let hi = samples[index + 1u];
    let land = illuminate(normalOf(samples[index], hi), unpackColor(hi));
    color = displayColor(weathered(land, d * t, eyeAbove));
  } else if (t < 0.0) {
    kind = 0.5;
    if (daylight) {
      let d = tileDirection(tile.xy, id.xy);
      let eyeAbove = node(0, 0) + EYE_HEIGHT - u.view.y;
      color = displayColor(weathered(shadeSea(d, 1.0 / u.cache.x), d * -t, eyeAbove));
    }
  } else if (daylight) {
    let d = tileDirection(tile.xy, id.xy);
    color = displayColor(skyAt(d, 1.0 / u.cache.x));
  }
  textureStore(resolvedOut, vec2<i32>(atlasOrigin(tile.w) + id.xy), vec4<f32>(color, kind));
}

fn footprintMix(f: vec2<f32>, tap: vec4<f32>) -> f32 {
  return mix(mix(tap.x, tap.y, f.x), mix(tap.z, tap.w, f.x), f.y);
}

struct DirectionalFootprint {
  local: vec4<u32>,
  tile: vec4<i32>,
  frac: vec2<f32>,
}

fn directionalFootprint(d: vec3<f32>) -> DirectionalFootprint {
  let at = vec2<f32>(atan2(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0))) * u.cache.x;
  let base = vec2<i32>(floor(at));
  var tileAt = vec2<i32>(floor(vec2<f32>(base) / f32(TILE)));
  let local = vec2<u32>(base - tileAt * i32(TILE));
  // Pick the copy of this bearing inside the unwrapped directory.
  let turn = i32(u.cache.y) / i32(TILE);
  let x = (tileAt.x - u.pages.x) % turn;
  tileAt = vec2<i32>(select(x, x + turn, x < 0), tileAt.y - u.pages.y);
  let f = fract(at);
  if (any(tileAt < vec2<i32>(0)) || any(tileAt >= u.pages.zw)) {
    return DirectionalFootprint(vec4<u32>(0u), vec4<i32>(-1), f);
  }
  let tile = pendingTiles[u32(tileAt.y * u.pages.z + tileAt.x)];
  let first = local.y * TILE_STRIDE + local.x;
  let taps = first + vec4<u32>(0u, 1u, TILE_STRIDE, TILE_STRIDE + 1u);
  return DirectionalFootprint(taps, tile, f);
}

// The resident coarse level (visibility.rs COARSE tiles a turn): responses, never evicted, drawn wherever a page is
// not here (-1 in the directory, or the direction is outside the window).
const COARSE = 16;

fn coarseFootprint(d: vec3<f32>) -> DirectionalFootprint {
  let samples = f32(COARSE * i32(TILE));
  let at = vec2<f32>(atan2(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0))) * (samples / 6.2831853);
  let base = vec2<i32>(floor(at));
  let tileAt = vec2<i32>(floor(vec2<f32>(base) / f32(TILE)));
  let local = vec2<u32>(base - tileAt * i32(TILE));
  let f = fract(at);
  let row = tileAt.y - u.coarse.z;
  if (row < 0 || row >= u.coarse.y) {
    // above the land: sky, or the sea below it (-2)
    return DirectionalFootprint(vec4<u32>(0u), vec4<i32>(0, 0, -2, -1), f);
  }
  let column = ((tileAt.x % COARSE) + COARSE) % COARSE;
  let word = u.coarse.x + (row * COARSE + column) * 2 * i32(TILE_STRIDE * TILE_STRIDE);
  let first = local.y * TILE_STRIDE + local.x;
  let taps = first + vec4<u32>(0u, 1u, TILE_STRIDE, TILE_STRIDE + 1u);
  return DirectionalFootprint(taps, vec4<i32>(0, 0, word, -1), f);
}

fn mixedColor(mixed: bool) -> vec3<f32> {
  return select(vec3<f32>(0.08), vec3<f32>(1.0, 0.15, 0.4), mixed);
}

// Negative display values request the common analytic sky or sea path.
// Keep a single copy of the translated sky in the fragment program.
const SKY = vec3<f32>(-1.0);
const WATER = vec3<f32>(-2.0);

fn resolvedColor(foot: DirectionalFootprint, tap: u32, showMixed: bool) -> vec3<f32> {
  if (foot.tile.w < 0) {
    if (showMixed) { return mixedColor(true); }
    return SKY;
  }
  let first = foot.local.x;
  let at = atlasOrigin(foot.tile.w) + vec2<u32>(first % TILE_STRIDE, first / TILE_STRIDE);
  let size = vec2<f32>(textureDimensions(resolvedIn));
  // Gather at the center of the four texels so the footprint stays inside the tile and its gutter.
  let cellCenter = (vec2<f32>(at) + 1.0) / size;
  let kinds = textureGather(3, resolvedIn, resolvedSampler, cellCenter).wzxy;
  let kind = kinds[tap];
  let mixed = any(kinds != vec4<f32>(kind));
  if (showMixed) { return mixedColor(mixed); }
  if (u.sk.y > 0.0 && kind < 0.75) {
    return select(SKY, WATER, kind > 0.25);
  }
  if (mixed) {
    let nearest = at + vec2<u32>(tap & 1u, tap >> 1u);
    return textureLoad(resolvedIn, vec2<i32>(nearest), 0).rgb;
  }
  let uv = (vec2<f32>(at) + 0.5 + foot.frac) / size;
  return textureSampleLevel(resolvedIn, resolvedSampler, uv, 0.0).rgb;
}

// Background share of a mixed coarse cell (bilinear weights of its sky and sea taps); fs shades them analytically.
var<private> bgSky: f32 = 0.0;
var<private> bgSea: f32 = 0.0;

// Shades taps of a cell blended by weights summing to 1 (the coarse blend passes one tap at a time).
fn shadeGroup(w: vec4<f32>, lo: vec4<u32>, hi: vec4<u32>, depth: vec4<f32>, d: vec3<f32>, eyeAbove: f32) -> vec3<f32> {
  let t = dot(w, depth);
  let oct = w.x * normalOf(lo.x, hi.x) + w.y * normalOf(lo.y, hi.y) + w.z * normalOf(lo.z, hi.z) + w.w * normalOf(lo.w, hi.w);
  let albedo = w.x * unpackColor(hi.x) + w.y * unpackColor(hi.y) + w.z * unpackColor(hi.z) + w.w * unpackColor(hi.w);
  return displayColor(weathered(illuminate(oct, albedo), d * t, eyeAbove));
}

fn responseColor(foot: DirectionalFootprint, tap: u32, d: vec3<f32>, eyeAbove: f32, showMixed: bool, soft: bool) -> vec3<f32> {
  if (foot.tile.z < 0) {
    if (foot.tile.z == -2) {
      if (showMixed) { return mixedColor(false); }
      return select(SKY, WATER, d.y < 0.0);
    }
    if (showMixed) { return mixedColor(true); }
    return SKY;
  }
  let ix = u32(foot.tile.z) + 2u * foot.local;
  let lo = vec4<u32>(samples[ix.x], samples[ix.y], samples[ix.z], samples[ix.w]);
  let depth = vec4<f32>(unpack2x16float(lo.x).x, unpack2x16float(lo.y).x,
                        unpack2x16float(lo.z).x, unpack2x16float(lo.w).x);
  let low = min(min(depth.x, depth.y), min(depth.z, depth.w));
  let high = max(max(depth.x, depth.y), max(depth.z, depth.w));
  // Match the nearest sample where the cell crosses a silhouette, shore, or
  // occlusion edge. Interpolating those depths would invent a surface.
  let mixed = (low <= 0.0 && high >= 0.0 && low != high) || (low > 0.0 && high > low * 1.1);
  if (showMixed) { return mixedColor(mixed); }
  let hi = vec4<u32>(samples[ix.x + 1u], samples[ix.y + 1u], samples[ix.z + 1u], samples[ix.w + 1u]);
  if (mixed && soft) {
    // The coarse level is magnified: blend the four taps' own colours by bilinear weights rather than
    // step to the nearest. Each tap is shaded alone, so a tap looks the same from every cell that shares
    // it and the blend is continuous across cell edges. Up to four shadings, on mixed coarse pixels only.
    let f = foot.frac;
    let w = vec4<f32>((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
    bgSky = dot(select(vec4<f32>(0.0), w, depth == vec4<f32>(0.0)), vec4<f32>(1.0));
    bgSea = dot(select(vec4<f32>(0.0), w, depth < vec4<f32>(0.0)), vec4<f32>(1.0));
    var c = vec3<f32>(0.0);
    for (var k = 0u; k < 4u; k++) {
      if (depth[k] > 0.0) {
        var one = vec4<f32>(0.0);
        one[k] = 1.0;
        c += w[k] * shadeGroup(one, lo, hi, depth, d, eyeAbove);
      }
    }
    return c;
  }
  if (depth[tap] == 0.0) { return SKY; }
  if (depth[tap] < 0.0) { return WATER; }
  let t = select(footprintMix(foot.frac, depth), depth[tap], mixed);
  let f = select(foot.frac, vec2<f32>(f32(tap & 1u), f32(tap >> 1u)), mixed);
  let oct = mix(mix(normalOf(lo.x, hi.x), normalOf(lo.y, hi.y), f.x),
                mix(normalOf(lo.z, hi.z), normalOf(lo.w, hi.w), f.x), f.y);
  let albedo = mix(mix(unpackColor(hi.x), unpackColor(hi.y), f.x),
                   mix(unpackColor(hi.z), unpackColor(hi.w), f.x), f.y);
  return displayColor(weathered(illuminate(oct, albedo), d * t, eyeAbove));
}

fn directionalColor(mode: u32, d: vec3<f32>, eyeAbove: f32, showMixed: bool) -> vec3<f32> {
  var foot = directionalFootprint(d);
  // Colour first (mode 1), then the fine response, then the coarse level.
  let colored = mode == 1u && foot.tile.w >= 0;
  let coarse = !colored && foot.tile.z == -1;
  if (coarse) { foot = coarseFootprint(d); }
  let tap = select(0u, 1u, foot.frac.x >= 0.5) + select(0u, 2u, foot.frac.y >= 0.5);
  if (colored) { return resolvedColor(foot, tap, showMixed); }
  return responseColor(foot, tap, d, eyeAbove, showMixed, coarse);
}

fn panoramaAt(d: vec3<f32>) -> vec4<f32> {
  let uv = vec2<f32>(fract(0.5 + atan2(d.x, -d.z) / 6.2831853), 0.5 - asin(clamp(d.y, -1.0, 1.0)) / 3.14159265);
  let size = vec2<i32>(textureDimensions(panorama));
  return textureLoad(panorama, clamp(vec2<i32>(uv * vec2<f32>(size)), vec2<i32>(0), size - 1), 0);
}

@fragment fn fs(i: VOut) -> @location(0) vec4<f32> {
  let flags = u32(u.misc.w);
  let gray = vec4<f32>(0.3, 0.3, 0.3, 1.0);
  if ((flags & 16u) != 0u) { return gray; }
  let d = viewDirection(i.ndc);
  let px = pixelWidth(i.ndc);
  if ((flags & 32u) != 0u) { return panoramaAt(d); }

  let eye = vec3<f32>(0.0, node(0, 0) + EYE_HEIGHT, 0.0);
  let eyeAbove = eye.y - u.view.y;
  let mode = u32(u.cache.z);
  var color = SKY;
  var t = -1.0;
  if (mode != 0u) {
    let showMixed = (flags & 128u) != 0u;
    color = directionalColor(mode, d, eyeAbove, showMixed);
    if (showMixed) { return vec4<f32>(color, 1.0); }
    if (color.x == WATER.x && d.y < 0.0) {
      let plane = -eyeAbove / d.y;
      if (plane >= NEAR && plane <= FAR) { t = plane; }
    }
  } else {
    if ((flags & 128u) != 0u) { return vec4<f32>(1.0, 0.15, 0.4, 1.0); }
    if ((flags & 8u) != 0u) { t = marchHit(d, eye); } else { t = terrainHit(d, eye.y, rayAngle(d)); }
    if (t >= 0.0) {
      if ((flags & 4u) != 0u) { return gray; }
      let v = d * t;
      if (!isSea(v.xz)) {
        color = displayColor(weathered(shadeLand(landSurface(eye + v, t, px)), v, eyeAbove));
      }
    }
  }
  if (bgSky + bgSea > 0.0) {
    // a mixed coarse cell: its land is already in color, weighted; add the sky and sea shares
    if (bgSky > 0.0) { color += bgSky * displayColor(skyAt(d, px)); }
    if (bgSea > 0.0) {
      if (d.y < 0.0) {
        let plane = -eyeAbove / d.y;
        color += bgSea * displayColor(weathered(shadeSea(d, px), d * plane, eyeAbove));
      } else {
        color += bgSea * displayColor(skyAt(d, px));
      }
    }
  } else if (color.x < 0.0) {
    if (t >= 0.0) { color = displayColor(weathered(shadeSea(d, px), d * t, eyeAbove)); }
    else { color = displayColor(skyAt(d, px)); }
  }
  return vec4<f32>(dither(color, i.pos.xy), 1.0);
}

// ============================================================================================================
// The meadow as ground matter (meta/design/bedrock-grass.md, "Drawing" 2): the blades' own colour and pose, averaged
// over what the pixel holds. One function of the pose gives the colour (rest pose: in the cached colour; the wind's: the
// frame's), so the hand-off at the blades' end holds by construction.
// ============================================================================================================
// (GR_DARK, GR_BRIGHT, GR_HMEAN, GR_WEATHER, GR_PUSH, GR_FLAT, GR_REACH, GR_DENSITY, GR_D0, GR_CELL0, BLADE_PX, GR_SECTORS, GR_RINGS
// come from blades.rs (wgsl_consts): the blades and the ground's cached colour read one source)
const GR_NALL = GR_D0 * GR_DENSITY;   // every blade the ground could hold

fn gr_windy(weather: f32) -> f32 { return 0.8 * smoothstep(0.0, 0.25, weather); }

// A blade's tilt (blade_pose's), averaged over the facings the blades have: the rest tilt (its own droop, or flat by
// lean) and the wind's push meet at a right angle on average (E|a + w|^2 = a^2 + w^2, so the root of the sum of squares),
// capped at flat. `wind` is the velocity (m/s) at the place.
fn gr_lenF(H: f32) -> f32 { return clamp(H / 0.45, 0.6, 1.7); }
// the rest tilt of a blade of that length factor, its own number sz: its droop, calmed by the wind, or flat by lean (blade_pose's too)
fn gr_rest(lenF: f32, sz: f32, windy: f32, lean: f32) -> f32 {
  return mix(lenF * (0.12 + 0.5 * sz) * 0.8 * (1.0 - 0.75 * windy), GR_FLAT, lean);
}
fn gr_tilt(lean: f32, damping: f32, wind: vec2<f32>) -> f32 {
  let windy = gr_windy(GR_WEATHER);
  let lenF = gr_lenF(GR_HMEAN);
  let rest = gr_rest(lenF, 0.5, windy, lean);
  let push = windy * lenF * wind * GR_PUSH * (1.0 - damping);
  return min(sqrt(rest * rest + dot(push, push)), GR_FLAT);
}

// What the meadow shows from the eye at a ground point p, for a mean tilt: the dropped share's colour in blade_vs's terms.
// A blade of the mean height, tilted, stands 1 - tilt^2/4 as tall (blade_vs's tip); the neighbours hide its base as far as
// seenSquare says, so the part seen has the ramp's colour at tm. `tm` is returned in w.
fn gr_meadowAlbedo(p: vec3<f32>, tilt: f32) -> vec4<f32> {
  let dist = max(length(p.xz), 0.1);
  let tanE = max((node(0, 0) + EYE_HEIGHT - p.y) / dist, 0.0);
  let tm = gr_seenSquare(GR_NALL, GR_HMEAN * (1.0 - 0.25 * tilt * tilt), tanE);
  let grain = gr_tint(gr_vnoise(p.xz * 0.115, gr_salt(GR_MEADOW, 11u), vec2<i32>(0)));
  return vec4<f32>(mix(GR_DARK, GR_BRIGHT, tm) * grain, tm);
}
fn gr_meadowTone(p: vec3<f32>, tilt: f32) -> vec3<f32> { return gr_meadowAlbedo(p, tilt).xyz; }

// ============================================================================================================
// The near grass: Landfall's geometry blades (src/landfall/populations.ts GRASS_VS, BLADE_BAKE_VS), ported.
// Baked once (blade_bake, the eye never moves) into a table of blades; posed every frame (blade_vs) from the one
// wind, the stand's painted `damping` and `lean`, and drawn after the land (blades.rs).
// ============================================================================================================
const GR_MEADOW = 1u;   // the meadow's number (Landfall's `meadow.number`), whose streams the blades draw from
const GR_WORLD = 1u;    // the world's number, whose streams the wind draws from
const PX_REF = 0.00104;
const FAR_PX_M = 0.02;
const FACING_REF = 0.25;
const PIXEL_BLADES = 0.5;
const BLADE_W_SEEN = 0.011 * 0.5 * 0.6366;

// ---- Landfall's hash (hash.ts), bit for bit ----
fn gr_mix32(x: u32) -> u32 {
  var h = x;
  h ^= h >> 15u; h *= 0x85ebca6bu; h ^= h >> 13u; h *= 0xc2b2ae35u; h ^= h >> 16u;
  return h;
}
fn gr_hash3(a: u32, b: u32, c: u32) -> u32 { return gr_mix32((a * 0x27d4eb2fu) ^ (b * 0x165667b1u) ^ (c * 0x9e3779b1u)); }
fn gr_salt(number: u32, stream: u32) -> u32 { return gr_hash3(number, stream, 0x68e31da4u); }
fn gr_at(salt: u32, c: vec3<i32>) -> u32 { return gr_hash3(u32(c.x), u32(c.y), salt ^ (u32(c.z) * 0x85ebca6bu)); }
fn gr_unit(h: u32) -> f32 { return f32(h >> 8u) * (1.0 / 16777216.0); }
fn gr_rand4(h: u32) -> vec4<f32> {
  return vec4<f32>(gr_unit(h), gr_unit(gr_mix32(h + 0x9e3779b9u)), gr_unit(gr_mix32(h + 0x3c6ef372u)), gr_unit(gr_mix32(h + 0xdaa66d2bu)));
}
fn gr_vnoise(p: vec2<f32>, salt: u32, shift: vec2<i32>) -> f32 {
  let fl = floor(p);
  var f = p - fl;
  f = f * f * (3.0 - 2.0 * f);
  let i = vec2<i32>(fl) + shift;
  return mix(mix(gr_unit(gr_at(salt, vec3<i32>(i, 0))), gr_unit(gr_at(salt, vec3<i32>(i + vec2<i32>(1, 0), 0))), f.x),
             mix(gr_unit(gr_at(salt, vec3<i32>(i + vec2<i32>(0, 1), 0))), gr_unit(gr_at(salt, vec3<i32>(i + vec2<i32>(1, 1), 0))), f.x), f.y);
}
fn gr_resolved(size: f32, footprint: f32) -> f32 { return 1.0 - smoothstep(0.5, 1.0, footprint / size); }

// ---- the one wind (wind.ts): its row, and the gusts' carry from the CPU in double precision ----
struct GrassU {
  wind: vec4<f32>,     // mean speed (m/s), the direction it blows toward (x, z), the gust amount
  gustInt: vec4<i32>,  // each gust octave's whole cells carried, then the veer's
  gustFrac: vec4<f32>, // and the fractions
  misc: vec4<f32>,     // the clock (s), the shortest blade, the tallest, the weather's wind (0..1)
  thin: vec4<f32>,     // x: the footprint the blades are thinned at (blades.rs thin_px: never finer than the listed table's level)
}
@group(3) @binding(0) var<uniform> gu: GrassU;

fn gr_octave(a: f32, c: f32, fp: f32, size: f32, across: f32, ci: i32, cf: f32, k: f32, weight: f32, stream: u32,
             lost: ptr<function, f32>) -> f32 {
  let v = gr_vnoise(vec2<f32>(a / size + k - cf, c / across + k), gr_salt(GR_WORLD, stream), vec2<i32>(-ci, 0));
  let share = (1.0 - smoothstep(0.5, 1.0, fp / size)) * (1.0 - smoothstep(0.5, 1.0, fp / across));
  *lost += weight * (1.0 - share);
  return weight * mix(0.5, v, share);
}
// the wind's velocity (m/s) at a place; `unresolved` is the share of the gusts' swing the footprint dropped
fn gr_wind(xz: vec2<f32>, footprint: f32, unresolved: ptr<function, f32>) -> vec2<f32> {
  let speed = gu.wind.x;
  let amount = gu.wind.w;
  let wd = gu.wind.yz;
  let veer = 0.8 * (gr_vnoise(xz * 0.008 + gu.gustFrac.w, gr_salt(GR_WORLD, 21u), vec2<i32>(gu.gustInt.w, 0)) - 0.5);
  let cv = cos(veer);
  let sv = sin(veer);
  let dir = vec2<f32>(wd.x * cv - wd.y * sv, wd.x * sv + wd.y * cv);
  let wc = vec2<f32>(-wd.y, wd.x);
  let a = dot(xz, wd);
  let c = dot(xz, wc);
  *unresolved = 0.0;
  var g = gr_octave(a, c, footprint, 21.0, 44.0, gu.gustInt.x, gu.gustFrac.x, 0.0, 0.48, 22u, unresolved)
        + gr_octave(a, c, footprint, 6.0, 12.0, gu.gustInt.y, gu.gustFrac.y, 3.0, 0.34, 23u, unresolved)
        + gr_octave(a, c, footprint, 2.2, 4.4, gu.gustInt.z, gu.gustFrac.z, 5.0, 0.18, 24u, unresolved);
  g = clamp(0.5 + 1.35 * (g - 0.5), 0.0, 1.0);
  return dir * (speed * (1.0 - amount + 2.0 * amount * g));
}

// ---- how many blades are drawn (meadow.glsl's meadowCount, meadowThin; bladeKeep) ----
fn gr_count(d: f32, px: f32) -> f32 {
  let f = d * px;
  return 1.0 / (1.0 + max(0.0, f - 6.0 * PX_REF) / (5.0 * PX_REF)) / (1.0 + max(0.0, f - FAR_PX_M) / FAR_PX_M);
}
fn gr_facing(facing: f32, f: f32) -> f32 {
  return mix(1.0, clamp(facing / FACING_REF, 0.1, 1.0), smoothstep(FAR_PX_M, 2.0 * FAR_PX_M, f));
}
fn gr_thin(facing: f32, f: f32, n: f32) -> f32 { return min(gr_facing(facing, f), PIXEL_BLADES * max(facing, 0.02) / max(n * f * f, 1e-9)); }
// ring k's band: where its blades come in (from, to) and go out (from, to)
fn gr_band(k: u32) -> vec4<f32> {
  let before = select(0.0, GR_RINGS[k - 1u], k > 0u);
  let end = GR_RINGS[k];
  let out = select(vec2<f32>(0.8 * end, end), vec2<f32>(0.0), end >= GR_REACH);
  return vec4<f32>(0.8 * before, before, out.x, out.y);
}
// the share of the ring's blades kept at this distance and pixel: a blade is drawn while its rank is under it
fn gr_keep(dist: f32, px: f32, facing: f32, band: vec4<f32>, share: ptr<function, f32>) -> f32 {
  var s = gr_count(dist, px);
  s *= gr_thin(facing, dist * px, GR_D0 * GR_DENSITY * s);
  let ring = select(1.0, smoothstep(band.x, band.y, dist), band.y > 0.0) * select(1.0, 1.0 - smoothstep(band.z, band.w, dist), band.w > 0.0);
  *share = s;
  return s * ring;
}
fn gr_shortened(cover: f32) -> f32 { return mix(0.3, 1.0, smoothstep(0.05, 0.9, cover)); }
fn gr_ragged(cover: f32, p: vec2<f32>, fp: f32) -> f32 {
  if (cover <= 0.0 || cover >= 1.0) { return cover; }
  let salt = gr_salt(GR_MEADOW, 11u);
  let v = 0.6 * gr_vnoise(p * 0.9, salt, vec2<i32>(0)) + 0.4 * gr_vnoise(p * 3.1, salt, vec2<i32>(0)) - 0.5;
  return clamp(cover + 4.5 * cover * (1.0 - cover) * v * gr_resolved(0.8, fp), 0.0, 1.0);
}

// ---- a blade page's making (meta/design/bedrock-grass.md, "Method change: blades are pages"). A land page's key also names a
// blade page: the blades rooted where that page looks. blade_plan finds, from rays through the page, the ground it sees and the
// world cells (each ring's, as always) that cover it; blade_gen then walks those cells' candidate blades, one thread each, and keeps
// the ones whose root is in the page, at the page's own pixel size. A blade's number, place and rank come from its ground cell, so a
// finer page's blades are a superset of a coarser page's over the same ground.
// A blade's record is 8 words: root x, ground height, root z, its trait and root hashes, the stand's damping and lean (10 bits
// each) and its ring (at bit 20), its rank, how much the thin cover shortens it. ----
struct GenP { a: u32, b: u32, c: u32, d: u32 }
@group(3) @binding(4) var<uniform> gp: GenP;
@group(3) @binding(1) var<storage, read_write> rec: array<u32>;
@group(3) @binding(5) var<storage, read_write> info: array<atomic<u32>>;
@group(3) @binding(6) var<storage, read> jobs: array<vec4<i32>>;
@group(3) @binding(7) var<storage, read_write> plan_w: array<u32>;
@group(3) @binding(3) var<storage, read> plan_r: array<u32>;

const PLAN_WORDS = 72u;
const GR_TAU = 6.2831853;
const GR_RING_N = 10u;

fn gr_thin_px(px: f32) -> f32 { return max(px, GR_FINE_PX * pow(min(px / GR_ZOOM_AT, 1.0), 2.0)); }
// the most of a ring's blades the thinning can keep (blades.rs's keep_bound of old): the ground as low as the sea, so the most square
fn gr_keep_bound(level: f32, d0: f32, eyeAbove: f32) -> f32 {
  let f = d0 * level;
  let s = 1.0 / (1.0 + max(f - 6.0 * PX_REF, 0.0) / (5.0 * PX_REF)) / (1.0 + max(f - FAR_PX_M, 0.0) / FAR_PX_M);
  let facing = max(eyeAbove, 0.0) / max(length(vec2<f32>(max(eyeAbove, 0.0), d0)), 1e-4);
  let gf = 1.0 + smoothstep(FAR_PX_M, 2.0 * FAR_PX_M, f) * (clamp(facing / FACING_REF, 0.1, 1.0) - 1.0);
  let second = PIXEL_BLADES * max(facing, 0.02) / max(GR_D0 * GR_DENSITY * s * f * f, 1e-9);
  return s * min(gf, second);
}

var<workgroup> wx: array<vec4<f32>, 96>;
// one workgroup a page: rays 9 x 9 through the page are marched to the land; the ground they meet (padded) is the page's, and
// the cells of each ring that cover it, how many candidates each lists, and the dispatch that walks them are written to the plan
@compute @workgroup_size(96) fn blade_plan(@builtin(workgroup_id) wg: vec3<u32>, @builtin(local_invocation_index) li: u32) {
  let jb = jobs[wg.x];
  let period = f32(jb.z);
  let eyeY = node(0, 0) + EYE_HEIGHT;
  let px = GR_TAU / (period * f32(TILE));
  var res = vec4<f32>(0.0);
  if (li < 81u) {
    let az = (f32(jb.x) + f32(li % 9u) / 8.0) / period * GR_TAU;
    let el = (f32(jb.y) + f32(li / 9u) / 8.0) / period * GR_TAU;
    let d = vec3<f32>(sin(az) * cos(el), sin(el), -cos(az) * cos(el));
    // a blade is seen no farther than its length spans BLADE_PX pixels
    let tmax = min(GR_REACH, 1.3 * gu.misc.z / (BLADE_PX * px)) / max(cos(el), 0.05);
    var t = 0.2;
    var before = t;
    for (var n = 0; n < 900; n++) {
      let p = vec3<f32>(0.0, eyeY, 0.0) + d * t;
      let gap = p.y - height(p.x, p.z);
      if (gap < 0.0) {
        var lo = before;
        var hi = t;
        for (var s = 0; s < 8; s++) {
          let mid = 0.5 * (lo + hi);
          let q = vec3<f32>(0.0, eyeY, 0.0) + d * mid;
          if (q.y - height(q.x, q.z) < 0.0) { hi = mid; } else { lo = mid; }
        }
        let h = vec3<f32>(0.0, eyeY, 0.0) + d * hi;
        if (ground(h.x, h.z) > u.view.y) { res = vec4<f32>(h.x, h.z, length(h.xz), 1.0); }
        break;
      }
      before = t;
      t += max(gap * 0.4, t * 0.01 + 0.02);
      if (t > tmax) { break; }
    }
  }
  wx[li] = res;
  workgroupBarrier();
  if (li != 0u) { return; }
  let slot = u32(jb.w);
  for (var i = 0u; i < 4u; i++) { atomicStore(&info[slot * 4u + i], 0u); }
  var lo = vec2<f32>(1e30);
  var hi = vec2<f32>(-1e30);
  var dmin = 1e30;
  var dmax = 0.0;
  var any_land = false;
  for (var i = 0u; i < 81u; i++) {
    let r = wx[i];
    if (r.w > 0.0) {
      any_land = true;
      lo = min(lo, r.xy);
      hi = max(hi, r.xy);
      dmin = min(dmin, r.z);
      dmax = max(dmax, r.z);
    }
  }
  let b = wg.x * PLAN_WORDS;
  var total = 0u;
  for (var k = 0u; k < GR_RING_N; k++) {
    let o = b + 8u + k * 6u;
    for (var i = 0u; i < 6u; i++) { plan_w[o + i] = 0u; }
  }
  if (any_land) {
    let ext = max(hi.x - lo.x, hi.y - lo.y);
    let pad = 0.3 * ext + 0.25;
    let dlo = max(dmin - 1.5 * pad, 0.0);
    let dhi = dmax + 1.5 * pad;
    let level = gr_thin_px(px);
    let eyeAbove = eyeY - u.view.y;
    for (var k = 0u; k < GR_RING_N; k++) {
      let o = b + 8u + k * 6u;
      let before_r = select(0.0, GR_RINGS[max(k, 1u) - 1u], k > 0u);
      let near = 0.8 * before_r;
      let far = min(GR_RINGS[k], GR_REACH);
      plan_w[o + 5u] = total;
      if (near >= GR_REACH || far < dlo || near > dhi) { continue; }
      let cell = GR_CELL0 * f32(1u << k);
      let c0 = vec2<i32>(floor((lo - vec2<f32>(pad)) / cell));
      let c1 = vec2<i32>(floor((hi + vec2<f32>(pad)) / cell));
      let sx = u32(c1.x - c0.x + 1);
      let sz = u32(c1.y - c0.y + 1);
      let n = u32(round(GR_D0 * GR_DENSITY * cell * cell));
      let keep = gr_keep_bound(level, max(near, 0.05), eyeAbove);
      let nk = min(u32(ceil(keep * f32(n) * 1.001)) + 1u, n);
      let threads = sx * sz * nk;
      if (total + threads > 6000000u) { atomicOr(&info[slot * 4u + 3u], 0x80000000u); continue; }
      plan_w[o] = bitcast<u32>(c0.x);
      plan_w[o + 1u] = bitcast<u32>(c0.y);
      plan_w[o + 2u] = sx;
      plan_w[o + 3u] = sz;
      plan_w[o + 4u] = nk;
      total += threads;
    }
  }
  let groups = (total + 63u) / 64u;
  let gx = min(groups, 65535u);
  let gy = select((groups + gx - 1u) / max(gx, 1u), 1u, groups == 0u);
  plan_w[b] = gx;
  plan_w[b + 1u] = gy;
  plan_w[b + 2u] = 1u;
  plan_w[b + 3u] = gx * 64u;
  plan_w[b + 4u] = total;
}

fn gr_group(ring: u32) -> u32 { return min(ring, 2u); } // draws: 15 vertices (ring 0), 9 (ring 1), 3 (the rest)
@compute @workgroup_size(64) fn blade_gen(@builtin(global_invocation_id) id: vec3<u32>) {
  let jb = jobs[gp.a];
  let b0 = gp.a * PLAN_WORDS;
  let idx = id.y * plan_r[b0 + 3u] + id.x;
  if (idx >= plan_r[b0 + 4u]) { return; }
  var ring = 0u;
  for (var k = 0u; k < GR_RING_N; k++) {
    if (plan_r[b0 + 8u + k * 6u + 2u] > 0u && idx >= plan_r[b0 + 8u + k * 6u + 5u]) { ring = k; }
  }
  let o = b0 + 8u + ring * 6u;
  let nk = plan_r[o + 4u];
  let local = idx - plan_r[o + 5u];
  let b = i32(local % nk);
  let c = local / nk;
  let sx = plan_r[o + 2u];
  let ci = bitcast<i32>(plan_r[o]) + i32(c % sx);
  let cj = bitcast<i32>(plan_r[o + 1u]) + i32(c / sx);
  let cell = GR_CELL0 * f32(1u << ring);
  let n = round(GR_D0 * GR_DENSITY * cell * cell);
  let period = f32(jb.z);
  let pagePx = GR_TAU / (period * f32(TILE));
  let px = gr_thin_px(pagePx);
  let hRoot = gr_at(gr_salt(GR_MEADOW, 1u), vec3<i32>(ci, cj, b));
  let r = gr_rand4(hRoot);
  let tu = gr_rand4(gr_at(gr_salt(GR_MEADOW, 3u), vec3<i32>(ci, cj, b / 3)));
  let xz = (vec2<f32>(f32(ci), f32(cj)) + tu.xy) * cell + (r.xy - 0.5) * 0.012;
  let dist = length(xz);
  let band = gr_band(ring);
  if (dist > GR_REACH || dist < band.x || (band.w > 0.0 && dist > band.w)) { return; }
  // the page's azimuth, told before the ground is read
  let az = fract(atan2(xz.x, -xz.y) / GR_TAU) * period;
  if (i32(floor(az)) != jb.x) { return; }
  let eyeY = node(0, 0) + EYE_HEIGHT;
  let rank = (f32(b) + r.w) / n;
  var top = 0.0;
  let dhMax = max(eyeY - u.view.y, 0.0);
  if (rank >= gr_keep(dist, px, dhMax / max(length(vec2<f32>(dhMax, dist)), 1e-4), band, &top)) { return; }
  let s = gr_rand4(gr_at(gr_salt(GR_MEADOW, 2u), vec3<i32>(ci, cj, b)));
  var H = mix(gu.misc.y, gu.misc.z, s.y);
  if (gr_resolved(H / BLADE_PX, dist * pagePx) <= 0.0) { return; }   // never seen at this size or any coarser
  let hg = ground(xz.x, xz.y);
  if (hg < u.view.y) { return; }
  if (i32(floor(atan2(hg - eyeY, dist) / GR_TAU * period)) != jb.y) { return; }
  let dh = max(eyeY - hg, 0.0);
  let facing = dh / max(length(vec2<f32>(dh, dist)), 1e-4);
  var share = 0.0;
  let keep = gr_keep(dist, px, facing, band, &share);
  if (rank >= keep) { return; }
  // where the meadow stands: the stand's `where` (the first stand: Landfall has one meadow), ragged at its edge
  let shares = standShares(0u, xz.x, xz.y);
  let cover = gr_ragged(shares.x, xz, max(0.05, dist * GR_FINE_PX));   // the meadow's edge is one at every level
  if (r.z > 1.1 * cover) { return; }
  let shorten = gr_shortened(cover);
  H = min(H * shorten, gu.misc.z * 1.3);
  // hidden behind the land (the eye never moves, so this holds for good): the blade's upper part is asked of the store
  if (dist > 3.0 && !gr_seen(vec3<f32>(0.0, eyeY, 0.0), vec3<f32>(xz.x, hg - 0.05 + 0.7 * H, xz.y))) { return; }
  let g = gr_group(ring);
  let slot = u32(jb.w);
  let at = atomicAdd(&info[slot * 4u + g], 1u);
  if (at >= GR_REGION[g + 1u] - GR_REGION[g]) { atomicAdd(&info[slot * 4u + 3u], 1u); return; }
  let w = (slot * GR_SLOTS + GR_REGION[g] + at) * 8u;
  let packed = u32(round(shares.y * 1023.0)) | (u32(round(shares.z * 1023.0)) << 10u) | (ring << 20u);
  rec[w] = bitcast<u32>(xz.x);
  rec[w + 1u] = bitcast<u32>(hg);
  rec[w + 2u] = bitcast<u32>(xz.y);
  rec[w + 3u] = gr_at(gr_salt(GR_MEADOW, 2u), vec3<i32>(ci, cj, b));
  rec[w + 4u] = hRoot;
  rec[w + 5u] = packed;
  rec[w + 6u] = bitcast<u32>(rank);
  rec[w + 7u] = bitcast<u32>(shorten);
}

// ---- the blades' colour and what hides them (meadow.glsl) ----
fn gr_tint(grain: f32) -> vec3<f32> { return mix(vec3<f32>(0.73, 0.86, 1.12), vec3<f32>(1.42, 1.1, 0.84), smoothstep(0.12, 0.93, grain)); }
fn gr_hidden(dropped: f32, H: f32, tanElev: f32) -> f32 {
  let k = dropped * BLADE_W_SEEN * H / max(tanElev, 0.03);
  return select(1.0 - (1.0 - exp(-k)) / k, 0.5 * k, k < 1e-3);
}
fn gr_seenSquare(n: f32, H: f32, tanElev: f32) -> f32 { return 1.0 - 0.70 / (1.0 + 0.02 * n * BLADE_W_SEEN * H / max(tanElev, 0.03)); }
fn gr_standsFor(own: f32, kept: f32, H: f32, tanElev: f32) -> f32 {
  return mix(gr_seenSquare(GR_D0 * GR_DENSITY, H, tanElev), own, smoothstep(0.0, 1.0, kept));
}
// is the point seen from the eye over the land? (the land's depth is not in the cached tiles, so the blade asks the store)
fn gr_seen(eye: vec3<f32>, to: vec3<f32>) -> bool {
  for (var k = 1; k <= 7; k++) {
    let p = mix(eye, to, f32(k) / 8.0);
    if (p.y < ground(p.x, p.z) + 0.02) { return false; }
  }
  return true;
}

struct BOut { @builtin(position) pos: vec4<f32>, @location(0) col: vec3<f32>, @location(1) n: vec3<f32>, @location(2) p: vec3<f32>, @location(3) t: f32 }

// ---- the blades that are seen, made every frame for the pages drawn (blade_pose): a listed blade is 16 words (bitcast f32
// but the third-last): its place relative to the eye (x, z, y, height), the width at its widest, its facing (x, z) and the thinning's
// share smoothed, its height-trait and flutter numbers, its stand's damping, lean and ring (as the record's word 5), the share of
// its colour a standing blade would have, its tone (r, g, b) and the part of it the neighbours hide. A blade not seen has height 0. ----
@group(3) @binding(8) var<storage, read_write> cl_out: array<u32>;
@group(3) @binding(9) var<storage, read> cl_in: array<u32>;
@group(3) @binding(10) var<storage, read_write> pose_w: array<vec4<f32>>;
@group(3) @binding(11) var<storage, read> pose_r: array<vec4<f32>>;
@group(3) @binding(12) var<storage, read> draws: array<u32>;
@group(3) @binding(13) var<storage, read_write> cl_args: array<u32>;
struct Slot { start: u32, a: u32, b: u32, c: u32 }
@group(3) @binding(14) var<uniform> slot: Slot;

// the indirect draws: one a (page slot, region), its blades counted
@compute @workgroup_size(64) fn blade_args(@builtin(global_invocation_id) id: vec3<u32>) {
  let k = id.x;
  if (k >= gp.b) { return; }
  let g = k % 3u;
  let s = k / 3u;
  let cap = GR_REGION[g + 1u] - GR_REGION[g];
  cl_args[k * 4u] = select(select(3u, 9u, g == 1u), 15u, g == 0u);
  cl_args[k * 4u + 1u] = min(atomicLoad(&info[s * 4u + g]), cap);
  cl_args[k * 4u + 2u] = 0u;
  cl_args[k * 4u + 3u] = 0u;
}

// ---- the thinning and the pose, once a blade a frame (meta/design/bedrock-grass.md): the blade's width widens in from zero by
// its rank against the view's thinning (spatial: the zoom, never a clock); then rest = mix(own droop, flat, lean) along the
// facing, plus the wind's push times (1 - damping), its length capped at flat; the flutter times (1 - damping) too. With lean 0
// and damping 0 it is Landfall's. Pose out: the bend's direction, the tilt, and how edge-on it stands. ----
@compute @workgroup_size(64) fn blade_pose(@builtin(global_invocation_id) id: vec3<u32>) {
  let ii = id.x;
  if (ii >= gp.a) { return; }
  let pg = ii / GR_SLOTS;
  let j = ii % GR_SLOTS;
  let slot_i = draws[pg];
  let g = select(select(0u, 1u, j >= GR_REGION[1]), 2u, j >= GR_REGION[2]);
  if (j - GR_REGION[g] >= min(atomicLoad(&info[slot_i * 4u + g]), GR_REGION[g + 1u] - GR_REGION[g])) { return; }
  let at = slot_i * GR_SLOTS + j;
  let w = at * 8u;
  let o = at * 16u;
  cl_out[o + 3u] = 0u;
  let xz = vec2<f32>(bitcast<f32>(rec[w]), bitcast<f32>(rec[w + 2u]));
  let hg = bitcast<f32>(rec[w + 1u]);
  let packed = rec[w + 5u];
  let ring = (packed >> 20u) & 15u;
  let rank = bitcast<f32>(rec[w + 6u]);
  let shorten = bitcast<f32>(rec[w + 7u]);
  let eye = vec3<f32>(0.0, node(0, 0) + EYE_HEIGHT, 0.0);
  let dist = length(xz);
  let px = u.view.x;
  let dh = max(eye.y - hg, 0.0);
  let facingSine = dh / max(length(vec2<f32>(dh, dist)), 1e-4);
  var share = 0.0;
  let keep = gr_keep(dist, gu.thin.x, facingSine, gr_band(ring), &share);
  if (rank >= keep) { return; }   // thinned away: nothing more is read
  let s = gr_rand4(rec[w + 3u]);
  let rw = gr_rand4(rec[w + 4u]).w;
  var H = mix(gu.misc.y, gu.misc.z, s.y);   // its height is its own number, never its rank or its distance
  let seen = gr_resolved(H / BLADE_PX, dist * px);
  if (seen <= 0.0) { return; }
  H = min(H * shorten, gu.misc.z * 1.3);
  let base = vec3<f32>(xz.x, hg - 0.05, xz.y);
  var W = 0.011 * (0.7 + 0.6 * s.w) / max(share, 1e-3);   // thin and wiry, as the volume's blades
  W = min(max(W, px * dist), H / mix(15.0, 6.0, smoothstep(3.0, 12.0, dist)));
  W *= seen * clamp((keep - rank) / (0.25 * keep), 0.0, 1.0) / (1.0 - 0.5 * 0.25);
  let a = 6.2831853 * s.x;
  let tone = (0.8 + 0.4 * fract(rw * 61.7)) * gr_tint(gr_vnoise(xz * 0.115, gr_salt(GR_MEADOW, 11u), vec2<i32>(0)));
  // the neighbours the dropped ranks would have been hide the base: a thinned blade is seen from t0 up, its colour the mean of that part
  let tanE = (eye.y - hg) / max(dist, 0.1);
  let nAll = GR_D0 * GR_DENSITY;
  let t0 = max(gr_hidden(nAll, H, tanE) - gr_hidden(nAll * share, H, tanE), 0.0);
  let face = vec2<f32>(cos(a), sin(a));
  cl_out[o] = bitcast<u32>(xz.x);
  cl_out[o + 1u] = bitcast<u32>(xz.y);
  cl_out[o + 2u] = bitcast<u32>(base.y - eye.y);
  cl_out[o + 3u] = bitcast<u32>(H);
  cl_out[o + 4u] = bitcast<u32>(W);
  cl_out[o + 5u] = bitcast<u32>(face.x);
  cl_out[o + 6u] = bitcast<u32>(face.y);
  cl_out[o + 7u] = bitcast<u32>(smoothstep(0.0, 1.0, share));
  cl_out[o + 8u] = bitcast<u32>(s.z);
  cl_out[o + 9u] = bitcast<u32>(s.x);
  cl_out[o + 10u] = packed;
  cl_out[o + 11u] = bitcast<u32>(gr_seenSquare(nAll, H, tanE));
  cl_out[o + 12u] = bitcast<u32>(tone.x);
  cl_out[o + 13u] = bitcast<u32>(tone.y);
  cl_out[o + 14u] = bitcast<u32>(tone.z);
  cl_out[o + 15u] = bitcast<u32>(t0);
  let damping = f32(packed & 1023u) / 1023.0;
  let lean = f32((packed >> 10u) & 1023u) / 1023.0;
  var unres = 0.0;
  let bend = gr_wind(xz, 0.0, &unres) * GR_PUSH;
  let windy = 0.8 * smoothstep(0.0, 0.25, gu.misc.w);
  let lenF = gr_lenF(H);
  let rest = gr_rest(lenF, s.z, windy, lean);
  var Lv = face * rest + windy * lenF * bend * (1.0 - damping);
  let len = length(Lv);
  if (len > GR_FLAT) { Lv = Lv * (GR_FLAT / len); }
  let flutter = 0.04 * sin(gu.misc.x * 3.1 + 40.0 * s.x) * (0.3 + gu.misc.w) * (1.0 - damping);
  let tilt = length(Lv) + flutter;
  let ldir = normalize(Lv + vec2<f32>(1e-4));
  let vd = normalize(-xz + vec2<f32>(1e-4));
  let vdn = abs(dot(face, vd));
  let thick = pow(1.0 - vdn, 4.0) * smoothstep(0.0, 0.2, vdn);
  pose_w[at] = vec4<f32>(ldir, tilt, thick);
}
@vertex fn blade_vs(@builtin(vertex_index) k: u32, @builtin(instance_index) ii: u32) -> BOut {
  var o: BOut;
  o.pos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
  o.col = vec3<f32>(0.0);
  o.n = vec3<f32>(0.0, 1.0, 0.0);
  o.p = vec3<f32>(0.0);
  o.t = 0.0;
  let at = slot.start + ii;
  let w = at * 16u;
  let ps = pose_r[at];
  let xz = vec2<f32>(bitcast<f32>(cl_in[w]), bitcast<f32>(cl_in[w + 1u]));
  let H = bitcast<f32>(cl_in[w + 3u]);
  if (H <= 0.0) { return o; }
  let Wq = bitcast<f32>(cl_in[w + 4u]);
  let face = vec2<f32>(bitcast<f32>(cl_in[w + 5u]), bitcast<f32>(cl_in[w + 6u]));
  let ring = (cl_in[w + 10u] >> 20u) & 15u;
  // the list's places are relative to the eye
  let base = vec3<f32>(xz.x, bitcast<f32>(cl_in[w + 2u]), xz.y);
  let fwd = vec3<f32>(sin(u.look.x) * cos(u.look.y), sin(u.look.y), -cos(u.look.x) * cos(u.look.y));
  if (dot(base, fwd) < -3.0) { return o; }
  let segs = select(select(1.0, 2.0, ring == 1u), 3.0, ring == 0u);
  let tri = k / 3u;
  let corner = k - tri * 3u;
  let v = tri + select(select(3u - corner, 0u, corner == 0u), corner, (tri & 1u) == 0u);
  let rowN = f32(v / 2u);
  let side = f32(v & 1u);
  let t = rowN / segs;
  let foot = select(select(1.0, 0.6, segs > 1.5), 0.3, segs > 2.5);
  var taperW = 1.0 - 0.92 * (t - 0.1) / 0.9;
  if (t < 0.1) { taperW = mix(foot, 1.0, t / 0.1); }
  if (v == u32(2.0 * segs)) { taperW = 0.0; }
  let W = Wq * taperW;
  let across = vec2<f32>(-face.y, face.x);
  let ldir = ps.xy;
  let tilt = ps.z;
  let tt = t * t;
  var p = base;
  p.x += across.x * (side - 0.5) * W * (1.0 + 1.5 * ps.w) + ldir.x * (H * tilt * (0.45 * t + 0.55 * tt));
  p.z += across.y * (side - 0.5) * W * (1.0 + 1.5 * ps.w) + ldir.y * (H * tilt * (0.45 * t + 0.55 * tt));
  p.y += H * t * (1.0 - 0.25 * tilt * tilt * tt);
  var n = normalize(vec3<f32>(face.x, tilt * t * 0.8, face.y));
  let q = p;
  if (dot(n, q) > 0.0) { n = -n; }
  let t0 = bitcast<f32>(cl_in[w + 15u]);
  let tone = vec3<f32>(bitcast<f32>(cl_in[w + 12u]), bitcast<f32>(cl_in[w + 13u]), bitcast<f32>(cl_in[w + 14u]));
  let tm = mix(bitcast<f32>(cl_in[w + 11u]), tt, bitcast<f32>(cl_in[w + 7u]));
  o.col = mix(GR_DARK, GR_BRIGHT, tm) * tone;
  o.n = normalize(mix(vec3<f32>(0.0, 1.0, 0.0), n, 0.4));
  o.t = t0 + (1.0 - t0) * t;
  o.p = q;
  // the camera, as viewDirection's: forward, right, up
  let right = vec3<f32>(cos(u.look.x), 0.0, sin(u.look.x));
  let up = cross(right, fwd);
  let z = dot(q, fwd);
  let tanV = u.look.z;
  let zn = 0.05;
  let zf = 4096.0;
  let A = zf / (zf - zn);
  o.pos = vec4<f32>(dot(q, right) / (tanV * u.look.w), dot(q, up) / tanV, A * (z - zn), z);
  return o;
}

@fragment fn blade_fs(i: BOut) -> @location(0) vec4<f32> {
  let n = normalize(i.n);
  let rd = normalize(i.p);
  let glow = 0.5 * pow(max(dot(rd, u.sun.xyz), 0.0), 3.0);
  let t = i.t;
  let alb = i.col * (1.0 + t * t * t * t);   // the tips a little brighter
  let sun = (max(dot(n, u.sun.xyz), 0.0) + glow * t) * mix(0.5, 1.0, t);   // (no shadow map in Bedrock yet: the blade is never shaded)
  let lit = alb * lightOn(n, sun, mix(0.4, 1.0, t), skyLight()) * 0.975;
  let eyeAbove = node(0, 0) + EYE_HEIGHT - u.view.y;
  return vec4<f32>(dither(displayColor(weathered(lit, i.p, eyeAbove)), i.pos.xy), 1.0);
}
