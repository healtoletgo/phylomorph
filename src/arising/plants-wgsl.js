// Landfall's plants (src/landfall/trees.ts, treeProgram) in WGSL, over the light every layer shares (light.wgsl).
// The shape is worked out in Landfall's frame (x east, y up, z south); `turned` takes a place or a way to the Eye's frame
// and back. Left out so far: what a growing plant does.

import { BARK_M } from './bark-wgsl.js';
import { MIST } from './mist.js';
import { NOISE } from './noise.js';
import { MATTERS_WGSL } from './plant-looks.ts';
import { RING } from './ring.js';

/** a limb no plant in sight has */
export const NOBODY = 0xffffffff;

/** a place or a way of Landfall's frame in the Eye's, and back */
const TURNED = /* wgsl */ 'fn turned(v: vec3f) -> vec3f { return vec3f(v.x, v.y, -v.z); }';
const PLANT = /* wgsl */ `
struct Plant { foot: vec3f, height: f32, crown: vec4f, stem: vec4f, own: vec4f }   // the crown: its middle over the foot, its radii, the first of its matters; the stem: its radius, 1 if it is drawn, the share of its leaves that are out, how tall it has grown (1: all it will);
// its own, by its number: its chance, where its bark begins, and what the bark's patches are drawn by
${TURNED}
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
}`;

// The shade each plant leaves on the ground (trees.ts, treeShadeProgram), over shadow.js: its crown's, with gaps, and its
// trunk's, drawn in the box of the map they can reach (shadow.js, boxOf).
export const SHADE_WGSL = /* wgsl */ `${NOISE}${PLANT}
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
    // (where whole shapes are enough, a crown has no gaps: shadow.js)
    gaps = mix(gaps, 0.6, sun.w);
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
}`;

// How the wind moves the plants now, worked out once a limb and once a plant (trees.ts, carry): the trunk leans and sways,
// held by the ground; a limb turns about its base, more the farther out, and goes with what it grows from, down to the
// trunk. A short limb turns farther and beats faster than a long one.
const SWAY = /* wgsl */ `
struct Swing { by: vec4f, turn: vec4f }   // how far what it grows from carries its base, and how high (y) its trunk holds it; its own turn
`;
export const SWAY_WGSL = /* wgsl */ `${PLANT}${SWAY}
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
  let blown = pushAt(turned(plants[id.x].foot), 2.0);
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
}`;

// A piece as it is drawn: worked out once a picture for each piece in view (lit_cs), so that its corners only find their
// places and its pixels look up the rest. Worked out at every corner and handed to the pixels it cost far more: storing 41
// numbers a corner was the dearest part of the plants (2026-12-24).
const LIT = /* wgsl */ `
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
  // wood: which of all the matters it is of, the air before it, and metres up its strand;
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
}`;

// A piece of a plant (plant-pieces.ts), and what colours it before any light: read by what lights the pieces in view, and by
// what pictures the trees for the water.
const TINT = /* wgsl */ `
struct Piece {
  at_way: vec4f,       // where it starts, from the Eye; the way it goes, x
  way_width: vec4f,    // y and z; half its width at each end
  which: vec4u,        // its picture + 2 (1: wood, 0: a blade) and when it grows (bornAt); then, as floats, its phase (wood: its way at its end), its plant, its limb (-1: the trunk)
  on: vec4f,           // where it sits on its tuft (middle 0, outside 1); wood: the way it runs at its start, metres up its strand
}
/** what of a piece its last number says: which picture of bark it has, which of its plant's matters it is of */
fn barkOf(last: f32) -> u32 { return u32(last / 64.0) & 3u; }
fn matterOf(last: f32) -> u32 { return u32(last / 256.0); }
/** What each plant is of is the scene's (plant-looks.ts). Whether a shoot is one of those that fall: */
fn sheds(matter: u32, shoot: f32) -> bool { return fract(shoot * 13.37) < matters[matter].falls; }
/** how far a shoot of a plant that sheds its leaves is out: each opens in its own week and falls in its own */
fn opened(shoot: f32, season: Season) -> f32 { return smoothstep(0.7 * shoot, 0.7 * shoot + 0.3, season.leaf); }`;
/** A shoot now: its phase, its plant's chance, how far up the plant it is and how tall that is, how much it faces up. */
const SHOOT = /* wgsl */ `
fn shootOf(matter: u32, shoot: f32, own: f32, up: f32, height: f32, faces: f32, season: Season) -> Painted {
  let spot = Spot(up, faces, shoot, own, matters[matter].turns > 0.0, sheds(matter, shoot), 0.0, 0.0, 0.0, vec3f(0.0));
  return paintedAt(matter, height, spot, season);
}`;

