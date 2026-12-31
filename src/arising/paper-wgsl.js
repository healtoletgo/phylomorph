// @ts-check
// How the sheets of cut paper look (paper.js): the land's, all in one program for the whole picture, and those that stand by
// themselves. A sheet is one colour, shaded by how its form is turned to the light, with a faint shadow along its edge.
import { SOLID_PAINTED_WGSL } from './painted.ts';
import { ENDS, FACE_HIGH, FACE_LOW, FACE_ROUND, FACE_TOP, NARROWS, ROUND, SHEETS } from './paper-cut.js';
import { HEIGHTS, PLACES } from './plant-looks.ts';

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
/** which way shadows fall on the picture, east of where one looks and up: away from the light, and always down */
fn fallsFrom(way: vec3f) -> vec2f {
  let l = lightWay();
  let ahead = normalize(way.xz + vec2f(1e-5, 0.0));
  return normalize(vec2f(-1.3 * dot(l.xz, vec2f(ahead.y, -ahead.x)), -0.45 - max(l.y, 0.0)));
}
/** the light on a sheet, which all of a picture's sheets share: what comes from the sun or the moon, and from the sky */
fn direct_() -> vec3f { return direct_evaluate(vec3f(0.0)) * 0.62; }
/** How much of the sun's or the moon's light reaches a place on a paper, 0 to 1, by how its form is turned to it there: smoothly,
 * from the side in shade to the side in the sun, and with more between them than there really is, as one paints on paper */
