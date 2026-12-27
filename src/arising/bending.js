import { formChance } from '../language/hash.ts';
import { ease } from './curves.js';
import { allocator, compileWGSL } from './gpu.js';
import { project } from './lens.js';
import { NOISE } from './noise.js';
import { programAt, programsIn, SOLID_PAINTED_WGSL, withMore } from './painted.ts';
import { depthOf, ROCK_LIT, ROCK_SKIN, rockConstants, SHAPE } from './rocks.js';
import { drawBoxes } from './shadow.js';
import { estuary } from './shape.js';
import { lettersOf, lettersOn, standingAt, WORDS, WORDS_SHADE } from './words.js';

// A stone, or a round thing said as a formula, bends into words where it stands: no drops, and nothing fades. Its own shape
// (rocks.js) and the letters' (words.js) are each a formula of how far a place is from them, and one program goes from the
// one to the other: the thing stretches to the words' box, and the letters come out of it from left to right. It keeps its
// own stone, light and place in the scene, and its shadow draws in as the letters' grows.

/** how many rocks or round things may bend at once */
export const PIECES = 4;
/** points to a side of the map of a rock's shape: a centimetre or so on a boulder, finer than its mesh */
const MAP = 384;
const RADII = 129;
/** numbers of a piece: its middle and height; its lean and half its width; its half extents and its turn; its offsets in
 * the noise and how fine it is; its colour and roughness; whether it is round, how fine its mesh is, its width and the program that paints it; and how
 * the ground under it climbs, and how high it is in its middle */
const PIECE = 28;
/** the smallest the words stand, a share of how far they are */
const LEAST = 0.07;

