// The water's WGSL: Landfall's own (src/landfall/water.ts, waters.ts, waves.ts), ported line for line. Its places are
// Landfall's, metres from the Eye with x east and z south; `north` turns them to the Eye's where the light is asked.
import { MIRRORED } from './mirror.js';
import { NOISE } from './noise.js';
import { clearance, columns, du, r0, rings, sea } from './radial.js';

const GRAVITY = 9.81;
/** metres a tile of the wave picture spans: the ripples', the waves', the rapids' (waves.ts) */
const TILES = [7, 89, 11];
export const WAVES_SIDE = 256;
/** a kept picture says how its water's colour answers to a tilt at every so many pixels each way (water-kept.js) */
export const EVERY = 4;
/** what both are kept as */
export const WET = 'rgba16float';
/** the tilt each way, as a slope, by which that is found */
const TILT = 0.08;
/** the swell: metres from crest to crest in deep water, its height there, the way it goes (x, z); its second train */
const SWELL = { length: 34, height: 0.42, way: [0.94, -0.34], second: 1.19 };
const K0 = (2 * Math.PI) / SWELL.length;
/** the swell's way and its two trains' phases at time t, wrapped */
export const swellAt = (t) => {
  const turn = 2 * Math.PI;
  return [...SWELL.way, (Math.sqrt(GRAVITY * K0) * t) % turn, (Math.sqrt(GRAVITY * K0 * SWELL.second) * t) % turn];
};

/** The wave picture: the slope along and across the wind and the squares of both, then its smaller copies. */
export const WAVES = (count) => /* wgsl */ `
@group(0) @binding(0) var<storage, read> waves: array<vec4f>;   // whole waves along and across the tile, slope, phase
@group(0) @binding(1) var made: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(2) var larger: texture_2d_array<f32>;
@compute @workgroup_size(8, 8) fn waves_cs(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec2f(id.xy) + 0.5) / ${WAVES_SIDE}.0 * 6.2831853;
  var s = vec2f(0.0);
  for (var i = 0u; i < ${count}u; i++) {
    let w = waves[id.z * ${count}u + i];
    let a = dot(w.xy, p) - w.w;
    s += normalize(w.xy) * w.z * 2.155 * cos(a) * exp(sin(a) - 1.0);   // the crests sharper than the troughs
  }
  textureStore(made, id.xy, id.z, vec4f(s, s * s));
}
@compute @workgroup_size(8, 8) fn smaller_cs(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= textureDimensions(made))) { return; }
  let p = 2u * id.xy;
  textureStore(made, id.xy, id.z, 0.25 * (textureLoad(larger, p, id.z, 0) + textureLoad(larger, p + vec2u(1, 0), id.z, 0)
    + textureLoad(larger, p + vec2u(0, 1), id.z, 0) + textureLoad(larger, p + vec2u(1, 1), id.z, 0)));
}`;

// (functions: the grid is known only once the kernel has loaded)
const grid = () => /* wgsl */ `
const RINGS = ${rings}.0;
const COLUMNS = ${columns}.0;
const DU = ${du};
const R0 = ${r0}.0;
const K0 = ${K0};
const GRAVITY = ${GRAVITY};
// a place's (u, theta) on the grid, and where that is in a texture of the grid's size
fn polarOf(p: vec2f) -> vec2f { return vec2f(log(1.0 + length(p) / R0), atan2(p.y, p.x)); }
fn gridUV(q: vec2f) -> vec2f { return vec2f((min(q.x / DU, RINGS) + 0.5) / (RINGS + 1.0), (q.y / DU + 0.5) / COLUMNS); }
fn storeAt(row: i32, column: i32) -> vec4f {
  let c = i32(COLUMNS);
  return textureLoad(store, vec2i(min(row, i32(RINGS)), ((column % c) + c) % c), 0);
}
/** the river's store at a place, between its points: level, current, painted cover */
fn waterAt(q: vec2f) -> vec4f {
  let at = q / DU;
  let i = vec2i(floor(at));
  let t = at - floor(at);
  return mix(mix(storeAt(i.x, i.y), storeAt(i.x + 1, i.y), t.x),
    mix(storeAt(i.x, i.y + 1), storeAt(i.x + 1, i.y + 1), t.x), t.y);
}`;

/** What each place makes of its water, once a terrain (waters.ts, swellProgram and standingProgram). Group 0 is the
 * layer's shared code. */
