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
    let share = standShares(k, p.x, p.z).x;
    tone = mix(tone, STAND_TONES[k], share);
    cover = cover + share * (1.0 - cover);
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
