// @ts-check
// How the sheets of cut paper look (paper.js): the land's, all in one program for the whole picture, and those that stand by
// themselves. A sheet is one flat colour, with the thin bright line of its cut edge and the shadow it lets fall.
import { SOLID_PAINTED_WGSL } from './painted.ts';
import { ENDS, FACE_HIGH, FACE_LOW, FACE_ROUND, FACE_TOP, ROUND, SHEETS } from './paper-cut.js';

/** flower beds at most */
export const BEDS = 16;
/** what both share @param {typeof import('./shape.js').estuary.materials} materials */
const PAPER = (materials) => {
  const vec = (/** @type {number[]} */ c) => `vec3f(${c.map((x) => x.toFixed(4)).join(', ')})`;
  return /* wgsl */ `
// the snow line, whether there is any, the Eye's height over the sea, how many beds; the river's colour; each bed's middle
// (east, north) and how far it goes, and its flowers' colour
struct Paper { snow: vec4f, water: vec4f, beds: array<vec4f, ${2 * BEDS}> }
const ROUND = ${ROUND};
const SHEETS = ${SHEETS};
const ROCK = ${vec(materials.rock)};
const MEADOW = ${vec(materials.meadow)};
const SNOW = ${vec(materials.snow)};
const WOODS = vec3f(0.060, 0.125, 0.085);
const TURN = 6.2831853;
const ENDS = array<f32, SHEETS>(${ENDS.join('.0, ')}.0);
const FACE_SIZE = vec2f(${FACE_ROUND}.0, ${FACE_HIGH}.0);
const FACE_LOW = ${FACE_LOW};
const FACE_SPAN = ${FACE_TOP - FACE_LOW};
/** the air between is thicker before paper, so that each sheet stands apart from the next */
const AIR = 2.0;
/** which way shadows fall on the picture, east of where one looks and up: away from the light, and always down */
fn fallsFrom(way: vec3f) -> vec2f {
  let l = lightWay();
  let ahead = normalize(way.xz + vec2f(1e-5, 0.0));
  return normalize(vec2f(-1.3 * dot(l.xz, vec2f(ahead.y, -ahead.x)), -0.45 - max(l.y, 0.0)));
}
/** a flat sheet's colour, in the light that is there: all of a sheet takes the same */
fn sheetLit(colour: vec3f, shade: f32, at: vec3f) -> vec3f {
  let light = direct_evaluate(vec3f(0.0)) * 0.62 * (1.0 - 0.85 * shade) + fill_evaluate(vec3f(0.0, 0.8, 0.6)) * (1.0 - 0.35 * shade);
  return weathered(colour * light, at);
}
/** the paper's own grain, fixed to the directions one looks in */
fn grainOf(on: vec2f) -> f32 {
  return 1.0 + 0.05 * (vnoise(on * 900.0, 8101u) - 0.5) + 0.05 * (vnoise(on * vec2f(210.0, 340.0), 8102u) - 0.5);
}
`;
};