export const PLACED = () => /* wgsl */ `
@group(1) @binding(0) var store: texture_2d<f32>;
@group(1) @binding(1) var bed: texture_2d<f32>;   // the ground's height over the Eye
@group(1) @binding(2) var smoothly: sampler;
@group(1) @binding(3) var made: texture_storage_2d_array<rgba16float, write>;
@group(1) @binding(4) var<storage, read> rocks: array<vec4f>;   // x, z, height, width
${grid()}
const WAY = vec2f(${SWELL.way.join(', ')});
const TALL = ${SWELL.height};
const FROM = 2500.0;
const TAPS = 40;
@compute @workgroup_size(8, 8) fn bed_cs(@builtin(global_invocation_id) id: vec3u) {
  if (id.x > ${rings}u || id.y >= ${columns}u) { return; }
  let h = grid[id.x * ${columns}u + id.y] - grid[0] - ${clearance};
  textureStore(made, id.xy, 0, vec4f(0.0, 0.0, 0.0, h));
}
fn seaHeight() -> f32 { return ${sea} - grid[0] - ${clearance}; }
fn depthAt(p: vec2f) -> f32 { return seaHeight() - textureSampleLevel(bed, smoothly, gridUV(polarOf(p)), 0.0).w; }
// a wave's number (radians a metre) in water so deep, met by a current running against it (m/s): shorter in both
fn number(depth: f32, against: f32) -> f32 {
  // (tanh is 1 long before 60 m, and is no number where its exponent overflows)
  let k = K0 / sqrt(tanh(K0 * clamp(depth, 0.25, 60.0)));
  let speed = sqrt(GRAVITY * K0) / k;
  return k / clamp(1.0 - against / speed, 0.45, 1.5);
}
fn behind(p: vec2f, first: f32, grow: f32) -> f32 {   // the phase gathered on the way in, past what deep water gives
  var s = 0.0;
  var next = first;
  var sum = 0.0;
  for (var i = 0; i < TAPS; i++) {
    sum += (number(depthAt(p - WAY * 0.5 * (s + next)), 0.0) - K0) * (next - s);
    s = next;
    next *= grow;
  }
  return sum;
}
fn swell(p: vec2f, size: f32, water: vec4f) -> vec4f {
  let depth = depthAt(p);
  if (depth < -1.0 || water.x > ${sea} + 1.5) { return vec4f(0.0); }   // dry land, or a river over the sea's reach
  let first = max(0.5 * size, 0.5);
  let grow = pow(FROM / first, 1.0 / f32(TAPS - 1));
  let here = behind(p, first, grow);
  let e = max(size, 1.0);
  var bend = (vec2f(behind(p + vec2f(e, 0.0), first, grow), behind(p + vec2f(0.0, e), first, grow)) - here) / e;
  // what of it gets here: rays fanned about its way, each stopped by land; so it spreads a little round a headland
  var open = 0.0;
  for (var r = -3; r <= 3; r++) {
    let a = f32(r) * 0.13;
    var clear = 1.0;
    var s = first;
    let way = vec2f(cos(a) * WAY.x - sin(a) * WAY.y, sin(a) * WAY.x + cos(a) * WAY.y);
    for (var i = 0; i < TAPS; i += 2) {
      clear = min(clear, smoothstep(-0.2, 0.5, depthAt(p - way * s)));
      s *= grow * grow;
    }
    open += clear / 7.0;
  }
  // it stands taller as it shortens, and against a river's current, till the bed takes it down
  let against = max(-dot(water.yz, WAY), 0.0) * step(0.0, depth);
  let k = number(depth, against);
  bend += normalize(K0 * WAY + bend) * (k - number(depth, 0.0));
  return vec4f(bend, here, min(TALL * open * min(sqrt(k / K0), 1.7), 0.3 * max(depth, 0.0)));
}
fn standing(p: vec2f, id: vec2u, water: vec4f) -> vec4f {
  let depth = water.x - grid[id.x * ${columns}u + id.y];
  if (water.x < -1e4 || depth < -0.5) { return vec4f(0.0); }
  // the waves a rock in a current makes: those whose own speed is the water's stand still over the bed, their crests
  // bowed about the rock. Only the strongest rock's are kept, and none where two are equal: phases cannot be mixed
  var o = vec4f(0.0);
  var most = 0.0;
  var second = 0.0;
  for (var i = 0u; i < arrayLength(&rocks); i++) {
    let rock = rocks[i];
    let d = p - rock.xy;
    let half_ = 0.5 * rock.w;
    if (dot(d, d) > 1600.0) { continue; }
    let q = polarOf(rock.xy);
    let there = waterAt(q);
    let speed = length(there.yz);
    // not standing in running water
    let ground = textureSampleLevel(bed, smoothly, gridUV(q), 0.0).w + grid[0] + ${clearance};
    if (there.x < -1e4 || speed < 0.3 || there.x < ground) { continue; }
    let way = there.yz / speed;
    let along = dot(d, way);
    let aside = way.x * d.y - way.y * d.x;
    let len = max(6.2831853 * speed * speed / GRAVITY, 0.45);
    let k = 6.2831853 / len;
    let wide = half_ + 0.4 * max(along, 0.0);
    let strong = min(0.2 * speed, 0.26) * exp(-aside * aside / (wide * wide))
      * smoothstep(-1.8 * half_, -0.8 * half_, along) * exp(-max(along, 0.0) / (5.0 * len + 4.0 * half_));
    if (strong > most) {
      second = most;
      most = strong;
      let bow = vec2f(along, 0.6 * aside);
      let far = max(length(bow), 0.05);
      o = vec4f(k * (way * bow.x + 0.6 * vec2f(-way.y, way.x) * bow.y) / far, k * far, 0.0);
    } else { second = max(second, strong); }
  }
  o.w = most - second;
  if (o.w < 0.004) {
    // fast for its depth (Froude's number): the bed throws up waves that stay put over it
    return vec4f(0.0, 0.0, 0.0, -smoothstep(0.35, 0.8, length(water.yz) / sqrt(GRAVITY * max(depth, 0.08))));
  }
  return o;
}
@compute @workgroup_size(8, 8) fn placed_cs(@builtin(global_invocation_id) id: vec3u) {
  if (id.x > ${rings}u || id.y >= ${columns}u) { return; }
  let r = R0 * (exp(f32(id.x) * DU) - 1.0);
  let a = f32(id.y) * DU;
  let p = r * vec2f(cos(a), sin(a));
  let water = textureLoad(store, id.xy, 0);
  textureStore(made, id.xy, 0, swell(p, (r + R0) * DU, water));
  textureStore(made, id.xy, 1, standing(p, id.xy, water));
}`;

