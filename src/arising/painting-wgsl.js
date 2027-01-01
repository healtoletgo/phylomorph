// @ts-check
// How the sheets of cut paper look (painting.js): the land's, mountains too, all in one program for the whole picture; crowns;
// the planes that rocks are cut into (painting-pieces.js); and trunks and people. One brush goes over all of it, from one tile of
// strokes (painting-tooth.js).
import { SOLID_PAINTED_WGSL } from './painted.ts';
import { ENDS, FACE_HIGH, FACE_LOW, FACE_ROUND, FACE_TOP, HILLS, NARROWS, ROUND, SHEETS } from './painting-cut.js';
import { ACROSS } from './painting-ground.js';
import { ROWS } from './painting-pieces.js';
import { TILES, TOOTH } from './painting-tooth.js';
import { PLACES } from './plant-looks.ts';
import { RING } from './ring.js';

/** what both share @param {typeof import('./shape.js').estuary.materials} materials */
const PAPER = (materials) => {
  const vec = (/** @type {number[]} */ c) => `vec3f(${c.map((x) => x.toFixed(4)).join(', ')})`;
  return /* wgsl */ `${RING}
@group(1) @binding(7) var<uniform> ring: Ring;
/** The light of the ring that runs out from a touch, on a colour. What is bright already, as snow by day, turns to honey and keeps its strokes */
fn ringed(colour: vec3f, much: f32) -> vec3f {
  let lit = colour * (1.0 + ringLight(much, ring));
  let top = max(lit.r, max(lit.g, lit.b));
  if top <= 1.0 { return lit; }
  return mix(lit / top, colour * vec3f(1.06, 0.90, 0.60), min(1.1 * (top - 1.0), 0.85));
}
// the snow line, whether there is any, the Eye's height over the sea; the river's colour
struct Paper { snow: vec4f, water: vec4f }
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
const FACE_TOP = ${FACE_TOP};
fn rowOf(up: f32) -> f32 { return up / (abs(up) + ${NARROWS}); }
/** the light on a sheet, which all of a picture's sheets share: what comes from the sun or the moon, and from the sky */
/** (honey in the light, violet in the shade, over all of it alike) */
fn direct_() -> vec3f { return direct_evaluate(vec3f(0.0)) * vec3f(0.66, 0.60, 0.50); }
/** How much of the sun's or the moon's light reaches a paper, 0 to 1, by how it is turned to it: with more between light and shade than
 * there really is, as one paints */
fn metBy(faces_: vec3f, light: vec3f) -> f32 { return eased(dot(faces_, light)); }
fn eased(met: f32) -> f32 { return smoothstep(-0.30, 0.95, met); }
const SHADED = 0.12;
const SUNNY = 1.45;
fn litShare(met: f32) -> f32 { return mix(SHADED, SUNNY, met); }
/** a few values of paint in place of a smooth run from one to the next. soft: how wide the border of two is, a share of a step */
fn stepped(x: f32, steps: f32, soft: f32) -> f32 {
  let on = clamp(x, 0.0, 1.0) * steps;
  let low = floor(on);
  return (low + smoothstep(0.5 - soft, 0.5 + soft, on - low)) / steps;
}
/** the sky's light, as the shade is painted */
fn fill_() -> vec3f { return fill_evaluate(vec3f(0.0, 0.8, 0.6)) * vec3f(1.56, 1.32, 1.24); }
/** What is far is painted plainer: its grain is fainter */
fn plainer(far: f32) -> f32 { return mix(1.0, 0.25, smoothstep(2.0, 8.0, log(max(far, 1.0)))); }
/** the paper they are painted on, its rough side up (painting-tooth.js): one tile, over and over, fixed to the directions one looks in */
@group(1) @binding(8) var tooth: texture_2d<f32>;
@group(1) @binding(9) var tiled: sampler;
const TILED = ${TILES}.0 / TURN;
fn toothAt(on: vec2f) -> vec4f { return textureSampleLevel(tooth, tiled, on * TILED, max(log2(pixelSize() * TILED * ${TOOTH}.0), 0.0)); }
/** One brush's strokes, small and broad, -0.5 to 0.5. The tile's all run along its x: who asks says which way that is on the form.
 * p: a place along the strokes and across them, in tiles */
fn strokesAt(p: vec2f, level: f32) -> vec2f {
  return vec2f(textureSampleLevel(tooth, tiled, p, max(level, 0.0)).y, textureSampleLevel(tooth, tiled, 0.5 * p + 0.37, max(level - 1.0, 0.0)).y) - 0.5;
}
/** how much of the tile's detail a pixel can hold, by tiles to a whole round */
fn levelOf(tiles: f32) -> f32 { return log2(pixelSize() * tiles / TURN * ${TOOTH}.0) - 0.4; }
/** What the brush does to every colour in the picture: its strokes, the paper's grain, and a colour that is now a little warmer and now a
 * little cooler. on: where one looks */
fn brushed(on: vec2f, far: f32, strokes: vec2f) -> vec3f {
  let broad = broadAt(on);
  let much = 1.0 + plainer(far) * (0.03 * (toothAt(on).x - 0.5) + 0.12 * strokes.x) + mix(0.55, 1.0, plainer(far)) * (0.16 * strokes.y + 0.14 * (broad.z - 0.5));
  return much * mix(vec3f(0.95, 0.99, 1.07), vec3f(1.05, 1.01, 0.92), smoothstep(0.2, 0.8, broad.w + 0.5 * strokes.y));
}
/** the same paper, its marks two and a half times as large (six tiles to a whole round: it must meet itself) */
fn broadAt(on: vec2f) -> vec4f {
  return textureSampleLevel(tooth, tiled, 0.4 * TILED * on + 0.37, max(log2(0.4 * pixelSize() * TILED * ${TOOTH}.0), 0.0));
}
/** the lines that the brush's bristles leave along its strokes: -0.5 to 0.5 */
fn bristlesAt(p: vec2f) -> f32 { return textureSampleLevel(tooth, tiled, p * vec2f(0.2, 2.2), 0.0).y - 0.5; }
/** strokes that go straight up what stands there */
fn upward(on: vec2f) -> vec2f { return vec2f(20.0 * on.y, 40.0 * on.x) / TURN; }
/** a place in the directions one looks in, near another so that it never goes round past it */
fn lookedAt(at: vec3f, by: vec3f) -> vec2f {
  let turn = atan2(by.x, by.z);
  let off = atan2(at.x * by.z - at.z * by.x, at.x * by.x + at.z * by.z);
  return vec2f(turn + off, at.y / max(length(at.xz), 1e-4));
}
`;
};

