// Landfall's bark (src/landfall/bark.ts) in WGSL: two square pictures that repeat, the pine's and the broad leaf's.
// Red and green: the way it faces, round the limb and along it; blue: how high; alpha: its colour's number.
import { NOISE } from './noise.js';

export const BARK_SIDE = 512;
/** a picture's size on the wood, metres: round the limb, along it */
export const BARK_M = [0.8, 1.6];

export const BARK = /* wgsl */ `${NOISE}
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
// how high the surface stands, and its colour's number
fn surface(uv: vec2f) -> vec2f {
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
  let slope = rise * 0.03 / (2.0 * e * vec2f(${BARK_M[0]}, ${BARK_M[1]}));   // (its cracks go 3 cm deep)
  return vec4f(0.5 - 0.5 * slope / sqrt(1.0 + dot(slope, slope)), surface(uv));
}`;