export const LAND_WGSL = (/** @type {any} */ materials) => /* wgsl */ `${PAPER(materials)}
@group(1) @binding(0) var edges: texture_2d<f32>;
@group(1) @binding(1) var waters: texture_2d<f32>;
@group(1) @binding(2) var<uniform> paper: Paper;
@group(1) @binding(3) var faces: texture_2d<f32>;
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
struct Bearing { a: i32, b: i32, share: f32 }
fn bearingOf(turn: f32) -> Bearing {
  let c = fract(turn / TURN) * f32(ROUND);
  let a = i32(floor(c)) % ROUND;
  return Bearing(a, (a + 1) % ROUND, fract(c));
}
fn edgeAt(b: Bearing, k: i32) -> vec4f { return mix(textureLoad(edges, vec2i(b.a, k), 0), textureLoad(edges, vec2i(b.b, k), 0), b.share); }
fn waterAt(b: Bearing, k: i32) -> vec2f { return mix(textureLoad(waters, vec2i(b.a, k), 0).xy, textureLoad(waters, vec2i(b.b, k), 0).xy, b.share); }
/** where one paper on a sheet ends and the next begins: broad curves, -1 to 1 */
fn torn(turn: f32, slope: f32, k: i32) -> f32 {
  let p = vec2f(turn * 22.0 + f32(k) * 7.0 + slope * 14.0, slope * 30.0);
  return 1.5 * (vnoise(p, 8140u) - 0.5) + 0.5 * (vnoise(p * vec2f(2.7, 2.1), 8141u) - 0.5);
}
/** how much of a sheet covers a place */
fn covers(slope: f32, edge: vec4f, soft: f32) -> f32 { return clamp((edge.x - slope) / soft + 0.5, 0.0, 1.0); }
/** which way the land there faces, broadly (xyz), and how far off it is, metres (w) */
fn facingAt(turn: f32, slope: f32) -> vec4f {
  let p = vec2f(fract(turn / TURN) * FACE_SIZE.x, (atan(slope) - FACE_LOW) / FACE_SPAN * FACE_SIZE.y) - 0.5;
  let a = floor(p);
  let f = p - a;
  var sum = vec4f(0.0);
  var most = 0.0;
  for (var i = 0; i < 4; i++) {
    let o = vec2i(i & 1, i >> 1u);
    let at = vec2i((i32(a.x) + o.x + i32(FACE_SIZE.x)) % i32(FACE_SIZE.x), clamp(i32(a.y) + o.y, 0, i32(FACE_SIZE.y) - 1));
    let one = textureLoad(faces, at, 0);
    let share = mix(1.0 - f.x, f.x, f32(o.x)) * mix(1.0 - f.y, f.y, f32(o.y)) * step(0.001, one.w);
    sum += one * share;
    most += share;
  }
  if most <= 0.0 { return vec4f(0.0, 1.0, 0.0, 1.0); }
  return vec4f(sum.xyz / most, exp(sum.w / most) - 1.0);
}
/** little flowers cut from paper, near by: its colour, and how much of it covers the place */
fn flowerAt(turn: f32, slope: f32, soft: f32) -> vec4f {
  let far = 1.7 / -slope;
  let across = floor(TURN * 8.0);
  let grid = vec2f(across / TURN * turn, log(far) * 6.0);
  let cell = floor(grid);
  var out = vec4f(0.0);
  for (var i = 0; i < 9; i++) {
    let c = cell + vec2f(f32(i % 3) - 1.0, f32(i / 3) - 1.0);
    let own = rand4(8150u, vec3i(vec2i(c), 0));
    if own.x > 1.5 * vnoise(c * vec2f(0.22, 0.4), 8152u) - 0.45 { continue; }
    let at = c + 0.2 + 0.6 * own.yz;
    let off_ = exp(at.y / 6.0);
    let size = (0.055 + 0.03 * own.w) / max(off_, 3.0);
    let d = (vec2f(turn, slope) - vec2f(at.x * TURN / across, -1.7 / off_)) / size;
    let petals = 0.78 + 0.2 * cos(atan2(d.y, d.x) * 5.0 + own.w * TURN);
    let r = length(d);
    let share = clamp((petals - r) * size / soft + 0.5, 0.0, 1.0) * (1.0 - smoothstep(10.0, 16.0, off_));
    if share > out.a { out = vec4f(mix(vec3f(0.80, 0.50, 0.08), vec3f(0.84, 0.84, 0.78), clamp((r - 0.28) * size / soft + 0.5, 0.0, 1.0)), share); }
  }
  return out;
}
/** the colour of a sheet at a place, once its neighbours' shadow on it is known */
fn sheetAt(way: vec3f, turn: f32, slope: f32, b: Bearing, k: i32, soft: f32, falls: vec2f) -> vec3f {
  let edge = edgeAt(b, k);
  let far = edge.y;
  let season = seasonNow();
  let own = unit01(hash3(u32(k), 8130u, 7u));
  let snowy = step(0.5, season.snow);
  let land = facingAt(turn, slope);
  let tear = torn(turn, slope, k);
  // a border's softness, in what is compared across it
  let fine = 26.0 * soft;
  // the near sheets are dark and the far ones pale, each a step from the next
  let depth_ = f32(k) / 8.0;
  let step_ = mix(0.52, 1.12, min(depth_, 1.0)) * (0.94 + 0.12 * own);
  let at = way.xz / max(length(way.xz), 1e-4) * land.w;
  var colour = mix(MEADOW * view[7].xyz * step_ * mix(vec3f(0.92, 0.98, 1.05), vec3f(1.12, 1.0, 0.72), f32(k & 1)), SNOW * step_, snowy);
  if k > 8 { colour = ROCK * mix(vec3f(0.62, 0.62, 0.68), vec3f(0.74, 0.72, 0.74), own); }
  // the meadow's own beds, each a paper of its flowers' colour
  if k < 8 && snowy < 0.5 {
    for (var i = 0; i < i32(paper.snow.w); i++) {
      let bed = paper.beds[2 * i];
      let away = length(at - bed.xy) / bed.z + 0.35 * tear;
      colour = mix(colour, paper.beds[2 * i + 1].rgb, 0.8 * (1.0 - smoothstep(1.0 - 0.6 * fine, 1.0 + 0.6 * fine, away)));
    }
  }
  let high = paper.snow.z + slope * far;
  if k > 6 {
    let woods = edge.z - 0.42 - 0.4 * tear - max(high - 500.0, 0.0) / 1200.0;
    colour = mix(colour, mix(WOODS * (0.8 + 0.5 * own), SNOW * 0.7, 0.3 * snowy), smoothstep(-fine, fine, woods));
  }
  if paper.snow.y > 0.5 && k > 7 {
    // (what is steep keeps none: rock shows through)
    let line = paper.snow.x - 250.0 + 1700.0 * smoothstep(0.80, 0.50, land.y) + 420.0 * tear;
    colour = mix(colour, SNOW, smoothstep(-900.0 * fine, 900.0 * fine, high - line));
  }
  // the side turned from the light is cut from a darker paper
  let light = lightWay();
  let turned = dot(land.xyz, light) - 0.62 * max(light.y, 0.0) - 0.05 + 0.05 * tear;
  let dark = 1.0 - smoothstep(-0.8 * fine, 0.8 * fine, turned);
  colour *= mix(vec3f(1.0), select(vec3f(0.84, 0.88, 0.94), vec3f(0.60, 0.68, 0.82), k > 7), dark);
  // the shadow of the sheets before it: tight along their edges, and a little longer on the side away from the light
  let reach = 0.0035 + 0.009 * smoothstep(3.0, 40.0, 60.0 / far);
  let fb = bearingOf(turn - falls.x * reach);
  var over = -1e9;
  for (var j = max(k - 4, 0); j < k; j++) { over = max(over, max(edgeAt(b, j).x, edgeAt(fb, j).x) - slope); }
  var shade = 0.7 * smoothstep(-reach, 0.0, over) * smoothstep(-reach, 0.0, over);
  let wet = waterAt(b, k);
  let in_ = select(0.0, clamp(min(slope - wet.x, wet.y - slope) / soft + 0.5, 0.0, 1.0), wet.y > wet.x);
  if k <= 2 && snowy < 0.5 && slope < -0.08 {
    let f = flowerAt(turn, slope, soft);
    colour = mix(colour, f.rgb, f.a);
  }
  // water is cut out of the land, with the blue lying under
  colour = mix(colour, paper.water.rgb, in_);
  shade = max(shade, 0.6 * in_ * (1.0 - smoothstep(0.0, 0.6 * reach, wet.y - slope)));
  return shown(sheetLit(colour * grainOf(vec2f(turn, slope)), shade, way * far * AIR));
}
struct Found { k: i32, share: f32, next: i32 }
/** the nearest sheet here, how much of it covers the place, and the one behind it; -1: the sky */
fn found(turn: f32, slope: f32, b: Bearing, soft: f32) -> Found {
  var out = Found(-1, 0.0, -1);
  for (var k = 0; k < SHEETS; k++) {
    let share = covers(slope, edgeAt(b, k), soft);
    if share <= 0.0 { continue; }
    if out.k < 0 {
      out.k = k;
      out.share = share;
      if share >= 1.0 { break; }
    } else if share > 0.5 { out.next = k; break; }
  }
  return out;
}
struct Laid { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }
fn turnOf(way: vec3f) -> f32 { return atan2(way.x, way.z) + select(0.0, TURN, way.x < 0.0); }
/** first, where no sky will show: 0 there and 1 elsewhere, as the picture's own mask has it (depth.js) */
@fragment fn mask_fs(@builtin(position) p: vec4f) -> Laid {
  let way = rayOf(p.xy);
  let level = max(length(way.xz), 1e-4);
  let slope = way.y / level;
  let turn = turnOf(way);
  let b = bearingOf(turn);
  for (var k = SHEETS - 1; k >= 0; k--) {
    if edgeAt(b, k).x - slope > 2.0 * pixelSize() / (level * level) { return Laid(vec4f(0.0), 0.0); }
  }
  return Laid(vec4f(0.0), 1.0);
}
@fragment fn land_fs(@builtin(position) p: vec4f) -> Laid {
  let way = rayOf(p.xy);
  let level = max(length(way.xz), 1e-4);
  let slope = way.y / level;
  let turn = turnOf(way);
  let b = bearingOf(turn);
  let soft = pixelSize() / (level * level);
  let f = found(turn, slope, b, soft);
  if f.k < 0 { return Laid(vec4f(0.0), 1.0); }
  let falls = fallsFrom(way);
  var colour = sheetAt(way, turn, slope, b, f.k, soft, falls);
  var share = f.share;
  if share < 1.0 && f.next >= 0 {
    colour = mix(sheetAt(way, turn, slope, b, f.next, soft, falls), colour, share);
    share = 1.0;
  }
  let k = select(f.k, f.next, f.share < 0.5 && f.next >= 0);
  // (one depth for the whole sheet: a form is before it or behind it, never half of each)
  let d = ENDS[k];
  return Laid(vec4f(colour * share, share), select(1.0, d / (d + 50.0), share > 0.5));
}`;