export const LAND_WGSL = (/** @type {any} */ materials) => /* wgsl */ `${PAPER(materials)}
@group(1) @binding(0) var edges: texture_2d<f32>;
@group(1) @binding(1) var waters: texture_2d<f32>;
@group(1) @binding(2) var<uniform> paper: Paper;
@group(1) @binding(3) var faces: texture_2d<f32>;
const NEAR = ${HILLS};
struct Whole { @builtin(position) p: vec4f, @location(0) @interpolate(flat) direct: vec3f, @location(1) @interpolate(flat) fill: vec3f,
  @location(2) @interpolate(flat) light: vec3f }
@vertex fn whole(@builtin(vertex_index) i: u32) -> Whole {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return Whole(vec4f(xy[i], 0, 1), direct_(), fill_(), lightWay());
}
struct Bearing { a: i32, b: i32, share: f32 }
fn bearingOf(turn: f32) -> Bearing {
  let c = fract(turn / TURN) * f32(ROUND);
  let a = i32(floor(c)) % ROUND;
  return Bearing(a, (a + 1) % ROUND, fract(c));
}
fn edgeAt(b: Bearing, k: i32) -> vec4f { return mix(textureLoad(edges, vec2i(b.a, k), 0), textureLoad(edges, vec2i(b.b, k), 0), b.share); }
fn waterAt(b: Bearing, k: i32) -> vec2f { return mix(textureLoad(waters, vec2i(b.a, k), 0).xy, textureLoad(waters, vec2i(b.b, k), 0).xy, b.share); }
/** how much of a sheet covers a place */
fn covers(slope: f32, edge: vec4f, soft: f32) -> f32 { return clamp((edge.x - slope) / soft + 0.5, 0.0, 1.0); }
/** which way a sheet's land faces there, broadly (xyz), and how far off it is, metres (w): never that of another before or behind it */
fn facingAt(turn: f32, slope: f32, k: i32, b: Bearing) -> vec4f {
  let top = edgeAt(b, k).x;
  let up = min(rowOf(atan(slope)), rowOf(atan(top)) - 1.2 * (rowOf(FACE_TOP) - rowOf(FACE_LOW)) / FACE_SIZE.y);
  let p = vec2f(fract(turn / TURN) * FACE_SIZE.x, (up - rowOf(FACE_LOW)) / (rowOf(FACE_TOP) - rowOf(FACE_LOW)) * FACE_SIZE.y) - 0.5;
  // (where this sheet begins and ends at this bearing)
  let lies = vec2f(select(0.0, edgeAt(b, max(k - 1, 0)).y, k > 0), edgeAt(b, k).y);
  let own = log(lies * select(vec2f(0.92, 1.08), vec2f(0.75, 1.3), k >= NEAR) + 1.0);
  var sum = vec4f(0.0);
  var most = 0.0;
  // (just over the edge of what is before it, none here is its own yet: a little higher or lower, some is)
  for (var n = 0; n < 24 && most < 1e-3; n++) {
    let a = floor(p) + vec2f(0.0, f32(select(-(n + 1) / 2, n / 2, (n & 1) == 0)));
    let f = p - floor(p);
    for (var i = 0; i < 4; i++) {
      let o = vec2i(i & 1, i >> 1u);
      let at = vec2i((i32(a.x) + o.x + i32(FACE_SIZE.x)) % i32(FACE_SIZE.x), clamp(i32(a.y) + o.y, 0, i32(FACE_SIZE.y) - 1));
      let one = textureLoad(faces, at, 0);
      let mine = select(1e-6, 1.0, one.w > own.x && one.w < own.y) * step(0.001, one.w);
      let share = max(mix(1.0 - f.x, f.x, f32(o.x)) * mix(1.0 - f.y, f.y, f32(o.y)), 2e-3) * mine;
      sum += one * share;
      most += share;
    }
  }
  if most <= 0.0 { return vec4f(0.0, 1.0, 0.0, mix(lies.x, lies.y, 0.5)); }
  return vec4f(sum.xyz / most, exp(sum.w / most) - 1.0);
}
/** How much of the ring is on a sheet's land or water there. Its distance is a mean over the cells of the facings round it, each for less
 * the further it is from there, and nothing at two and a half: so it has no step from cell to cell. Only what lies about as far off
 * as this sheet counts: a ridge keeps the light of what is behind it from itself. */
fn ringOn(way: vec3f, turn: f32, slope: f32, k: i32, b: Bearing) -> f32 {
  if ring.strong <= 0.0 { return 0.0; }
  let p = vec2f(fract(turn / TURN) * FACE_SIZE.x, (rowOf(atan(slope)) - rowOf(FACE_LOW)) / (rowOf(FACE_TOP) - rowOf(FACE_LOW)) * FACE_SIZE.y) - 0.5;
  let lies = vec2f(select(0.0, edgeAt(b, max(k - 1, 0)).y, k > 0), edgeAt(b, k).y);
  let own = log(lies + 1.0);
  // (where no cell is this sheet's: the middle of it)
  var sum = vec2f(0.5 * (own.x + own.y), 1.0) * 1e-4;
  for (var i = 0; i < 36; i++) {
    let at = vec2i(floor(p)) + vec2i(i % 6, i / 6) - 2;
    let one = textureLoad(faces, vec2i((at.x + i32(FACE_SIZE.x)) % i32(FACE_SIZE.x), clamp(at.y, 0, i32(FACE_SIZE.y) - 1)), 0).w;
    let near = max(1.0 - dot(vec2f(at) - p, vec2f(at) - p) / 6.25, 0.0);
    let beyond = max(max(own.x - one, one - own.y), 0.0);
    sum += vec2f(one, 1.0) * near * near * (1.0 - smoothstep(0.05, 0.25, beyond));
  }
  return ringAt(way / max(length(way.xz), 1e-4) * clamp(exp(sum.x / sum.y) - 1.0, lies.x, lies.y), ring);
}
const WAYS = 8.0;
/** strokes that run one of the eight ways there are (a whole even number of tiles to a round, so that they meet) */
fn runningAt(on: vec2f, way: f32) -> vec2f {
  let angle = way * 0.5 * TURN / WAYS;
  let tiles = vec2f(20.0 * cos(angle), -40.0 * sin(angle));
  let p = 2.0 * round(0.5 * tiles) * on.x + vec2f(20.0 * sin(angle), 40.0 * cos(angle)) * on.y;
  return strokesAt(p / TURN + 0.29 * way, levelOf(34.0));
}
/** Strokes that run down a mountain's side, as one sees it from here: of the eight ways, the two nearest to that */
fn downhill(on: vec2f, faces_: vec3f) -> vec2f {
  let out_ = vec2f(sin(on.x), cos(on.x));
  let falls = vec3f(faces_.x * faces_.y, faces_.y * faces_.y - 1.0, faces_.z * faces_.y);
  let seen = vec2f(dot(falls.xz, vec2f(out_.y, -out_.x)), falls.y - on.y * dot(falls.xz, out_) - 1e-4);
  let way = fract(atan2(seen.y, seen.x) / (0.5 * TURN)) * WAYS;
  let low = floor(way);
  return mix(runningAt(on, low % WAYS), runningAt(on, (low + 1.0) % WAYS), smoothstep(0.3, 0.7, way - low));
}
/** the colour of a sheet at a place, once its neighbours' shadow on it is known */
fn sheetAt(way: vec3f, turn: f32, slope: f32, b: Bearing, k: i32, soft: f32, lit: Whole, land: vec4f) -> vec3f {
  let far = edgeAt(b, k).y;
  let snowy = step(0.5, seasonNow().snow);
  let level = max(length(way.xz), 1e-4);
  let out_ = clamp(land.w, select(0.0, ENDS[max(k - 1, 0)], k > 0), ENDS[k]);
  // (the brush goes along the meadow, over each rise as its edge does)
  let laid = vec2f(10.0 * turn / TURN, 4.6 * (atan(slope) - 0.45 * atan(edgeAt(b, k).x)) + 0.31 * f32(k));
  let brush = strokesAt(laid, levelOf(18.0));
  let ragged = 0.5 * (brush.x + brush.y);
  // Long strokes of paint, far wider than they are deep: olive, sage and ochre. (By the way one looks and how far off: as broad to
  // the Eye near by as far away)
  let strokes = textureSampleLevel(tooth, tiled, vec2f(turn * 2.0 / TURN, 0.32 * log(out_ + 1.0) + 0.37 * f32(k)), 1.0);
  let patches = strokes.z - 0.5 + 0.04 * ragged;
  let other = strokes.w - 0.5 + 0.04 * ragged;
  // the near sheets are dark and the far ones pale, each a step from the next
  let step_ = mix(0.72, 1.10, min(f32(k) / 4.0, 1.0)) * (0.92 + 0.16 * f32(k & 1));
  var tint = mix(vec3f(1.04, 0.96, 0.78), vec3f(0.96, 0.95, 0.86), smoothstep(-0.16, 0.16, patches));
  tint = mix(tint, vec3f(1.10, 0.99, 0.78), smoothstep(0.0, 0.24, other));
  tint *= mix(0.90, 1.0, smoothstep(-0.22, 0.0, other));
  var colour = mix(mix(vec3f(dot(MEADOW, vec3f(0.3, 0.6, 0.1))), MEADOW, 0.84) * view[7].xyz * step_ * tint * vec3f(0.95, 1.0, 1.04), SNOW * step_ * (0.94 + 0.06 * tint.y), snowy);
  // (gentle land leans little, and is shaded as if it leant more; level ground has the same light whatever the hour)
  let leans = 0.43 + 2.1 * (dot(land.xyz, lit.light) - max(lit.light.y, 0.0));
  var share = litShare(eased(leans));
  // What stands on the land, the land itself and the clouds keep the light from it: the scene's own map of that (shadow.js).
  // (Little rises of the ground lay no shade, nor does the ground's own unevenness far off.)
  var past = smoothstep(0.12, 0.88, groundPast(way / level * out_, 0.03 + 0.008 * out_) + 0.10 * ragged);
  // water is cut out of the land, with the blue lying under
  let wet = waterAt(b, k);
  if wet.y > wet.x {
    let in_ = clamp(min(slope - wet.x, wet.y - slope) / soft + 0.5, 0.0, 1.0);
    colour = mix(colour, paper.water.rgb * mix(0.88, 1.03, smoothstep(-0.02, 0.02, patches)), in_);
    share = mix(share, 1.0, in_);
    past = mix(past, 1.0, 0.75 * in_);
  }
  let light = lit.direct * share * mix(0.26, 1.0, past) + 1.2 * lit.fill;
  let lit_ = shown(weathered(colour * brushed(vec2f(turn * 2.0 / 3.0, 1.6 * slope), out_, 0.85 * brush) * light, way * far));
  return ringed(lit_, ringOn(way, turn, slope, k, b));
}
/** Hills and mountains are washes: broad light, by how the land lies there, and the air before them. */
fn rangeAt(way: vec3f, turn: f32, slope: f32, b: Bearing, k: i32, lit: Whole, land: vec4f) -> vec3f {
  let snowy = step(0.5, seasonNow().snow);
  let on = vec2f(turn, slope);
  let broad = broadAt(on + 0.1 * f32(k));
  let brush = downhill(on, land.xyz);
  let high = paper.snow.z + slope * land.w;
  // (snow and bare rock are two tones of one paper up there: it is the light that draws the mountains)
  let white = SNOW * mix(vec3f(1.0, 0.97, 0.98), vec3f(1.26, 1.10, 0.76), smoothstep(0.05, 0.6, dot(lit.direct, vec3f(0.33))));
  var colour = mix(ROCK * vec3f(0.84, 0.70, 0.78), white * vec3f(0.88, 0.80, 0.86), 0.82);
  var plain = 0.15;
  if k == NEAR {
    let woods = smoothstep(0.30, 0.55, edgeAt(b, k).z - 0.4 * (broad.w - 0.5) - max(high - 500.0, 0.0) / 1200.0);
    colour = mix(colour, mix(WOODS, SNOW * 0.7, 0.3 * snowy), 0.5 * woods);
  }
  if paper.snow.y > 0.5 {
    let line = paper.snow.x - 350.0 + 1300.0 * smoothstep(0.80, 0.50, land.y) + 700.0 * (broad.z - 0.5) + 500.0 * brush.y;
    let snow = smoothstep(-450.0, 450.0, high - line);
    colour = mix(colour, white, snow);
    plain = mix(plain, 0.06, snow);
  }
  // (as much light as level land has is the middle of it: what leans to the light is over that, and what leans away under)
  let bolder = normalize(vec3f(2.0 * land.x, land.y, 2.0 * land.z));
  let leans = dot(bolder, lit.light) - 0.62 * max(lit.light.y, 0.0);
  let share = smoothstep(0.14, 0.58, 0.37 + 1.6 * leans + 0.12 * (broad.z - 0.5) + 0.26 * brush.y + 0.14 * brush.x);
  // (their shade is a violet paper: as red as it is green, however blue the sky's light is)
  // (the shade has its own light and dark: more of the sky's light where it leans to the side that the sun is on)
  let round = 1.0 + 0.18 * brush.y + 0.14 * brush.x + 0.42 * clamp(dot(bolder.xz, normalize(lit.light.xz + vec2f(1e-4, 0.0))), -1.0, 1.0);
  let shade = mix(max(lit.fill, vec3f(0.98, 0.84, 0.98) * lit.fill.b), lit.fill, share) * round;
  // (a near hill is a deeper violet than what is behind it)
  let behind = f32(k - NEAR) / ${SHEETS - 1 - HILLS}.0;
  let honey = mix(lit.direct, dot(lit.direct, vec3f(0.30, 0.59, 0.11)) * vec3f(1.38, 1.03, 0.72), 0.75 * smoothstep(0.05, 0.6, dot(lit.direct, vec3f(0.33))));
  let light = colour * (1.15 * honey * litShare(share) + shade * vec3f(0.97, 0.84, 0.90) * (1.0 - 0.42 * share)) * mix(vec3f(0.50, 0.50, 0.62), vec3f(1.0), smoothstep(0.0, 0.9, behind));
  // (the farther, the plainer: all of it comes nearer to one pale violet)
  let pale = (0.30 * lit.direct + shade) * vec3f(0.60, 0.56, 0.66) * mix(0.80, 1.0, behind);
  let far = ENDS[k];
  let its = mix(light, pale, plain + mix(0.05, 0.14, behind));
  let level = max(length(way.xz), 1e-4);
  let lit_ = shown(weathered(its * brushed(on, far, brush), way / level * (0.6 * far)));
  return ringed(lit_, ringOn(way, turn, slope, k, b));
}
fn paintedAt(way: vec3f, turn: f32, slope: f32, b: Bearing, k: i32, soft: f32, lit: Whole) -> vec3f {
  let land = facingAt(turn, slope, k, b);
  if k >= NEAR { return rangeAt(way, turn, slope, b, k, lit, land); }
  return sheetAt(way, turn, slope, b, k, soft, lit, land);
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
@fragment fn mask_fs(lit: Whole) -> Laid {
  let way = rayOf(lit.p.xy);
  let level = max(length(way.xz), 1e-4);
  // (the last row: the highest of all the sheets)
  let top = edgeAt(bearingOf(turnOf(way)), SHEETS + 1).x;
  return Laid(vec4f(0.0), select(1.0, 0.0, top - way.y / level > 2.0 * pixelSize() / (level * level)));
}
@fragment fn land_fs(lit: Whole) -> Laid {
  let way = rayOf(lit.p.xy);
  let level = max(length(way.xz), 1e-4);
  let slope = way.y / level;
  let turn = turnOf(way);
  let b = bearingOf(turn);
  let soft = pixelSize() / (level * level);
  let f = found(turn, slope, b, soft);
  var colour = vec3f(0.0);
  var share = f.share;
  if f.k >= 0 { colour = paintedAt(way, turn, slope, b, f.k, soft, lit); }
  if share < 1.0 {
    if f.next >= 0 {
      // (the sheet behind it faces its own way)
      colour = mix(paintedAt(way, turn, slope, b, f.next, soft, lit), colour, share);
      share = 1.0;
    } else {
      // the sky is the scene's own, under one thin pale wash by day, so that its blue goes with the rest
      let much = 0.34 * smoothstep(0.05, 0.6, dot(lit.direct, vec3f(0.33)));
      let pale = shown(0.55 * lit.direct + 1.1 * lit.fill) * mix(vec3f(1.0), brushed(vec2f(turn, slope), 3000.0, runningAt(vec2f(turn, slope), 1.0)), 0.5);
      let all = share + much * (1.0 - share);
      let both = colour * share + pale * much * (1.0 - share);
      if f.k < 0 { return Laid(vec4f(both, all), 1.0); }
      return Laid(vec4f(both, all), select(1.0, ENDS[f.k] / (ENDS[f.k] + 50.0), share > 0.5));
    }
  }
  let k = select(f.k, f.next, f.share < 0.5 && f.next >= 0);
  // (one depth for the whole sheet: a form is before it or behind it, never half of each)
  let d = ENDS[k];
  return Laid(vec4f(colour * share, share), select(1.0, d / (d + 50.0), share > 0.5));
}`;

