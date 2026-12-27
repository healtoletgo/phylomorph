import { allocator, compileWGSL } from './gpu.js';
import { createGrowth, RISEN, SHOOT, TOP } from './growth.js';
import { focal, project } from './lens.js';
import { breathIn, darkness } from './light.js';

// A seed: a stone that glows on the ground and, pressed, grows a stem whose leaves are choices, each with its name in it.
// The leaves are those of the early studies (docs/vegetation/study.html, docs/ink/guide.html): they unroll base first and
// tip last, a midrib and side veins stand dark against the sun, and the light behind comes through. How far each has grown
// is growth.js's; here they are drawn, and the places a press is tried against are worked out as the shader has them.

/** numbers a leaf is drawn with */
const EACH = 16;
/** and a stem */
const EACH_STEM = 8;
/** a leaf's mesh: steps along it, and across */
const ALONG = 24;
const ACROSS = 10;
/** the stem's: rings, and sides */
const RISE = 28;
const SIDES = 8;
/** the stone's */
const ROUND = 40;
const DOWN = 20;
/** a name's place in the picture of names, pixels; how many stand side by side; and how many sizes of it are kept */
const ROW = [512, 160];
const COLUMNS = 2;
const SIZES = 5;
/** the share of a leaf its name is written along: from, and how much */
const WRITTEN = [0.19, 0.66];