/** what the wave pictures and the place say of the surface's slope: the water's own pass reads it, and the screen, which
 * moves the water of a kept picture by it (turning.js). Group 1, at the same numbers in both. */
export const SLOPES = () => /* wgsl */ `
struct Water {
  swell: vec4f,        // its way, its two trains' phases
  wind: vec4f,         // the mean wind's way (x, z) and speed; the ripples' clock
  river: vec4f,        // its own colour (linear), its roughness
  ocean: vec4f,
  clear: vec4f,        // what the river and the sea let through; the sea's height over the Eye; the ground's at the Eye
  seed: vec4u,
}
@group(1) @binding(0) var store: texture_2d<f32>;
@group(1) @binding(2) var smoothly: sampler;
@group(1) @binding(3) var placed: texture_2d_array<f32>;   // the swell, the standing waves
@group(1) @binding(4) var waves: texture_2d_array<f32>;
@group(1) @binding(5) var repeating: sampler;
@group(1) @binding(6) var<uniform> water: Water;
${grid()}
fn north(p: vec3f) -> vec3f { return vec3f(p.x, p.y, -p.z); }
fn north2(p: vec2f) -> vec2f { return vec2f(p.x, -p.y); }
fn wvN(p: vec2f, stream: u32) -> f32 { return vnoise(p, streamSalt(water.seed.x, stream)); }

fn breaker(p: vec2f) -> f32 {
  let phase = dot(p, water.swell.xy) * K0;
  return sin(phase - water.swell.z) + 0.5 * sin(${SWELL.second} * phase - water.swell.w);
}
// a train of waves, its crests sharper than its troughs: its slope along its own way, for a steepness and a phase
fn train(steep: f32, a: f32) -> f32 { return steep * 1.5 * cos(a) * exp(sin(a) - 1.0); }
// The slope the swell and the standing waves give the surface at p; unseen, the variance of what a pixel fp wide cannot
// see of them; open, how open the water is to the sea; rapid, how much of a rapid it is (both 0 to 1)
struct Placed { slope: vec2f, open: f32, rapid: f32, unseen: f32 }
fn placedWaves(p: vec2f, fp: f32) -> Placed {
  let at = gridUV(polarOf(p));
  var s = vec2f(0.0);
  var rough = 0.0;
  let w = textureSampleLevel(placed, smoothly, at, 0, 0.0);
  if (w.a > 0.005) {
    let k = K0 * water.swell.xy + w.xy;
    let n = length(k);
    let deep = K0 * dot(p, water.swell.xy) + w.z;
    let steep = min(w.a * n, 0.3);
    let seen = resolved(6.2832 / n, fp);
    let other = ${SWELL.second} * deep - water.swell.w;
    s += k / n * seen * (train(0.6 * steep, deep - water.swell.z) + train(0.5 * steep, other));
    rough += 0.25 * steep * steep * (1.0 - seen * seen);
  }
  let f = textureSampleLevel(placed, smoothly, at, 1, 0.0);
  if (f.a > 0.004) {
    let n = max(length(f.xy), 1e-3);
    let seen = resolved(6.2832 / n, fp);
    s += f.xy / n * seen * train(f.a, f.z);
    rough += 0.5 * f.a * f.a * (1.0 - seen * seen);
  }
  return Placed(s, smoothstep(0.02, ${SWELL.height * 0.6}, w.a), max(-f.a, 0.0), rough);
}
fn wavesAt(tile: i32, q: vec2f, qx: vec2f, qy: vec2f) -> vec4f {
  return textureSampleGrad(waves, repeating, q, tile, qx, qy);
}
// The surface's slope at p (xy) and the variance of the slopes the pixel cannot see (z): the waves' picture, its ripples
// carried by the flow, and the waves the place itself makes. px, py: the pixel's steps on the surface; gust: the wind's
// share here, round 1.
fn surf(p: vec2f, px: vec2f, py: vec2f, fp: f32, gust: f32, flow: vec2f) -> vec3f {
  let own = placedWaves(p, fp);
  let open = mix(0.3, 1.0, own.open);
  let a = water.wind.xy;   // the picture's axes: along the wind and across it
  let b = vec2f(-a.y, a.x);
  let q = vec2f(dot(a, p), dot(b, p));
  let qx = vec2f(dot(a, px), dot(b, px));
  let qy = vec2f(dot(a, py), dot(b, py));
  let f = vec2f(dot(a, flow), dot(b, flow));
  const RIPPLES = ${TILES[0]}.0;
  const WAVES = ${TILES[1]}.0;
  const RAPIDS = ${TILES[2]}.0;
  let big = wavesAt(1, q / WAVES, qx / WAVES, qy / WAVES);
  var s = big.xy * open;
  var all_ = big.zw * open * open;
  // the ripples ride the flow: two copies, each carried for its own second and born where it weighs nothing, their
  // weights' squares summing to 1 so nothing pulses; a slow offset of the ages keeps places from beating together
  let amp = open * gust + 0.3 * smoothstep(0.2, 1.8, length(flow));
  if (dot(flow, flow) < 4e-3) {   // (under 6 cm/s nothing is seen to be carried)
    // two readings, the second turned and larger, so the tile's repeat never lines up
    const TURN = mat2x2f(0.8, -0.6, 0.6, 0.8);
    const LARGER = 1.37 * RIPPLES;
    let m = wavesAt(0, q / RIPPLES, qx / RIPPLES, qy / RIPPLES);
    let l = wavesAt(0, TURN * q / LARGER, TURN * qx / LARGER, TURN * qy / LARGER);
    let w = 0.707 * amp;
    s += (m.xy + l.xy * TURN) * w;
    all_ += (m.zw + l.zw) * w * w;
  } else {
    let o = wvN(p * 0.04 + 5.3, S_RIPPLE_AGE);
    for (var k = 0; k < 2; k++) {
      let u = water.wind.w + 0.5 * f32(k) + o;
      let age = fract(u);
      let w = sin(3.14159265 * age) * amp;
      let born = vec2f(0.37, 0.71) * f32(k) + fract(floor(u) * vec2f(0.618034, 0.754878));
      let m = wavesAt(0, (q - f * (age - 0.5)) / RIPPLES + born, qx / RIPPLES, qy / RIPPLES);
      s += m.xy * w;
      all_ += m.zw * w * w;
    }
  }
  if (own.rapid > 0.01) {   // waves that stay over the bed, rising and sinking, the river through them
    let m = wavesAt(2, q / RAPIDS, qx / RAPIDS, qy / RAPIDS);
    s += m.xy * own.rapid;
    all_ += m.zw * own.rapid * own.rapid;
  }
  // the variance of the slope one way
  return vec3f(own.slope + a * s.x + b * s.y, max(0.5 * (all_.x + all_.y - dot(s, s)), 0.0) + own.unseen);
}

`;