const PARTS = /* wgsl */ `
struct Piece { middle: vec4f, lean: vec4f, size: vec4f, offsets: vec4f, colour: vec4f, how: vec4f, ground: vec4f }
// amount: how far it has gone, 0 to 1, then how many pieces, the rocks' seed, the words' half width; stretch: the thing's
// own size times this is its size now; box: half its width, how far it goes under the ground and over it, half its depth
struct Bend { amount: vec4f, stretch: vec4f, box: vec4f, pieces: array<Piece, ${PIECES}>, radii: array<vec4f, ${Math.ceil((RADII * PIECES) / 4)}> }
// a way from a rock's middle as a point of its map, 0 to 1, up in the middle of it (an octahedron laid flat), and back
fn onMap_(d: vec3f) -> vec2f {
  let q = d.xz / (abs(d.x) + abs(d.y) + abs(d.z));
  let turned = (1.0 - abs(q.yx)) * select(vec2f(-1.0), vec2f(1.0), q >= vec2f(0.0));
  return 0.5 + 0.5 * select(turned, q, d.y >= 0.0);
}
fn offMap(m: vec2f) -> vec3f {
  let q = 2.0 * m - 1.0;
  let y = 1.0 - abs(q.x) - abs(q.y);
  let turned = (1.0 - abs(q.yx)) * select(vec2f(-1.0), vec2f(1.0), q >= vec2f(0.0));
  let xz = select(turned, q, y >= 0.0);
  return normalize(vec3f(xz.x, y, xz.y));
}
`;
// What rocks.js works out at each corner of a rock's mesh, worked out once for the whole of it: how far its surface lies
// from its middle, its stone's slow tone and its cleft.
const MAPPING = /* wgsl */ `
@group(0) @binding(0) var<uniform> bend: Bend;
struct Whole { @builtin(position) clip: vec4f, @location(0) @interpolate(flat) piece: u32 }
@vertex fn vs(@builtin(vertex_index) id: u32, @builtin(instance_index) piece: u32) -> Whole {
  return Whole(vec4f(f32(id & 1u) * 4.0 - 1.0, f32(id >> 1u) * 4.0 - 1.0, 0.0, 1.0), piece);
}
@fragment fn fs(v: Whole) -> @location(0) vec4f {
  let one = bend.pieces[v.piece];
  if (one.how.x > 0.5) { return vec4f(0.0); }
  salt = streamSalt(u32(bend.amount.z), S_ROCK_SHAPE);
  let o = one.offsets.xyz;
  cut(o);
  let d = offMap(v.clip.xy / ${MAP}.0);
  // (the corners of a rock's mesh catch about two fifths of a cleft: no more of it here, so that it is the same rock when
  // it begins to bend; 0.045 and 0.035 are stone's own)
  let whole = stone(d, o, one.lean.w, one.offsets.w) + 0.6 * 0.045 * cleft(d, o, 0.035);
  return vec4f(whole, vnoise3(d * 1.9 + o.zxy, salt), 0.4 * cleft(d, o, 0.03 + one.how.y), 1.0);
}
`;
const BEND = /* wgsl */ `
@group(1) @binding(4) var maps: texture_2d_array<f32>;
fn mapAt(k: i32, d: vec3f) -> vec4f {
  let p = onMap_(d) * ${MAP}.0 - 0.5;
  let i = vec2i(floor(p));
  let f = fract(p);
  let last = vec2i(${MAP - 1});
  let a = clamp(i, vec2i(0), last);
  let b = clamp(i + 1, vec2i(0), last);
  return mix(mix(textureLoad(maps, a, k, 0), textureLoad(maps, vec2i(b.x, a.y), k, 0), f.x),
    mix(textureLoad(maps, vec2i(a.x, b.y), k, 0), textureLoad(maps, b, k, 0), f.x), f.y);
}
@group(1) @binding(3) var<uniform> bend: Bend;
struct Side { @builtin(position) clip: vec4f, @location(0) at: vec3f }
@vertex fn vs(@builtin(vertex_index) id: u32) -> Side {
  const CORNERS = array<u32, 36>(0,2,1, 1,2,3, 4,5,6, 5,7,6, 0,1,4, 1,5,4, 2,6,3, 3,6,7, 0,4,2, 2,4,6, 1,3,5, 3,7,5);
  let c = CORNERS[id];
  let s = vec3f(f32(c & 1u), f32((c >> 1u) & 1u), f32(c >> 2u));
  let p = mix(vec3f(-bend.box.x, bend.box.y, -bend.box.w), vec3f(bend.box.x, bend.box.z, bend.box.w), s);
  let at = words.foot.xyz + toRight() * p.x + vec3f(0.0, p.y, 0.0) + toEye() * p.z;
  return Side(clipOf(at), at);
}
fn north(p: vec3f) -> vec3f { return vec3f(p.x, p.y, -p.z); }
fn radiusAt(k: i32, up: f32) -> f32 {
  let at = clamp(up, 0.0, 1.0) * ${RADII - 1}.0;
  let i = min(i32(at), ${RADII - 2});
  let a = k * ${RADII} + i;
  return mix(bend.radii[a / 4][a % 4], bend.radii[(a + 1) / 4][(a + 1) % 4], at - f32(i));
}
// the place on a rock's own ball, in its axes
fn onBall(one: Piece, w: vec3f) -> vec3f {
  let rel = w - one.middle.xyz;
  let y = rel.y - dot(one.lean.xy, rel.xz);
  let c = cos(one.size.w);
  let s = sin(one.size.w);
  return vec3f(c * rel.x + s * rel.z, y, c * rel.z - s * rel.x) / one.size.xyz;
}
// how far a place is from a piece as it stands, about: never more than it is
fn piece(k: i32, w: vec3f) -> f32 {
  let one = bend.pieces[k];
  if (one.how.x > 0.5) {
    let rel = w - one.middle.xyz;
    let high = one.middle.w;
    let side = length(rel.xz) - radiusAt(k, rel.y / high);
    // (its radius may leap from one height to the next, so no step is long)
    return min(max(side, max(-rel.y, rel.y - high)), 0.05 * high);
  }
  let q = onBall(one, w);
  let l = max(length(q), 1e-4);
  let least = min(one.size.x, min(one.size.y, one.size.z));
  if (l > 1.35) { return (l - 1.25) * least; }
  return 0.7 * (l - mapAt(k, q / l).x) * least;
}
// the share of the way each part across it has gone: the left goes first
fn gone(x: f32) -> f32 {
  let across = clamp(0.5 + 0.5 * x / bend.amount.w, 0.0, 1.0);
  return smoothstep(0.0, 1.0, clamp(bend.amount.x * 1.7 - 0.7 * across, 0.0, 1.0));
}
// a place on the thing as it stood, from the Eye in Landfall's frame, for one across, up and toward the Eye now
fn before(p: vec3f) -> vec3f {
  let s = p / bend.stretch.xyz;
  return north(words.foot.xyz + toRight() * s.x + vec3f(0.0, s.y, 0.0) + toEye() * s.z);
}
struct Near { far: f32, piece: i32 }
fn thing(p: vec3f) -> Near {
  let w = before(p);
  var near = Near(1e9, 0);
  for (var k = 0; k < i32(bend.amount.y); k++) {
    let d = piece(k, w);
    if (d < near.far) { near = Near(d, k); }
  }
  near.far *= min(bend.stretch.x, min(bend.stretch.y, bend.stretch.z));
  return near;
}
fn lettersFar(p: vec3f) -> f32 {
  let up = p.y - words.foot.w * p.x;
  let middle = 0.5 * words.size.y - words.size.w;
  let beyond = length(max(vec2f(abs(p.x) - words.size.x, abs(up - middle) - 0.5 * words.size.y), vec2f(0.0)));
  let d = vec2f(edge(vec2f(p.x, up)) + beyond, abs(p.z) - words.size.z) + words.worn.x;
  return length(max(d, vec2f(0.0))) + min(max(d.x, d.y), 0.0) - words.worn.x;
}
fn solid(p: vec3f) -> f32 {
  let t = gone(p.x);
  if (t >= 1.0) { return lettersFar(p); }
  let own = thing(p).far;
  if (t <= 0.0) { return own; }
  return mix(own, lettersFar(p), t);
}
struct Seen { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }
@fragment fn fs(side: Side) -> Seen {
  let seed = u32(bend.amount.z);
  let way = normalize(side.at);
  let r = toRight();
  let f = toEye();
  let from_ = vec3f(dot(-words.foot.xyz, r), -words.foot.y, dot(-words.foot.xyz, f));
  let along = vec3f(dot(way, r), way.y, dot(way, f));
  let a = (vec3f(-bend.box.x, bend.box.y, -bend.box.w) - from_) / along;
  let b = (vec3f(bend.box.x, bend.box.z, bend.box.w) - from_) / along;
  let first = min(a, b);
  let last = max(a, b);
  var t = max(max(first.x, first.y), max(first.z, 0.0));
  let end = min(last.x, min(last.y, last.z));
  let fine = 0.35 * pixelSize() * max(t, 0.1);
  var met = false;
  for (var i = 0; i < 90 && t < end; i++) {
    let d = solid(from_ + along * t);
    if (d < fine) { met = true; break; }
    t += max(0.8 * d, fine);
  }
  if (!met) { discard; }
  let p = from_ + along * t;
  let at = way * t;
  let own = thing(p);
  let one = bend.pieces[own.piece];
  let e = max(0.006 * one.middle.w, fine);
  let k = vec2f(1.0, -1.0);
  let g = normalize(k.xyy * solid(p + k.xyy * e) + k.yyx * solid(p + k.yyx * e) + k.yxy * solid(p + k.yxy * e) + k.xxx * solid(p + k.xxx * e));
  let facing = normalize(r * g.x + vec3f(0.0, g.y, 0.0) + f * g.z);
  // its own skin, which goes with it (rocks.js, rock_fs)
  let w = before(p);
  var slow = 0.5;
  var open = 1.0;
  if (one.how.x < 0.5) {
    let rock = mapAt(own.piece, normalize(onBall(one, w)));
    slow = rock.y;
    open = 1.0 - 0.55 * rock.z;
  }
  let up = w.y - one.ground.z - dot(one.ground.xy, w.xz - one.middle.xz);   // over the ground under it
  let over = up / one.middle.w;
  let low = smoothstep(-0.05, 0.35, over);
  let grain = 1.0 / max(1.0, one.how.z * 0.4);
  let colour = solidAt(one.how.w, pow(one.colour.rgb, vec3f(2.2)), one.middle.w, vec3f(w.x - one.middle.x, over * one.middle.w, w.z - one.middle.z), facing.y, one.lean.z, pixelSize() * t);
  let place = (w + vec3f(0.0, grid[0] + terrainClearance, 0.0)) * grain;
  let skin = rockSkin(colour.tint, north(facing), place, slow, open, low, pixelSize() * t * grain, seed);
  var n = north(skin.facing);
  if (dot(n, -way) < 0.02) { n = normalize(n - way * (0.02 + dot(n, way))); }
  let snowy = snowedOn(skin.colour, facing.y, skin.colour.g * 7.0 - floor(skin.colour.g * 7.0));
  let variance = 0.4 * (1.0 - exp(-one.colour.w * one.colour.w / 0.4));
  let lit = shadeRough(snowy, n, -way, variance, mix(-0.6, 0.6, low) * open, groundPast(at, max(up * bend.stretch.y, 0.0)), at);
  return Seen(glowing(weathered(lit, at), colour.glow), t / (t + 50.0));
}
`;

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** A rock's numbers as it lies on the land: what rocks.js works out when it bakes one. */
function pieceOf(r, land, programs) {
  const high = (x, z) => land.height(x, -z);
  const round = r.radii !== undefined;
  const [, , , , ...rest] = rockConstants(r);
  const [ox, oy, oz, turn] = rest;
  const half = 0.62 * r.width;
  const long = 0.25 * Math.sin(ox);
  const k = 0.4 * r.width;
  const climbs = [
    (high(r.x + k, r.z) - high(r.x - k, r.z)) / (2 * k),
    (high(r.x, r.z + k) - high(r.x, r.z - k)) / (2 * k),
  ];
  let lean = [0, 0];
  let sunk = 0;
  if (!round) {
    const steep = Math.hypot(...climbs);
    sunk = r.height * (0.08 - 0.35 * smooth(0.35, 1.2, steep));
    lean = climbs.map((one) => one * Math.min(1, 0.45 / Math.max(steep, 0.001)));
  }
  const edge = round ? 0 : 1.1 / 2 ** depthOf(r);
  return [
    ...[r.x, high(r.x, r.z) + sunk - land.eye, r.z, r.height],
    ...[...lean, formChance(r.number), half],
    ...[half * (1 + long), 1.3 * r.height, half * (1 - long), turn],
    ...[ox, oy, oz, edge * half],
    ...[...r.colour, r.roughness],
    ...[Number(round), edge, r.width, programAt(programs, r.program)],
    ...(round ? [0, 0] : climbs),
    ...[high(r.x, r.z) - land.eye, 0],
  ];
}