/** What a strand is of at a pixel, as its form says it: `x` across it, -1 to 1 along `side`, and
 * the way it goes, its height over the plant's foot (none is under it), how wide it is and a pixel there. How far around is
 * measured from the north of an upright strand, which leans with it. */
const STRAND = /* wgsl */ `
fn strandAt(tree: u32, matter: u32, x: f32, side: vec3f, axis: vec3f, toEye: vec3f, high: f32, wide: f32, px: f32) -> Painted {
  let front = normalize(cross(side, axis));
  let n = side * x + front * select(-1.0, 1.0, dot(front, toEye) >= 0.0) * sqrt(max(1.0 - x * x, 0.0));
  let lean = vec3f(axis.z, 0.0, -axis.x);
  let less = 1.0 / max(1.0 + axis.y, 1e-3);
  let north = vec3f(0.0, 0.0, -1.0);
  let east = vec3f(1.0, 0.0, 0.0);
  let north_ = north + cross(lean, north) + less * cross(lean, cross(lean, north));
  let east_ = east + cross(lean, east) + less * cross(lean, cross(lean, east));
  let turn = atan2(dot(n, east_), dot(n, north_));
  let plant = plants[tree];
  // (as if it stood upright on the foot, so that what is on it goes with it in the wind)
  let on = vec3f(0.5 * wide * sin(turn), max(high, 0.0), -0.5 * wide * cos(turn));
  let spot = Spot(on.y, n.y, 0.0, plant.own.x, false, false, degrees(turn), wide, px, on);
  return paintedAt(matter, plant.height, spot, seasonNow());
}`;

/** How the wind carries what is on a limb: given `limbs` and `swings`, by whatever draws it. */
const CARRY = /* wgsl */ `
// carries two points of one limb, a and b, as the wind w has its plant and the limb now
fn carry(a: ptr<function, vec3f>, b: ptr<function, vec3f>, limb: i32, foot: vec3f, tall: f32, w: vec2f, number: f32) {
  var high = vec2f((*a).y, (*b).y);
  if limb >= 0 {
    let l = limbs[limb];
    let swing = swings[limb];
    let long_ = l.w - 64.0 * floor(l.w / 64.0);
    let r = *a - l.xyz;
    let s = *b - l.xyz;
    high = vec2f(swing.by.w);
    *a += cross(swing.turn.xyz, r) * min(length(r) / long_, 1.5) + swing.by.xyz;
    *b += cross(swing.turn.xyz, s) * min(length(s) / long_, 1.5) + swing.by.xyz;
  }
  let up = clamp((high - foot.y) / tall, vec2f(0.0), vec2f(1.0));
  // the trunk: it gives to the wind and rocks in it, the taller the slower, a little across it too
  let rock = clock() * 6.5 / sqrt(max(tall, 1.0)) + number;
  let lean = (vec3f(w.x, 0.0, w.y) * (1.0 + 0.5 * sin(rock)) + vec3f(-w.y, 0.0, w.x) * 0.22 * sin(0.83 * rock + 1.7))
    * 0.0055 * tall;
  *a += lean * up.x * up.x;
  *b += lean * up.y * up.y;
}`;
/** the same, for what is drawn on a limb and is no piece of a plant (menu.js), with the bindings it reads from the first on
 * @param {number} first */
