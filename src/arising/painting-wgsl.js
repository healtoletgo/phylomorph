// @ts-check
// How the sheets of cut paper look (painting.js): the land's, mountains too, all in one program for the whole picture; crowns;
// the planes that rocks are cut into (painting-pieces.js); and trunks and people. One brush goes over all of it, from one tile of
// strokes (painting-tooth.js).
import { BARK_M, BARK_SIDE } from './bark-wgsl.js';
import { SOLID_PAINTED_WGSL } from './painted.ts';
import { ENDS, FACE_HIGH, FACE_LOW, FACE_ROUND, FACE_TOP, HILLS, NARROWS, ROUND, SHEETS } from './painting-cut.js';
import { ACROSS } from './painting-ground.js';
import { MIRROR_LOW } from './painting-mirrored.js';
import { TILES, TOOTH } from './painting-tooth.js';
import { PLACES } from './plant-looks.ts';

/** what both share @param {import('./layers.js').Scene['materials']} materials */
const PAPER = (materials, group = 1) => {
  const vec = (/** @type {number[]} */ c) => `vec3f(${c.map((x) => x.toFixed(4)).join(', ')})`;
  return /* wgsl */ `
// the snow line, whether there is any, the Eye's height over the sea; the river's colour
// snow: its line, whether it snows, how high the Eye is over the sea; w: how high it is over level land, or 0 where the land has a shape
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
@group(${group}) @binding(8) var tooth: texture_2d<f32>;
@group(${group}) @binding(9) var tiled: sampler;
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
/** chances of a dab, by which one it is */
fn chancesOf(cell: vec2f, seed: f32) -> vec4f {
  var p = fract(vec4f(cell.xyx, seed + cell.y * 0.37) * vec4f(0.1031, 0.1030, 0.0973, 0.1099));
  p += dot(p, p.wzxy + 33.33);
  return fract((p.xxyz + p.yzzw) * p.zywx);
}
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

/** The land's sheets, by the lines that they end in. After them as many lines more: the highest of each sheet and all before it */
const EDGES = (/** @type {number} */ binding, group = 1) => /* wgsl */ `
@group(${group}) @binding(${binding}) var edges: texture_2d<f32>;
fn turnOf(way: vec3f) -> f32 { return atan2(way.x, way.z) + select(0.0, TURN, way.x < 0.0); }
struct Bearing { a: i32, b: i32, share: f32 }
fn bearingOf(turn: f32) -> Bearing {
  let c = fract(turn / TURN) * f32(ROUND);
  let a = i32(floor(c)) % ROUND;
  return Bearing(a, (a + 1) % ROUND, fract(c));
}
fn edgeAt(b: Bearing, k: i32) -> vec4f { return mix(textureLoad(edges, vec2i(b.a, k), 0), textureLoad(edges, vec2i(b.b, k), 0), b.share); }
/** how much of a sheet covers a place */
fn covers(slope: f32, edge: vec4f, soft: f32) -> f32 { return clamp((edge.x - slope) / soft + 0.5, 0.0, 1.0); }
/** how soft an edge is there, a slope */
fn softAt(level: f32) -> f32 { return pixelSize() / (level * level); }
/** how much of a form shows at a pixel over the sheets before it, so many: a hill hides what stands behind it */
fn overLand(pixel: vec2f, before: f32) -> f32 {
  if before < 0.5 { return 1.0; }
  let way = rayOf(pixel);
  let level = max(length(way.xz), 1e-4);
  return 1.0 - covers(way.y / level, edgeAt(bearingOf(turnOf(way)), SHEETS + i32(before) - 1), softAt(level));
}
`;

export const LAND_WGSL = (/** @type {any} */ materials) => /* wgsl */ `${PAPER(materials)}
${EDGES(0)}
@group(1) @binding(1) var waters: texture_2d<f32>;
@group(1) @binding(2) var<uniform> paper: Paper;
@group(1) @binding(3) var faces: texture_2d<f32>;
/** what stands on the land, upside down (painting-mirrored.js) */
@group(1) @binding(4) var standing_: texture_2d<f32>;
@group(1) @binding(5) var colours: texture_2d<f32>;
const NEAR = ${HILLS};
struct Whole { @builtin(position) p: vec4f, @location(0) @interpolate(flat) direct: vec3f, @location(1) @interpolate(flat) fill: vec3f,
  @location(2) @interpolate(flat) light: vec3f }
@vertex fn whole(@builtin(vertex_index) i: u32) -> Whole {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return Whole(vec4f(xy[i], 0, 1), direct_(), fill_(), lightWay());
}
/** from where to where a sheet's water shows, and how high that lies, from the Eye's height */
fn waterAt(b: Bearing, k: i32) -> vec3f { return mix(textureLoad(waters, vec2i(b.a, k), 0).xyz, textureLoad(waters, vec2i(b.b, k), 0).xyz, b.share); }
/** how far off level land is at a slope, metres */
fn levelAt(slope: f32) -> f32 { return paper.snow.w / max(-slope, 1e-5); }
/** which way a sheet's land faces there, broadly (xyz), and how far off it is, metres (w): never that of another before or behind it */
fn facingAt(turn: f32, slope: f32, k: i32, b: Bearing) -> vec4f {
  if paper.snow.w > 0.0 { return vec4f(0.0, 1.0, 0.0, levelAt(slope)); }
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
/** How far off a sheet's land or water is there, metres out: a mean over the cells of the facings round it, each for less the further it is
 * from there, so that it has no step from cell to cell, and for hardly anything where it is of what lies far behind this sheet or before it. */
fn offAt(turn: f32, slope: f32, k: i32, b: Bearing) -> f32 {
  if paper.snow.w > 0.0 { return levelAt(slope); }
  let p = vec2f(fract(turn / TURN) * FACE_SIZE.x, (rowOf(atan(slope)) - rowOf(FACE_LOW)) / (rowOf(FACE_TOP) - rowOf(FACE_LOW)) * FACE_SIZE.y) - 0.5;
  let lies = vec2f(select(0.0, edgeAt(b, max(k - 1, 0)).y, k > 0), edgeAt(b, k).y);
  let own = log(lies + 1.0);
  // (all of them the sky's: where the sheet ends)
  var sum = vec2f(own.y, 1.0) * 1e-9;
  for (var i = 0; i < 16; i++) {
    let at = vec2i(floor(p)) + vec2i(i % 4, i / 4) - 1;
    let one = textureLoad(faces, vec2i((at.x + i32(FACE_SIZE.x)) % i32(FACE_SIZE.x), clamp(at.y, 0, i32(FACE_SIZE.y) - 1)), 0).w;
    let near = max(1.0 - dot(vec2f(at) - p, vec2f(at) - p) / 4.0, 0.0);
    let beyond = max(max(own.x - one, one - own.y), 0.0) / 0.08;
    sum += vec2f(one, 1.0) * near * near * step(0.001, one) / (1.0 + beyond * beyond * beyond * beyond);
  }
  return exp(sum.x / sum.y) - 1.0;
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
/** The bank, over the land's own colour: bare earth in broken strokes here and there, and a dark wet line at the water.
 * over: metres up it from the far water; under: metres down it from the near water; either under 0 where that is not it */
fn bankOn(colour: vec3f, over: f32, under: f32, flicks: vec2f, other: f32, brush: vec2f) -> vec3f {
  let up = select(under, over, over > 0.0);
  if up < 0.0 || up > 1.2 { return colour; }
  let bare = smoothstep(0.0, 0.06, other) * smoothstep(0.34, 0.26, up + 0.3 * brush.y) * step(0.0, over);
  let earth = mix(vec3f(0.33, 0.23, 0.13), vec3f(0.17, 0.13, 0.12), smoothstep(-0.06, 0.06, brush.x));
  let grassy = mix(colour, colour * vec3f(0.50, 0.68, 0.60), smoothstep(0.55, 0.0, up + 0.5 * flicks.y));
  return mix(grassy, earth, bare) * mix(1.0, 0.50, smoothstep(0.12, 0.04, up + 0.15 * brush.x));
}
/** What the water shows at a slope under the horizon: the sky, before it the land, and before that what stands there. level: how high the water
 * lies, from the Eye's height; k: the sheet it is on */
fn mirroredAt(way: vec3f, turn: f32, slope: f32, k: i32, level: f32, lit: Whole) -> vec3f {
  let out_ = normalize(vec3f(way.xz, 0.0).xzy);
  var colour = skyAt(normalize(vec3f(out_.x, max(-slope, 0.03), out_.z)));
  let b = bearingOf(turn);
  let light = lit.direct * 0.8 + 1.2 * lit.fill;
  for (var n = k; n < SHEETS; n++) {
    let edge = edgeAt(b, n);
    // (a place as high as the edge, so far off, is seen in the water so far under the horizon)
    if 2.0 * level / edge.y - slope > edge.x { continue; }
    let hill = mix(MEADOW * view[7].xyz * vec3f(0.50, 0.64, 0.58), ROCK * vec3f(0.95, 0.80, 0.92), smoothstep(4.0, 6.0, f32(n)));
    colour = weathered(hill * light, out_ * edge.y);
    break;
  }
  let row = (rowOf(atan(slope)) - rowOf(${MIRROR_LOW})) / (rowOf(0.0) - rowOf(${MIRROR_LOW}));
  let one = textureSampleLevel(standing_, tiled, vec2f(turn / TURN, clamp(row, 0.005, 0.995)), 0.0);
  return mix(colour, one.rgb * one.rgb / max(one.a * one.a, 1e-3) * light * 0.62, smoothstep(0.35, 0.65, one.a));
}
/** The water: what it mirrors, its own colour, and the brush that lays both in strokes along it. wet: waterAt */
fn riverAt(way: vec3f, turn: f32, slope: f32, k: i32, wet: vec3f, lit: Whole, past: f32) -> vec3f {
  let out_ = wet.z / min(slope, -1e-4);
  // (strokes as long as they look from here, and closer together far off, as the water lies)
  let on = vec2f(9.0 * turn / TURN, 1.15 * log(out_ + 1.0));
  let level = log2(max(length(vec2f(9.0 / TURN, 1.15 / max(-slope, 1e-3))) * pixelSize() * ${TOOTH}.0, 1.0));
  let brush = strokesAt(on, level);
  let wide = textureSampleLevel(tooth, tiled, vec2f(3.0 * turn / TURN, 0.45 * log(out_ + 1.0) + 0.1), 1.0);
  // each stroke takes its colour from a little beside where it lies: the more, the farther from the bank that it mirrors
  let far_ = wet.z / min(wet.y, -1e-4);
  let apart = smoothstep(0.0, 0.5, 1.0 - out_ / max(far_, out_));
  let shifts = mix(0.3, 1.0, apart) * brush;
  let shows = mirroredAt(way, turn + 0.022 * shifts.x + 0.012 * shifts.y, min(slope * (1.0 + 0.07 * shifts.y + 0.05 * shifts.x), -1e-4), k, wet.z, lit);
  // looking down one sees into it, and along it what it mirrors
  let along = 1.0 - clamp(-slope / sqrt(1.0 + slope * slope), 0.0, 1.0);
  let light = lit.direct * mix(0.45, 1.0, past) + 1.2 * lit.fill;
  let shallow = smoothstep(2.6, 0.2, min(out_ - wet.z / wet.x, far_ - out_) + 3.0 * brush.y);
  let deep = paper.water.rgb * mix(vec3f(0.30, 0.46, 0.60), vec3f(0.62, 0.66, 0.44), 0.8 * shallow);
  var colour = mix(deep * light, shows, mix(0.42, 0.90, along * along) * mix(1.0, 0.78, shallow));
  // broken strokes of a warmer and a cooler colour, and here and there one of the sky's brightest
  colour *= mix(vec3f(0.88, 0.96, 1.08), vec3f(1.08, 1.02, 0.95), smoothstep(-0.12, 0.12, brush.y + 0.4 * (wide.w - 0.5)));
  let glint = smoothstep(0.24, 0.32, brush.x + 1.3 * (wide.z - 0.5) - 0.08) * mix(0.3, 1.0, past);
  colour = mix(colour, 0.50 * lit.direct + 1.0 * lit.fill, 0.42 * glint);
  // (dark where it meets a bank, now and then)
  let meets = (wet.y - slope) * far_;
  colour *= mix(1.0, 0.55, smoothstep(0.10, 0.02, meets + 0.3 * max(brush.y + 0.08, 0.0)));
  return shown(weathered(colour * (1.0 + 0.10 * brush.x), way / max(length(way.xz), 1e-4) * out_));
}
/** The land's own colour at a place, its grass and flowers in their season: the scene's, which Realistic's water mirrors (mirror.js) */
fn landColoured(at: vec2f) -> vec3f {
  let size = vec2f(textureDimensions(colours));
  if size.x < 2.0 { return MEADOW * view[7].xyz; }
  let ring = log(1.0 + length(at) / terrainR0) / terrainDu;
  return textureSampleLevel(colours, tiled, vec2f((0.5 * ring + 0.5) / size.x, atan2(-at.y, at.x) / TURN + 0.5 / size.y), 0.0).rgb;
}
/** How much of a colour is flowers: as far as it is from any green */
fn flowering(c: vec3f) -> f32 { return max(max(c.r - 1.25 * c.g, c.b - 0.55 * c.g), 0.0) / max(c.g, 1e-4); }
/** The meadow as it is painted: each stroke has the land's own colour a little beside it, its hues clearer than they are, and near by
 * there are a few marks of one flower each */
fn meadowAt(turn: f32, out_: f32, brush: vec2f) -> vec3f {
  let far = out_ * (1.0 + 0.12 * brush.y + 0.06 * brush.x);
  let round = turn + 0.06 * brush.x;
  let own = landColoured(vec2f(sin(round), cos(round)) * far);
  let blooms = flowering(own);
  let grey = dot(own, vec3f(0.3, 0.6, 0.1));
  // (grass is pale, a little of it straw, and flowers are paler: paint with white in it)
  let passes = smoothstep(0.03, 0.30, blooms + 0.5 * brush.y * step(0.02, blooms)) * mix(0.22, 1.0, smoothstep(7.0, 32.0, out_));
  let pale = grey * mix(vec3f(2.10, 2.00, 1.36), vec3f(2.7, 2.5, 2.8), passes);
  let clear = mix(pale, max(mix(vec3f(grey), own, 1.0 + 1.2 * passes), vec3f(0.0)) * mix(2.05, 2.9, passes), 0.55);
  // (the marks: cells as large to the Eye near by as farther off, each with one or none)
  let p = vec2f(turn * 520.0 / TURN, 15.0 * log(out_ + 1.0));
  let chance = chancesOf(floor(p), 7.0);
  let off = fract(p) - 0.3 - 0.4 * chance.xy;
  // (a short dab, leaning its own way)
  let lean = 0.9 * (chance.z - 0.5);
  let on = vec2f(off.x + lean * off.y, off.y - lean * off.x) / (vec2f(0.30, 0.17) * (0.5 + chance.y) * smoothstep(45.0, 12.0, out_));
  let mark = clamp((1.0 - length(on)) * 0.15 / (pixelSize() * 520.0 / TURN), 0.0, 1.0) * step(chance.w, min(4.0 * blooms, 0.55));
  let petal = max(mix(vec3f(grey), own, 2.2), vec3f(0.0)) * 2.4 + grey * vec3f(2.4, 2.1, 1.9) * chance.z;
  return mix(clear, petal, mark);
}
/** the colour of a sheet at a place, once its neighbours' shadow on it is known */
fn sheetAt(way: vec3f, turn: f32, slope: f32, b: Bearing, k: i32, soft: f32, lit: Whole, land: vec4f) -> vec3f {
  // (level land is one sheet: its tone and its air go by how far off it is there)
  let whole_ = paper.snow.w > 0.0;
  let snowy = step(0.5, seasonNow().snow);
  let level = max(length(way.xz), 1e-4);
  let out_ = select(clamp(land.w, select(0.0, ENDS[max(k - 1, 0)], k > 0), ENDS[k]), land.w, whole_);
  let far = select(edgeAt(b, k).y, out_, whole_);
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
  let sheet = select(f32(k), max(log(out_ / ENDS[0]) / log(ENDS[4] / ENDS[0]) * 4.0, 0.0), whole_);
  let step_ = mix(0.72, 1.10, min(sheet / 4.0, 1.0)) * select(0.92 + 0.16 * f32(k & 1), 1.0, whole_);
  let tint = mix(0.88, 1.06, smoothstep(-0.20, 0.14, other + 0.5 * patches));
  var colour = mix(meadowAt(turn, out_, brush) * step_ * tint * vec3f(1.0, 0.98, 0.94), SNOW * step_ * (0.94 + 0.06 * tint), snowy);
  // (gentle land leans little, and is shaded as if it leant more; level ground has the same light whatever the hour)
  let leans = 0.43 + 2.1 * (dot(land.xyz, lit.light) - max(lit.light.y, 0.0));
  var share = litShare(eased(leans));
  // What stands on the land, the land itself and the clouds keep the light from it: the scene's own map of that (shadow.js).
  // (Little rises of the ground lay no shade, nor does the ground's own unevenness far off.)
  let free = groundPast(way / level * out_, 0.03 + 0.008 * out_);
  // (the brush moves its edge, and never makes it firm)
  var past = clamp(free + 0.4 * ragged * free * (1.0 - free), 0.0, 1.0);
  // water is cut out of the land, with the blue lying under
  let wet = waterAt(b, k);
  var in_ = 0.0;
  if wet.y > wet.x {
    // (grass stands over the near bank in flicks, and here and there over the far one)
    let flicks = strokesAt(vec2f(1.3 * slope, 46.0 * turn / TURN), levelOf(46.0));
    let near_ = wet.z / wet.x;
    let far_ = wet.z / min(wet.y, -1e-4);
    let low = wet.x + max(0.30 * (flicks.x + flicks.y) + 0.05, 0.0) / near_;
    let high = wet.y - max(0.22 * (flicks.y + patches), 0.0) / far_;
    in_ = clamp(min(slope - low, high - slope) / soft + 0.5, 0.0, 1.0);
    colour = bankOn(colour, (slope - wet.y) * far_, (wet.x - slope) * near_, flicks, other, brush);
  }
  let light = lit.direct * share * mix(0.26, 1.0, past) + 1.2 * lit.fill;
  if in_ >= 1.0 { return riverAt(way, turn, slope, k, wet, lit, past); }
  let lit_ = mix(shown(weathered(colour * brushed(vec2f(turn * 2.0 / 3.0, 1.6 * slope), out_, 0.85 * brush) * light, way * far)), riverAt(way, turn, slope, k, wet, lit, past), in_);
  return lit_;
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
  return lit_;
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
/** the picture's depth, so many metres away (clipOf in light.wgsl says the same) */
fn depthAt(metres: f32) -> f32 { return metres / (metres + 50.0); }
/** first, where no sky will show: 0 there and 1 elsewhere, as the picture's own mask has it (depth.js) */
@fragment fn mask_fs(lit: Whole) -> Laid {
  let way = rayOf(lit.p.xy);
  let level = max(length(way.xz), 1e-4);
  // (the last line: the highest of all the sheets)
  let top = edgeAt(bearingOf(turnOf(way)), 2 * SHEETS - 1).x;
  return Laid(vec4f(0.0), select(1.0, 0.0, top - way.y / level > 2.0 * pixelSize() / (level * level)));
}
@fragment fn land_fs(lit: Whole) -> Laid {
  let way = rayOf(lit.p.xy);
  let level = max(length(way.xz), 1e-4);
  let slope = way.y / level;
  let turn = turnOf(way);
  let b = bearingOf(turn);
  let soft = softAt(level);
  let f = found(turn, slope, b, soft);
  var colour = vec3f(0.0);
  var share = f.share;
  if f.k >= 0 { colour = paintedAt(way, turn, slope, b, f.k, soft, lit); }
  if share < 1.0 {
    if f.next >= 0 {
      // (the sheet behind it faces its own way)
      colour = mix(paintedAt(way, turn, slope, b, f.next, soft, lit), colour, share);
      share = 1.0;
    }
    // (else the sky is behind it: the scene's own, and nothing is laid over that)
  }
  let k = select(f.k, f.next, f.share < 0.5 && f.next >= 0);
  return Laid(vec4f(colour * share, share), select(1.0, depthAt(offAt(turn, slope, k, b) / level), share > 0.5));
}`;

/** where a form stands */
const LYING = /* wgsl */ `
/** a corner's place in the picture. One past the seam of a view all round falls on the sheet's own middle, and never goes
 * across the picture (rocks.js) */
fn cornerOf(at: vec3f, middle_: vec3f) -> vec4f {
  let middle = clipOf(middle_);
  let clip = clipOf(at);
  if clip.z > 1.0 || abs(clip.x - middle.x) * view[3].x * pixelSize() > 3.14159 { return middle; }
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
/** a crown's sheet has so many cells across and up it: the lens bends its sides, and one that is partly behind the Eye loses only
 * the cells that are */
const [CELLS, BENDS] = [8, 12];
/** the corners of a column of cells, and one more at each end, which joins it to the next */
const COLUMN = 2 * (BENDS + 1) + 2;
export const [CROWN_CORNERS, CROWN_NUMBERS, UNDER_NUMBERS] = [CELLS * COLUMN, 20, 8];
export const FORM_WGSL = (
  /** @type {any} */ materials,
  /** @type {readonly string[]} */ programs,
) => /* wgsl */ `${PAPER(materials)}
${SOLID_PAINTED_WGSL(programs)}
// foot: from the Eye, east, up and north; before: how many of the land's sheets are before it; what it is of, and in autumn
// at: which of the pictures is its own; tone: how light it is beside the others that its tree has; box: where that lies, metres from its foot: left, low, right, high
struct Crown { foot: vec3f, before: f32, leaf: vec4f, autumn: vec4f, height: f32, chance: f32, at: f32, tone: f32, box: vec4f }
// a trunk or a limb: its colour; each place along it: aside from the foot, up, half its width, and how far along it that is, metres; its bark's picture
// (colour.w), and where in that it begins, as in Realistic
struct Wood { foot: vec3f, before: f32, colour: vec4f, height: f32, chance: f32, begins: vec2f, line: array<vec4f, ${PLACES}> }
// wet: 1 where it stands in water; covers: how high the ground or the water before it comes, at places from its left side to its right, metres over its foot
struct Rock { foot: vec3f, before: f32, clothes: vec4f, tall: f32, chance: f32, wide: f32, wet: f32, covers: array<vec4f, ${ACROSS / 4}> }
@group(1) @binding(0) var<storage, read> crowns: array<Crown>;
@group(1) @binding(1) var<storage, read> facets: array<Facet>;
@group(1) @binding(2) var<storage, read> woods: array<Wood>;
@group(1) @binding(3) var<storage, read> rocks: array<Rock>;
${EDGES(5)}
${LYING}${PIECES}
/** each crown as the Eye sees it, in two: the leaves behind its wood, and after them those before it (crown-seen.ts) */
@group(1) @binding(6) var seen: texture_2d_array<f32>;
/** the pictures of bark (bark-wgsl.js) */
@group(1) @binding(7) var bark: texture_2d_array<f32>;
/** how far the wind takes a tree's tip, a share of its height */
fn bentBy(push: f32, chance: f32) -> f32 { return 0.004 * push + 0.006 * sin(1.3 * clock() + 20.0 * chance) * min(abs(push), 6.0) / 6.0; }
/** a corner of a tree's paper, from how far aside and how far up it is: the wind bends it from its foot */
fn standing(on: vec2f, foot: vec3f, height: f32, chance: f32) -> vec3f {
  let away = normalize(foot.xz);
  let east = vec3f(away.y, 0.0, -away.x);
  let push = dot(windAt(foot, 2.0), east);
  let up = max(on.y / height, 0.0);
  return foot + east * (on.x + height * up * up * bentBy(push, chance)) + vec3f(0.0, on.y, 0.0);
}
// on: where one looks, and how far off it is; bent: how far the wind takes its tip, metres; before: how many sheets are before it, and which crown it is; met: how much of the light comes
// from the right, from over it and from the Eye's side, and the crown's chance; what it is painted with in the light, between and in the shade
struct Leafy { @builtin(position) clip: vec4f, @location(0) on: vec3f, @location(1) @interpolate(flat) bent: f32, @location(2) @interpolate(flat) met: vec4f,
  @location(3) @interpolate(flat) lit: vec3f, @location(4) @interpolate(flat) half: vec3f, @location(5) @interpolate(flat) dark: vec3f,
  @location(6) @interpolate(flat) before: vec2f }
@vertex fn crown_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Leafy {
  let foot = crowns[number].foot;
  let step_ = u32(clamp(i32(id % ${COLUMN}u) - 1, 0, ${COLUMN - 3}));
  let place = vec2f(f32(id / ${COLUMN}u + (step_ & 1u)) / ${CELLS}.0, f32(step_ >> 1u) / ${BENDS}.0);
  let box = crowns[number].box;
  let at = standing(mix(box.xy, box.zw, place), foot, crowns[number].height, crowns[number].chance);
  let far = length(foot);
  let chance = crowns[number].chance;
  // (an olive paper, not a green one)
  let leaf = mix(crowns[number].leaf.rgb, crowns[number].autumn.rgb, seasonNow().turned);
  let colour = snowedOn(mix(vec3f(dot(leaf, vec3f(0.3, 0.6, 0.1))), leaf, 0.84) * ownPaper(chance) * vec3f(1.00, 0.96, 0.72), 0.75, chance) * toneOf(far) * crowns[number].tone;
  let clip = cornerOf(at, foot + vec3f(0.0, 0.5 * crowns[number].height, 0.0));
  let away = normalize(foot.xz);
  let light = lightWay();
  let met = vec4f(dot(light.xz, vec2f(away.y, -away.x)), light.y, -dot(light.xz, away), chance);
  return Leafy(clip, vec3f(lookedAt(at, foot), far), crowns[number].height * bentBy(dot(windAt(foot, 2.0).xz, vec2f(away.y, -away.x)), chance), met,
    litSheet(colour * mix(vec3f(1.04, 0.98, 0.80), vec3f(1.16, 1.14, 1.0), 2.0 * crowns[number].leaf.w), 1.95, foot), litSheet(colour, 0.85, foot), litSheet(colour * mix(vec3f(0.36, 0.62, 0.88), vec3f(0.62, 0.84, 1.25), 1.6 * crowns[number].leaf.w), 0.24, foot), vec2f(crowns[number].before, crowns[number].at));
}
/** what a crown is at a place of its picture: how thick with leaves, how it is turned, how open to the light (crown-seen.ts) */
fn leavesAt(on: vec2f, number: u32) -> vec4f { return textureSampleLevel(seen, tiled, on, number, 0.0); }
/** how light a place of a crown is, about -1 to 1 */
fn lightOn(leaves: vec4f, met: vec3f) -> f32 {
  let aside = 2.0 * leaves.yz - 1.0;
  return 0.75 * dot(vec3f(aside, sqrt(max(1.0 - dot(aside, aside), 0.0))), met) + 0.9 * (2.0 * leaves.w - 1.0);
}
fn leafPaint(light: f32, e: Leafy) -> vec3f {
  return mix(mix(e.dark, e.half, smoothstep(-0.35, 0.22, light)), e.lit, smoothstep(0.18, 0.72, light));
}
/** One layer of a crown's dabs, over what is there already (front to back: colour times share, share). Each dab is a place of the crown, and
 * is of one tone: that of the leaves in its middle. p: the place, in dabs; size: one dab, as a share of the picture each way; least: how thick
 * the leaves must be for one */
fn dabbed(over: vec4f, p: vec2f, size: vec2f, pixel: f32, least: f32, warmer: f32, e: Leafy) -> vec4f {
  var out = over;
  let number = u32(e.before.y);
  let droop = crowns[number].leaf.w;
  let first = floor(p - 0.5);
  // (the upper lie over the lower)
  for (var i = 0u; i < 4u; i++) {
    if out.a > 0.995 { break; }
    let cell = first + vec2f(f32(i & 1u), 1.0 - f32(i >> 1u));
    let own = chancesOf(cell, e.met.w * 61.0 + warmer * 17.0);
    let middle = cell + 0.5 + 0.44 * (own.xy - 0.5);
    let leaves = leavesAt(middle * size, number);
    if leaves.x < least + 0.14 * (own.z - 0.5) { continue; }
    let way = normalize(vec2f(2.0 * leaves.y - 1.0 + 1.1 * (own.w - 0.5), 0.35 * (2.0 * leaves.z - 1.0) - 1.6 * droop + 0.7 * (own.x - 0.5)) + 1e-3);
    let off = p - middle;
    let on = vec2f(dot(off, way), dot(off, vec2f(-way.y, way.x)));
    // (a flat brush's: it begins and ends square, askew, and its bristles part where it ends. What hangs is finer)
    let wide = (0.40 - 0.35 * droop) * (0.75 + 0.5 * own.x);
    let long = 0.74 + 0.14 * (own.y - 0.5) + 0.5 * (own.z - 0.5) * on.y + 0.10 * sin(23.0 * on.y + 40.0 * own.w);
    let share = clamp(min(wide * (1.0 - 0.3 * on.x) - abs(on.y), long - abs(on.x)) / pixel + 0.5, 0.0, 1.0);
    let colour = leafPaint(lightOn(leaves, e.met.xyz) + 0.24 * (own.z - 0.5) + warmer, e) * (1.0 + 0.07 * (own.y - 0.5));
    out += (1.0 - out.a) * share * vec4f(colour, 1.0);
  }
  return out;
}
/** how thick with leaves a place is at the least where a dab may reach, and where nothing shows through */
const BARE = 0.10;
const WHOLE = 0.66;
/** A crown is painted in dabs: small ones in the light and at its edges, over large ones, over the shade within. */
@fragment fn crown_fs(e: Leafy) -> @location(0) vec4f {
  // where the line of sight meets the crown's sheet (between its corners the picture itself is no measure of that: the lens is not flat)
  let number = u32(e.before.y);
  let foot = crowns[number].foot;
  let away = normalize(foot.xz);
  let way = rayOf(e.clip.xy);
  let at = way * length(foot.xz) / max(dot(way.xz, away), 1e-4);
  let high = at.y - foot.y;
  let over = max(high / crowns[number].height, 0.0);
  let box = crowns[number].box;
  let wide = box.zw - box.xy;
  let place = (vec2f(dot(at.xz, vec2f(away.y, -away.x)) - e.bent * over * over, high) - box.xy) / wide;
  // (what looks small is painted in fewer)
  let dab = crowns[number].height / mix(14.0, 46.0, smoothstep(0.05, 0.9, crowns[number].height / length(foot)));
  let size = vec2f(dab) / wide;
  let p = place / size;
  let pixel = max(length(fwidth(p)) * 0.7, 1e-4);
  if any(place != saturate(place)) { discard; }
  // (no dab reaches so far from any leaves; and what is behind the whole of the leaves before the wood is never seen)
  let within = leavesAt(place, number);
  if within.x < BARE { discard; }
  if (number & 1u) == 0u && leavesAt(place, number + 1u).x > WHOLE { discard; }
  var paint = dabbed(vec4f(0.0), p * 1.9, size / 1.9, pixel * 1.9, 0.56, 0.16, e);
  paint = dabbed(paint, p, size, pixel, 0.46, 0.0, e);
  let deep = smoothstep(0.60, WHOLE, within.x);
  paint += (1.0 - paint.a) * deep * vec4f(leafPaint(lightOn(within, e.met.xyz) - 0.45, e), 1.0);
  let share = paint.a * overLand(e.clip.xy, e.before.x);
  if share <= 0.0 { discard; }
  return vec4f(paint.rgb * (1.0 + 0.08 * (toothAt(e.on.xy).x - 0.5)) * overLand(e.clip.xy, e.before.x), share);
}

// what lies close under a form, where the sky's light hardly comes: how its ground leans (east, north), half its width, how dark
struct Under { foot: vec3f, before: f32, leans: vec2f, half: f32, dark: f32 }
@group(1) @binding(4) var<storage, read> unders: array<Under>;
struct Shade { @builtin(position) clip: vec4f, @location(0) on: vec2f, @location(1) @interpolate(flat) colour: vec4f, @location(2) @interpolate(flat) before: f32 }
@vertex fn under_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Shade {
  let under = unders[number];
  let on = vec2f(select(-1.0, 1.0, (id & 1u) == 1u), select(-1.0, 1.0, id > 1u));
  let away = normalize(under.foot.xz);
  // (it lies a little to the side that the light does not come from)
  let off = (vec2f(away.y, -away.x) * on.x * 1.35 + away * (0.6 * on.y - 0.1) - 0.25 * lightWay().xz) * under.half;
  let at = under.foot + vec3f(off.x, dot(off, under.leans), off.y);
  return Shade(cornerOf(at, under.foot), on, vec4f(shown(fill_() * vec3f(0.060, 0.056, 0.064)), under.dark), under.before);
}
@fragment fn under_fs(e: Shade) -> @location(0) vec4f {
  let much = e.colour.a * smoothstep(1.0, 0.25, length(e.on)) * overLand(e.clip.xy, e.before);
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
  let clip = cornerOf(at, rock.foot + vec3f(0.0, 0.5 * rock.tall, 0.0));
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
  let share = select(1.0, clamp(c.side.x / px, 0.0, 1.0), c.lies < 0.0) * clamp(over / px + 0.5, 0.0, 1.0) * overLand(c.clip.xy, rock.before);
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
  // (in water its foot is dark and cool, and a broken line of light lies where they meet)
  let reach = max(over, 0.0) / rock.tall + 0.10 * hewn;
  let damp = rock.wet * smoothstep(0.26, 0.10, reach);
  let line = rock.wet * smoothstep(0.045, 0.02, max(over, 0.0) / rock.tall) * smoothstep(-0.02, 0.06, strokesAt(vec2f(0.1, 3.0 * c.place.x / rock.wide) * 0.2 + rock.chance, 1.0).y);
  let stone = mix(colour * light * tone, colour * light * tone * vec3f(0.42, 0.50, 0.62), damp);
  let lit = weathered(mix(stone, 0.5 * direct_() + fill_(), 0.6 * line) * brushed(c.on, far, vec2f(0.3 * hewn)), c.at);
  if share <= 0.0 { discard; }   // (what is under the ground hides nothing)
  return vec4f(glowing(lit, its.glow).rgb * share, share);
}

// on: where one looks; across: how far to its side it is, and how far that side is, metres (their ratio, from -1 to 1, is
// straight over the whole of a paper that narrows); its three flat strips' colours
struct Strip { @builtin(position) clip: vec4f, @location(0) on: vec2f, @location(1) across: vec2f, @location(2) @interpolate(flat) left: vec3f,
  @location(3) @interpolate(flat) middle: vec3f, @location(4) @interpolate(flat) right: vec3f,
  @location(5) @interpolate(flat) before: f32, @location(6) along: f32, @location(7) @interpolate(flat) skin: vec3f,
  @location(8) @interpolate(flat) pale: f32 }
@vertex fn wood_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Strip {
  let foot = woods[number].foot;
  let height = woods[number].height;
  let k = i32(id >> 1u);
  let here = woods[number].line[k];
  let run = woods[number].line[min(k + 1, ${PLACES - 1})].xy - woods[number].line[max(k - 1, 0)].xy;
  let side = select(-1.0, 1.0, (id & 1u) == 1u);
  let aside = normalize(vec2f(run.y, -run.x) + vec2f(1e-5, 0.0)) * side;
  let at = standing(here.xy + aside * here.z, foot, height, woods[number].chance);
  let clip = cornerOf(at, foot + vec3f(0.0, 0.5 * height, 0.0));
  let own = woods[number].colour.rgb * toneOf(length(foot)) * vec3f(1.10, 0.92, 0.88);
  return Strip(clip, lookedAt(at, foot), vec2f(side, 1.0) * max(here.z, 1e-4), stripAt(own, foot, -0.8), stripAt(own, foot, -0.05), stripAt(own, foot, 0.8),
    woods[number].before, here.w, vec3f(woods[number].begins, woods[number].colour.w),
    smoothstep(0.12, 0.45, dot(woods[number].colour.rgb, vec3f(0.2, 0.7, 0.1))));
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
  let share = clamp((1.0 - abs(across)) / px, 0.0, 1.0) * overLand(e.clip.xy, e.before);
  let colour = mix(mix(e.left, e.middle, smoothstep(-0.7, -0.1, across)), e.right, smoothstep(0.0, 0.7, across));
  // (what its bark is marked with, where that is in Realistic: the marks lie deeper than the most of it)
  let on = vec2f(asin(clamp(across, -1.0, 1.0)) * e.across.y, e.along) / vec2f(${BARK_M.join(', ')}) + e.skin.xy;
  let level = max(log2(fwidth(e.along) * ${BARK_SIDE / BARK_M[1]}) + 0.5, 2.0);
  let deep = textureSampleLevel(bark, tiled, on, i32(e.skin.z), 9.0).z - textureSampleLevel(bark, tiled, on, i32(e.skin.z), level).z;
  // (they are black, and show as much as the bark is pale)
  let marked = 1.0 - 0.88 * smoothstep(0.06, 0.20, deep) * e.pale;
  let lit = colour * marked * brushed(e.on, 10.0, strokesAt(upward(e.on), levelOf(40.0)));
  if share <= 0.0 { discard; }
  return vec4f(lit * share, share);
}`;

/** A person, by the brush, over what people.js says that they are at a pixel. */
export const PERSON_WGSL = (/** @type {any} */ materials) => /* wgsl */ `${PAPER(materials, 3)}
${EDGES(1, 3)}
${LYING}
// where they stand, from the Eye; w: how many of the land's sheets are before them
@group(3) @binding(0) var<uniform> stands: vec4f;
struct Cleared { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }
/** first, all that is behind them is as far as can be: no ground that they touch comes through them */
@fragment fn clear_fs(p: Corner) -> Cleared {
  if overLand(p.clip.xy, stands.w) < 0.5 { discard; }
  return Cleared(vec4f(0.0), 1.0);
}
/** shaded in a few values, by which way they face */
@fragment fn painted_fs(p: Corner) -> @location(0) vec4f {
  if overLand(p.clip.xy, stands.w) < 0.5 { discard; }
  let met = stepped(metBy(normalize(p.facing), lightWay()), 4.0, 0.34);
  let on = lookedAt(p.at, stands.xyz);
  let grain = mix(vec3f(1.0), brushed(on, length(p.at), strokesAt(upward(on), levelOf(40.0))), 0.6);
  let its = colouredAt(p);
  let lit = weathered(its.tint * grain * (direct_() * litShare(met) + fill_() * mix(0.55, 1.0, p.open)), p.at);
  return vec4f(glowing(lit, its.glow).rgb, 1.0);
}`;
