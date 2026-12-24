// Landfall's plants (src/landfall/trees.ts, treeProgram) in WGSL, over the light every layer shares (light.wgsl).
// The shape is worked out in Landfall's frame (x east, y up, z south); `turned` takes a place or a way to the Eye's frame
// and back. Left out so far: what a growing plant does.
import { BARK_M } from './bark-wgsl.js';
import { NOISE } from './noise.js';

/** a limb no plant in sight has */
export const NOBODY = 0xffffffff;

const PLANT = /* wgsl */ `
struct Plant { foot: vec3f, height: f32, crown: vec4f, stem: vec4f }   // the crown: its middle over the foot, its radii, its leaves; the stem: its radius, 1 if it is drawn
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
}`;

// The shade each plant leaves on the ground (trees.ts, treeShadeProgram), over shadow.js: its crown's, with gaps, and its
// trunk's, drawn in the box of the map they can reach (shadow.js, boxOf).
export const SHADE_WGSL = /* wgsl */ `${NOISE}${PLANT}
@group(1) @binding(0) var<storage, read> plants: array<Plant>;
struct Shade { @builtin(position) at: vec4f, @location(0) @interpolate(flat) plant: u32 }
@vertex fn vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Shade {
  let plant = plants[number];
  let foot = turned(plant.foot).xz;
  let hidden = vec4f(2.0, 2.0, 2.0, 1.0);
  return Shade(select(boxOf(foot, plant.crown.y + 0.5, plant.height, id), hidden, plant.stem.y == 0.0), number);
}
@fragment fn fs(v: Shade) -> @location(0) vec4f {
  let texel = floor(v.at.xy);
  let plant = plants[v.plant];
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
    past = exp(-crownTakes(radii) * metres * 2.2 * smoothstep(0.1, 0.9, gaps));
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
}`;