/** What bends one thing into words, for the layer of becomings.
 * @param {import('./light.js').LayerContext} context @param {(name: string) => any} layer @param {any[]} standing the scene's rocks */
export async function createBending({ device, code, layout, group, formats, depth, shade, stats }, layer, standing) {
  const gpu = allocator(device, stats);
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} },
      { binding: 1, visibility: FRAGMENT, texture: {} },
      { binding: 2, visibility: FRAGMENT, sampler: {} },
      { binding: 3, visibility: VERTEX | FRAGMENT, buffer: {} },
      { binding: 4, visibility: FRAGMENT, texture: { sampleType: 'unfilterable-float', viewDimension: '2d-array' } },
    ],
  });
  const [shading, mapper] = await Promise.all([
    compileWGSL(device, "Arising bending's shadow", shade.code + WORDS + WORDS_SHADE),
    compileWGSL(device, "Arising rocks' maps", NOISE + SHAPE + PARTS + MAPPING),
  ]);
  /** What draws rocks painted by these as they bend, for each format. @param {string[]} known */
  const drawing = async (known) => {
    const all = code + NOISE + ROCK_SKIN + ROCK_LIT + SOLID_PAINTED_WGSL(known) + WORDS + PARTS + BEND;
    const module = await compileWGSL(device, 'Arising bending', all);
    const made = new Map();
    const building = formats.map(async (format) => {
      const pipeline = await device.createRenderPipelineAsync({
        label: `Arising bending ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
        vertex: { module, entryPoint: 'vs' },
        fragment: { module, entryPoint: 'fs', targets: [{ format }] },
        primitive: { cullMode: 'front' },
        depthStencil: depth.solid,
      });
      made.set(format, pipeline);
    });
    await Promise.all(building);
    return made;
  };
  let programs = programsIn(standing);
  const first = drawing(programs);
  const shadow = await device.createRenderPipelineAsync({
    label: "Arising bending's shadow",
    layout: device.createPipelineLayout({ bindGroupLayouts: [shade.layout, own] }),
    vertex: { module: shading, entryPoint: 'vs' },
    fragment: { module: shading, entryPoint: 'fs', targets: [shade.solid.target] },
    primitive: { topology: 'triangle-strip' },
    depthStencil: shade.solid.depthStencil,
  });
  const mapping = await device.createRenderPipelineAsync({
    label: "Arising rocks' maps",
    layout: 'auto',
    vertex: { module: mapper, entryPoint: 'vs' },
    fragment: { module: mapper, entryPoint: 'fs', targets: [{ format: 'rgba32float' }] },
  });
  let pipelines = await first;
  stats.pipelineBuilds += formats.length + 2;
  const filter = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const buffer = (label, numbers) =>
    gpu.buffer({ label, size: 4 * numbers, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const wordsBuffer = buffer('Arising bent words', 16);
  const bendBuffer = buffer('Arising bend', 12 + PIECE * PIECES + 4 * Math.ceil((RADII * PIECES) / 4));
  /** Work out the shape of the rocks that are to bend. @param {number} count */
  function map(count) {
    const maps = device.createTexture({
      ...{ label: "Arising rocks' maps", size: [MAP, MAP, count], format: 'rgba32float' },
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    const encoder = device.createCommandEncoder({ label: "Arising rocks' maps" });
    const bound = device.createBindGroup({
      layout: mapping.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: bendBuffer } }],
    });
    for (let i = 0; i < count; i++) {
      const view = maps.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 });
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] });
      pass.setPipeline(mapping);
      pass.setBindGroup(0, bound);
      pass.draw(3, 1, 0, i);
      pass.end();
    }
    device.queue.submit([encoder.finish()]);
    return maps;
  }
  /** the one that is bending @type {any} */
  let now = null;
  /** letters and maps no longer drawn: the picture being made may still read the last of them @type {GPUTexture[][]} */
  const spent = [];
  return {
    /** Be ready to bend these too. @param {{program: string}[]} all */
    async learn(all) {
      const more = withMore(programs, all);
      if (more !== programs) pipelines = await drawing(more);
      programs = more;
    },
    /** Whether these rocks can bend: few, and on dry land, for the water's edge is drawn on a rock and not here. */
    can: (rocks, land) =>
      rocks.size > 0 &&
      rocks.size <= PIECES &&
      [...rocks].every((r) => land.height(r.x, -r.z) > land.water(r.x, -r.z) + 0.2 * r.height),
    /** Make ready to bend them. @param {Set<any>} rocks @param {string} text @param {any} land */
    begin(rocks, text, land) {
      const all = [...rocks];
      const middle = (key) => all.reduce((sum, r) => sum + r[key], 0) / all.length;
      const [x, z] = [middle('x'), middle('z')];
      const reach = Math.max(...all.map((r) => Math.hypot(r.x - x, r.z - z) + 0.75 * r.width));
      const top = Math.max(...all.map((r) => r.height));
      const letters = lettersOf(text);
      const height = Math.max(top, LEAST * Math.hypot(x, z));
      const words = standingAt(letters, { x, z, height, colour: all[0].colour, roughness: all[0].roughness }, land);
      const texture = lettersOn(device, letters);
      const pieces = new Float32Array(PIECE * PIECES);
      const radii = new Float32Array(4 * Math.ceil((RADII * PIECES) / 4));
      for (const [i, r] of all.entries()) {
        pieces.set(pieceOf(r, land, programs), PIECE * i);
        if (r.radii) radii.set(r.radii, RADII * i);
      }
      device.queue.writeBuffer(bendBuffer, 0, Float32Array.of(0, all.length, estuary.meadow.seed, 0));
      device.queue.writeBuffer(bendBuffer, 48, pieces);
      const maps = map(all.length);
      device.queue.writeBuffer(bendBuffer, 4 * (12 + PIECE * PIECES), radii);
      const bound = device.createBindGroup({
        layout: own,
        entries: [
          { binding: 0, resource: { buffer: wordsBuffer } },
          { binding: 1, resource: texture.createView() },
          { binding: 2, resource: filter },
          { binding: 3, resource: { buffer: bendBuffer } },
          { binding: 4, resource: maps.createView({ dimension: '2d-array' }) },
        ],
      });
      now = { rocks, count: all.length, words, textures: [texture, maps], bound, reach, top, share: 0 };
    },
    /** Bend so far, 0 to 1. @param {number} share */
    set(share) {
      if (!now || share === now.share) return;
      now.share = share;
      const { words, reach, top, rocks, count } = now;
      const [wide, high, deep] = words.slice(4, 7);
      const early = smooth(0, 0.6, share);
      const to = (a, b) => 1 + (b / a - 1) * early;
      // (its sides lie well within its reach, and it must fill the words' box for all of them to come out of it)
      const stretch = [to(0.66 * reach, wide), to(1.2 * top, high), to(reach, 2.5 * deep)];
      const slope = Math.abs(words[3]) * wide;
      const box = [
        Math.max(reach * stretch[0], share > 0 ? wide : 0),
        -0.3 * top - slope,
        Math.max(1.6 * top * stretch[1], high + slope),
        Math.max(reach * stretch[2], deep),
      ];
      const numbers = [share, count, estuary.meadow.seed, wide, ...stretch, 0, ...box];
      device.queue.writeBuffer(bendBuffer, 0, Float32Array.from(numbers));
      // (their shadow is thinner than they are until they are whole)
      words[13] = (1 - ease(share)) * words[7];
      device.queue.writeBuffer(wordsBuffer, 0, Float32Array.from(words));
      layer('rocks').leave(share > 0 ? rocks : null, -2, ease(share));
      layer('rocks').shadows(rocks, 1 - ease(share));
    },
    /** The thing is whole again. */
    end() {
      if (!now) return;
      this.set(0);
      spent.push(now.textures);
      if (spent.length > 1) for (const one of spent.shift() ?? []) one.destroy();
      now = null;
    },
    /** Whether a point of the picture is on the words, about. */
    at(v, w, h, x, y, finger) {
      if (!now) return false;
      const [east, foot, north, , wide, high] = now.words;
      const middle = project(v, [east, foot + 0.4 * high, north], w, h);
      const reach = Math.max(finger, (0.5 * wide * h) / Math.hypot(east, north) / (0.0175 * v.fov));
      return middle !== null && Math.hypot(x - middle[0], y - middle[1]) < reach;
    },
    solid(pass, format) {
      if (!now?.share) return;
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, now.bound);
      pass.draw(36);
    },
    shade(pass) {
      if (!now?.share) return;
      pass.setPipeline(shadow);
      pass.setBindGroup(1, now.bound);
      drawBoxes(pass, 1);
    },
    destroy() {
      for (const one of [...spent.flat(), ...(now?.textures ?? [])]) one.destroy();
      for (const one of [wordsBuffer, bendBuffer]) gpu.free(one);
    },
  };
}