fn metBy(faces_: vec3f, light: vec3f) -> f32 { return eased(dot(faces_, light)); }
fn eased(met: f32) -> f32 { return smoothstep(-0.30, 0.95, met); }
const SHADED = 0.05;
const SUNNY = 1.45;
fn litShare(met: f32) -> f32 { return mix(SHADED, SUNNY, met); }
fn fill_() -> vec3f { return fill_evaluate(vec3f(0.0, 0.8, 0.6)); }
/** the paper's own grain, fixed to the directions one looks in */
fn grainOf(on: vec2f) -> f32 { return 1.0 + 0.05 * (vnoise(on * vec2f(420.0, 640.0), 8101u) - 0.5); }
`;
};

export const LAND_WGSL = (/** @type {any} */ materials) => /* wgsl */ `${PAPER(materials)}
@group(1) @binding(0) var edges: texture_2d<f32>;
@group(1) @binding(1) var waters: texture_2d<f32>;
@group(1) @binding(2) var<uniform> paper: Paper;
@group(1) @binding(3) var faces: texture_2d<f32>;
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
/** where one paper on a sheet ends and the next begins: broad curves, -1 to 1 */
fn torn(turn: f32, slope: f32, k: i32) -> f32 {
  return 1.6 * (vnoise(vec2f(turn * 11.0 + f32(k) * 7.0 + slope * 7.0, slope * 15.0), 8140u) - 0.5);
}
/** how much of a sheet covers a place */
fn covers(slope: f32, edge: vec4f, soft: f32) -> f32 { return clamp((edge.x - slope) / soft + 0.5, 0.0, 1.0); }
/** which way a sheet's land faces there, broadly (xyz), and how far off it is, metres (w): never that of another before or behind it */
fn facingAt(turn: f32, slope: f32, k: i32, top: f32) -> vec4f {
  let up = min(rowOf(atan(slope)), rowOf(atan(top)) - 1.2 * (rowOf(FACE_TOP) - rowOf(FACE_LOW)) / FACE_SIZE.y);
  let p = vec2f(fract(turn / TURN) * FACE_SIZE.x, (up - rowOf(FACE_LOW)) / (rowOf(FACE_TOP) - rowOf(FACE_LOW)) * FACE_SIZE.y) - 0.5;
  // (near land, where shadows lie, is told apart more strictly than mountains are)
  let loose = select(vec2f(0.95, 1.1), vec2f(0.7, 1.35), k > 4);
  let own = log(loose * vec2f(select(0.0, ENDS[max(k - 1, 0)], k > 0), ENDS[k]) + 1.0);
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
/** which way the land there faces, and how squarely the light meets it */
struct Facing { land: vec4f, met: f32 }
/** the colour of a sheet at a place, once its neighbours' shadow on it is known */
fn sheetAt(way: vec3f, turn: f32, slope: f32, b: Bearing, k: i32, soft: f32, lit: Whole, facing: Facing) -> vec3f {
  let edge = edgeAt(b, k);
  let far = edge.y;
  let own = unit01(hash3(u32(k), 8130u, 7u));
  let snowy = step(0.5, seasonNow().snow);
  let tear = torn(turn, slope, k);
  // a border's softness, in what is compared across it
  let fine = 26.0 * soft;
  // the near sheets are dark and the far ones pale, each a step from the next
  let step_ = mix(0.62, 1.12, min(f32(k) / 5.0, 1.0)) * (0.96 + 0.08 * own);
  var colour = mix(MEADOW * view[7].xyz * step_ * mix(vec3f(0.94, 0.98, 1.03), vec3f(1.08, 1.0, 0.80), f32(k & 1)), SNOW * step_, snowy);
  if k > 5 { colour = ROCK * mix(vec3f(0.64, 0.64, 0.69), vec3f(0.74, 0.72, 0.74), own); }
  // (gentle land leans little, and is shaded as if it leant more; level ground has the same light whatever the hour)
  let level = max(lit.light.y, 0.0);
  let leans = 0.43 + 2.1 * (facing.met - level);
  let steep = 0.30 + 1.25 * (facing.met - 0.62 * level);
  var share = litShare(eased(select(leans, steep, k > 4)));
  // What stands on the land, the land itself and the clouds keep the light from it: the scene's own map of that (shadow.js). Mountains
  // have their shaded sides alone. (Little rises of the ground lay no shade, nor does the ground's own unevenness far off.)
  var past = 1.0;
  if k < 5 {
    let out_ = clamp(facing.land.w, select(0.0, ENDS[max(k - 1, 0)], k > 0), ENDS[k]);
    past = groundPast(way / max(length(way.xz), 1e-4) * out_, 0.03 + 0.008 * out_);
  }
  if k > 3 {
    let high = paper.snow.z + slope * far;
    let woods = edge.z - 0.42 - 0.3 * tear - max(high - 500.0, 0.0) / 1200.0;
    colour = mix(colour, mix(WOODS * (0.8 + 0.5 * own), SNOW * 0.7, 0.3 * snowy), smoothstep(-fine, fine, woods));
    let land = facing.land;
    if paper.snow.y > 0.5 && k > 4 {
      // (what is steep keeps none: rock shows through)
      let line = paper.snow.x - 250.0 + 1500.0 * smoothstep(0.80, 0.50, land.y) + 300.0 * tear;
      colour = mix(colour, SNOW, smoothstep(-450.0 * fine, 450.0 * fine, high - line));
    }
  }
  // the shadow of the sheets before it: faint, and tight along their edges
  let reach = 0.0022 + 0.004 * smoothstep(3.0, 40.0, 60.0 / far);
  var over = -1e9;
  for (var j = max(k - 2, 0); j < k; j++) { over = max(over, edgeAt(b, j).x - slope); }
  var shade = 0.04 * smoothstep(-reach, 0.0, over);
  // water is cut out of the land, with the blue lying under
  let wet = waterAt(b, k);
  if wet.y > wet.x {
    let in_ = clamp(min(slope - wet.x, wet.y - slope) / soft + 0.5, 0.0, 1.0);
    colour = mix(colour, paper.water.rgb, in_);
    share = mix(share, 1.0, in_);
    past = mix(past, 1.0, 0.75 * in_);
    shade = mix(shade, 0.035 * (1.0 - smoothstep(0.0, reach, wet.y - slope)), in_);
  }
  let light = lit.direct * share * mix(0.15, 1.0, past) * (1.0 - 0.85 * shade) + lit.fill * (1.0 - 0.35 * shade);
  return shown(weathered(colour * grainOf(vec2f(turn, slope)) * light, way * far));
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
  let nearest = max(f.k, 0);
  let land = facingAt(turn, slope, nearest, edgeAt(b, nearest).x);
  let facing = Facing(land, dot(land.xyz, lit.light));
  if slope > edgeAt(b, SHEETS + 1).x + soft { return Laid(vec4f(0.0), 1.0); }
  if f.k < 0 { return Laid(vec4f(0.0), 1.0); }
  var colour = sheetAt(way, turn, slope, b, f.k, soft, lit, facing);
  var share = f.share;
  if share < 1.0 && f.next >= 0 {
    // (the sheet behind it faces its own way)
    let its = facingAt(turn, slope, f.next, edgeAt(b, f.next).x);
    let behind = Facing(its, dot(its.xyz, lit.light));
    colour = mix(sheetAt(way, turn, slope, b, f.next, soft, lit, behind), colour, share);
    share = 1.0;
  }
  let k = select(f.k, f.next, f.share < 0.5 && f.next >= 0);
  // (one depth for the whole sheet: a form is before it or behind it, never half of each)
  let d = ENDS[k];
  return Laid(vec4f(colour * share, share), select(1.0, d / (d + 50.0), share > 0.5));
}`;

/** where a form lies among the land's sheets, and which land its shadow falls on */
const LYING = /* wgsl */ `
fn depthAt(metres: f32) -> f32 { return metres / (metres + 50.0); }
/** a shadow, laid by multiplying (paper.js), on what the picture's alpha says is a form, or on near land. The sky, and
 * mountains far behind, take none. */
fn laidShadow(shade: f32, at: vec3f) -> vec4f {
  let turn = fract(atan2(at.x, at.z) / TURN) * f32(ROUND);
  let ground = textureLoad(edges, vec2i(i32(turn) % ROUND, SHEETS), 0).x > at.y / max(length(at.xz), 1e-4);
  return vec4f(vec3f(1.0 - shade), select(shade, 0.0, ground));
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
/** how dark a form's shadow is, and how long, for one so large and so far */
const SHADE = 0.035;
fn longOf(size: f32, far: f32) -> f32 { return min(0.012 * size, 0.006 * far + 0.02); }
`;

/** steps up a crown's outline */
const ROWS = 56;
export const [CROWN_CORNERS, WOOD_CORNERS] = [2 * (ROWS + 1), 2 * PLACES];
export const [CROWN_NUMBERS, WOOD_NUMBERS] = [16 + 2 * HEIGHTS, 12 + 4 * PLACES];
/** A tree is flat papers: one for each trunk with its largest limbs, and one for its crown, each its outline and nothing in it.
 * Their outlines are the tree's own rough shape (plant-rough.ts) as the Eye sees it. */
export const TREE_WGSL = (/** @type {any} */ materials) => /* wgsl */ `${PAPER(materials)}
// foot: from the Eye, east, up and north; depth: its place between the land's sheets, metres; low, high: its crown's, over the
// foot; sides: how far it comes to the left and to the right of the foot, two heights a row; what it is of, and in autumn
struct Crown { foot: vec3f, depth: f32, leaf: vec4f, autumn: vec4f, height: f32, chance: f32, low: f32, high: f32, sides: array<vec4f, ${HEIGHTS / 2}> }
// a trunk or a limb: its colour; each place along it: aside from the foot, up, and half its width
struct Wood { foot: vec3f, depth: f32, colour: vec4f, height: f32, chance: f32, a: f32, b: f32, line: array<vec4f, ${PLACES}> }
@group(1) @binding(0) var<storage, read> crowns: array<Crown>;
@group(1) @binding(1) var edges: texture_2d<f32>;
@group(1) @binding(2) var<storage, read> woods: array<Wood>;
// which way each crown faces, across what the Eye sees of it and up
@group(1) @binding(3) var faces: texture_2d_array<f32>;
@group(1) @binding(4) var smoothly: sampler;
${LYING}
// on: how far to its side it is, how far that side is, metres (their ratio, from -1 to 1, is straight over the whole of a
// paper that narrows), and how far up its height; colour, dark: its paper full in the light, and full in shade
struct Edge { @builtin(position) clip: vec4f, @location(0) on: vec3f, @location(1) at: vec3f, @location(2) @interpolate(flat) colour: vec3f,
  @location(3) @interpolate(flat) dark: vec3f, @location(4) @interpolate(flat) number: u32 }
fn sidesOf(number: u32, h: i32) -> vec2f {
  let i = clamp(h, 0, ${HEIGHTS - 1});
  let two = crowns[number].sides[i / 2];
  return select(two.zw, two.xy, (i & 1) == 0);
}
/** how far a crown comes to the left and to the right at a share of its depth: one curve past all its heights, closed at both ends */
fn sidesAt(number: u32, up: f32) -> vec2f {
  let p = up * ${HEIGHTS}.0;
  let i = i32(floor(p));
  let t = p - floor(p);
  let own = 0.5 * (1.0 - t) * (1.0 - t) * sidesOf(number, i - 1) + (0.75 - (t - 0.5) * (t - 0.5)) * sidesOf(number, i) + 0.5 * t * t * sidesOf(number, i + 1);
  let ends = 1.0 - min(vec2f(up / 0.20, (1.0 - up) / 0.14), vec2f(1.0));
  let open = sqrt(max(1.0 - ends * ends, vec2f(0.0)));
  return mix(vec2f(0.5 * (own.x + own.y)), own, open.x * open.y);
}
/** a corner of a tree's paper, from how far aside and how far up it is: the wind bends it from its foot */
fn standing(on: vec2f, foot: vec3f, height: f32, chance: f32, moved: vec2f) -> vec3f {
  let away = normalize(foot.xz);
  let east = vec3f(away.y, 0.0, -away.x);
  let push = dot(windAt(foot, 2.0), east);
  let up = max(on.y / height, 0.0);
  let sway = height * up * up * (0.004 * push + 0.006 * sin(1.3 * clock() + 20.0 * chance) * min(abs(push), 6.0) / 6.0);
  return foot + east * (on.x + sway + moved.x) + vec3f(0.0, on.y + moved.y, 0.0);
}
fn crownCorner(id: u32, number: u32, moved: vec2f) -> Edge {
  let foot = crowns[number].foot;
  let chance = crowns[number].chance;
  let height = crowns[number].height;
  let right = (id & 1u) == 1u;
  let up = 0.5 - 0.5 * cos(3.14159 * f32(id >> 1u) / ${ROWS}.0);
  let sides = sidesAt(number, up);
  let at = standing(vec2f(select(sides.x, sides.y, right), mix(crowns[number].low, crowns[number].high, up)), foot, height, chance, moved);
  let colour = snowedOn(mix(crowns[number].leaf.rgb, crowns[number].autumn.rgb, seasonNow().turned) * ownPaper(chance), 0.75, chance);
  let clip = cornerOf(at, foot + vec3f(0.0, 0.5 * height, 0.0), crowns[number].depth);
  let own = colour * toneOf(length(foot));
  return Edge(clip, vec3f(vec2f(select(-1.0, 1.0, right), 1.0) * max(0.5 * (sides.y - sides.x), 1e-4), up), at, litSheet(own, SUNNY, foot), litSheet(own, SHADED, foot), number);
}
fn woodCorner(id: u32, number: u32, moved: vec2f) -> Edge {
  let foot = woods[number].foot;
  let height = woods[number].height;
  let k = i32(id >> 1u);
  let here = woods[number].line[k].xyz;
  let run = woods[number].line[min(k + 1, ${PLACES - 1})].xy - woods[number].line[max(k - 1, 0)].xy;
  let side = select(-1.0, 1.0, (id & 1u) == 1u);
  let across = normalize(vec2f(run.y, -run.x) + vec2f(1e-5, 0.0)) * side;
  let at = standing(here.xy + across * here.z, foot, height, woods[number].chance, moved);
  let clip = cornerOf(at, foot + vec3f(0.0, 0.5 * height, 0.0), woods[number].depth);
  let own = woods[number].colour.rgb * toneOf(length(foot));
  return Edge(clip, vec3f(vec2f(side, 1.0) * max(here.z, 1e-4), 0.0), at, litSheet(own, SUNNY, foot), litSheet(own, SHADED, foot), number);
}
@vertex fn crown_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Edge { return crownCorner(id, number, vec2f(0.0)); }
@vertex fn crownShade_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Edge {
  let foot = crowns[number].foot;
  return crownCorner(id, number, fallsFrom(foot) * longOf(crowns[number].height, length(foot)));
}
@vertex fn wood_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Edge { return woodCorner(id, number, vec2f(0.0)); }
@vertex fn woodShade_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Edge {
  let foot = woods[number].foot;
  return woodCorner(id, number, fallsFrom(foot) * longOf(0.5 * woods[number].height, length(foot)));
}
fn acrossOf(e: Edge) -> f32 { return e.on.x / max(e.on.y, 1e-5); }
/** a tree's paper, by how much of the light reaches it there, 0 to 1 */
fn papered(e: Edge, met: f32) -> vec4f {
  let across = acrossOf(e);
  let share = clamp((1.0 - abs(across)) / max(fwidth(across), 1e-4), 0.0, 1.0);
  let way = normalize(e.at);
  let colour = mix(e.dark, e.colour, met);
  return vec4f(colour * grainOf(vec2f(atan2(way.x, way.z), way.y)) * share, share);
}
@fragment fn crown_fs(e: Edge) -> @location(0) vec4f {
  let faces_ = textureSample(faces, smoothly, vec2f(0.5 + 0.5 * acrossOf(e), e.on.z), e.number).xyz;
  return papered(e, metBy(normalize(faces_ + vec3f(0.0, 1e-3, 0.0)), lightWay()));
}
/** (a trunk is round: from side to side it faces from one hand to the other, by way of the Eye) */
@fragment fn wood_fs(e: Edge) -> @location(0) vec4f {
  let away = normalize(e.at.xz);
  let side = clamp(acrossOf(e), -1.0, 1.0);
  let faces_ = vec2f(away.y, -away.x) * side - away * sqrt(1.0 - side * side);
  return papered(e, metBy(vec3f(faces_.x, 0.0, faces_.y), lightWay()));
}
@fragment fn shade_fs(e: Edge) -> @location(0) vec4f {
  let across = acrossOf(e);
  return laidShadow(SHADE * smoothstep(0.0, max(0.05, 1.5 * fwidth(across)), 1.0 - abs(across)), e.at);
}`;

/** steps up a standing sheet, by which it bends as the view does */
export const STEPS = 4;
/** how many times higher and wider than its form a sheet is drawn, so that its shadow has room */
const ROOM = 1.08;
export const CARD_NUMBERS = 20;
/** Rocks and people, each cut from its own shape in the scene. */
export const CARD_WGSL = (
  /** @type {any} */ materials,
  /** @type {readonly string[]} */ programs,
) => /* wgsl */ `${PAPER(materials)}
${SOLID_PAINTED_WGSL(programs)}
// foot: from the Eye, east, up and north; half: its picture's half width, tall: its height; layer: which picture;
// depth: its place between the land's sheets, metres
struct Card { foot: vec3f, half: f32, tall: f32, layer: f32, person: f32, chance: f32, depth: f32, a: f32, b: f32, c: f32, skin: vec4f, clothes: vec4f }
@group(1) @binding(0) var<storage, read> cards: array<Card>;
@group(1) @binding(1) var edges: texture_2d<f32>;
@group(1) @binding(2) var cuts: texture_2d_array<f32>;
@group(1) @binding(3) var smoothly: sampler;
${LYING}
struct Corner { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) at: vec3f, @location(2) @interpolate(flat) number: u32,
  @location(3) @interpolate(flat) falls: vec2f }
@vertex fn card_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Corner {
  let card = cards[number];
  let c = vec2f(select(1.0, -1.0, (id & 1u) == 0u) * ${ROOM}, f32(id >> 1u) / ${STEPS}.0 * ${2 * ROOM - 1} - ${(ROOM - 1).toFixed(2)});
  let away = normalize(card.foot.xz);
  let at = card.foot + vec3f(away.y, 0.0, -away.x) * (c.x * card.half) + vec3f(0.0, c.y * card.tall, 0.0);
  let clip = cornerOf(at, card.foot + vec3f(0.0, 0.5 * card.tall, 0.0), card.depth);
  let falls = fallsFrom(card.foot) * vec2f(1.0, -1.0) * longOf(2.0 * max(card.tall, card.half), length(card.foot));
  return Corner(clip, vec2f(0.5 + 0.5 * c.x, 1.0 - c.y), at, number, falls / vec2f(2.0 * card.half, card.tall));
}
fn cut(uv: vec2f, layer: i32, level: f32) -> vec4f {
  // (nothing is past a picture's edge: its last pixels must not go on for ever)
  let inside = all(uv >= vec2f(0.0)) && all(uv <= vec2f(1.0));
  return textureSampleLevel(cuts, smoothly, uv, layer, level) * f32(inside);
}
/** how far inside its outline a place is, over 0 in it: a rock's is as plain as scissors make it */
fn outlined(uv: vec2f, card: Card) -> f32 { return cut(uv, i32(card.layer), select(1.6, 0.0, card.person > 0.5)).a - 0.5; }
/** the form itself: closed, and shaded by which way it faces */
@fragment fn card_fs(c: Corner) -> @location(0) vec4f {
  let card = cards[c.number];
  let layer = i32(card.layer);
  let in_ = outlined(c.uv, card);
  let share = clamp(in_ / max(fwidth(in_), 0.003) + 0.5, 0.0, 1.0);
  let marked = cut(c.uv, layer, select(1.8, 0.0, card.person > 0.5));
  let here = marked.rgb / max(marked.a, 0.02);
  let skin = here.r - 0.5;
  let skinSoft = max(fwidth(skin), 0.02);
  // (a person's picture keeps the skin first, then how far they face to the right and up: what one sees of them faces the Eye)
  var faces_ = here * 2.0 - 1.0;
  if card.person > 0.5 {
    let round = cut(c.uv, layer, 1.5);
    let on = round.gb / max(round.a, 0.02) * 2.0 - 1.0;
    let away = normalize(card.foot.xz);
    faces_ = vec3f(away.y, 0.0, -away.x) * on.x + vec3f(0.0, on.y, 0.0) - vec3f(away.x, 0.0, away.y) * sqrt(max(1.0 - dot(on, on), 0.0));
  }
  let share_ = litShare(metBy(normalize(faces_ + vec3f(0.0, 1e-3, 0.0)), lightWay()));
  if share <= 0.02 { discard; }
  let far = length(c.at);
  // what each is of, asked of its own matter at this spot (painted.ts)
  let place = vec3f((c.uv.x - 0.5) * 2.0 * card.half, (1.0 - c.uv.y) * card.tall, 0.0);
  let finest = pixelSize() * far;
  let its = solidAt(card.clothes.w, card.clothes.rgb, card.tall, place, 0.6, card.chance, finest);
  var colour = its.tint;
  var glow = its.glow;
  if card.person > 0.5 {
    let bare = solidAt(card.skin.w, card.skin.rgb, card.tall, place, 0.6, card.chance, finest);
    let part = clamp(skin / skinSoft + 0.5, 0.0, 1.0);
    colour = mix(colour, bare.tint, part);
    glow = mix(glow, bare.glow, part);
  } else {
    colour = snowedOn(colour * toneOf(far) * 1.1, 0.6, card.chance);
  }
  let way = normalize(c.at);
  let lit = weathered(colour * grainOf(vec2f(atan2(way.x, way.z), way.y)) * (direct_() * share_ + fill_()), c.at);
  return vec4f(glowing(lit, glow).rgb * share, share);
}
@fragment fn shadow_fs(c: Corner) -> @location(0) vec4f {
  let shade = SHADE * smoothstep(-0.25, 0.1, outlined(c.uv - c.falls, cards[c.number]));
  return laidShadow(shade, c.at);
}`;