/** The seed's own shaders, for the most leaves and stems its plant can have at once. */
const shaders = (most, tallest) => /* wgsl */ `
struct Plant {
  foot: vec4f,     // on the ground, from the Eye (east, up, north); how far into a slow breath
  right: vec4f,    // the Eye's right as it looks at the plant; how dark it is, 0 by day to 1
  toward: vec4f,   // toward the Eye, level; how much of the plant is up
  air: vec4f,      // how much the air moves it, 0 while a leaf is held still
}
struct Leaf {
  at: vec3f, side: f32,
  lift: f32, turn: f32, unrolled: f32, written: f32,
  long: f32, wide: f32, row: f32, own: f32,
  lit: f32, open: f32, spare2: vec2f,
}
struct Stem {
  foot: vec2f, side: f32, long: f32,   // where it starts, right and up; the way it runs out, 0 for straight up; its length
  grown: f32, spare: f32, spare2: vec2f,
}
@group(1) @binding(0) var<uniform> plant: Plant;
@group(1) @binding(1) var<uniform> leaves: array<Leaf, ${most}>;
@group(1) @binding(2) var<uniform> stems: array<Stem, ${tallest}>;
@group(1) @binding(3) var names: texture_2d<f32>;                   // red the name, green close round it, blue the light it throws
@group(1) @binding(4) var fine: sampler;
const UP = vec3f(0.0, 1.0, 0.0);
/** the place of the plant's own right, up and toward */
fn stand(p: vec3f) -> vec3f { return plant.foot.xyz + plant.right.xyz * p.x + UP * p.y + plant.toward.xyz * p.z; }
/** a place along a stem before it strays: right, and up (growth.js along) */
fn along(one: Stem, s: f32) -> vec2f {
  if one.side == 0.0 { return one.foot + vec2f(0.0, s); }
  let a = min(1.0, s / ${SHOOT.long}) * 1.57079633;
  return one.foot + vec2f(one.side * ${SHOOT.out} * sin(a), ${SHOOT.up} * (1.0 - cos(a)) + max(0.0, s - ${SHOOT.long}));
}
/** how far a stem strays at a height, with the height (growth.js bendAt), and how far the wind has it there */
fn bendAt(y: f32) -> vec3f { return vec3f(0.05 * sin(2.3 * y + 0.4) - 0.0195, y, 0.03 * sin(1.7 * y)); }
fn sway(y: f32) -> vec3f {
  let wind = windAt(plant.foot.xyz, 0.6);
  return vec3f(wind.x, 0.0, wind.z) * 0.0035 * y * y * plant.air.x;
}
/** light that is the plant's own, over what the eye has set itself to */
fn glowing(colour: vec3f, at: vec3f, own: vec3f) -> vec4f {
  return vec4f(display(expose_evaluate(weathered(colour, at)) + own), 1.0);
}

struct Blade {
  @builtin(position) clip: vec4f,
  @location(0) at: vec3f,
  @location(1) facing: vec3f,
  @location(2) on: vec2f,                    // along it, and across in half widths
  @location(3) half_: f32,                   // half its width there, metres
  @location(4) @interpolate(flat) leaf: u32,
  @location(5) over: f32,
  @location(6) past: f32,
}
const STALK = 0.1;
/** half a leaf's width along it: a thin stalk, broad soon after, drawn out to a point */
fn outline(u: f32) -> f32 {
  let t = max(u - STALK, 0.0) / (1.0 - STALK);
  return max(pow(t, 0.5) * pow(max(1.0 - t, 0.0), 0.82) / 0.4166, 0.034 * (1.0 - t));
}
@vertex fn leaf_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) k: u32) -> Blade {
  let one = leaves[k];
  let u = f32(id / ${ACROSS + 1}u) / ${ALONG}.0;
  let v = 2.0 * f32(id % ${ACROSS + 1}u) / ${ACROSS}.0 - 1.0;
  let g = one.unrolled;
  let out = plant.right.xyz * one.side;
  let ahead = normalize(out * cos(one.lift) * cos(one.turn) + UP * sin(one.lift) + plant.toward.xyz * sin(one.turn));
  var face = plant.toward.xyz * 0.93 + UP * 0.34;
  face = normalize(face - ahead * dot(face, ahead));
  var side = cross(face, ahead);
  side *= sign(dot(side, UP));
  // along the midrib: rolled up toward the Eye while young, the tip last to open; grown, its own weight bends it
  var p = vec3f(0.0);
  var way = ahead;
  var n = face;
  let flutter = plant.air.x * 0.05 * sin(clock() * (1.3 + one.own) + one.own * 40.0) * g;
  for (var i = 0; i < 12; i++) {
    let s = u * (f32(i) + 0.5) / 12.0;
    let roll = 7.0 * (1.0 - g) * pow(s, 1.25) + flutter * s;
    way = normalize(ahead * cos(roll) + face * sin(roll) - UP * 0.55 * g * s * s);
    n = face * cos(roll) - ahead * sin(roll);
    p += way * (one.long * mix(0.12, 1.0, g) * u / 12.0);
  }
  n = normalize(n - way * dot(n, way));
  side = normalize(side - way * dot(side, way));
  let half_ = 0.5 * one.wide * outline(u) * mix(0.35, 1.0, g);
  let cup = mix(2.6, 0.5, g);
  let ruffle = 0.012 * g * sin(u * 19.0 + one.own * 30.0) * v * v * sin(3.14159 * u);
  p += half_ * (side * sin(cup * v) + n * (1.0 - cos(cup * v))) / cup + n * ruffle;
  var b: Blade;
  b.at = stand(one.at) + p + sway(one.at.y);
  b.facing = normalize(n * cos(cup * v) - side * sin(cup * v));
  b.on = vec2f(u, v);
  b.half_ = half_;
  b.leaf = k;
  b.over = b.at.y - plant.foot.y;
  b.past = groundPast(b.at, max(b.over, 0.0));
  b.clip = clipOf(b.at);
  if g <= 0.001 { b.clip = vec4f(2.0, 2.0, 2.0, 1.0); }
  return b;
}
/** how much of a line of a half width covers a pixel so far from it */
fn line(away: f32, half_: f32, px: f32) -> f32 {
  return clamp((half_ - away) / max(px, 1e-6) + 0.5, 0.0, 1.0) * min(1.0, 2.0 * half_ / max(px, 1e-6) + 0.15);
}
@fragment fn leaf_fs(b: Blade) -> @location(0) vec4f {
  let one = leaves[b.leaf];
  let u = b.on.x;
  let across = b.on.y * b.half_;             // metres from the midrib
  let along = u * one.long;
  // its name: along the midrib, read from the left on either side of the stem
  var read = (u - ${WRITTEN[0]}) / ${WRITTEN[1]};
  if one.side < 0.0 { read = 1.0 - read; }
  let strip = ${WRITTEN[1]} * one.long * ${ROW[1] / ROW[0]};
  let down = 0.5 - across / strip;
  let place = vec2f(one.row % ${COLUMNS}.0, floor(one.row / ${COLUMNS}.0)) + clamp(vec2f(read, down), vec2f(0.0), vec2f(1.0));
  let ink = textureSample(names, fine, place * vec2f(${ROW[0]}.0, ${ROW[1]}.0) / vec2f(textureDimensions(names)));
  // it is written from its first letter to its last as the leaf opens, brightest where the light is writing
  let front = 1.1 * one.written;
  let on = step(0.0, read) * step(read, 1.0) * step(abs(down - 0.5), 0.5) * (1.0 - smoothstep(front - 0.08, front, read));
  let pen = exp(-pow((read - front + 0.06) / 0.06, 2.0)) * smoothstep(0.0, 0.1, 1.0 - one.written);
  let name = ink.r * on;
  let thrown = ink.b * on;

  let px = pixelSize() * length(b.at);
  let t = max(u - STALK, 0.0) / (1.0 - STALK);
  let midrib = line(abs(across), 0.0036 * (1.0 - 0.75 * t), px);
  // side veins leave the midrib and turn toward the tip as they near the margin
  let out = abs(b.on.y);
  let k = (t - (0.13 + 0.1 * out) * out) * 8.0;
  let off = abs(fract(k) - 0.5) / 8.0 * one.long;
  let sides = line(off, 0.0011, px) * (1.0 - smoothstep(0.72, 0.97, out)) * step(0.0, k) * step(STALK, u);
  let net = 0.5 + 0.5 * sin(along * 900.0 + 7.0 * sin(across * 420.0)) * sin(across * 800.0);
  let vein = max(midrib, 0.75 * sides) * (1.0 - 0.9 * ink.g * on);

  let ray = normalize(b.at);
  var n = normalize(b.facing);
  // the tissue swells a little between its veins
  n = normalize(n + UP * 0.16 * sin(6.28318 * k) * (1.0 - out) * select(-1.0, 1.0, b.on.y > 0.0));
  let l = lightWay();
  let turn = dot(n, l);
  let young = 1.0 - smoothstep(0.5, 1.0, one.unrolled);
  let green = mix(vec3f(0.105, 0.225, 0.032), vec3f(0.24, 0.33, 0.06), max(young, 0.35 * one.own));
  let face = green * (1.0 + 0.55 * vein) * (0.94 + 0.06 * net);
  // what comes through: the light on the far side, warm and yellow green, most where the leaf is thin and toward the sun
  let thin = mix(0.72, 1.12, smoothstep(0.0, 1.0, out)) * (1.0 - 0.62 * vein) * (0.93 + 0.07 * net);
  let through = vec3f(0.36, 0.52, 0.055) * thin;
  let toward = max(dot(ray, l), 0.0);
  let behind = max(0.2 - turn, 0.0) / 1.2 * (1.0 + 1.6 * pow(toward, 5.0));
  let sun = direct_evaluate(vec3f(0.0)) * b.past;
  var colour = face * (sun * max(turn, 0.0) + fill_evaluate(n) * 0.9)
    + through * (sun * behind + fill_evaluate(-n) * 0.55);
  let half_way = normalize(l - ray);
  colour += sun * 0.05 * pow(max(dot(n, half_way), 0.0), 40.0) * step(0.0, turn);

  let night = plant.right.w;
  // The name is written in the stone's light, come up the stem and along the midrib: white gold in the letters, warm on the
  // leaf about them. The leaf is in shade close round it, so that it reads in full sun as it does at night.
  let breath = mix(0.85, 1.1, plant.foot.w);
  let fed = midrib * (1.0 - 0.9 * ink.g * on) * (1.0 - smoothstep(0.1, 0.5, u));
  colour *= (1.0 - 0.8 * ink.g * on) * (1.0 - 0.45 * thrown) * (1.0 - name);
  var own = night * vec3f(0.05, 0.12, 0.03) * thin * (1.0 - name);
  own += breath * (name * (1.0 + 2.0 * pen) * vec3f(2.6, 1.95, 0.95) + ((0.26 + 1.2 * pen) * thrown * (1.0 - name) + 0.7 * fed) * vec3f(1.0, 0.63, 0.2));
  own += (0.5 * one.lit + 0.22 * one.open) * vec3f(0.16, 0.2, 0.03) * (0.5 + thin) * (1.0 - name);
  return glowing(colour, b.at, own);
}

struct Stalk {
  @builtin(position) clip: vec4f,
  @location(0) at: vec3f,
  @location(1) facing: vec3f,
  @location(2) y: f32,
  @location(3) tip: f32,
  @location(4) @interpolate(flat) grown: f32,
}
@vertex fn stem_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) k: u32) -> Stalk {
  let one = stems[k];
  let s = f32(id / ${SIDES + 1}u) / ${RISE}.0;
  let a = 6.283185307 * f32(id % ${SIDES + 1}u) / ${SIDES}.0;
  let end = one.long * smoothstep(0.0, ${RISEN}, one.grown);
  let on = along(one, end * s);
  let ahead = normalize(along(one, end * s + 0.01) - on);
  let y = on.y;
  // thinner the farther along, a shoot thinner than the first stem, and a point at the end
  let thick = select(vec2f(0.0085, 0.005), vec2f(0.0135, 0.0055), one.side == 0.0);
  let r = mix(thick.x, thick.y, end * s / one.long) * smoothstep(0.0, 0.09, end * (1.0 - s));
  let round = (plant.right.xyz * ahead.y - UP * ahead.x) * cos(a) + plant.toward.xyz * sin(a);
  var p: Stalk;
  p.at = stand(bendAt(y) + vec3f(on.x, 0.0, 0.0)) + round * r + sway(y);
  p.facing = round;
  p.y = y;
  p.tip = end * (1.0 - s);
  p.grown = one.grown;
  p.clip = clipOf(p.at);
  return p;
}
@fragment fn stem_fs(p: Stalk) -> @location(0) vec4f {
  let n = normalize(p.facing);
  let l = lightWay();
  let past = groundPast(p.at, max(p.y, 0.0));
  let green = mix(vec3f(0.12, 0.13, 0.05), vec3f(0.15, 0.27, 0.05), smoothstep(0.1, 1.0, p.y));
  let colour = green * lightOn(n, past * max((dot(n, l) + 0.25) / 1.25, 0.0), 0.8, p.at);
  // the stone's light goes up it as it grows
  let rise = exp(-pow(p.tip / 0.11, 2.0)) * (1.0 - p.grown) + 0.5 * exp(-p.y / 0.12);
  // and once grown, a thread of it runs on up to the leaves
  let thread = pow(max(dot(n, -normalize(p.at)), 0.0), 8.0) * p.grown * mix(0.3, 0.5, plant.foot.w);
  return glowing(colour, p.at, vec3f(1.0, 0.66, 0.2) * (0.55 * rise + thread) + plant.right.w * vec3f(0.02, 0.045, 0.01));
}

struct Stone { @builtin(position) clip: vec4f, @location(0) at: vec3f, @location(1) facing: vec3f, @location(2) p: vec3f }
@vertex fn stone_vs(@builtin(vertex_index) id: u32) -> Stone {
  let a = 6.283185307 * f32(id % ${ROUND + 1}u) / ${ROUND}.0;
  let b = 3.14159265 * f32(id / ${ROUND + 1}u) / ${DOWN}.0;
  let ball = vec3f(sin(b) * cos(a), cos(b), sin(b) * sin(a));
  let uneven = 1.0 + 0.05 * sin(3.0 * ball.x + 1.0) + 0.04 * sin(4.0 * ball.z + 2.0 * ball.x);
  let size = vec3f(0.215, 0.105, 0.165) * uneven;
  var s: Stone;
  s.at = stand(ball * size + UP * 0.035);
  let n = normalize(ball / size);
  s.facing = plant.right.xyz * n.x + UP * n.y + plant.toward.xyz * n.z;
  s.p = ball;
  s.clip = clipOf(s.at);
  return s;
}
@fragment fn stone_fs(s: Stone) -> @location(0) vec4f {
  let n = normalize(s.facing);
  let colour = vec3f(0.115, 0.1, 0.09) * lightOn(n, max(dot(n, lightWay()), 0.0) * groundPast(s.at, max(s.at.y - plant.foot.y, 0.0)), 0.8, s.at);
  // light in its cracks, and through it all round them
  let q = s.p * 2.6;
  let w = q + 0.55 * vec3f(sin(2.1 * q.y + 1.0), sin(1.9 * q.z), sin(2.3 * q.x + 2.0));
  let crack = abs(sin(1.7 * w.x + 0.6) * sin(1.9 * w.z + 0.3) + 0.35 * sin(1.3 * w.y + w.x));
  let px = pixelSize() * length(s.at) / 0.1;
  let light = 1.0 - smoothstep(0.012, 0.06 + px, crack);
  // closed, it pulses slowly; it glows steadily while the plant is up
  let breath = mix(mix(0.2, 1.5, plant.foot.w), 1.3, plant.toward.w);
  let own = vec3f(1.0, 0.63, 0.2) * breath * (0.9 * light + 0.22 * exp(-5.0 * crack) + 0.03);
  return glowing(colour, s.at, own);
}

struct Halo { @builtin(position) clip: vec4f, @location(0) p: vec2f }
@vertex fn halo_vs(@builtin(vertex_index) id: u32) -> Halo {
  let p = vec2f(f32(id & 1u), f32(id >> 1u)) * 2.0 - 1.0;
  var h: Halo;
  h.p = p;
  // (drawn nearer along the same rays, so that the ground before the stone does not cut it off)
  h.clip = clipOf((stand(vec3f(0.0, 0.1, 0.0)) + plant.right.xyz * p.x * 1.1 + UP * p.y * 0.6) * 0.7);
  return h;
}
@fragment fn halo_fs(h: Halo) -> @location(0) vec4f {
  let r = dot(h.p, h.p);
  let light = max(exp(-4.5 * r) - 0.0111, 0.0) * mix(mix(0.12, 1.3, plant.foot.w), 0.8, plant.toward.w) * mix(0.3, 0.62, plant.right.w);
  return vec4f(vec3f(1.0, 0.62, 0.2) * light, 0.0);   // added to what is there
}`;