/** The surface's slope \`far\` along a ray, seen by pixels \`size\` wide at a metre: for a kept picture, and for the screen
 * that moves it. Painted stirs are not in it, neither then nor now. */
export const SLOPE_AT = () => /* wgsl */ `
fn slopeAt(ray: vec3f, far: f32, gust: f32, size: f32) -> vec2f {
  let xz = ray.xz * far;
  let across = max(far * size, 0.002);
  let fp = across / max(-ray.y, 0.004);
  let ahead = normalize(ray.xz + vec2f(1e-6, 0.0));
  let place = polarOf(xz);
  let run = select(vec4f(0.0), waterAt(place), place.x < RINGS * DU);
  return surf(xz, vec2f(-ahead.y, ahead.x) * across, ahead * fp, fp, gust, run.yz).xy;
}`;

/** The surface, one pass over the picture: a pixel is water where its ray meets the ground under the water's level, as
 * the retained hits have it (hits.js). */
export const SURFACE = () => /* wgsl */ `
${NOISE}
${SLOPES()}
@group(1) @binding(1) var bed: texture_2d<f32>;   // the ground's height over the Eye (w)
@group(1) @binding(7) var mirror: texture_2d_array<f32>;   // the land it mirrors (mirror.js)
@group(2) @binding(0) var hits: texture_2d<f32>;
// cat's paws: the ripples rise and fall with the gusts (the one wind)
fn gustAt(here: vec3f, fp: f32) -> f32 {
  return clamp(0.25 + 0.75 * length(windAt(here, fp)) / max(water.wind.z, 1e-3), 0.3, 1.8);
}
const WR1 = mat2x2f(0.8, -0.6, 0.6, 0.8);
const WR2 = mat2x2f(0.28, -0.96, 0.96, 0.28);
// The sun's image in the water: its drawn disc seen by the reflected ray r. What the pixel cannot see of the waves
// (slope variance rough) spreads it, twice a slope's angle up and down and, from low down, hardly at all sideways: the
// long path of light under a low sun. way: toward it; falloff: the disc's own
fn bodySeen(r: vec3f, way: vec3f, falloff: f32, rough: f32, low: f32) -> f32 {
  let up = asin(clamp(way.y, -1.0, 1.0)) - asin(clamp(r.y, -1.0, 1.0));
  let a = normalize(way.xz + vec2f(1e-6, 0.0));
  let b = normalize(r.xz + vec2f(1e-6, 0.0));
  let side = atan2(a.x * b.y - a.y * b.x, dot(a, b)) * sqrt(max(1.0 - way.y * way.y, 0.0));
  let s0 = 0.5 / falloff;                       // the disc's own variance
  let tall = s0 + 4.0 * rough;
  let wide = s0 + 4.0 * rough * low * low;
  let sharp = s0 / sqrt(tall * wide);           // the same light over a larger image
  return min(2.2 * exp(-0.5 * (up * up / tall + side * side / wide)), 1.0 + 1.2 * (1.0 - sharp)) * sharp;
}
/** the sun's own light in its image (src/landfall/scene.ts, sunSeen) */
fn sunSeen() -> vec3f {
  let y = sunWay().y;
  let low = 1.0 - smoothstep(-0.02, 0.14, y);
  return 12.0 * smoothstep(-0.02, 0.01, y) * (1.0 - low + low * 0.35 * vec3f(1.0, 0.147, 0.022));
}
// The light the surface's waves gather on the bed: a web of bright lines, mean 1, drifting with the water.
fn caustics(p: vec2f, t: f32, depth: f32, fp: f32) -> f32 {
  let seen = resolved(0.22, fp) * smoothstep(0.03, 0.25, depth) * exp(-0.35 * depth);
  if (seen <= 0.02) { return 1.0; }
  let a = wvN(WR1 * p * 3.1 + vec2f(0.55, 0.2) * t, S_CAUSTIC_A);
  let b = wvN(WR2 * p * 4.3 - vec2f(0.3, 0.5) * t, S_CAUSTIC_B);
  let web = max(1.0 - abs(a - b) * 2.6, 0.0);
  return 1.0 + seen * (2.6 * web * web * web * web - 0.75);
}
${MIRRORED()}
/** the ground's own colour on the bed: one everywhere, though the kernel now gives the land's (mirror.js) */
const BED = vec3f(0.078, 0.127, 0.0176);

/**
 * The water's colour (linear, before the air). rd: the view's ray; xz, level: the place on the surface; fx, fy: the
 * pixel's steps on it; fp: its footprint (metres); flow: the current there; albedo: the water's own colour; clear: its
 * transmission; wrough: its matter's roughness; past: the share of the direct light that reaches the surface.
 * What comes up from it: the bed, where the bent ray meets it, its light filtered by the water both ways, under the
 * water's own scattered light; what it turns back: the land and its trees, the sky and the sun.
 */
fn waterShade(rd: vec3f, xz: vec2f, level: f32, fx: vec2f, fy: vec2f, fp: f32, flow: vec2f, albedo: vec3f,
    clear: f32, wrough: f32, past: f32, painted: f32, tilt: vec2f) -> vec3f {
  let v = -rd;
  let t = clock();
  let here = north(vec3f(xz.x, level, xz.y));
  let gust = gustAt(here, fp);
  // what is painted there (stirs.wgsl) carries the ripples as the current does, tilts the surface, and calms its own waves
  let stirred = stirredAt(here.xz, fp);
  let own = surf(xz, fx, fy, fp, gust, flow + north2(stirred.flow));
  let moved = vec3f(own.xy * stirred.left + north2(stirred.slope), own.z * stirred.left * stirred.left + stirred.unseen);
  let slope = moved.xy + tilt;
  let rough = moved.z + wrough * wrough;
  let sd = sqrt(rough);
  var n = normalize(vec3f(-slope.x, 1.0, -slope.y));
  var facing = dot(n, v);
  if (facing < 0.02) { n = normalize(n + v * (0.02 - facing)); facing = 0.02; }   // a wave's far side is not seen

  // ---- what it turns back ----
  var r = reflect(rd, n);
  // the waves too small to see: those that face the eye show most, and they look higher
  r.y = abs(r.y) + sd * exp(-v.y / (sd + 0.02));
  r = normalize(r);
  let land = landMirrored(xz, level, r, sd);
  var mir = land.rgb;
  if (land.a < 0.999) {
    // a narrow direct image, never a flash wider than its light: the land's shadow on the water hides it there
    let sky = skyAt(north(r)) + past * sunSeen() * bodySeen(r, north(sunWay()), sunFalloff(), rough, v.y);
    mir = mix(sky, land.rgb, land.a);
  }
  // Schlick's mirror share for water (0.02 looking straight down), less at a grazing look where waves are unseen
  let fres = 0.02 + 0.98 * pow(1.0 - facing, 5.0 * exp(-2.69 * sd)) / (1.0 + 4.0 * pow(sd, 1.5));

  // ---- what comes up from it ----
  const UP = vec3f(0.0, 1.0, 0.0);
  let sunDown = max(sunWay().y, 0.0) * past;
  // the water takes its own colour's complement out of the light, a metre at a time; a cloudy one sooner
  let takes = -log(clamp(albedo, vec3f(0.02), vec3f(0.98))) * (0.2 / max(clear, 1e-3));
  let body = albedo * 0.22 * lightOn(UP, sunDown, 1.0, here);
  let bent = refract(rd, n, 1.0 / 1.333);
  let down = max(-bent.y, 0.2);
  // the bed under the surface, then where the bent ray meets it: twice, as the bed slopes
  var bp = xz;
  var depth = 0.0;
  var bankDepth = 0.0;
  for (var k = 0; k < 3; k++) {
    depth = clamp(level - textureSampleLevel(bed, smoothly, gridUV(polarOf(bp)), 0.0).w, 0.0, 60.0);
    if (k == 0) {
      bankDepth = depth;
      if (all(takes * depth > vec3f(3.0))) { break; }
    }
    if (k < 2) { bp = xz + bent.xz / down * min(depth, 12.0); }
  }
  var lin = body;
  let left = exp(-takes * depth * (1.0 / down + 1.1));   // down with the light, up along the ray
  if (max(left.r, max(left.g, left.b)) > 0.01) {
    // wet gravel near the edge: the same coarse and fine bed samples tint and break up its boundary
    let patches = mix(0.5, wvN(bp * 2.3, S_BED_A), resolved(0.5, fp));
    let grains = mix(0.5, wvN(WR1 * bp * 7.0, S_BED_B), resolved(0.16, fp));
    let stones = mix(patches, grains, 0.4);
    let gravel = (1.0 - smoothstep(0.04, 0.32, bankDepth + 0.18 * (patches - 0.5))) * smoothstep(0.27, 0.75, patches);
    let stone = vec3f(0.18, 0.15, 0.115) * (0.58 + 0.92 * grains);
    let bottom = mix(BED * (0.35 + 1.3 * stones), stone, 0.82 * gravel);
    lin = mix(body, bottom * lightOn(UP, sunDown * caustics(bp, t, depth, fp), 0.9, here), left);
  }
  lin = mix(lin, mir, fres);
  // foam: where the flow is fast; its cover c is the share of the surface white, the lace a noise cut at that cover,
  // drawn as far as the footprint resolves its 0.3 m; what a pixel cannot resolve is the cover itself, so it never
  // shimmers
  var c = clamp(0.6 * smoothstep(0.9, 2.2, length(flow)), 0.0, 1.0) * 0.55 * smoothstep(0.0, 0.05, depth);
  c = mix(c, 0.82, painted);
  if (c > 0.0) {
    var carried = flow * t * 0.5;
    // at sea the painted edge brightens and recedes with the two incoming swells
    let surfacing = painted > 0.0 && dot(flow, flow) < 0.004;
    if (surfacing) {
      let wash = breaker(xz);
      // From the cliff even a wide breaker is only a few pixels deep: the changing catches of white stay on the resolved
      // waves when its fine lace vanishes
      c = min(1.0, c * (0.94 + 0.34 * wash + clamp(3.0 * dot(slope, water.swell.xy), -0.45, 0.45)));
      carried = water.swell.xy * (1.5 * wash);
    }
    let detail = resolved(0.3, fp);
    if (detail > 0.0) {
      var ribbon = xz * 3.3 - carried;
      // the current stretches the larger holes downstream; fine grains still catch the light across the lips
      if (painted > 0.0 && !surfacing) {
        let way = normalize(flow);
        ribbon -= 0.45 * dot(ribbon, way) * way;
      }
      let holes = wvN(WR1 * ribbon, S_FOAM_A);
      let grains = wvN(WR2 * (xz * 12.0 - 1.7 * carried), S_FOAM_B);
      let lace = mix(holes, grains, 0.45);
      let white = smoothstep(1.0 - c - 0.12, 1.0 - c + 0.12, lace) * (1.0 - painted * (1.0 - lace) * 0.65);
      c = mix(c, white, detail);
    }
    let foam = lightOn(UP, select(0.35, 0.72, surfacing) * sunDown, 1.0, here);
    lin = mix(lin, 0.8 * foam, c * 0.8);
  }
  return lin;
}

@vertex fn water_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
/** what a pixel of the picture finds of the surface: whether it is water at all (\`far\`, along its ray, is 0 where not) */
struct Surfaced { far: f32, ray: vec3f, xz: vec2f, level: f32, over: f32, fx: vec2f, fy: vec2f, fp: f32, run: vec4f, salt: f32, at: vec3f }
fn surfacedAt(onIt: vec2f) -> Surfaced {
  var none: Surfaced;
  let hit = textureLoad(hits, vec2i(onIt), 0).x;   // under 0 the land's distance, over 0 the sea's, 0 the sky
  if (hit == 0.0) { return none; }
  let ray = north(rayOf(onIt));
  let met = ray * abs(hit);
  let ocean = water.clear.z;
  var level = ocean;
  var over = 0.0;   // the surface's height over the ground
  let inRiver = hit < 0.0;
  if (inRiver) {
    if (water.seed.z != 0u && crest(ray) > bitcast<f32>(water.seed.y)) { return none; }
    let q = polarOf(met.xz);
    // (far from the river, one reading tells)
    if (storeAt(i32(round(q.x / DU)), i32(round(q.y / DU))).x < -1e4) { return none; }
    level = waterAt(q).x - water.clear.w;
    over = level - met.y;
    if (over <= 0.0 || level < -1e4) { return none; }
  }
  // where the ray meets the surface, never past the ground it is over
  let t = select(abs(hit), clamp(level / ray.y, 0.0, abs(hit)), ray.y < -1e-4);
  let xz = ray.xz * t;
  // the pixel's steps on the surface, across the view and along it: from the ray itself, so a shore breaks nothing
  let across = max(t * pixelSize(), 0.002);
  let fp = across / max(-ray.y, 0.004);
  let ahead = normalize(ray.xz + vec2f(1e-6, 0.0));
  // a river becomes the sea over the last metre and a half it falls: its colour and its clearness
  let salt = select(1.0, 1.0 - smoothstep(0.0, 1.5, level - ocean), inRiver);
  let q = polarOf(xz);
  let run = select(vec4f(0.0), waterAt(q), q.x < RINGS * DU);
  return Surfaced(t, ray, xz, level, over, vec2f(-ahead.y, ahead.x) * across, ahead * fp, fp, run, salt,
    north(vec3f(xz.x, level, xz.y)));
}
fn colourOf(m: Surfaced, tilt: vec2f) -> vec3f {
  let own = mix(water.river, water.ocean, m.salt);
  let colour = waterShade(m.ray, m.xz, m.level, m.fx, m.fy, m.fp, m.run.yz, own.rgb,
    mix(water.clear.x, water.clear.y, m.salt), own.a, groundPast(m.at, m.over), max(m.run.w, 0.0), tilt);
  return shown(weathered(colour, m.at));
}
@fragment fn water_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let m = surfacedAt(pictureAt(pixel.xy));
  // (a discard alone does not end the work: the pixel goes on to its return and is thrown away there)
  if (m.far == 0.0) { discard; return vec4f(0.0); }
  return vec4f(colourOf(m, vec2f(0.0)), 1.0);
}`;