export const HELD_WGSL = (first) => /* wgsl */ `${TURNED}${SWAY}
@group(1) @binding(${first}) var<storage, read> limbs: array<vec4f>;
@group(1) @binding(${first + 1}) var<storage, read> winds: array<vec2f>;
@group(1) @binding(${first + 2}) var<storage, read> swings: array<Swing>;${CARRY}`;

/** Lights every piece in view: `runs` says which (plants.js, visible). @param {number} count how many matters
 * @param {string[]} programs those they have */
export const LIT_WGSL = (
  count,
  programs,
) => /* wgsl */ `${NOISE}${MIST}${RING}${PLANT}${SWAY}${LIT}${MATTERS_WGSL(10, count, programs)}${TINT}${SHOOT}
@group(1) @binding(9) var<uniform> ring: Ring;
@group(1) @binding(0) var<storage, read> plants: array<Plant>;
@group(1) @binding(1) var<storage, read> limbs: array<vec4f>;    // its base; 64 x (limbs back to its parent) + length
@group(1) @binding(2) var<storage, read> winds: array<vec2f>;    // at each plant's foot (sway, above)
@group(1) @binding(3) var<storage, read> swings: array<Swing>;
@group(1) @binding(4) var<storage, read> pieces: array<Piece>;
@group(1) @binding(5) var<storage, read> runs: array<vec2u>;     // how many runs, how many pieces; then each run's first place among the lit, and its first piece
@group(1) @binding(6) var<storage, read_write> lit: array<Lit>;
@group(1) @binding(7) var lattice: texture_2d<f32>;
@group(1) @binding(8) var smoothly: sampler;
fn unpacked(n: f32) -> vec3f {
  let e = vec2f(floor(n / 4096.0), n - 4096.0 * floor(n / 4096.0)) / 4095.0 * 2.0 - 1.0;
  var d = vec3f(e.x, 1.0 - abs(e.x) - abs(e.y), e.y);
  if d.y < 0.0 {
    let folded = (1.0 - abs(d.zx)) * select(vec2f(1.0), vec2f(-1.0), d.xz < vec2f(0.0));
    d = vec3f(folded.x, d.y, folded.y);
  }
  return normalize(d);
}
${CARRY}
/** when a piece starts to grow and when it is done, as heights of its plant, 0 to 1 */
fn bornAt(which: u32) -> vec2f { return vec2f(f32((which >> 5u) & 8191u), f32(which >> 18u)) / 8191.0; }
// A plant grows from its tips (trees.ts, grownTo), and nothing moves: wood lengthens to where the tip has come, and
// thickens with the years since; a leaf opens where the tip has just been. False: there is nothing of it yet.
fn grownTo(a: ptr<function, vec3f>, b: ptr<function, vec3f>, wide: ptr<function, vec2f>, leaf: bool, limb: i32,
  plant: Plant, born: vec2f) -> bool {
  let t = plant.stem.w;
  if t >= 1.0 { return true; }
  if t <= 0.0 { return false; }
  if limb == -2 {
    // (the roots go out as the trunk thickens)
    let girth = pow(t, 0.9);
    *a = plant.foot + girth * (*a - plant.foot);
    *b = plant.foot + girth * (*b - plant.foot);
    *wide *= girth;
    return true;
  }
  if t <= born.x { return false; }
  if leaf {
    // folded, it is narrow and hangs; a small plant's leaves are small
    let open = smoothstep(0.0, 0.05, t - born.x);
    let full = length(*b - *a);
    let long_ = min(full, 0.04 + t * max(0.45 * plant.height, full)) * open;
    let way = (*b - *a) / full;
    *b = *a + long_ * normalize(mix(normalize(0.5 * way - vec3f(0.0, 1.0, 0.0)), way, smoothstep(0.1, 0.9, open)));
    *wide = vec2f(0.5 * long_ * mix(0.2, 1.0, open));
    return long_ > 1e-4;
  }
  let come = clamp((t - born.x) / max(born.y - born.x, 1e-5), 0.0, 1.0);
  let ends = vec2f(born.x, mix(born.x, born.y, come));
  *b = mix(*a, *b, come);
  *wide = vec2f((*wide).x, mix((*wide).x, (*wide).y, come))
    * pow(clamp((t - ends) / max(1.0 - ends, vec2f(0.02)), vec2f(0.0), vec2f(1.0)), vec2f(0.9));
  return true;
}
struct Light { sun: vec3f, sky: vec3f, air: vec3f, round: vec3f }
// the light at a place of a piece: what the plant's own crown lets past (on: where a tuft's shoot sits; shoot: its phase)
fn lightAt(at: vec3f, plant: Plant, leaf: bool, on: vec3f, shoot: f32) -> Light {
  let foot = plant.foot;
  let crown = plant.crown;
  let grown = max(plant.stem.w, 0.02);
  let radii = vec3f(crown.y, crown.z, crown.y) * grown;
  let from_ = at - foot - vec3f(0.0, crown.x * grown, 0.0);
  let e = from_ / radii;
  let sunward = turned(lightWay());
  let deep = crownAhead(from_, sunward, radii) * select(0.6, 1.1 + 1.4 * shoot, leaf);   // (the shoots of a crown shade one another)
  let land = landPast(turned(at), at.y - foot.y);
  var past = land * exp(-crownTakes(radii) * mix(0.18, 1.0, plant.stem.z) * deep);
  let out_ = clamp(length(e), 0.0, 1.0);
  var open = mix(0.3, 1.0, out_ * out_) * (0.75 + 0.25 * clamp(e.y, -1.0, 1.0));
  var round_ = normalize(e / radii + vec3f(0.0, 0.15, 0.0));
  if leaf {
    // a tuft is round to the light: bright toward it, dark beneath and within, where its own shoots stand over it
    past *= mix(0.12, 1.0, smoothstep(-0.5, 0.65, dot(on, sunward)));
    open *= mix(0.4, 1.0, smoothstep(-0.7, 0.8, on.y));
    round_ = normalize(0.5 * round_ + on);
  }
  let place = turned(at);
  var sky = lightOn(turned(round_), 0.0, select(0.6 * open + 0.5, open, leaf), place);
  let sun = lightOn(vec3f(0.0, 1.0, 0.0), past, 0.0, place);
  if !leaf {
    // the sunlit meadow lights the wood from all round, most of it low down
    let meadow = lightOn(vec3f(0.0, 1.0, 0.0), land, 0.0, place) * max(sunward.y, 0.0);
    sky += meadow * vec3f(0.17, 0.18, 0.07) * exp(-max(at.y - foot.y, 0.0) / (0.6 * plant.height));
  }
  // both as they are after the air between
  // (a leaf hides nothing behind it, so the mist before it is mixed in here: mist.js)
  let mist = mistBefore(place);
  let haze = hazeAt(place);
  let clear = haze.arrives * (1.0 - mist.a);
  let air = mix(haze.adds, mist.rgb, mist.a);
  return Light(sun * clear, sky * clear, air, round_);
}
fn pieceOf(place: u32) -> u32 {
  var low = 1u;
  var high = runs[0].x;
  while low < high {
    let middle = (low + high + 1u) / 2u;
    if runs[middle].x <= place { low = middle; } else { high = middle - 1u; }
  }
  return runs[low].y + place - runs[low].x;
}
@compute @workgroup_size(64) fn lit_cs(@builtin(global_invocation_id) id: vec3u) {
  if id.x >= runs[0].y { return; }
  let piece = pieces[pieceOf(id.x)];
  let tree = bitcast<f32>(piece.which.z);
  let number = u32(tree);
  let limb = i32(bitcast<f32>(piece.which.w));
  let picture = i32(piece.which.x & 31u) - 2;
  let leaf = picture >= 0;
  let shoot = bitcast<f32>(piece.which.y);
  let plant = plants[number];
  let foot = plant.foot;
  let crown = plant.crown;
  let w = winds[number];
  var a = piece.at_way.xyz;
  var b = a + vec3f(piece.at_way.w, piece.way_width.xy);
  // where its middle is, carried by the trunk alone: what limbs and shoots do each by themselves would change their order
  var held = 0.5 * (a + b);
  var same = held;
  carry(&held, &same, -1, foot, plant.height, w, fract(tree * 0.618) * 6.283);
  carry(&a, &b, limb, foot, plant.height, w, fract(tree * 0.618) * 6.283);
  var halves = piece.way_width.zw;
  if leaf {
    b += 0.011 * length(w) * length(b - a) * sin(clock() * vec3f(6.1, 7.3, 5.2) + 40.0 * shoot + vec3f(0.0, 2.0, 4.0));
  }
  // (nothing of it is there yet: it is drawn nowhere)
  if !grownTo(&a, &b, &halves, leaf, limb, plant, bornAt(piece.which.x)) { lit[id.x] = Lit(); return; }
  let season = seasonNow();
  let of_ = u32(crown.w) + matterOf(piece.on.w);
  if leaf && sheds(of_, shoot) {
    let out = opened(shoot, season);
    if out <= 0.0 { lit[id.x] = Lit(); return; }
    b = a + (b - a) * out;
    halves *= out;
  }
  let mid = 0.5 * (a + b);
  let far = length(mid);
  let px = pixelSize() * far;
  let toEye = -mid / far;
  let sunward = turned(lightWay());
  let own = plant.own.x;
  var tint: vec3f;
  var through = vec3f(0.0);
  var glow = vec3f(0.0);
  if leaf {
    let shoots = shootOf(of_, shoot, own, mid.y - foot.y, plant.height, piece.on.y, season);
    tint = shoots.tint;
    // (it is added with the air's own light, before the eye's exposure, which is a factor but for what is very bright: so it
    // is divided by that here)
    glow = 0.5 * shoots.glow / (expose_evaluate(vec3f(0.5)) - expose_evaluate(vec3f(0.0)));
    through = shoots.lets * (0.25 + 1.6 * pow(max(dot(-toEye, sunward), 0.0), 4.0));
  }
  let which = 32u * barkOf(piece.on.w) + u32(picture + 2);
  var sideA: vec3f;
  var sideB: vec3f;
  var wide = halves;
  var o: Lit;
  // a leaf's light is that in its middle, and wood has one at each end (written once, in a loop: the compiler writes each
  // call out in full, and this is the longest)
  var one: Light;
  var two: Light;
  for (var end = 0; end < select(2, 1, leaf); end++) {
    let its = lightAt(select(select(a, mid, leaf), b, end == 1), plant, leaf, piece.on.xyz, shoot);
    if end == 0 { one = its; } else { two = its; }
  }
  if leaf {
    // one under two pixels wide is drawn two wide, and thinner by as much
    let k = max(1.0, px / halves.x);
    sideA = normalize(cross(b - a, toEye) + vec3f(1e-6, 0.0, 0.0));
    sideB = sideA;
    // (a leaf is lit by itself, as what is solid is by its depth: attention.js; and more, for its shoots shade one another)
    let ringed = 1.0 + mix(5.0, 2.2, ring.dark) * ringLight(ringAt(turned(mid), ring), ring);
    one.sun *= ringed;
    one.sky *= ringed;
    a = mid + (a - mid) * k;
    b = mid + (b - mid) * k;
    wide = vec2f(halves.x * k);
    // How it lies. At each pixel its face is across f.x + along f.y + middle, f from its picture, made a unit long; its light
    // asks only how far that is toward the sun and up. So those are worked out here, once, for each of the three, and what
    // its length needs: a pixel has nine numbers to add up, not five ways to unpack and turn.
    let across = 0.8 * sideA;
    let along = 0.8 * cross(toEye, sideA);
    let middle = 0.45 * toEye + 0.7 * one.round;
    let share = pack2x16unorm(vec2f(1.0 / (k * k), 0.0));
    o.look = vec4u(which + 128u * share, threeIn(vec3f(dot(across, sunward), dot(along, sunward), dot(middle, sunward))),
      threeIn(vec3f(across.y, along.y, middle.y)), threeIn(vec3f(dot(across, middle), dot(along, middle), dot(middle, middle))));
    o.light = vec4u(paintIn(tint * one.sun), paintIn(tint * one.sky), paintIn(through * one.sun), paintIn(one.air + glow));
    o.rest = pack2x16float(vec2f(0.0, px));
  } else {
    sideA = normalize(cross(piece.on.xyz, normalize(-a)) + vec3f(1e-6, 0.0, 0.0));
    sideB = normalize(cross(unpacked(shoot), normalize(-b)) + vec3f(1e-6, 0.0, 0.0));
    o.look = vec4u(which + 128u * number, of_, paintIn(0.5 * (one.air + two.air)),
      bitcast<u32>(piece.on.w % 64.0));
    o.light = vec4u(paintIn(one.sun), paintIn(two.sun), paintIn(one.sky), paintIn(two.sky));
    // (each limb begins elsewhere in it, by its own length)
    var long_ = 0.0;
    if limb >= 0 { long_ = limbs[limb].w - 64.0 * floor(limbs[limb].w / 64.0); }
    o.rest = pack4x8unorm(vec4f(0.0, 0.0, fract(plant.own.yz + vec2f(61.8, 75.4877) * long_)));
  }
  let way = b - a;
  o.a = a;
  o.way = pack2x16float(way.xy);
  o.rest |= pack2x16float(vec2f(way.z, 0.0));
  o.widths = pack2x16float(wide);
  o.sideA = wayIn(sideA);
  o.sideB = select(wayIn(sideB), bitcast<u32>(select(far, length(held), plant.stem.w >= 1.0)), leaf);
  lit[id.x] = o;
}`;