/** The names as a picture, in sizes each half the last. */
function writeNames(device, gpu, names) {
  const [wide, high] = /** @type {[number, number]} */ (ROW);
  const size = [wide * COLUMNS, high * Math.max(1, Math.ceil(names.length / COLUMNS))];
  const texture = gpu.texture({
    label: 'Arising leaf names',
    size,
    format: 'rgba8unorm',
    mipLevelCount: SIZES,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  for (let level = 0; level < SIZES; level++) {
    const scale = 1 / 2 ** level;
    const canvas = new OffscreenCanvas(size[0] * scale, size[1] * scale);
    const draw = canvas.getContext('2d');
    if (!draw) throw new Error('The leaves: the browser gives no 2D canvas to write their names on.');
    draw.scale(scale, scale);
    draw.fillStyle = '#000';
    draw.fillRect(0, 0, size[0], size[1]);
    draw.textAlign = 'center';
    draw.textBaseline = 'middle';
    draw.lineJoin = 'round';
    for (const [row, name] of names.entries()) {
      let px = 96;
      const set = () => {
        draw.font = `600 ${px}px "Avenir Next", Avenir, "Segoe UI", system-ui, sans-serif`;
      };
      set();
      px = Math.min(px, (px * (wide - 36)) / draw.measureText(name).width);
      set();
      const at = /** @type {const} */ ([((row % COLUMNS) + 0.5) * wide, (Math.floor(row / COLUMNS) + 0.52) * high]);
      // Each of the three is added to the others. The soft ones are the shadows of black strokes, which add nothing
      // themselves (Safari has no blur filter; a shadow's blur does not follow the scale).
      draw.globalCompositeOperation = 'lighter';
      draw.strokeStyle = '#000';
      for (const [colour, line, blur] of /** @type {const} */ ([
        ['#00f', 22, 26],
        ['#0f0', 16, 6],
      ])) {
        draw.shadowColor = colour;
        draw.shadowBlur = blur * scale;
        draw.lineWidth = line;
        draw.strokeText(name, ...at);
      }
      draw.shadowColor = 'transparent';
      draw.fillStyle = '#f00';
      draw.fillText(name, ...at);
      draw.globalCompositeOperation = 'source-over';
    }
    device.queue.copyExternalImageToTexture({ source: canvas }, { texture, mipLevel: level }, [
      canvas.width,
      canvas.height,
    ]);
  }
  return texture;
}

/** A grid of two triangles a square, `across` + 1 corners a row. */
function gridOf(along, across) {
  const indices = [];
  for (let i = 0; i < along; i++)
    for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j;
      indices.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1);
    }
  return indices;
}