/** where a form lies among the land's sheets */
const LYING = /* wgsl */ `
fn depthAt(metres: f32) -> f32 { return metres / (metres + 50.0); }
/** How much of a touch's ring is at a place on a form. foot: where it stands; on: to the right of that, and up, as it is laid flat; across: how
 * far to the right of its own middle line that is, and half: how far its side is there, metres. It is laid flat and yet is round, so the
 * ring goes round it: what is near its sides is farther away. */
fn ringOver(foot: vec3f, on: vec2f, across: f32, half: f32) -> f32 {
  if ring.strong <= 0.0 { return 0.0; }
  let far = length(foot.xz);
  let away = foot.xz / far;
  let right = vec2f(away.y, -away.x);
  if ring.over <= 0.0 { return ringAt(foot + vec3f(right.x, 0.0, right.y) * on.x, ring); }
  let ahead = max(dot(ring.from_.xz, away), 0.05);
  let began = ring.from_ * far / ahead;
  let off = on - vec2f(dot(began.xz, right), began.y - foot.y);
  let round = sqrt(max(half * half - across * across, 0.0)) - sqrt(max(half * half - (across - off.x) * (across - off.x), 0.0));
  // (and another form is as far from it as it stands)
  return ringAt(ring.from_ + vec3f(off, abs(round) + max(abs(ahead - far) - half, 0.0)), ring);
}
/** a corner's place in the picture. One past the seam of a view all round falls on the sheet's own middle, and never goes
 * across the picture (rocks.js) */
fn cornerOf(at: vec3f, middle_: vec3f, depth: f32) -> vec4f {
  let middle = clipOf(middle_);
  var clip = clipOf(at);
  if clip.z > 1.0 || abs(clip.x - middle.x) * view[3].x * pixelSize() > 3.14159 { clip = middle; }
  clip.z = depthAt(depth);
  return clip;
}
/** the light on a form's whole sheet */
fn litSheet(colour: vec3f, share: f32, at: vec3f) -> vec3f { return shown(weathered(colour * (direct_() * share + fill_()), at)); }
/** what is near is dark, and what is far pale, as the land's sheets are */
fn toneOf(far: f32) -> f32 { return mix(0.80, 1.28, smoothstep(1.6, 5.0, log(max(far, 1.0)))); }
/** each form's own paper, by its chance: some a little yellower and lighter, some bluer and darker */
fn ownPaper(chance: f32) -> vec3f { return mix(vec3f(0.80, 0.90, 1.12), vec3f(1.22, 1.14, 0.88), fract(chance * 7.0)); }
`;