/** For a kept picture, what moves its water at every screen (water-kept.js): at each of its pixels the slope it was drawn
 * with, how far the surface is and the wind's share there; and at every fourth, how its colour answers to a tilt. */
export const KEPT = () => /* wgsl */ `
${SLOPE_AT()}
// (its depth is that of the floor, depth.js, so that nothing is left where something solid stands before the water)
struct Wet { @location(0) left: vec4f, @builtin(frag_depth) depth: f32 }
@fragment fn wet_fs(@builtin(position) pixel: vec4f) -> Wet {
  let m = surfacedAt(pixel.xy);
  if (m.far == 0.0) { discard; return Wet(vec4f(0.0), 0.0); }
  let d = abs(textureLoad(hits, vec2i(pixel.xy), 0).x);
  // (all from the values as they are kept, half floats, so that the screen finds the very slope again)
  let far = halved(m.far);
  let gust = halved(gustAt(m.at, m.fp));
  return Wet(vec4f(slopeAt(m.ray, far, gust, pixelSize()), far, gust), d / (d + 50.0) - 2.4e-7);
}
/** a number with no more bits than a half float holds, so that it is kept as it is, however the chip rounds */
fn halved(x: f32) -> f32 { return bitcast<f32>(bitcast<u32>(x) & 0xffffe000u); }
struct Answers { @location(0) across: vec4f, @location(1) along: vec4f }
@fragment fn answers_fs(@builtin(position) pixel: vec4f) -> Answers {
  let m = surfacedAt(pixel.xy * ${EVERY}.0);
  if (m.far == 0.0) { discard; return Answers(vec4f(0.0), vec4f(0.0)); }
  var colour: array<vec3f, 4>;
  for (var k = 0; k < 4; k++) {
    let way = select(vec2f(1.0, 0.0), vec2f(0.0, 1.0), k > 1) * select(1.0, -1.0, (k & 1) == 1);
    colour[k] = colourOf(m, ${TILT} * way);
  }
  return Answers(vec4f((colour[0] - colour[1]) / (2.0 * ${TILT}), 1.0), vec4f((colour[2] - colour[3]) / (2.0 * ${TILT}), 1.0));
}`;