export const PLANTS_WGSL = /* wgsl */ `${NOISE}${PLANT}${SWAY}
@group(1) @binding(0) var<storage, read> plants: array<Plant>;
@group(1) @binding(1) var<storage, read> limbs: array<vec4f>;   // its base; 64 x (limbs back to its parent) + length
@group(1) @binding(2) var foliage: texture_2d_array<f32>;
@group(1) @binding(3) var bark: texture_2d_array<f32>;
@group(1) @binding(4) var smoothly: sampler;
@group(1) @binding(5) var repeating: sampler;
@group(1) @binding(6) var<storage, read> winds: array<vec2f>;     // at each plant's foot (sway, above)
@group(1) @binding(7) var<storage, read> swings: array<Swing>;

struct Piece {
  @location(0) at: vec3f,      // where it starts, from the Eye
  @location(1) way: vec3f,
  @location(2) width: vec4f,   // half its width at each end, its picture (-1: wood, -2: a blade), its phase (wood: its way at its end)
  @location(3) part: vec2f,    // its plant, its limb (-1: the trunk)
  @location(4) on: vec3f,      // where it sits on its tuft (middle 0, outside 1); wood: the way it runs at its start
  @location(5) along: f32,     // wood: metres up its strand where it starts
}
struct Seen {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,                              // foliage: in its picture; wood: across (metres), up the plant
  @location(1) @interpolate(flat) picture: i32,
  @location(2) @interpolate(flat) tint: vec3f,
  @location(3) @interpolate(flat) through: vec3f,      // what a leaf lets through
  @location(4) widths: vec3f,                          // half its width, a pixel, the share of it that is there
  @location(5) sun: vec3f,
  @location(6) sky: vec3f,
  @location(7) air: vec3f,
  @location(8) clear: vec3f,
  @location(9) side: vec3f,
  @location(10) up: vec3f,
  @location(11) toEye: vec3f,
  @location(12) round: vec3f,
  @location(13) @interpolate(flat) skin: vec4f,        // wood: where in the bark's picture it starts, which one, its number
  @location(14) high: f32,                             // metres over the plant's foot
}
fn unpacked(n: f32) -> vec3f {
  let e = vec2f(floor(n / 4096.0), n - 4096.0 * floor(n / 4096.0)) / 4095.0 * 2.0 - 1.0;
  var d = vec3f(e.x, 1.0 - abs(e.x) - abs(e.y), e.y);
  if d.y < 0.0 {
    let folded = (1.0 - abs(d.zx)) * select(vec2f(1.0), vec2f(-1.0), d.xz < vec2f(0.0));
    d = vec3f(folded.x, d.y, folded.y);
  }
  return normalize(d);
}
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
}
@vertex fn vs(@builtin(vertex_index) id: u32, piece: Piece) -> Seen {
  var o: Seen;
  let number = u32(piece.part.x);
  let tree = piece.part.x;
  let limb = i32(piece.part.y);
  let leaf = piece.width.z >= 0.0;
  let c = vec2f(select(1.0, -1.0, (id & 1u) == 0u), f32(id >> 1u));
  let plant = plants[number];
  let foot = plant.foot;
  let crown = plant.crown;
  let beat = fract(tree * 0.618) * 6.283;
  let w = winds[number];
  var a = piece.at;
  var b = piece.at + piece.way;
  carry(&a, &b, limb, foot, plant.height, w, beat);
  let halves = piece.width.xy;
  let len = length(b - a);
  o.picture = i32(piece.width.z);
  if leaf {
    b += 0.011 * length(w) * len * sin(clock() * vec3f(6.1, 7.3, 5.2) + 40.0 * piece.width.w + vec3f(0.0, 2.0, 4.0));
  }
  let mid = 0.5 * (a + b);
  let far = length(mid);
  let px = pixelSize() * far;
  var toEye = -mid / far;
  var side = normalize(cross(b - a, toEye) + vec3f(1e-6, 0.0, 0.0));
  var p: vec3f;
  let here = mix(a, b, c.y);
  if leaf {
    // one under two pixels wide is drawn two wide, and thinner by as much
    let k = max(1.0, px / halves.x);
    o.widths = vec3f(0.0, px, 1.0 / (k * k));
    p = mid + (here - mid) * k + side * c.x * halves.x * k;
    o.uv = vec2f(0.5 + 0.5 * c.x, 1.0 - c.y);
  } else {
    let wide = mix(halves.x, halves.y, c.y);
    let least = max(wide, 0.5 * px);
    o.widths = vec3f(least, px, wide / least);
    o.uv = vec2f(c.x * (least + 0.5 * px), select(piece.along + c.y * len, here.y - foot.y, o.picture == -2));
    o.high = here.y - foot.y;
    let q = select(b, a, c.y < 0.5);
    toEye = normalize(-q);
    side = normalize(cross(select(unpacked(piece.width.w), piece.on, c.y < 0.5), toEye) + vec3f(1e-6, 0.0, 0.0));
    p = q + side * o.uv.x;
  }
  let pine = crown.w < 0.5;
  o.skin = vec4f(fract(vec2f(0.618, 0.754877) * (tree + 7.0 * f32(limb + 1))), select(1.0, 0.0, pine), tree);
  o.side = side;
  o.toEye = toEye;
  o.up = cross(toEye, side);
  // the light: what the plant's own crown lets past
  let radii = vec3f(crown.y, crown.z, crown.y);
  let at = select(here, mid, leaf);
  let from_ = at - foot - vec3f(0.0, crown.x, 0.0);
  let e = from_ / radii;
  let sunward = turned(sunWay());
  let deep = crownAhead(from_, sunward, radii) * select(0.6, 0.6 + 0.8 * piece.width.w, leaf);
  let land = landPast(turned(at), at.y - foot.y);
  var past = land * exp(-crownTakes(radii) * deep);
  let out_ = clamp(length(e), 0.0, 1.0);
  var open = mix(0.3, 1.0, out_ * out_) * (0.75 + 0.25 * clamp(e.y, -1.0, 1.0));
  o.round = normalize(e / radii + vec3f(0.0, 0.15, 0.0));
  if leaf {
    // a tuft is round to the light: bright toward it, dark beneath and within, where its own shoots stand over it
    past *= mix(0.12, 1.0, smoothstep(-0.5, 0.65, dot(piece.on, sunward)));
    open *= mix(0.4, 1.0, smoothstep(-0.7, 0.8, piece.on.y));
    o.round = normalize(0.5 * o.round + piece.on);
  }
  let place = turned(p);
  o.sky = lightOn(turned(o.round), 0.0, select(0.6 * open + 0.5, open, leaf), place);
  o.sun = lightOn(vec3f(0.0, 1.0, 0.0), past, 0.0, place);
  if !leaf {
    // the sunlit meadow lights the wood from all round, most of it low down
    let meadow = lightOn(vec3f(0.0, 1.0, 0.0), land, 0.0, place) * max(sunward.y, 0.0);
    o.sky += meadow * vec3f(0.17, 0.18, 0.07) * exp(-max(at.y - foot.y, 0.0) / (0.6 * plant.height));
  }
  // the air's share and its colour, worked out at the corners (weathered is a multiple of the colour and a sum)
  o.air = weathered(vec3f(0.0), place);
  o.clear = weathered(vec3f(1.0), place) - o.air;
  let own = fract(tree * 0.754877);
  let shoot = piece.width.w;
  if leaf {
    if crown.w > 2.5 { o.tint = mix(vec3f(0.16, 0.105, 0.075), vec3f(0.25, 0.185, 0.11), own); }   // a plume
    else if pine { o.tint = mix(vec3f(0.050, 0.098, 0.030), vec3f(0.085, 0.125, 0.030), own); }
    else if crown.w > 1.5 { o.tint = mix(vec3f(0.080, 0.150, 0.040), vec3f(0.150, 0.195, 0.058), own); }
    else { o.tint = mix(vec3f(0.088, 0.200, 0.016), vec3f(0.135, 0.225, 0.016), own); }
    o.tint *= 0.6 + 0.8 * shoot;
    // light that comes through toward the eye, most when the light is behind
    o.through = select(vec3f(0.20, 0.30, 0.010), vec3f(0.05, 0.07, 0.015), pine)
      * (0.35 + 1.3 * pow(max(dot(-toEye, sunward), 0.0), 4.0));
  } else if o.picture == -2 {
    // a reed is straw at its foot and green above
    let green = mix(vec3f(0.055, 0.125, 0.032), vec3f(0.105, 0.165, 0.040), own);
    o.tint = mix(vec3f(0.20, 0.17, 0.065), green, smoothstep(0.05, 0.4, o.uv.y / plant.height));
  } else if pine { o.tint = mix(vec3f(0.178, 0.146, 0.122), vec3f(0.160, 0.142, 0.126), own); }
  else { o.tint = mix(vec3f(0.200, 0.180, 0.150), vec3f(0.175, 0.162, 0.140), own); }
  o.position = clipOf(place);
  return o;
}
// what a leaf shows: its light, and the share of the pixel it covers
fn leafSeen(v: Seen, texel: vec4f) -> vec4f {
  let t = vec4f(texel.rgb / max(texel.a, 1e-4), texel.a);
  let f = t.gb * 2.0 - 1.0;
  let sunward = turned(sunWay());
  let n = normalize(0.8 * (v.side * f.x + v.up * f.y) + 0.45 * v.toEye + 0.7 * v.round);
  let face = dot(n, sunward);
  let own = v.tint * (0.45 + 0.9 * t.r);
  let col = own * (v.sun * max(0.85 * face + 0.15, 0.0) + v.sky * (0.85 + 0.3 * n.y))
    + v.through * t.r * v.sun * (0.6 - 0.4 * face);
  return vec4f(col, t.a * v.widths.z);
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
  let sunward = turned(sunWay());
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
  let rust = select(vec3f(0.150, 0.112, 0.076), vec3f(0.200, 0.112, 0.074), v.skin.z < 0.5);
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
fn skinOf(v: Seen) -> Skin {
  let q = vec2f(asin(clamp(v.uv.x / max(v.widths.x, 1e-6), -1.0, 1.0)) * v.widths.x, v.uv.y);
  let at = q / vec2f(${BARK_M[0]}, ${BARK_M[1]}) + v.skin.xy;
  let which = i32(v.skin.z);
  return Skin(textureSampleBias(bark, repeating, at, which, -0.7), textureSample(bark, repeating, at * 3.3 + 0.37, which));
}
fn finished(v: Seen, col: vec3f) -> vec3f { return shown(col * v.clear + v.air); }
// the solid wood, which hides what is behind it; its edges and its thin twigs are blended after
@fragment fn solid(v: Seen) -> @location(0) vec4f {
  let s = skinOf(v);
  if woodShare(v) <= 0.99 { discard; }
  return vec4f(finished(v, woodSeen(v, s.skin, s.closer)), 1.0);
}
@fragment fn blended(v: Seen) -> @location(0) vec4f {
  let leaf = v.picture >= 0;
  // (both read before any branch: a derivative needs its neighbours)
  let texel = textureSample(foliage, smoothly, v.uv, max(v.picture, 0));
  let s = skinOf(v);
  var col: vec3f;
  var share: f32;
  if leaf {
    let seen = leafSeen(v, texel);
    share = seen.a;
    if share < 0.004 { discard; }
    col = seen.rgb;
  } else {
    share = woodShare(v);
    if share > 0.99 || share < 0.004 { discard; }
    col = woodSeen(v, s.skin, s.closer);
  }
  return vec4f(finished(v, col) * share, share);
}`;