/** Where a plant is on the screen: what a press finds, and the view that holds it all. `up` and `hidden` are the land's
 * word on it, asked each time. */
function reachOf({ east, north, right, toward, away, up, hidden, growth, stone: shows }) {
  // What a press finds. The leaves are where the shader has them, without the wind and the last of the roll.
  /** the place, from the Eye, of a place on the plant: its own right, up and toward */
  const stand = ([r, y, t]) => [east + right[0] * r + toward[0] * t, up() + y, north + right[2] * r + toward[2] * t];
  /** places along a leaf's midrib: its stalk's end, its middle, its tip */
  function midrib(s) {
    const [r, y, t] = s.at;
    const points = [];
    let [pr, py, pt] = [r, y, t];
    for (let i = 0; i < 12; i++) {
      const u = (i + 0.5) / 12;
      const [a, b, c] = [
        s.side * Math.cos(s.lift) * Math.cos(s.turn),
        Math.sin(s.lift) - 0.55 * u * u,
        Math.sin(s.turn),
      ];
      // (a curled leaf is short: growing or not, it is this long in the shader)
      const step = (s.length * (0.12 + 0.88 * s.unrolled)) / 12 / Math.hypot(a, b, c);
      [pr, py, pt] = [pr + a * step, py + b * step, pt + c * step];
      if (i === 1 || i === 5 || i === 11) points.push(stand([pr, py, pt]));
    }
    return points;
  }
  /** Each leaf that is open enough to press, on the screen: its midrib's points, its half width and its middle, pixels. */
  function onScreen(v, w, h) {
    const scale = focal(v, w, h);
    return growth.shown().flatMap((s) => {
      if ((s.unrolled < 0.6 && !s.open) || !s.wanted) return [];
      const points = midrib(s).map((p) => project(v, p, w, h));
      const middle = points[1];
      if (points.some((p) => !p) || !middle) return [];
      return [{ shown: s, points, middle, half: (0.5 * s.width * scale) / Math.hypot(...stand(s.at)) }];
    });
  }
  const stoneOn = (v, w, h) => {
    const middle = project(v, stand([0, 0.05, 0]), w, h);
    return middle && { middle, half: (0.2 * focal(v, w, h)) / Math.hypot(east, up(), north) };
  };
  const toLine = ([x, y], [ax, ay], [bx, by]) => {
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - ax - t * dx, y - ay - t * dy);
  };
  /**
   * What is under a point of the picture: a leaf, the stone, or nothing. `finger` is the least reach of either, pixels.
   * @returns {import('./growth.js').Shown | 'stone' | null}
   */
  function find(v, w, h, x, y, finger) {
    if (hidden()) return null;
    let best = null;
    let least = 1;
    for (const { shown, points, half } of onScreen(v, w, h)) {
      const d =
        Math.min(toLine([x, y], points[0], points[1]), toLine([x, y], points[1], points[2])) / Math.max(half, finger);
      if (d < least) [best, least] = [shown, d];
    }
    if (best) return best;
    const stone = shows && stoneOn(v, w, h);
    return stone && Math.hypot(x - stone.middle[0], y - stone.middle[1]) < Math.max(stone.half, finger)
      ? 'stone'
      : null;
  }
  /** The view that holds the whole plant as it will stand. */
  function frame(w, h) {
    const { left, right: end, top } = growth.room();
    // (its stone stands clear of the line one writes in, at the foot of the picture)
    const under = 0.12 + 0.13 * top;
    const tall = top + 0.18 + under;
    const aside = 0.5 * (left + end);
    const far = Math.hypot(away, up());
    const reach = Math.min(w / (end - left + 0.4), h / tall) * 0.94; // pixels a metre
    const middle = up() + 0.5 * tall - under;
    return {
      pan: (Math.atan2(east + right[0] * aside, north + right[2] * aside) * 180) / Math.PI,
      tilt: (Math.atan2(middle, away) * 180) / Math.PI,
      fov: Math.max(1, (2 * Math.atan(Math.max(w, h) / 2 / (reach * far)) * 180) / Math.PI),
    };
  }

  // (onScreen is for the buttons laid over the leaves)
  return { find, frame, onScreen };
}