/** Where each piece of wood in view is among the lit: `runs` says which are in view (plants.js, listed). */
export const WOOD_PLACES_WGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> runs: array<vec4u>;   // how many runs, how many of wood; then each run's first place here, its first of the wood, and what a piece's number is off its place among the lit
@group(0) @binding(1) var<storage, read> wood: array<u32>;     // the pieces that are wood, by number
@group(0) @binding(2) var<storage, read_write> places: array<u32>;
@compute @workgroup_size(64) fn places_cs(@builtin(global_invocation_id) id: vec3u) {
  if id.x >= runs[0].y { return; }
  var low = 1u;
  var high = runs[0].x;
  while low < high {
    let middle = (low + high + 1u) / 2u;
    if runs[middle].x <= id.x { low = middle; } else { high = middle - 1u; }
  }
  places[id.x] = wood[runs[low].y + id.x - runs[low].x] - runs[low].z;
}`;

/** the least half width of a leaf that hides others, and is drawn in its outline, in pixels */
export const LEAF_HIDES = 12;
/** @param {number} count how many matters @param {string[]} programs those they have */
export const PLANTS_WGSL = (
  count,
  programs,
) => /* wgsl */ `${NOISE}${PLANT}${LIT}${MATTERS_WGSL(8, count, programs)}${STRAND}
@group(1) @binding(7) var<storage, read> plants: array<Plant>;
@group(1) @binding(0) var<storage, read> lit: array<Lit>;
@group(1) @binding(1) var foliage: texture_2d_array<f32>;
@group(1) @binding(2) var bark: texture_2d_array<f32>;
@group(1) @binding(3) var smoothly: sampler;
@group(1) @binding(4) var repeating: sampler;
@group(1) @binding(5) var<uniform> outline: array<vec4f, 64>;   // two corners each, eight a picture
@group(1) @binding(6) var<storage, read> places: array<u32>;    // where each piece of wood is among the lit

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
    let up = select(bitcast<f32>((*l).look.w) + c.y * length(way), end.y - plants[(*l).look.x >> 7u].foot.y, picture == -2);
    uv = vec2f(across, up);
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
  glow: vec3f,         // the light of its own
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
  v.high = at.y - plants[look.x >> 7u].foot.y;
  v.skin = vec4f(unpack4x8unorm((*l).rest).zw, f32((look.x >> 5u) & 3u), plants[look.x >> 7u].own.w);
  let x = clamp(v.uv.x / v.widths.x, -1.0, 1.0);
  let its = strandAt(look.x >> 7u, look.y, x, normalize(v.side), normalize(way), v.toEye, v.high, 2.0 * wide, px);
  v.tint = its.tint;
  v.glow = its.glow;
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
  return vec4f(finished(col, paintOut(light.w), vec3f(0.0)), share);
}
fn woodShare(v: Seen) -> f32 {
  var rim = v.widths.x;
  if v.picture == -1 && v.widths.x > 4.0 * v.widths.y {
    // its outline is the bark's: in at the furrows, out at the plates
    let q = vec2f(sign(v.uv.x) * 1.5708 * v.widths.x, v.uv.y) / vec2f(${BARK_M[0]}, ${BARK_M[1]});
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
  let salt = u32(v.skin.w);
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
  return q / vec2f(${BARK_M[0]}, ${BARK_M[1]}) + v.skin.xy;
}
@diagnostic(off, derivative_uniformity) fn skinOf(v: Seen) -> Skin {
  let at = barkAt(v);
  let which = i32(v.skin.z);
  return Skin(textureSampleBias(bark, repeating, at, which, -0.7), textureSample(bark, repeating, at * 3.3 + 0.37, which));
}
fn finished(col: vec3f, air: vec3f, glow: vec3f) -> vec3f { return display(expose_evaluate(byNight(col) + air) + glow); }
// the solid wood, which hides what is behind it; its edges and its thin twigs are blended after
@fragment fn solid(c: Corner) -> @location(0) vec4f {
  let v = seenAt(c);
  let s = skinOf(v);
  if woodShare(v) <= 0.99 { discard; return vec4f(0.0); }
  return vec4f(finished(woodSeen(v, s.skin, s.closer), v.air, v.glow), 1.0);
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
    col = finished(woodSeen(v, s.skin, s.closer), v.air, v.glow);
  }
  return vec4f(col * share, share);
}`;

/** A tree pictured for the water: its foot, its picture's half width and its height, its crown's middle over the foot and
 * radii, how tall it has grown (a share). What fills the rows, draws the pictures and reads them all go by this. */
export const PICTURED =
  'struct Pictured { foot: vec3f, half: f32, tall: f32, middle: f32, radii: vec2f, grown: vec4f }';
/** how many numbers that is */
export const PICTURED_ROW = 12;
/** how far aside a ripple may turn a ray, a metre of its way */
export const ASIDE = 0.06;

/** A tree's picture for the water, `side` pixels a side (plants-mirrored.js): its own pieces, still and full grown, seen level
 * from the Eye's side (trees.ts, treePictureProgram). `count`: how many matters. */
export const TREE_PICTURE_WGSL = (
  side,
  count,
  programs,
) => /* wgsl */ `${PLANT}${MATTERS_WGSL(5, count, programs)}${TINT}${SHOOT}${STRAND}
${PICTURED}
@group(1) @binding(0) var<storage, read> pieces: array<Piece>;
@group(1) @binding(1) var<storage, read> plants: array<Plant>;
@group(1) @binding(2) var<storage, read> rows: array<Pictured>;
@group(1) @binding(3) var foliage: texture_2d_array<f32>;
@group(1) @binding(4) var smoothly: sampler;
struct Corner { @builtin(position) at: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) picture: i32,
  @location(2) @interpolate(flat) tint: vec4f,    // (and the share of its width that is there)
  // a strand's: the way it goes, metres over the foot; its width, a pixel; its plant, its matter
  @location(3) way: vec4f, @location(4) wide: vec2f, @location(5) @interpolate(flat) of_: vec2u, @location(6) side: vec3f }
