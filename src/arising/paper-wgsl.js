// @ts-check
// How the sheets of cut paper look (paper.js): the near land's, all in one program for the whole picture; the pieces that crowns,
// rocks and mountains are cut into (paper-pieces.js), each of one flat colour; and trunks and people. All of it is painted on one
// rough paper (paper-tooth.js).
import { SOLID_PAINTED_WGSL } from './painted.ts';
import { ENDS, FACE_HIGH, FACE_LOW, FACE_ROUND, FACE_TOP, HILLS, NARROWS, ROUND, SHEETS } from './paper-cut.js';
import { ROWS } from './paper-pieces.js';
import { TILES, TOOTH } from './paper-tooth.js';
import { PLACES } from './plant-looks.ts';

/** what both share @param {typeof import('./shape.js').estuary.materials} materials */
const PAPER = (materials) => {
  const vec = (/** @type {number[]} */ c) => `vec3f(${c.map((x) => x.toFixed(4)).join(', ')})`;
  return /* wgsl */ `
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
/** the paper they are painted on, its rough side up (paper-tooth.js): one tile, over and over, fixed to the directions one looks in */
@group(1) @binding(8) var tooth: texture_2d<f32>;
@group(1) @binding(9) var tiled: sampler;
const TILED = ${TILES}.0 / TURN;
fn toothAt(on: vec2f) -> vec4f { return textureSampleLevel(tooth, tiled, on * TILED, max(log2(pixelSize() * TILED * ${TOOTH}.0), 0.0)); }
fn grainOf(tooth_: vec4f, far: f32) -> f32 { return 1.0 + plainer(far) * (0.20 * (tooth_.x - 0.5) + 0.12 * (tooth_.z - 0.5)); }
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
fn facingAt(turn: f32, slope: f32, k: i32, top: f32) -> vec4f {
  let up = min(rowOf(atan(slope)), rowOf(atan(top)) - 1.2 * (rowOf(FACE_TOP) - rowOf(FACE_LOW)) / FACE_SIZE.y);
  let p = vec2f(fract(turn / TURN) * FACE_SIZE.x, (up - rowOf(FACE_LOW)) / (rowOf(FACE_TOP) - rowOf(FACE_LOW)) * FACE_SIZE.y) - 0.5;
  let own = log(vec2f(select(0.0, 0.95 * ENDS[max(k - 1, 0)], k > 0), 1.1 * ENDS[k]) + 1.0);
  var sum = vec4f(0.0);
  var most = 0.0;
  // (just over the edge of what is before it, none here is its own yet: a little higher, some is. Failing that, the nearest)
  for (var higher = 0; higher < 4 && most < 1e-3; higher++) {
    let a = floor(p) + vec2f(0.0, f32(higher));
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
  if most <= 0.0 { return vec4f(0.0, 1.0, 0.0, 1.0); }
  return vec4f(sum.xyz / most, exp(sum.w / most) - 1.0);
}
/** the colour of a sheet at a place, once its neighbours' shadow on it is known */
fn sheetAt(way: vec3f, turn: f32, slope: f32, b: Bearing, k: i32, soft: f32, lit: Whole, land: vec4f) -> vec3f {
  let far = edgeAt(b, k).y;
  let snowy = step(0.5, seasonNow().snow);
  let level = max(length(way.xz), 1e-4);
  let out_ = clamp(land.w, select(0.0, ENDS[max(k - 1, 0)], k > 0), ENDS[k]);
  let here = toothAt(vec2f(turn, slope));
  let ragged = here.y - 0.5;
  // Long strokes of paint, far wider than they are deep: olive, sage and ochre. (By the way one looks and how far off: as broad to
  // the Eye near by as far away)
  let strokes = textureSampleLevel(tooth, tiled, vec2f(turn * 2.0 / TURN, 0.32 * log(out_ + 1.0) + 0.37 * f32(k)), 1.0);
  let patches = strokes.z - 0.5 + 0.04 * ragged;
  let other = strokes.w - 0.5 + 0.04 * ragged;
  // the near sheets are dark and the far ones pale, each a step from the next
  let step_ = mix(0.72, 1.10, min(f32(k) / 4.0, 1.0)) * (0.92 + 0.16 * f32(k & 1));
  var tint = mix(vec3f(1.10, 0.94, 0.70), vec3f(0.98, 0.93, 0.80), smoothstep(-0.16, 0.16, patches));
  tint = mix(tint, vec3f(1.16, 0.97, 0.70), smoothstep(0.0, 0.24, other));
  tint *= mix(0.90, 1.0, smoothstep(-0.22, 0.0, other));
  var colour = mix(MEADOW * view[7].xyz * step_ * tint, SNOW * step_ * (0.94 + 0.06 * tint.y), snowy);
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
  return shown(weathered(colour * grainOf(here, out_) * light, way * far));
}
struct Found { k: i32, share: f32, next: i32 }
/** the nearest sheet here, how much of it covers the place, and the one behind it; -1: the sky */
fn found(turn: f32, slope: f32, b: Bearing, soft: f32) -> Found {
  var out = Found(-1, 0.0, -1);
  for (var k = 0; k < NEAR; k++) {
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
  // (the last row but one: the highest of the near sheets. Behind them lie the mountains, which are pieces)
  if slope > edgeAt(b, SHEETS).x + soft {
    let open = clamp((slope - edgeAt(b, SHEETS + 1).x) / soft + 0.5, 0.0, 1.0);
    if open <= 0.0 { discard; }
    // the sky is the scene's own, under one thin pale wash by day, so that its blue goes with the rest
    let much = 0.34 * open * smoothstep(0.05, 0.6, dot(direct_(), vec3f(0.33)));
    let pale = shown(0.55 * direct_() + 1.1 * fill_()) * (1.0 + 0.10 * (toothAt(vec2f(turn, slope)).x - 0.5));
    return Laid(vec4f(pale * much, much), 1.0);
  }
  let f = found(turn, slope, b, soft);
  if f.k < 0 { discard; }
  let land = facingAt(turn, slope, f.k, edgeAt(b, f.k).x);
  var colour = sheetAt(way, turn, slope, b, f.k, soft, lit, land);
  var share = f.share;
  if share < 1.0 && f.next >= 0 {
    // (the sheet behind it faces its own way)
    let its = facingAt(turn, slope, f.next, edgeAt(b, f.next).x);
    colour = mix(sheetAt(way, turn, slope, b, f.next, soft, lit, its), colour, share);
    share = 1.0;
  }
  let k = select(f.k, f.next, f.share < 0.5 && f.next >= 0);
  // (one depth for the whole sheet: a form is before it or behind it, never half of each)
  let d = ENDS[k];
  return Laid(vec4f(colour * share, share), select(1.0, d / (d + 50.0), share > 0.5));
}`;

/** where a form lies among the land's sheets */
const LYING = /* wgsl */ `
fn depthAt(metres: f32) -> f32 { return metres / (metres + 50.0); }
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

/** One triangle of a form's pieces, from the middle of a piece (c) to one of its sides (a, b), as paper-pieces.js writes them.
 * deep: how far the side is from the middle; lies: 1: over the piece beside it there, 0: under it, -1: nothing is beside it;
 * which way the piece faces and its own chance; the same of the one beside it; what more there is to know of both */
const PIECES = /* wgsl */ `
struct Facet { a: vec2f, b: vec2f, c: vec2f, deep: f32, lies: f32, faces: vec4f, others: vec4f, more: vec4f }
// on: where one looks, and how far inside that side it is, metres; lies: as above, and how wide a shade falls there, metres; the colours of the piece and of the one beside it
struct Shown { @builtin(position) clip: vec4f, @location(0) on: vec3f, @location(1) at: vec3f, @location(2) @interpolate(flat) mine: vec3f,
  @location(3) @interpolate(flat) theirs: vec3f, @location(4) @interpolate(flat) lies: vec2f }
fn cornerIn(facet: Facet, id: u32) -> vec3f {
  return array(vec3f(facet.a, 0.0), vec3f(facet.b, 0.0), vec3f(facet.c, facet.deep))[id % 3u];
}
/** which way a piece faces: as its form does there, and a little its own way */
fn ownWay(faces_: vec4f, own: f32) -> vec3f { return normalize(faces_.xyz + own * (fract(faces_.w * vec3f(17.0, 61.0, 139.0)) - 0.5)); }
/** A piece's own light: a side with nothing beside it is cut clean, and where two meet one goes softly into the other.
 * px: a pixel's size there; rgb: times its alpha */
fn pieceOf(e: Shown, px: f32, grain: f32) -> vec4f {
  let inside = e.on.z;
  if e.lies.x < 0.0 {
    let share = clamp(inside / px, 0.0, 1.0);
    return vec4f(e.mine * grain * share, share);
  }
  return vec4f(mix(e.theirs, e.mine, 0.5 + 0.5 * smoothstep(0.0, 1.0, inside / (e.lies.y + px))) * grain, 1.0);
}
`;

/** Hills and mountains: pieces laid on the directions one looks in, each sheet cut off at its own ridge. */
export const RANGE_WGSL = (/** @type {any} */ materials) => /* wgsl */ `${PAPER(materials)}
@group(1) @binding(0) var<storage, read> facets: array<Facet>;
@group(1) @binding(1) var edges: texture_2d<f32>;
@group(1) @binding(2) var<uniform> paper: Paper;
${LYING}${PIECES}
/** the light that a piece gives back. more: how high it is over the Eye, and how much of it is woods */
fn rangeAt(faces_: vec4f, more: vec2f, k: u32) -> vec3f {
  let own = unit01(hash3(k, 8130u, 7u));
  let snowy = step(0.5, seasonNow().snow);
  var plain = 0.58;
  let high = paper.snow.z + more.x;
  var colour = ROCK * mix(vec3f(0.66, 0.58, 0.72), vec3f(0.80, 0.70, 0.84), own);
  if more.y - 0.42 - 0.3 * (faces_.w - 0.5) - max(high - 500.0, 0.0) / 1200.0 > 0.0 && k == 5u {
    colour = mix(WOODS * (0.8 + 0.5 * own), SNOW * 0.7, 0.3 * snowy);
  }
  if paper.snow.y > 0.5 && high > paper.snow.x - 350.0 + 1300.0 * smoothstep(0.80, 0.50, faces_.y) + 500.0 * (faces_.w - 0.5) {
    colour = SNOW * mix(vec3f(1.0, 0.97, 0.98), vec3f(1.14, 1.13, 0.74), smoothstep(0.05, 0.6, dot(direct_(), vec3f(0.33))));
    plain = 0.10;
  }
  let light = lightWay();
  let met = dot(ownWay(faces_, 0.35), light);
  let share = stepped(eased(0.30 + 1.25 * (met - 0.62 * max(light.y, 0.0))), 3.0, 0.5);
  // (their shade is a violet paper: as red as it is green, however blue the sky's light is)
  let sky = fill_();
  let shade = mix(max(sky, vec3f(0.96, 0.86, 1.0) * sky.b), sky, share);
  // (the farther, the plainer: all of it comes nearer to one pale violet)
  let lit = colour * (direct_() * litShare(share) + shade);
  let pale = (0.30 * direct_() + shade) * vec3f(0.60, 0.56, 0.66);
  return mix(lit, pale, plain + mix(0.05, 0.22, f32(k - ${HILLS}u) / ${SHEETS - 1 - HILLS}.0));
}
@vertex fn range_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) k: u32) -> Shown {
  let facet = facets[id / 3u];
  let on = cornerIn(facet, id);
  let ends = ENDS;
  let far = ends[k];
  let middle = vec3f(sin(facet.c.x), facet.c.y, cos(facet.c.x)) * far;
  let at = vec3f(sin(on.x), on.y, cos(on.x)) * far;
  // (on is the turn and the slope here, and its side's metres are radians)
  return Shown(cornerOf(at, middle, far), on, at, rangeAt(facet.faces, facet.more.xy, k), rangeAt(facet.others, facet.more.zw, k),
    vec2f(facet.lies, f32(k)));
}
@fragment fn range_fs(e: Shown) -> @location(0) vec4f {
  // (from the pixel itself: across a piece the lens bends what its corners say)
  let way = rayOf(e.clip.xy);
  let on = vec2f(atan2(way.x, way.z), way.y / max(length(way.xz), 1e-4));
  let soft = pixelSize() * (1.0 + on.y * on.y);
  let grain = toothAt(on);
  // (its sheet by how far off it stands; the ridge there)
  let k = i32(round(e.lies.y));
  let c = fract(on.x / TURN) * f32(ROUND);
  let a = i32(floor(c)) % ROUND;
  let ridge = mix(textureLoad(edges, vec2i(a, k), 0).x, textureLoad(edges, vec2i((a + 1) % ROUND, k), 0).x, fract(c));
  let share = clamp((ridge - on.y) / soft + 0.5, 0.0, 1.0);
  if share <= 0.0 { discard; }
  let light = mix(e.theirs, e.mine, 0.5 + 0.5 * smoothstep(0.0, 1.0, e.on.z / (0.004 + soft))) * grainOf(grain, 3000.0);
  // (the air is each place's own: two pieces that meet have the same between them and the Eye)
  return vec4f(shown(weathered(light, e.at)) * share, share);
}`;

/** Crowns, rocks and trunks: what stands on the land as flat pieces. */
export const [WOOD_CORNERS, WOOD_NUMBERS, ROCK_NUMBERS] = [2 * PLACES, 12 + 4 * PLACES, 12];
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
struct Rock { foot: vec3f, depth: f32, clothes: vec4f, tall: f32, chance: f32, wide: f32, c: f32 }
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
/** how much of the light one of a form's pieces has, in a few values */
fn pieceMet(faces_: vec4f, own: f32, apart: f32) -> f32 {
  return clamp(stepped(metBy(ownWay(faces_, own), lightWay()), 5.0, 0.5) + apart * (faces_.w - 0.5), 0.0, 1.0);
}
// on: where one looks; across: how far to the right of its middle line it is, and how far its side is there, metres; up: from 0 at its foot to 1;
// met: how much of the light comes from the right, from the Eye's side and from over it, and the crown's chance; what it is painted with in the
// light, between and in the shade
struct Leafy { @builtin(position) clip: vec4f, @location(0) on: vec3f, @location(1) across: vec3f, @location(2) @interpolate(flat) met: vec4f,
  @location(3) @interpolate(flat) lit: vec3f, @location(4) @interpolate(flat) half: vec3f, @location(5) @interpolate(flat) dark: vec3f }
@vertex fn crown_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Leafy {
  let foot = crowns[number].foot;
  let here = crowns[number].line[id >> 1u];
  let side = select(-1.0, 1.0, (id & 1u) == 1u);
  let at = standing(vec2f(here.x + side * here.z, here.y), foot, crowns[number].height, crowns[number].chance);
  let far = length(foot);
  let chance = crowns[number].chance;
  // (an olive paper, not a green one)
  let colour = snowedOn(mix(crowns[number].leaf.rgb, crowns[number].autumn.rgb, seasonNow().turned) * ownPaper(chance) * vec3f(1.12, 0.92, 0.62), 0.75, chance) * toneOf(far);
  let clip = cornerOf(at, foot + vec3f(0.0, 0.5 * crowns[number].height, 0.0), crowns[number].depth);
  let away = normalize(foot.xz);
  let light = lightWay();
  let met = vec4f(dot(light.xz, vec2f(away.y, -away.x)), -dot(light.xz, away), light.y, chance);
  return Leafy(clip, vec3f(lookedAt(at, foot), far), vec3f(side * here.z, here.z, here.w), met,
    litSheet(colour, 1.15, foot), litSheet(colour, 0.50, foot), litSheet(colour, 0.24, foot));
}
/** A crown is one paper, with two or three others laid on it where the light falls: each one's side winds as it goes up. */
@fragment fn crown_fs(e: Leafy) -> @location(0) vec4f {
  let side = e.across.y - abs(e.across.x);
  let share = clamp(side / max(length(vec2f(dpdx(side), dpdy(side))), 1e-5), 0.0, 1.0);
  let a = clamp(e.across.x / max(e.across.y, 1e-3), -1.0, 1.0);
  let up = e.across.z;
  let own = TURN * fract(e.met.w * vec2f(13.0, 37.0));
  let met = a * e.met.x + 0.7 * sqrt(1.0 - a * a) * e.met.y + 0.5 * e.met.z * (up - 0.3);
  let first = met + (0.62 * sin(6.2 * up + own.x + 0.9 * a) + 0.16 * sin(13.0 * up + own.y)) - 0.36;
  let half = met + 0.55 * sin(5.2 * up + own.y - 1.2 * a) + 0.42;
  // (what is half in the light always goes round what is in it)
  let second = max(half, first + 0.3);
  let soft = vec2f(fwidth(first), fwidth(second)) + 0.012;
  let on = clamp(0.5 + vec2f(first, second) / soft, vec2f(0.0), vec2f(1.0));
  let colour = mix(mix(e.dark, e.half, on.y), e.lit, on.x * on.y);
  return vec4f(colour * grainOf(toothAt(e.on.xy), e.on.z) * share, share);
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

struct Stone { @builtin(position) clip: vec4f, @location(0) on: vec3f, @location(1) at: vec3f, @location(2) @interpolate(flat) mine: vec3f,
  @location(3) @interpolate(flat) theirs: vec3f, @location(4) @interpolate(flat) lies: vec2f, @location(5) place: vec2f, @location(6) @interpolate(flat) number: u32 }
@vertex fn rock_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Stone {
  let facet = facets[id / 3u];
  let rock = rocks[number];
  let on = cornerIn(facet, id);
  let away = normalize(rock.foot.xz);
  let at = rock.foot + vec3f(away.y, 0.0, -away.x) * on.x + vec3f(0.0, on.y, 0.0);
  let clip = cornerOf(at, rock.foot + vec3f(0.0, 0.5 * rock.tall, 0.0), rock.depth);
  return Stone(clip, vec3f(lookedAt(at, rock.foot), on.z), at, stoneLight(facet.faces), stoneLight(facet.others),
    vec2f(facet.lies, 0.018 * rock.wide), on.xy, number);
}
fn stoneLight(faces_: vec4f) -> vec3f { return direct_() * 0.85 * litShare(pieceMet(faces_, 0.2, 0.0)) + fill_() * vec3f(1.45, 1.20, 1.05); }
@fragment fn rock_fs(c: Stone) -> @location(0) vec4f {
  let rock = rocks[c.number];
  let far = length(c.at);
  // what it is of, asked of its own matter at this spot (painted.ts)
  let its = solidAt(rock.clothes.w, rock.clothes.rgb, rock.tall, vec3f(c.place, 0.0), 0.6, rock.chance, pixelSize() * far);
  let colour = snowedOn(its.tint * toneOf(far) * vec3f(1.02, 0.90, 0.92), 0.6, rock.chance) * mix(0.78, 1.0, smoothstep(0.0, 0.5, c.place.y / rock.tall));
  let light = pieceOf(Shown(c.clip, c.on, c.at, c.mine, c.theirs, c.lies), pixelSize() * far, grainOf(toothAt(c.on.xy), far));
  return vec4f(glowing(weathered(colour * light.rgb / max(light.a, 1e-3), c.at), its.glow).rgb * light.a, light.a);
}

// on: where one looks; across: how far to its side it is, and how far that side is, metres (their ratio, from -1 to 1, is
// straight over the whole of a paper that narrows); its three flat strips' colours
struct Strip { @builtin(position) clip: vec4f, @location(0) on: vec2f, @location(1) across: vec2f, @location(2) @interpolate(flat) left: vec3f,
  @location(3) @interpolate(flat) middle: vec3f, @location(4) @interpolate(flat) right: vec3f }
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
  return Strip(clip, lookedAt(at, foot), vec2f(side, 1.0) * max(here.z, 1e-4), stripAt(own, foot, -0.8), stripAt(own, foot, -0.05), stripAt(own, foot, 0.8));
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
  let grain = toothAt(e.on);
  let share = clamp((1.0 - abs(across)) / px, 0.0, 1.0);
  let colour = mix(mix(e.left, e.middle, smoothstep(-0.7, -0.1, across)), e.right, smoothstep(0.0, 0.7, across));
  return vec4f(colour * grainOf(grain, 10.0) * share, share);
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
  let grain = grainOf(toothAt(lookedAt(c.at, card.foot)), far);
  let lit = weathered(mix(its.tint, bare.tint, part) * grain * (direct_() * litShare(met) + fill_()), c.at);
  return vec4f(glowing(lit, mix(its.glow, bare.glow, part)).rgb * share, share);
}`;