/** steps up a standing sheet, by which it bends */
export const STEPS = 8;
/** how many times higher and wider than its form a sheet is drawn, so that its shadow has room */
const ROOM = 1.3;
export const CARD_NUMBERS = 20;
export const CARD_WGSL = (
  /** @type {any} */ materials,
  /** @type {readonly string[]} */ programs,
) => /* wgsl */ `${PAPER(materials)}
${SOLID_PAINTED_WGSL(programs)}
// foot: from the Eye, east, up and north; half: its picture's half width, tall: its height; crown: how high its crown begins,
// a share; bends: how much the wind moves it; layer: which picture;
// trunk: its trunk's half width, a share of the picture's; depth: its place between the land's sheets, metres
struct Card { foot: vec3f, half: f32, tall: f32, crown: f32, bends: f32, layer: f32, kind: f32, chance: f32, trunk: f32, depth: f32, skin: vec4f, clothes: vec4f }
@group(1) @binding(0) var<storage, read> cards: array<Card>;
@group(1) @binding(1) var cuts: texture_2d_array<f32>;
@group(1) @binding(2) var smoothly: sampler;
@group(1) @binding(3) var edges: texture_2d<f32>;
struct Corner { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) at: vec3f, @location(2) @interpolate(flat) number: u32,
  @location(3) @interpolate(flat) falls: vec2f }
@vertex fn card_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Corner {
  let card = cards[number];
  let c = vec2f(select(1.0, -1.0, (id & 1u) == 0u) * ${ROOM}, f32(id >> 1u) / ${STEPS}.0 * ${2 * ROOM - 1} - ${(ROOM - 1).toFixed(2)});
  let away = normalize(card.foot.xz);
  let across = vec3f(away.y, 0.0, -away.x);
  let up = max(c.y, 0.0);
  let push = dot(windAt(card.foot, 2.0), across);
  let sway = card.bends * card.tall * up * up * (0.004 * push + 0.006 * sin(1.3 * clock() + 20.0 * card.chance) * min(abs(push), 6.0) / 6.0);
  let at = card.foot + across * (c.x * card.half + sway) + vec3f(0.0, c.y * card.tall, 0.0);
  // (a corner past the seam of a view all round falls on the sheet's own middle, and never goes across the picture: rocks.js)
  let middle = clipOf(card.foot + vec3f(0.0, 0.5 * card.tall, 0.0));
  var clip = clipOf(at);
  if clip.z > 1.0 || abs(clip.x - middle.x) * view[3].x * pixelSize() > 3.14159 { clip = middle; }
  clip.z = card.depth / (card.depth + 50.0);
  return Corner(clip, vec2f(0.5 + 0.5 * c.x, 1.0 - c.y), at, number, fallsFrom(card.foot));
}
fn cut(uv: vec2f, layer: i32, level: f32) -> vec4f {
  // (nothing is past a picture's edge: its last pixels must not go on for ever)
  let inside = all(uv >= vec2f(0.0)) && all(uv <= vec2f(1.0));
  return textureSampleLevel(cuts, smoothly, uv, layer, level) * f32(inside);
}
/** how much of the form is round a place, 0 to 1, as wide a look as scissors turn in */
fn formed(uv: vec2f, layer: i32, level: f32) -> f32 {
  if any(uv < vec2f(-0.15)) || any(uv > vec2f(1.15)) { return 0.0; }
  let d = exp2(level) / f32(textureDimensions(cuts).x) * 0.55;
  return 0.25 * (cut(uv + vec2f(d, d), layer, level).a + cut(uv + vec2f(-d, d), layer, level).a
    + cut(uv + vec2f(d, -d), layer, level).a + cut(uv - vec2f(d, d), layer, level).a);
}
/** the mean colour of what is there, as it was before any light (its picture keeps the root of it) */
fn meanOf(uv: vec2f, layer: i32, level: f32) -> vec3f {
  let c = cut(uv, layer, level);
  let root = c.rgb / max(c.a, 0.02);
  return root * root;
}
/** a look at a picture as fine as one of 128 a side has at a level */
fn levelOf(level: f32) -> f32 { return log2(f32(textureDimensions(cuts).x) / 128.0) + level; }
/** how far inside its outline a place is, over 0 in it: a crown, all it is with no hole in it, and a trunk (y) */
fn outlined(uv: vec2f, card: Card) -> vec2f {
  let layer = i32(card.layer);
  if card.kind > 0.5 { return vec2f(formed(uv, layer, levelOf(select(1.0, 0.0, card.kind > 1.5))) - 0.5, -1.0); }
  let up = 1.0 - uv.y;
  // (a low plant is a clump; a tree keeps its boughs, but not their twigs)
  let low = card.trunk <= 0.0;
  let boughs = formed(uv, layer, levelOf(select(1.4, 2.6, low))) - select(0.42, 0.30, low);
  let whole_ = formed(uv, layer, levelOf(3.4)) - select(0.40, 0.34, low);
  // (a bough that stands apart from the rest is left out)
  var crown = max(min(boughs, whole_ + 0.2), whole_);
  var trunk = -1.0;
  if !low {
    let aside = 2.0 * (uv.x - 0.5);
    crown = min(crown, (up - 0.7 * card.crown - 0.02 - 0.16 * aside * aside) * 6.0);
    let wide = card.trunk * (1.0 - 0.6 * up) * (1.0 + 0.7 * exp(-up * 28.0));
    trunk = min((wide - abs(uv.x - 0.5)) * 6.0, min(up, card.crown + 0.3 - up) * 6.0);
  }
  return vec2f(crown, trunk);
}
/** the form itself: closed, and flat but for the darker paper on the side turned from the light */
@fragment fn card_fs(c: Corner) -> @location(0) vec4f {
  let card = cards[c.number];
  let layer = i32(card.layer);
  let in_ = outlined(c.uv, card);
  let soft = max(fwidth(in_), vec2f(0.003));
  let shares = clamp(in_ / soft + 0.5, vec2f(0.0), vec2f(1.0));
  let share = max(shares.x, shares.y);
  let marked = cut(c.uv, layer, levelOf(0.0));
  let skin = marked.r / max(marked.a, 0.02) - 0.5;
  let skinSoft = max(fwidth(skin), 0.02);
  let face = cut(c.uv, layer, levelOf(2.6));
  let light = lightWay();
  let facing = normalize(face.rgb / max(face.a, 0.02) * 2.0 - 1.0 + vec3f(0.0, 1e-3, 0.0));
  let turned = dot(facing, light) - 0.55 * max(light.y, 0.0);
  let turnedSoft = max(fwidth(turned), 0.004);
  if share <= 0.0 { return vec4f(0.0); }
  var colour: vec3f;
  var glow = vec3f(0.0);
  // what is near is dark, and what is far pale, as the land's sheets are
  let far = length(c.at);
  let tone = mix(0.72, 1.2, smoothstep(6.0, 160.0, far));
  if card.kind < 0.5 {
    let crown = snowedOn(meanOf(vec2f(0.5, 0.45), layer, levelOf(7.0)) * tone * (0.85 + 0.4 * card.chance), 0.75, card.chance);
    let trunk = meanOf(vec2f(0.5, 1.0 - max(0.4 * card.crown, 0.02)), layer, levelOf(2.0)) * tone;
    colour = mix(trunk, crown, shares.x);
  } else {
    // what each is of, asked of its own matter at this spot (painted.ts)
    let place = vec3f((c.uv.x - 0.5) * 2.0 * card.half, (1.0 - c.uv.y) * card.tall, 0.0);
    let finest = pixelSize() * far;
    let its = solidAt(card.clothes.w, card.clothes.rgb, card.tall, place, 0.6, card.chance, finest);
    colour = its.tint;
    glow = its.glow;
    if card.kind > 1.5 {
      let bare = solidAt(card.skin.w, card.skin.rgb, card.tall, place, 0.6, card.chance, finest);
      let part = clamp(skin / skinSoft + 0.5, 0.0, 1.0);
      colour = mix(colour, bare.tint, part);
      glow = mix(glow, bare.glow, part);
    } else {
      colour = snowedOn(colour * tone * 1.25, 0.6, card.chance);
      colour *= mix(vec3f(0.66, 0.70, 0.80), vec3f(1.0), clamp(turned / turnedSoft + 0.5, 0.0, 1.0));
    }
  }
  let way = normalize(c.at);
  let lit = sheetLit(colour * grainOf(vec2f(atan2(way.x, way.z), way.y)), 0.0, c.at * AIR);
  return vec4f(glowing(lit, glow).rgb * share, share);
}
/** Its shadow: the same outline a little further from the light. It is laid by multiplying (paper.js), on what the picture's
 * alpha says is a form, or on near land. The sky, and mountains far behind, take none. */
@fragment fn shadow_fs(c: Corner) -> @location(0) vec4f {
  let card = cards[c.number];
  let size = vec2f(2.0 * card.half, card.tall);
  let long = min(0.03 * max(card.tall, card.half), 0.02 * length(card.foot) + 0.05);
  let in_ = outlined(c.uv - c.falls * vec2f(1.0, -1.0) * long / size, card);
  let shade = 0.45 * smoothstep(-0.10, 0.06, max(in_.x, in_.y));
  let way = normalize(c.at);
  let turn = fract(atan2(way.x, way.z) / TURN) * f32(ROUND);
  let ground = textureLoad(edges, vec2i(i32(turn) % ROUND, SHEETS), 0).x > way.y / max(length(way.xz), 1e-4);
  return vec4f(vec3f(1.0 - shade), select(shade, 0.0, ground));
}
@fragment fn depth_fs(c: Corner) -> @location(0) vec4f {
  let in_ = outlined(c.uv, cards[c.number]);
  if max(in_.x, in_.y) < 0.0 { discard; }
  return vec4f(0.0);
}`;