@vertex fn vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Corner {
  let row = rows[id / 4u];
  let c = vec2f(select(1.0, -1.0, (id & 1u) == 0u), f32((id >> 1u) & 1u));
  let piece = pieces[number];
  let tree = bitcast<f32>(piece.which.z);
  let picture = i32(piece.which.x & 31u) - 2;
  let shoot = bitcast<f32>(piece.which.y);
  let of_ = u32(plants[u32(tree)].crown.w) + matterOf(piece.on.w);
  let own = plants[u32(tree)].own.x;
  let season = seasonNow();
  let leaf = picture >= 0;
  let away = normalize(row.foot.xz);
  let across = vec2f(-away.y, away.x);
  let from_ = piece.at_way.xyz - row.foot;
  let a = vec2f(dot(from_.xz, across), from_.y);
  var way = vec2f(dot(vec2f(piece.at_way.w, piece.way_width.y), across), piece.way_width.x);
  var halves = piece.way_width.zw;
  if leaf && sheds(of_, shoot) {
    let out = opened(shoot, season);
    if out <= 0.0 { return Corner(vec4f(2.0, 2.0, 2.0, 1.0), vec2f(0.0), 0, vec4f(0.0), vec4f(0.0), vec2f(0.0), vec2u(0u), vec3f(0.0)); }
    way *= out;
    halves *= out;
  }
  let px = 2.0 * row.half / ${side}.0;
  let wide = select(mix(halves.x, halves.y, c.y), halves.x, leaf);
  let least = max(wide, select(0.5, 1.0, leaf) * px);
  var tint = vec3f(0.0);
  if leaf {
    // (a tuft is dark beneath and within)
    tint = shootOf(of_, shoot, own, a.y + 0.5 * way.y, plants[u32(tree)].height, piece.on.y, season).tint
      * mix(0.35, 1.0, smoothstep(-0.7, 0.8, piece.on.y));
  }
  let side = normalize(vec2f(way.y, -way.x) + vec2f(1e-5, 0.0));
  let p = a + way * c.y + side * c.x * least;
  return Corner(vec4f(p.x / row.half, 2.0 * p.y / row.tall - 1.0, 0.0, 1.0),
    select(vec2f(c.x, 0.0), vec2f(0.5 + 0.5 * c.x, 1.0 - c.y), leaf), picture, vec4f(tint, wide / least),
    vec4f(piece.at_way.w, piece.way_width.xy, a.y + c.y * way.y), vec2f(2.0 * wide, px), vec2u(u32(tree), of_),
    vec3f(side.x * across.x, side.y, side.x * across.y));
}
@fragment fn fs(c: Corner) -> @location(0) vec4f {
  let texel = textureSample(foliage, smoothly, c.uv, max(c.picture, 0));
  var share = c.tint.a;
  var col = c.tint.rgb;
  if c.picture < 0 {
    // (seen level, from the Eye, which stands at the middle of the world)
    let toEye = -vec3f(plants[c.of_.x].foot.x, 0.0, plants[c.of_.x].foot.z);
    col = 0.6 * strandAt(c.of_.x, c.of_.y, c.uv.x, normalize(c.side), normalize(c.way.xyz), toEye, c.way.w, c.wide.x, c.wide.y).tint;
  }
  if c.picture >= 0 {
    share *= texel.a;
    col *= 0.45 + 0.9 * texel.r / max(texel.a, 1e-4);
  } else { col *= 0.55 + 0.45 * sqrt(max(1.0 - c.uv.x * c.uv.x, 0.0)); }
  return vec4f(sqrt(col) * share, share);   // (its root: eight bits hold the dark better)
}`;