/** One triangle of a rock's planes, from the middle of a plane (c) to one of its sides (a, b), as painting-pieces.js writes them.
 * deep: how far the side is from the middle; lies: -1: nothing is beside it there; which way the plane faces and how warm it is; and
 * the same of its two corners, each the mean of the planes that meet there */
const PIECES = /* wgsl */ `
struct Facet { a: vec2f, b: vec2f, c: vec2f, deep: f32, lies: f32, faces: vec4f, first: vec4f, last: vec4f }
fn cornerIn(facet: Facet, id: u32) -> vec3f {
  return array(vec3f(facet.a, 0.0), vec3f(facet.b, 0.0), vec3f(facet.c, facet.deep))[id % 3u];
}
`;

/** Crowns, rocks and trunks: what stands on the land as flat pieces. */
export const [WOOD_CORNERS, WOOD_NUMBERS, ROCK_NUMBERS] = [2 * PLACES, 12 + 4 * PLACES, 12 + ACROSS];
export const [CROWN_CORNERS, CROWN_NUMBERS, UNDER_NUMBERS] = [2 * ROWS, 16 + 4 * ROWS, 8];
export const FORM_WGSL = (
  /** @type {any} */ materials,
  /** @type {readonly string[]} */ programs,
) => /* wgsl */ `${PAPER(materials)}
${SOLID_PAINTED_WGSL(programs)}
// foot: from the Eye, east, up and north; depth: its place between the land's sheets, metres; what it is of, and in autumn
// each place up it: aside from the foot, up, half its width, and how far up the crown that is, 0 to 1
struct Crown { foot: vec3f, depth: f32, leaf: vec4f, autumn: vec4f, height: f32, chance: f32, a: f32, b: f32, line: array<vec4f, ${ROWS}> }
// a trunk or a limb: its colour; each place along it: aside from the foot, up, and half its width
struct Wood { foot: vec3f, depth: f32, colour: vec4f, height: f32, chance: f32, a: f32, b: f32, line: array<vec4f, ${PLACES}> }
// covers: how high the ground before it comes, at places from its left side to its right, metres over its foot
struct Rock { foot: vec3f, depth: f32, clothes: vec4f, tall: f32, chance: f32, wide: f32, c: f32, covers: array<vec4f, ${ACROSS / 4}> }
@group(1) @binding(0) var<storage, read> crowns: array<Crown>;
@group(1) @binding(1) var<storage, read> facets: array<Facet>;
@group(1) @binding(2) var<storage, read> woods: array<Wood>;
@group(1) @binding(3) var<storage, read> rocks: array<Rock>;
${LYING}${PIECES}
/** a corner of a tree's paper, from how far aside and how far up it is: the wind bends it from its foot */
fn standing(on: vec2f, foot: vec3f, height: f32, chance: f32) -> vec3f {
  let away = normalize(foot.xz);
  let east = vec3f(away.y, 0.0, -away.x);
  let push = dot(windAt(foot, 2.0), east);
  let up = max(on.y / height, 0.0);
  let sway = height * up * up * (0.004 * push + 0.006 * sin(1.3 * clock() + 20.0 * chance) * min(abs(push), 6.0) / 6.0);
  return foot + east * (on.x + sway) + vec3f(0.0, on.y, 0.0);
}
// on: where one looks; across: how far to the right of its middle line it is, and how far its side is there, metres; up: from 0 at its foot to 1;
// and how much wider it gets there; met: how much of the light comes from the right, from over it and from the Eye's side, and the crown's chance; what it is painted with in the
// light, between and in the shade
struct Leafy { @builtin(position) clip: vec4f, @location(0) on: vec3f, @location(1) across: vec4f, @location(2) @interpolate(flat) met: vec4f,
  @location(3) @interpolate(flat) lit: vec3f, @location(4) @interpolate(flat) half: vec3f, @location(5) @interpolate(flat) dark: vec3f,
  @location(6) place: vec2f, @location(7) @interpolate(flat) foot: vec3f }
@vertex fn crown_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Leafy {
  let foot = crowns[number].foot;
  let row = id >> 1u;
  let here = crowns[number].line[row];
  // (how much wider it gets with every metre up: so much its side there faces down)
  let run = crowns[number].line[min(row + 1u, ${ROWS - 1}u)] - crowns[number].line[max(row, 1u) - 1u];
  let widens = clamp(run.z / max(run.y, 1e-4), -3.0, 3.0);
  let side = select(-1.0, 1.0, (id & 1u) == 1u);
  let at = standing(vec2f(here.x + side * here.z, here.y), foot, crowns[number].height, crowns[number].chance);
  let far = length(foot);
  let chance = crowns[number].chance;
  // (an olive paper, not a green one)
  let leaf = mix(crowns[number].leaf.rgb, crowns[number].autumn.rgb, seasonNow().turned);
  let colour = snowedOn(mix(vec3f(dot(leaf, vec3f(0.3, 0.6, 0.1))), leaf, 0.84) * ownPaper(chance) * vec3f(1.00, 0.96, 0.72), 0.75, chance) * toneOf(far);
  let clip = cornerOf(at, foot + vec3f(0.0, 0.5 * crowns[number].height, 0.0), crowns[number].depth);
  let away = normalize(foot.xz);
  let light = lightWay();
  let met = vec4f(dot(light.xz, vec2f(away.y, -away.x)), light.y, -dot(light.xz, away), chance);
  return Leafy(clip, vec3f(lookedAt(at, foot), far), vec4f(side * here.z, here.z, here.w, widens), met,
    litSheet(colour * vec3f(0.94, 1.02, 0.88), 1.85, foot), litSheet(colour, 0.85, foot), litSheet(colour * vec3f(0.94, 1.0, 1.0), 0.34, foot), vec2f(here.x + side * here.z, here.y), foot);
}
/** A crown is round, from side to side and from its foot to its tip, with a few broad swellings of its own. The light that falls on that
 * says what it is painted with. */
@fragment fn crown_fs(e: Leafy) -> @location(0) vec4f {
  let a = clamp(e.across.x / max(e.across.y, 1e-3), -1.0, 1.0);
  let up = e.across.z;
  // (its outline is a little ragged, as leaves are)
  let side = e.across.y * (1.0 - 0.03 * toothAt(e.on.xy).z) - abs(e.across.x);
  let share = clamp(side / max(length(vec2f(dpdx(side), dpdy(side))), 1e-5), 0.0, 1.0);
  // (its swellings and its strokes are places on the crown itself. They go up it and a little round, as its boughs do, and turn away with it)
  let round = asin(a);
  let own = fract(e.met.w * vec2f(13.0, 37.0));
  let swells = textureSampleLevel(tooth, tiled, vec2f(0.26 * (round - 2.6 * up), 0.20 * up) + own, 3.0).zw - 0.5;
  let laid = vec2f(2.3 * up + 0.10 * round, 0.60 * (round - 1.9 * up) + 0.12 * swells.x) + own;
  let brush = strokesAt(laid, log2(max(length(fwidth(laid)) * ${TOOTH}.0, 1.0)) - 0.9);
  let bristles = bristlesAt(laid) * plainer(e.on.z);
  let faces_ = normalize(vec3f(a, -e.across.w, sqrt(1.0 - a * a)) + vec3f(5.5 * swells.x, 2.0 * swells.y, 0.0));
  // (under a crown hardly any light comes)
  let light = dot(faces_, e.met.xyz) + 0.12 * brush.x + 0.16 * brush.y - 0.25 * smoothstep(0.35, 0.0, up);
  let colour = mix(mix(e.dark, e.half, smoothstep(-0.60, 0.10, light)), e.lit, smoothstep(0.0, 0.85, light));
  let lit = ringed(colour * (1.0 + 0.06 * bristles) * brushed(e.on.xy, e.on.z, brush), ringOver(e.foot, e.place, e.across.x, e.across.y));
  return vec4f(lit * share, share);
}

// what lies close under a form, where the sky's light hardly comes: how its ground leans (east, north), half its width, how dark
struct Under { foot: vec3f, depth: f32, leans: vec2f, half: f32, dark: f32 }
@group(1) @binding(4) var<storage, read> unders: array<Under>;
struct Shade { @builtin(position) clip: vec4f, @location(0) on: vec2f, @location(1) @interpolate(flat) colour: vec4f }
@vertex fn under_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Shade {
  let under = unders[number];
  let on = vec2f(select(-1.0, 1.0, (id & 1u) == 1u), select(-1.0, 1.0, id > 1u));
  let away = normalize(under.foot.xz);
  // (it lies a little to the side that the light does not come from)
  let off = (vec2f(away.y, -away.x) * on.x * 1.35 + away * (0.6 * on.y - 0.1) - 0.25 * lightWay().xz) * under.half;
  let at = under.foot + vec3f(off.x, dot(off, under.leans), off.y);
  return Shade(cornerOf(at, under.foot, under.depth), on, vec4f(shown(fill_() * vec3f(0.060, 0.056, 0.064)), under.dark));
}
@fragment fn under_fs(e: Shade) -> @location(0) vec4f {
  let much = e.colour.a * smoothstep(1.0, 0.25, length(e.on));
  return vec4f(e.colour.rgb * much, much);
}

// side: how far inside that side it is, metres; and its shares of the two corners; the plane's own colour, and the two corners'
struct Stone { @builtin(position) clip: vec4f, @location(0) on: vec2f, @location(1) at: vec3f, @location(2) @interpolate(flat) mine: vec3f,
  @location(3) @interpolate(flat) first: vec3f, @location(4) @interpolate(flat) last: vec3f, @location(5) side: vec3f,
  @location(6) @interpolate(flat) lies: f32, @location(7) place: vec2f, @location(8) @interpolate(flat) number: u32 }
@vertex fn rock_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Stone {
  let facet = facets[id / 3u];
  let rock = rocks[number];
  let on = cornerIn(facet, id);
  let away = normalize(rock.foot.xz);
  let at = rock.foot + vec3f(away.y, 0.0, -away.x) * on.x + vec3f(0.0, on.y, 0.0);
  let clip = cornerOf(at, rock.foot + vec3f(0.0, 0.5 * rock.tall, 0.0), rock.depth);
  let ends = array(vec2f(1.0, 0.0), vec2f(0.0, 1.0), vec2f(0.0))[id % 3u];
  return Stone(clip, lookedAt(at, rock.foot), at, stoneLight(facet.faces), stoneLight(facet.first), stoneLight(facet.last),
    vec3f(on.z, ends), facet.lies, on.xy, number);
}
/** each of a rock's planes has its own light, and is of a little warmer or cooler a stone than the next */
fn stoneLight(faces_: vec4f) -> vec3f {
  let own = mix(vec3f(0.92, 0.96, 1.10), vec3f(1.08, 1.01, 0.88), faces_.w);
  return own * (direct_() * 0.95 * litShare(metBy(faces_.xyz, lightWay())) + fill_() * vec3f(1.40, 1.18, 1.08) * (1.0 + 0.45 * faces_.y));
}
/** how high the ground before a rock comes, this far to the right of its middle */
fn coveredTo(number: u32, aside: f32) -> f32 {
  let on = clamp((aside / rocks[number].wide + 0.5) * ${ACROSS}.0 - 0.5, 0.0, ${ACROSS - 1}.0);
  let a = u32(on);
  let b = min(a + 1u, ${ACROSS - 1}u);
  return mix(rocks[number].covers[a >> 2u][a & 3u], rocks[number].covers[b >> 2u][b & 3u], fract(on));
}
@fragment fn rock_fs(c: Stone) -> @location(0) vec4f {
  let rock = rocks[c.number];
  let far = length(c.at);
  let px = pixelSize() * far;
  let over = c.place.y - coveredTo(c.number, c.place.x);
  // what it is of, asked of its own matter at this spot (painted.ts)
  let its = solidAt(rock.clothes.w, rock.clothes.rgb, rock.tall, vec3f(c.place, 0.0), 0.6, rock.chance, px);
  let colour = snowedOn(its.tint * toneOf(far) * vec3f(0.96, 0.90, 0.96), 0.6, rock.chance) * mix(0.72, 1.0, smoothstep(0.0, 0.6, c.place.y / rock.tall));
  let share = select(1.0, clamp(c.side.x / px, 0.0, 1.0), c.lies < 0.0) * clamp(over / px + 0.5, 0.0, 1.0);
  // A plane is its own colour in the middle, and goes by the brush's strokes into what the planes beside it make with it at its corners
  let strokes = broadAt(c.on);
  let in_ = 1.0 - c.side.y - c.side.z + (0.35 * (strokes.y - 0.5) + 0.2 * (strokes.z - 0.5)) * min(4.0 * (c.side.y + c.side.z) * (1.0 - c.side.y - c.side.z), 1.0);
  let light = mix(mix(c.first, c.last, c.side.z / max(c.side.y + c.side.z, 1e-3)), c.mine, smoothstep(0.0, 0.22, in_));
  // (and is hewn: short broad dabs on the stone itself, which cross and so go no one way)
  let spot = c.place * (0.22 / rock.wide) + fract(rock.chance * vec2f(17.0, 43.0));
  let level = log2(max(length(fwidth(spot)) * ${TOOTH}.0, 1.0)) - 0.5;
  let one = strokesAt(vec2f(1.5 * dot(spot, vec2f(0.88, 0.47)), 0.8 * dot(spot, vec2f(-0.47, 0.88))), level);
  let two = strokesAt(vec2f(1.5 * dot(spot, vec2f(0.50, -0.87)), 0.8 * dot(spot, vec2f(0.87, 0.50))) + 0.5, level);
  let hewn = 0.9 * (one.x + two.x);
  let tone = (1.0 + 0.42 * hewn) * mix(vec3f(0.95, 0.98, 1.08), vec3f(1.05, 1.01, 0.92), smoothstep(-0.25, 0.25, hewn));
  let lit = weathered(colour * light * tone * brushed(c.on, far, vec2f(0.3 * hewn)), c.at);
  if share <= 0.0 { discard; }   // (what is under the ground hides nothing)
  return vec4f(ringed(glowing(lit, its.glow).rgb, ringOver(rock.foot, c.place, c.place.x, 0.5 * rock.wide)) * share, share);
}

// on: where one looks; across: how far to its side it is, and how far that side is, metres (their ratio, from -1 to 1, is
// straight over the whole of a paper that narrows); its three flat strips' colours
struct Strip { @builtin(position) clip: vec4f, @location(0) on: vec2f, @location(1) across: vec2f, @location(2) @interpolate(flat) left: vec3f,
  @location(3) @interpolate(flat) middle: vec3f, @location(4) @interpolate(flat) right: vec3f,
  @location(5) place: vec2f, @location(6) @interpolate(flat) foot: vec3f }
@vertex fn wood_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Strip {
  let foot = woods[number].foot;
  let height = woods[number].height;
  let k = i32(id >> 1u);
  let here = woods[number].line[k].xyz;
  let run = woods[number].line[min(k + 1, ${PLACES - 1})].xy - woods[number].line[max(k - 1, 0)].xy;
  let side = select(-1.0, 1.0, (id & 1u) == 1u);
  let aside = normalize(vec2f(run.y, -run.x) + vec2f(1e-5, 0.0)) * side;
  let at = standing(here.xy + aside * here.z, foot, height, woods[number].chance);
  let clip = cornerOf(at, foot + vec3f(0.0, 0.5 * height, 0.0), woods[number].depth);
  let own = woods[number].colour.rgb * toneOf(length(foot)) * vec3f(1.10, 0.92, 0.88);
  return Strip(clip, lookedAt(at, foot), vec2f(side, 1.0) * max(here.z, 1e-4), stripAt(own, foot, -0.8), stripAt(own, foot, -0.05), stripAt(own, foot, 0.8),
    here.xy + aside * here.z, foot);
}
/** (a trunk is round: from side to side it faces from one hand to the other, by way of the Eye) */
fn stripAt(own: vec3f, foot: vec3f, side: f32) -> vec3f {
  let away = normalize(foot.xz);
  let faces_ = vec2f(away.y, -away.x) * side - away * sqrt(1.0 - side * side);
  return litSheet(own, litShare(metBy(vec3f(faces_.x, 0.0, faces_.y), lightWay())), foot);
}
@fragment fn wood_fs(e: Strip) -> @location(0) vec4f {
  let across = e.across.x / max(e.across.y, 1e-5);
  let px = max(fwidth(across), 1e-4);
  let share = clamp((1.0 - abs(across)) / px, 0.0, 1.0);
  let colour = mix(mix(e.left, e.middle, smoothstep(-0.7, -0.1, across)), e.right, smoothstep(0.0, 0.7, across));
  let lit = ringed(colour * brushed(e.on, 10.0, strokesAt(upward(e.on), levelOf(40.0))), ringOver(e.foot, e.place, e.across.x, e.across.y));
  return vec4f(lit * share, share);
}`;