/**
 * What a thing opens into when it is touched, as a layer of the picture, and what a press finds on it: a stem with leaves, and for a
 * seed its stone. It rests while the scene's clock is held.
 * @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene
 * @param {{x: number, z: number, touched: import('./growth.js').Leaf}} seed things.json's, in Landfall's coordinates
 * @param {boolean} [stone] whether it is a seed: the plant of another thing has no stone
 */
export async function createSeed(
  { device, code, layout, group, formats, depth, stats, pictureValues },
  scene,
  seed,
  stone = true,
) {
  const still = () => scene.still() || scene.wind.held !== null;
  const gpu = allocator(device, stats);
  const leaves = seed.touched.menu ?? [];
  const growth = createGrowth(leaves);
  const [east, north] = [seed.x, -seed.z];
  const away = Math.hypot(east, north);
  const right = [north / away, 0, -east / away];
  const toward = [-east / away, 0, -north / away];
  let up = 0;
  let hidden = false;
  /** the leaf under the pointer or the focus: it holds still, and is lighter */
  let held = /** @type {import('./growth.js').Leaf|null} */ (null);

  // (a seed that opens nothing has no leaves, and a buffer needs room for one)
  const most = { leaves: Math.max(1, growth.most.leaves), stems: growth.most.stems };
  const module = await compileWGSL(device, 'Arising seed', code + shaders(most.leaves, most.stems));
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own = device.createBindGroupLayout({
    label: 'Arising seed',
    entries: [
      ...[0, 1, 2].map((binding) => ({ binding, visibility: VERTEX | FRAGMENT, buffer: {} })),
      { binding: 3, visibility: FRAGMENT, texture: {} },
      { binding: 4, visibility: FRAGMENT, sampler: {} },
    ],
  });
  const values = [16, EACH * most.leaves, EACH_STEM * most.stems].map((n) => new Float32Array(n));
  const [plantValues, leafValues, stemValues] = /** @type {[Float32Array, Float32Array, Float32Array]} */ (values);
  const buffers = values.map((v) =>
    gpu.buffer({ label: 'Arising seed', size: v.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
  );
  const names = writeNames(device, gpu, growth.names);
  const bound = device.createBindGroup({
    layout: own,
    entries: [
      ...buffers.map((buffer, binding) => ({ binding, resource: { buffer } })),
      { binding: 3, resource: names.createView() },
      {
        binding: 4,
        resource: device.createSampler({
          minFilter: 'linear',
          magFilter: 'linear',
          mipmapFilter: 'linear',
          maxAnisotropy: 4,
        }),
      },
    ],
  });
  const meshes = { leaf: gridOf(ALONG, ACROSS), stem: gridOf(RISE, SIDES), stone: gridOf(DOWN, ROUND) };
  const all = Uint16Array.from(Object.values(meshes).flat());
  const indexBuffer = gpu.buffer({
    label: 'Arising seed triangles',
    size: all.byteLength + (all.byteLength % 4),
    usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(indexBuffer, 0, all.length % 2 ? Uint16Array.from([...all, 0]) : all);
  const starts = { leaf: 0, stem: meshes.leaf.length, stone: meshes.leaf.length + meshes.stem.length };

  const add = /** @type {const} */ ({ srcFactor: 'one', dstFactor: 'one-minus-src-alpha' });
  /** @type {Map<string, GPURenderPipeline>} */
  const pipelines = new Map();
  const building = formats.flatMap((format) =>
    ['leaf', 'stem', 'stone', 'halo'].map(async (part) => {
      const soft = part === 'halo';
      pipelines.set(
        `${part} ${format}`,
        await device.createRenderPipelineAsync({
          label: `Arising seed, ${part} ${format}`,
          layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
          vertex: { module, entryPoint: `${part}_vs` },
          fragment: {
            module,
            entryPoint: `${part}_fs`,
            targets: [soft ? { format, blend: { color: add, alpha: add } } : { format }],
          },
          primitive: { topology: soft ? 'triangle-strip' : 'triangle-list' },
          depthStencil: soft ? depth.blended : depth.solid,
        }),
      );
      stats.pipelineBuilds++;
    }),
  );
  await Promise.all(building);

  let air = still() ? 0 : 1;
  let then = 0;
  let leafCount = 0;
  let stemCount = 0;
  /** Everything as it stands now, for this picture. */
  function prepare() {
    const now = performance.now();
    growth.advance(now, still());
    const stems = growth.stems();
    const shown = growth.shown();
    leafCount = shown.length;
    stemCount = stems.length;
    const night = darkness(pictureValues());
    // the plant comes to rest under a pointer, and stirs again after it, within a third of a second
    const passed = Math.min(0.1, (now - then) / 1000);
    then = now;
    air = still() ? 0 : Math.min(1, Math.max(0, air + (held ? -3 : 3) * passed));
    plantValues.set([
      east,
      up,
      north,
      breathIn(pictureValues()),
      ...right,
      night,
      ...toward,
      stems[0]?.grown ?? 0,
      air,
    ]);
    leafValues.fill(0);
    for (const [i, s] of shown.entries())
      leafValues.set(
        [
          ...[...s.at, s.side, s.lift, s.turn, s.unrolled, s.written, s.length, s.width, s.row, s.own],
          ...[Number(s.leaf === held), Number(s.open)],
        ],
        i * EACH,
      );
    for (const [i, s] of stems.entries()) stemValues.set([...s.foot, s.side, s.long, s.grown], EACH_STEM * i);
    for (const [i, v] of values.entries()) device.queue.writeBuffer(/** @type {GPUBuffer} */ (buffers[i]), 0, v);
  }
  function drawPart(pass, format, part, count) {
    if (!count) return;
    pass.setPipeline(pipelines.get(`${part} ${format}`));
    pass.drawIndexed(meshes[part].length, count, starts[part]);
  }

  const reached = reachOf({ east, north, right, toward, away, up: () => up, hidden: () => hidden, growth, stone });

  return {
    name: 'seed',
    prepare,
    solid(pass, format) {
      if (hidden) return;
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bound);
      pass.setIndexBuffer(indexBuffer, 'uint16');
      drawPart(pass, format, 'stone', Number(stone));
      drawPart(pass, format, 'stem', stemCount);
      drawPart(pass, format, 'leaf', leafCount);
    },
    blended(pass, format) {
      if (hidden || !stone) return;
      pass.setPipeline(pipelines.get(`halo ${format}`));
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bound);
      pass.draw(4);
    },
    setLand(land) {
      // (a stem starts on the stone, and with none it starts in the ground)
      up = land.height(east, north) - land.eye - (stone ? 0 : TOP + 0.03);
      hidden = land.hides(east, north, 0.7, up + 2.2);
    },
    destroy() {
      for (const buffer of [...buffers, indexBuffer]) gpu.free(buffer);
      gpu.free(names);
    },
    growth,
    ...{ stone, touched: seed.touched },
    /** where its stone is, from the Eye */
    home: () => [east, up + 0.1, north],
    ...reached,
    /** @param {import('./growth.js').Leaf|null} leaf */
    hold(leaf) {
      held = leaf;
    },
  };
}
