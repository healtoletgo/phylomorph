// Landfall's bark (src/landfall/bark.ts) in WGSL: square pictures that repeat, the pine's and the broad leaf's; and two of
// the Eye's own: the cedar's (narrow strips that run up it, cross and fray) and the birch's (paper, with marks across it).
// Red and green: the way it faces, round the limb and along it; blue: how high; alpha: its colour's number.
import { NOISE } from './noise.js';

export const BARK_SIDE = 512;
/** how many: the pine's, the broad leaf's, the cedar's, the birch's */
export const BARKS = 4;
/** a picture's size on the wood, metres: round the limb, along it */
export const BARK_M = [0.8, 1.6];

export const BARK = /* wgsl */ `${NOISE}
var<private> which: u32 = 0; // the one being painted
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
struct Painted { @builtin(position) at: vec4f, @location(0) @interpolate(flat) which: u32 }
@vertex fn whole(@builtin(vertex_index) i: u32, @builtin(instance_index) one: u32) -> Painted {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return Painted(vec4f(xy[i], 0, 1), one);
}
/** how high, and its colour's number, once a pixel: which way it faces is read from its neighbours after (BARK_FACING) */
@fragment fn surface_fs(p: Painted) -> @location(0) vec2f {
  which = p.which;
  return surface(p.at.xy / ${BARK_SIDE}.0);
}`;

export const BARK_FACING = /* wgsl */ `
@group(0) @binding(0) var made: texture_2d<f32>;
struct Painted { @builtin(position) at: vec4f, @location(0) @interpolate(flat) which: u32 }
@vertex fn whole(@builtin(vertex_index) i: u32, @builtin(instance_index) one: u32) -> Painted {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return Painted(vec4f(xy[i], 0, 1), one);
}
// (it repeats, so beyond an edge is the other side)
fn high(at: vec2i) -> f32 { return textureLoad(made, (at + ${BARK_SIDE}) % ${BARK_SIDE}, 0).x; }
@fragment fn facing_fs(p: Painted) -> @location(0) vec4f {
  let at = vec2i(p.at.xy);
  let e = 1.0 / ${BARK_SIDE}.0;
  let rise = vec2f(high(at + vec2i(1, 0)) - high(at - vec2i(1, 0)), high(at + vec2i(0, 1)) - high(at - vec2i(0, 1)));
  let slope = rise * array(0.03, 0.03, 0.016, 0.004)[p.which] / (2.0 * e * vec2f(${BARK_M[0]}, ${BARK_M[1]}));   // (how deep the cracks go, metres)
  return vec4f(0.5 - 0.5 * slope / sqrt(1.0 + dot(slope, slope)), textureLoad(made, at, 0).xy);
}`;