/** steps up a standing sheet, by which it bends as the view does */
export const STEPS = 4;
export const CARD_NUMBERS = 20;
/** People, each cut from their own shape in the scene. */
export const CARD_WGSL = (
  /** @type {any} */ materials,
  /** @type {readonly string[]} */ programs,
) => /* wgsl */ `${PAPER(materials)}
${SOLID_PAINTED_WGSL(programs)}
// foot: from the Eye, east, up and north; half: its picture's half width, tall: its height; layer: which picture;
// depth: its place between the land's sheets, metres
struct Card { foot: vec3f, half: f32, tall: f32, layer: f32, d: f32, chance: f32, depth: f32, a: f32, b: f32, c: f32, skin: vec4f, clothes: vec4f }
@group(1) @binding(0) var<storage, read> cards: array<Card>;
@group(1) @binding(2) var cuts: texture_2d_array<f32>;
@group(1) @binding(3) var smoothly: sampler;
${LYING}
struct Corner { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) at: vec3f, @location(2) @interpolate(flat) number: u32 }
@vertex fn card_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Corner {
  let card = cards[number];
  let c = vec2f(select(1.0, -1.0, (id & 1u) == 0u), f32(id >> 1u) / ${STEPS}.0);
  let away = normalize(card.foot.xz);
  let at = card.foot + vec3f(away.y, 0.0, -away.x) * (c.x * card.half) + vec3f(0.0, c.y * card.tall, 0.0);
  let clip = cornerOf(at, card.foot + vec3f(0.0, 0.5 * card.tall, 0.0), card.depth);
  return Corner(clip, vec2f(0.5 + 0.5 * c.x, 1.0 - c.y), at, number);
}
fn cut(uv: vec2f, layer: i32, level: f32) -> vec4f {
  // (nothing is past a picture's edge: its last pixels must not go on for ever)
  let inside = all(uv >= vec2f(0.0)) && all(uv <= vec2f(1.0));
  return textureSampleLevel(cuts, smoothly, uv, layer, level) * f32(inside);
}
/** the person: closed, and shaded in a few values by which way they face */
@fragment fn card_fs(c: Corner) -> @location(0) vec4f {
  let card = cards[c.number];
  let layer = i32(card.layer);
  let marked = cut(c.uv, layer, 0.0);
  let in_ = marked.a - 0.5;
  let share = clamp(in_ / max(fwidth(in_), 0.003) + 0.5, 0.0, 1.0);
  let skin = marked.r / max(marked.a, 0.02) - 0.5;
  let skinSoft = max(fwidth(skin), 0.02);
  if share <= 0.02 { discard; }
  // (their picture keeps the skin first, then how far they face to the right and up: what one sees of them faces the Eye)
  let round = cut(c.uv, layer, 1.5);
  let on = round.gb / max(round.a, 0.02) * 2.0 - 1.0;
  let away = normalize(card.foot.xz);
  let faces_ = vec3f(away.y, 0.0, -away.x) * on.x + vec3f(0.0, on.y, 0.0) - vec3f(away.x, 0.0, away.y) * sqrt(max(1.0 - dot(on, on), 0.0));
  let met = stepped(metBy(normalize(faces_ + vec3f(0.0, 1e-3, 0.0)), lightWay()), 4.0, 0.34);
  let far = length(c.at);
  // what each is of, asked of its own matter at this spot (painted.ts)
  let place = vec3f((c.uv.x - 0.5) * 2.0 * card.half, (1.0 - c.uv.y) * card.tall, 0.0);
  let finest = pixelSize() * far;
  let its = solidAt(card.clothes.w, card.clothes.rgb, card.tall, place, 0.6, card.chance, finest);
  let bare = solidAt(card.skin.w, card.skin.rgb, card.tall, place, 0.6, card.chance, finest);
  let part = clamp(skin / skinSoft + 0.5, 0.0, 1.0);
  let grain = mix(vec3f(1.0), brushed(lookedAt(c.at, card.foot), far, strokesAt(upward(lookedAt(c.at, card.foot)), levelOf(40.0))), 0.6);
  let lit = weathered(mix(its.tint, bare.tint, part) * grain * (direct_() * litShare(met) + fill_()), c.at);
  let own = glowing(lit, mix(its.glow, bare.glow, part)).rgb;
  return vec4f(ringed(own, ringOver(card.foot, place.xy, place.x, 0.15)) * share, share);
}`;
