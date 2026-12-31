// @ts-check
// How the sheets of cut paper look (paper.js): the land's, all in one program for the whole picture, and those that stand by
// themselves. A sheet is one flat colour, with the thin bright line of its cut edge and the shadow it lets fall.
import { SOLID_PAINTED_WGSL } from './painted.ts';
import { ROUND, SHEETS } from './paper-cut.js';

/** what both share @param {typeof import('./shape.js').estuary.materials} materials */
const PAPER = (materials) => {
  const vec = (/** @type {number[]} */ c) => `vec3f(${c.map((x) => x.toFixed(4)).join(', ')})`;
  return /* wgsl */ `
struct Paper { snow: vec4f, water: vec4f }  // the snow line, whether there is any, the Eye's height over the sea; the river's colour
const ROUND = ${ROUND};
const SHEETS = ${SHEETS};
const ROCK = ${vec(materials.rock)};
const MEADOW = ${vec(materials.meadow)};
const SNOW = ${vec(materials.snow)};
const WOODS = vec3f(0.060, 0.125, 0.085);
const TURN = 6.2831853;
/** the air between is thicker before paper, so that each sheet stands apart from the next */
const AIR = 2.4;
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
/** blades of paper cut into a near sheet's edge: how far the edge stands over the land's here, for a place so high over it.
 * (rise over the edge and size are metres a metre out) */
fn blades(turn: f32, over: f32, far: f32, k: i32, soft: f32) -> f32 {
  let wide = 0.11 / max(far, 7.0);
  if over > 5.5 * wide { return 0.0; }
  var most = 0.0;
  let cells = floor(TURN / wide);
  let size = TURN / cells;
  let gust = windAt(vec3f(sin(turn), 0.0, cos(turn)) * far, 1.0);
  let lean = dot(gust.xz, vec2f(cos(turn), -sin(turn))) * 0.16;
  let mid = floor(turn / size);
  for (var i = -3; i < 4; i++) {
    let cell = mid + f32(i);
    let own = rand4(8110u + u32(k), vec3i(i32(cell), 0, 0));
    let high = (1.6 + 3.4 * own.x * own.x) * wide;
    let up = over / high;
    if up >= 1.0 { continue; }
    let bent = (lean + 0.9 * (own.y - 0.5)) * up * up * wide * 1.6;
    let half_ = 0.62 * size * (1.0 - up);
    let off = abs(turn - (cell + own.z) * size - bent);
    most = max(most, 1.0 - smoothstep(half_ - 0.5 * soft, half_ + 0.5 * soft, off));
  }
  return most;
}
/** how much of a sheet covers a place */
fn covers(turn: f32, slope: f32, edge: vec4f, k: i32, soft: f32) -> f32 {
  let own = clamp((edge.x - slope) / soft + 0.5, 0.0, 1.0);
  if own >= 1.0 || k > 6 || edge.w > 0.6 || slope < edge.x { return own; }
  return max(own, blades(turn, slope - edge.x, edge.y, k, soft));
}
/** a cut's own unevenness: what the snow and the rock end along */
fn ragged(turn: f32, k: i32) -> f32 {
  let salt = 8120u + u32(k);
  return 1.1 * (vnoise(vec2f(turn * 17.0, 0.0), salt) - 0.5) + 0.7 * (vnoise(vec2f(turn * 61.0, 1.5), salt) - 0.5)
    + 0.35 * (vnoise(vec2f(turn * 190.0, 3.5), salt) - 0.5);
}
/** the same for a border that runs across a sheet: papers torn to a shape, not a line down it */
fn torn(turn: f32, slope: f32, k: i32) -> f32 {
  let p = vec2f(turn * 26.0 + f32(k) * 7.0 + slope * 14.0, slope * 34.0);
  return 1.5 * (vnoise(p, 8140u) - 0.5) + 0.7 * (vnoise(p * vec2f(3.1, 2.3), 8141u) - 0.5) + 0.2 * (vnoise(p * vec2f(9.0, 6.0), 8142u) - 0.5);
}
/** little flowers cut from paper, as many to the eye near and far: its colour; and 1 on one, a quarter where its shadow lies */
fn flowerAt(turn: f32, slope: f32, falls: vec2f) -> vec4f {
  let far = 1.7 / -slope;
  let grid = vec2f(floor(TURN * 13.0) / TURN * turn, log(far) * 9.0);
  let cell = floor(grid);
  var out = vec4f(0.0);
  for (var i = 0; i < 9; i++) {
    let c = cell + vec2f(f32(i % 3) - 1.0, f32(i / 3) - 1.0);
    let own = rand4(8150u, vec3i(vec2i(c), 0));
    let kind = rand4(8151u, vec3i(vec2i(c), 0));
    if own.x > 1.1 * vnoise(c * vec2f(0.17, 0.3), 8152u) - 0.12 { continue; }
    let at = (c + 0.15 + 0.7 * own.yz);
    let off_ = exp(at.y / 9.0);
    let middle = vec2f(at.x * TURN / floor(TURN * 13.0), -1.7 / off_);
    let size = (0.045 + 0.04 * own.w) / max(off_, 3.0);
    let d = (vec2f(turn, slope) - middle) / size;
    let petals = 0.72 + 0.28 * cos(atan2(d.y, d.x) * 5.0 + kind.x * TURN);
    let r = length(d);
    if r < petals {
      let hue = vnoise(c * vec2f(0.09, 0.2) + 40.0, 8153u) + 0.35 * (kind.y - 0.5);
      var tint = vec3f(0.80, 0.80, 0.74);
      if hue > 0.62 { tint = vec3f(0.16, 0.22, 0.70); }
      else if hue > 0.50 { tint = vec3f(0.62, 0.20, 0.44); }
      else if hue < 0.28 { tint = vec3f(0.85, 0.55, 0.06); }
      return vec4f(select(tint, vec3f(0.80, 0.48, 0.05), r < 0.26), 1.0);
    }
    if length(d - falls * 0.45) < 0.85 { out = vec4f(0.0, 0.0, 0.0, 0.25); }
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
  let green = mix(MEADOW * view[7].xyz * mix(vec3f(0.80, 0.92, 0.9), vec3f(1.12, 1.05, 0.95), own), SNOW, snowy);
  let trees = mix(WOODS * (0.85 + 0.4 * own), SNOW * 0.7, 0.3 * snowy);
  let stone = ROCK * mix(vec3f(0.50, 0.52, 0.60), vec3f(0.72, 0.70, 0.72), own);
  // the shadow of what lies before it: how far under the nearer edges a little way toward the light this place is
  let reach = 0.010 + 0.016 * smoothstep(3.0, 40.0, 60.0 / far);
  let from_ = vec2f(turn - falls.x * reach, slope - falls.y * reach);
  let fb = bearingOf(from_.x);
  var nearer = -1e9;
  for (var j = max(k - 5, 0); j < k; j++) {
    nearer = max(nearer, max(edgeAt(fb, j).x, edgeAt(b, j).x - 0.6 * falls.y * reach) - slope);
  }
  // (what stands over a place lets its shadow fall there: the nearer edge, moved by where the light is)
  var shade = smoothstep(-reach, reach * 0.35, nearer) * 0.75;
  var colour = green;
  // papers laid on it, each with an edge and a shadow of its own
  let high = paper.snow.z + slope * far;
  let rag = ragged(turn, k);
  let ragBy = ragged(from_.x, k);
  let highBy = paper.snow.z + from_.y * far;
  let tear = torn(turn, slope, k);
  if k > 7 && edge.w + 0.5 * tear + clamp((high - 700.0) / 1200.0, -0.4, 0.7) > 0.5 { colour = stone; }
  // (woods stand on what is low, and thin out as they climb)
  if k > 7 && edge.z > 0.4 + 0.5 * tear + max(high - 500.0, 0.0) / 1200.0 { colour = trees; }
  // (steep rock keeps little of it: it shows through in patches)
  let kept = paper.snow.x - 260.0 * (1.0 - edge.w) + 200.0 * edge.w;
  let line = kept + 520.0 * rag + 1100.0 * edge.w * tear;
  let lineBy = kept + 520.0 * ragBy + 1100.0 * edge.w * torn(from_.x, from_.y, k);
  if paper.snow.y > 0.5 && k > 7 {
    let snow = clamp((high - line) / (soft * far) + 0.5, 0.0, 1.0);
    let by = smoothstep(-0.25 * reach * far, 0.5 * reach * far, highBy - lineBy);
    shade = max(shade, 0.55 * by * (1.0 - snow));
    colour = mix(colour, SNOW * mix(vec3f(0.80, 0.86, 0.95), vec3f(1.0), own), snow);
  }
  let wet = waterAt(b, k);
  let dry = slope < wet.x || slope > wet.y;
  if k <= 6 && dry && snowy < 0.5 && slope < -0.02 {
    let f = flowerAt(turn, slope, falls);
    colour = mix(colour, f.rgb, step(0.5, f.a));
    shade = max(shade, 0.5 * step(0.1, f.a) * step(f.a, 0.5));
  }
  if wet.y > wet.x {
    // cut out of the land, with the blue lying under
    let in_ = clamp(min(slope - wet.x, wet.y - slope) / soft + 0.5, 0.0, 1.0);
    let depth_ = 0.5 * reach;
    colour = mix(colour, paper.water.rgb, in_);
    shade = max(shade, 0.6 * in_ * (1.0 - smoothstep(0.0, depth_, wet.y - slope)));
  }
  let rim = (1.0 - smoothstep(1.0 * soft, 2.6 * soft, edge.x - slope)) * step(slope, edge.x);
  colour *= 1.0 + 0.22 * rim;
  return shown(sheetLit(colour * grainOf(vec2f(turn, slope)), shade, way * far * AIR));
}
struct Found { k: i32, share: f32, next: i32 }
/** the nearest sheet here, how much of it covers the place, and the one behind it; -1: the sky */
fn found(turn: f32, slope: f32, b: Bearing, soft: f32) -> Found {
  var out = Found(-1, 0.0, -1);
  for (var k = 0; k < SHEETS; k++) {
    let share = covers(turn, slope, edgeAt(b, k), k, soft);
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
  // (by the sheets' own edges alone: the sky is drawn behind the blades of grass too)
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
  let d = edgeAt(b, k).y / level;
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
// a share; bends: how much the wind moves it; layer: which picture
struct Card { foot: vec3f, half: f32, tall: f32, crown: f32, bends: f32, layer: f32, kind: f32, chance: f32, spare: vec2f, skin: vec4f, clothes: vec4f }
@group(1) @binding(0) var<storage, read> cards: array<Card>;
@group(1) @binding(1) var cuts: texture_2d_array<f32>;
@group(1) @binding(2) var smoothly: sampler;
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
fn cardSeen(c: Corner, depthOnly: bool) -> vec4f {
  let card = cards[c.number];
  let layer = i32(card.layer);
  let plant = card.kind < 0.5;
  // (a tree is cut with big scissors; a rock and a person as they are)
  let level = select(1.0, log2(f32(textureDimensions(cuts).x) / 100.0) + select(0.2, 1.8, card.tall < 2.6), plant);
  let line = select(0.5, 0.45, plant);
  let here = formed(c.uv, layer, level);
  let soft = max(fwidth(here), 0.004);
  let broad = log2(f32(textureDimensions(cuts).x) / 128.0) + 3.3;
  let thick = formed(c.uv, layer, broad);
  let thickSoft = max(fwidth(thick), 0.004);
  let share = clamp((here - line) / soft + 0.5, 0.0, 1.0);
  if depthOnly { return vec4f(share); }
  let size = vec2f(2.0 * card.half, card.tall);
  // the shadow: the same shape further off, softer, let fall on whatever is behind
  let fall = c.falls * vec2f(1.0, -1.0) * (0.045 * max(card.tall, card.half)) / size;
  let shade = select(0.42, 0.2, plant && card.tall < 2.6) * smoothstep(0.02, line + 0.25, formed(c.uv - fall, layer, level + 1.0));
  if share <= 0.0 {
    if shade < 0.004 { return vec4f(0.0); }
    return vec4f(0.0, 0.0, 0.0, shade);
  }
  var colour: vec3f;
  var within = 0.0;
  var glow = vec3f(0.0);
  if plant {
    colour = meanOf(vec2f(0.5, 0.45), layer, 7.0) * (0.95 + 0.4 * card.chance);
    // the trunk, below where the leaves begin
    let trunk = meanOf(vec2f(0.5, 1.0 - 0.45 * card.crown), layer, 3.0);
    let low = 1.0 - c.uv.y < card.crown * (0.92 + 0.12 * sin(c.uv.x * 40.0));
    if low && card.crown > 0.04 { colour = trunk; }
    else {
      // a second sheet on the first, where the crown is thick
      let by = formed(c.uv - 0.7 * fall, layer, broad);
      let top = clamp((thick - 0.60) / thickSoft + 0.5, 0.0, 1.0);
      within = 0.5 * smoothstep(0.5, 0.72, by) * (1.0 - top);
      colour = mix(colour, colour * 1.45 + vec3f(0.012, 0.02, 0.0), top);
    }
    colour = snowedOn(colour, 0.75, card.chance);
  } else {
    // what each is of, asked of its own matter at this spot (painted.ts)
    let place = vec3f((c.uv.x - 0.5) * size.x, (1.0 - c.uv.y) * size.y, 0.0);
    let finest = pixelSize() * length(c.at);
    var its = solidAt(card.clothes.w, card.clothes.rgb, card.tall, place, 0.6, card.chance, finest);
    if card.kind > 1.5 {
      // two papers, skin and clothes, told apart by the red of the picture's own mark
      let skin = cut(c.uv, layer, 1.0);
      if skin.r > 0.5 * skin.a { its = solidAt(card.skin.w, card.skin.rgb, card.tall, place, 0.6, card.chance, finest); }
    }
    colour = select(its.tint, snowedOn(its.tint, 0.6, card.chance), card.kind < 1.5);
    glow = its.glow;
  }
  let inner = clamp((here - line) / soft - 1.6, 0.0, 1.0);
  colour *= 1.0 + 0.25 * (1.0 - inner);
  let way = normalize(c.at);
  let lit = sheetLit(colour * grainOf(vec2f(atan2(way.x, way.z), way.y)), within, c.at * AIR);
  let seen = glowing(lit, glow).rgb;
  return vec4f(seen * share, share + shade * (1.0 - share));
}
@fragment fn card_fs(c: Corner) -> @location(0) vec4f { return cardSeen(c, false); }
@fragment fn depth_fs(c: Corner) -> @location(0) vec4f {
  if cardSeen(c, true).a < 0.5 { discard; }
  return vec4f(0.0);
}`;
