import { formChance } from '../language/hash.ts';
import { frustum, inRows } from './blades.js';
import { allocator, compileWGSL } from './gpu.js';
import { NOISE, STREAM } from './noise.js';
import { programAt, programsIn, SOLID_PAINTED_WGSL, withMore } from './painted.ts';
import { CREST } from './regions.js';
import { drawBoxes } from './shadow.js';
import { estuary } from './shape.js';

// The boulders, Landfall's (src/landfall/populations.ts "rocks", shaders.ts ROCK_SKIN): each a ball broken along flat
// planes, worn a little round, cleft and rough, its shape its one number's. The shapes are worked out once a terrain by a
// compute pass, as neither they nor the Eye move, into a corner's place and facing; the draw lights them and gives them
// their skin: stone browner in places, pale lichen on what faces the sky, damp at the foot, each size as far as a pixel
// shows it. Shapes and skin are made in Landfall's frame (z south); `north` turns them to the Eye's.

/** a rock's constants: x, z, height, width; its offsets in the noise and its turn; its colour and roughness */
const STRIDE = 12;
/** a corner: its place from the Eye and its height over the ground (in heights) with the wet edge in the fraction; then the
 * way it faces, its stone's slow tone and its cleft */
const CORNER_BYTES = 32;
const ROCK_BYTES = 40; // a rock's: its place and size, its colour and roughness, which program paints it and its chance
/** the finest mesh a rock gets: an icosphere's edge splits */
const MAX_DEPTH = 5;
/** the finest angle a pixel may span (5 degrees over 1000 pixels): a rock's mesh is fixed by it, never by the zoom of the moment */
const MAX_PX_ANGLE = (2 * Math.tan((5 * Math.PI) / 360)) / 1000;
const WORKGROUP = 64;

export const SHAPE = /* wgsl */ `
const FACES = 13;
var<private> faces: array<vec4f, FACES>;   // each plane's way out and how far it lies from the middle
var<private> salt: u32;
fn cut(o: vec3f) {
  let own = vec3i(o * 4096.0);
  for (var i = 0; i < FACES; i++) {
    let r = rand4(salt, own + vec3i(i, 0, 0));
    // spread evenly over the ball, each then knocked aside; the first is its top, broad and a little tilted
    let y = 1.0 - 2.0 * (f32(i) + 0.5) / f32(FACES);
    let a = f32(i) * 2.39996 + 6.2832 * fract(o.x);
    var n = vec3f(sqrt(1.0 - y * y) * cos(a), y, sqrt(1.0 - y * y) * sin(a)) + 0.9 * (r.xyz - 0.5);
    if (i == 0) { n = vec3f(0.7 * (r.x - 0.5), 1.0, 0.7 * (r.y - 0.5)); }
    faces[i] = vec4f(normalize(n), select(0.66 + 0.3 * r.w, 0.62 + 0.12 * r.w, i == 0));
  }
}
// the clefts, 0 to 1: where a slow noise crosses its middle, a line over the rock, open along a part of its way
fn cleft(d: vec3f, o: vec3f, wide: f32) -> f32 {
  let open = smoothstep(0.5, 0.68, vnoise3(d * 1.6 + o * 3.1, salt));
  if (open <= 0.0) { return 0.0; }
  return open * (1.0 - smoothstep(0.0, wide, abs(vnoise3(d * vec3f(1.2, 2.6, 1.2) + o * 1.7, salt) - 0.5)));
}
// how far the surface lies from the middle toward d, in half widths
fn stone(d: vec3f, o: vec3f, half_: f32, fp: f32) -> f32 {
  // the planes, the nearest two met in a worn edge
  var near = 1.12;
  var next = 1.2;
  let q = d * 2.6;
  let e = d + 0.1 * (vec3f(vnoise3(q + o, salt), vnoise3(q + o.yzx, salt), vnoise3(q + o.zxy, salt)) - 0.5);
  for (var i = 0; i < FACES; i++) {
    let c = dot(e, faces[i].xyz);
    if (c < 0.2) { continue; }
    let r = faces[i].w / c;
    if (r < near) { next = near; near = r; } else { next = min(next, r); }
  }
  let wear = max(0.05 - (next - near), 0.0);
  var r = near - 5.0 * wear * wear;
  r -= 0.045 * cleft(d, o, 0.035);
  // the skin, by sizes in metres (the finer ones are the pixels': rockSkin)
  let m = d * half_;
  var size = max(0.45, half_ * 0.35);
  for (var k = 0; k < 2; k++) {
    let share = resolved(size, 2.0 * fp);
    if (share <= 0.0) { break; }
    // broken in ridges where it is coarse, only uneven where it is fine
    let v = vnoise3(m / size + o * 2.3 + f32(k) * 7.0, salt) - 0.5;
    r += share * size / half_ * select(0.1 * v, 0.2 * (abs(2.0 * v) - 0.4), k == 0);
    size *= 0.4;
  }
  return r;
}
`;

const BAKE = /* wgsl */ `
struct Mesh { corners: u32, rocks: u32, first: u32, edge: f32, seed: u32 }
@group(1) @binding(0) var<uniform> mesh: Mesh;
@group(1) @binding(1) var<storage, read> ways: array<vec4f>;      // the mesh's corners on the unit ball
@group(1) @binding(2) var<storage, read> rocks: array<f32>;       // this depth's rocks, ${STRIDE} numbers each
@group(1) @binding(3) var<storage, read_write> forms: array<vec4f>;
@group(1) @binding(4) var<storage, read> levels: array<f32>;      // the river's, as the grid's heights are laid
// the four points of the grid round a place, and how it lies between them
struct Cell { at: vec4u, part: vec2f, out: bool }
fn cellOf(w: vec2f) -> Cell {
  let row = log(1.0 + length(w) / terrainR0) / terrainDu;
  let column = atan2(w.y, w.x) / terrainDu;
  let n = i32(terrainColumns);
  let i = min(u32(row), terrainRings - 1u) * terrainColumns;
  let j = u32((i32(floor(column)) + n) % n);
  let k = (j + 1u) % terrainColumns;
  let at = vec4u(i + j, i + k, i + terrainColumns + j, i + terrainColumns + k);
  return Cell(at, fract(vec2f(column, row)), row >= f32(terrainRings));
}
fn between(c: Cell, v: vec4f) -> f32 { return mix(mix(v.x, v.y, c.part.x), mix(v.z, v.w, c.part.x), c.part.y); }
/** how high the water stands at a place: the river's level within its reach, else the sea's */
fn waterH(w: vec2f) -> f32 {
  let c = cellOf(w);
  if (c.out) { return terrainSea; }
  return max(terrainSea, between(c, vec4f(levels[c.at.x], levels[c.at.y], levels[c.at.z], levels[c.at.w])));
}
/** the land's height, under the water its bed's (terrainHeight stops at the sea: a stack would stand on the waves) */
fn groundH(w: vec2f) -> f32 {
  let c = cellOf(w);
  return between(c, vec4f(grid[c.at.x], grid[c.at.y], grid[c.at.z], grid[c.at.w]));
}
@compute @workgroup_size(${WORKGROUP}) fn bake(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= mesh.corners || id.y >= mesh.rocks) { return; }
  salt = streamSalt(mesh.seed, S_ROCK_SHAPE);
  let b = ${STRIDE}u * id.y;
  let a = vec4f(rocks[b], rocks[b + 1u], rocks[b + 2u], rocks[b + 3u]);   // x, z, height, width
  let o = vec3f(rocks[b + 4u], rocks[b + 5u], rocks[b + 6u]);
  let turn = rocks[b + 7u];
  let d = ways[id.x].xyz;
  cut(o);
  // half its extent along each of its axes (the planes cut the ball to about four fifths of its width)
  let long_ = 0.25 * sin(o.x);
  let half_ = 0.62 * a.w;
  let fp = mesh.edge * half_;
  let size = vec3f(half_ * (1.0 + long_), 1.3 * a.z, half_ * (1.0 - long_));
  let c = cos(turn);
  let s = sin(turn);
  let r = stone(d, o, half_, fp);
  let e = d.xz * r * size.xz;
  let w = a.xy + vec2f(c * e.x - s * e.y, s * e.x + c * e.y);
  let gv = groundH(w);
  // it leans with the ground it lies on, sunk deeper where that is steep, and its underside reaches into it: ground
  // that falls away never leaves it hanging
  let k = vec2f(0.4 * a.w, 0.0);
  var g = vec2f(groundH(a.xy + k.xy) - groundH(a.xy - k.xy), groundH(a.xy + k.yx) - groundH(a.xy - k.yx)) / (2.0 * k.x);
  let sunk = a.z * (0.08 - 0.35 * smoothstep(0.35, 1.2, length(g)));
  // A boulder keeps its mass on a cliff. Shearing by the full slope stretches it into a blade.
  g *= min(1.0, 0.45 / max(length(g), 0.001));
  var y = groundH(a.xy) + dot(g, w - a.xy) + sunk + size.y * max(d.y * r, -0.3);
  y = mix(y, min(y, gv - 0.15 * a.z), 1.0 - smoothstep(-0.3, 0.0, d.y));
  y = max(y, gv - 0.4 * a.z);
  // One float holds both heights: whole steps of 1/4096 rock height for its foot, the fraction for the wet edge.
  let over = floor((y - gv) / a.z * 4096.0);
  let edge = clamp(0.5 + (y - waterH(w)) / a.z * 0.25, 0.0, 0.99);
  let at = 2u * (mesh.first + id.y * mesh.corners + id.x);
  forms[at] = vec4f(w.x, y - grid[0] - terrainClearance, w.y, over + edge);
  // which way it faces: from its shape toward two ways close by
  let t1 = normalize(select(vec3f(0.0, -d.z, d.y), vec3f(d.z, 0.0, -d.x), abs(d.y) < 0.9));
  let t2 = cross(d, t1);
  let by = 0.5 * mesh.edge;
  let r1 = stone(normalize(d + by * t1), o, half_, fp);
  let r2 = stone(normalize(d + by * t2), o, half_, fp);
  let n = (d - ((r1 - r) * t1 + (r2 - r) * t2) / (by * r)) / size;
  let slow = vnoise3(d * 1.9 + o.zxy, salt);
  forms[at + 1u] = vec4f(normalize(vec3f(c * n.x - s * n.z, n.y, s * n.x + c * n.z)),
    floor(slow * 255.0) + 0.99 * cleft(d, o, 0.03 + mesh.edge));
}
`;

/** Landfall's skin of bare rock, on a boulder, a stone or the land's own (land.wgsl, landRock) (shaders.ts rockSkin). */
export const ROCK_SKIN = /* wgsl */ `
struct Skin { colour: vec3f, facing: vec3f }
const ASKEW = mat3x3f(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6); // a turn, no axis near another
// m: the place, metres, z south; slow: the stone's tone, 0 to 1; open: 1, less in a cleft; low: 0 at the damp ground, to 1
fn rockSkin(stone_: vec3f, facing: vec3f, m: vec3f, slow: f32, open: f32, low: f32, fp: f32, seed: u32) -> Skin {
  let salt = streamSalt(seed, S_ROCK_SPECK);
  let none = vec4f(0.0, 0.0, 0.0, 0.5);
  var mid = none;
  var fine = none;
  var grain = none;
  let a = resolved(0.17, fp);
  let b = resolved(0.03, fp);
  let c = resolved(0.008, fp);
  if (a > 0.0) { mid = mix(none, vnoise3Grad(m * 6.0, salt), a); }
  // (each size lies its own way, and the fine is bent by the one before it: on the same axes their squares show)
  if (b > 0.0) { fine = mix(none, vnoise3Grad(ASKEW * m * 34.0 + 1.2 * mid.xyz, salt), b); }
  if (c > 0.0) { grain = mix(none, vnoise3Grad(m * ASKEW * 130.0, salt), c); }
  fine = vec4f(fine.xyz * ASKEW, fine.w);
  grain = vec4f(ASKEW * grain.xyz, grain.w);
  var alb = stone_ * mix(vec3f(0.66, 0.63, 0.59), vec3f(1.14, 1.15, 1.16), smoothstep(0.25, 0.75, 0.6 * slow + 0.4 * mid.w));
  let spots = 0.45 * slow + 0.35 * mid.w + 0.2 * fine.w;
  let lichen = smoothstep(0.48, 0.66, spots + 0.16 * (facing.y - 0.45)) * smoothstep(0.3, 0.9, low);
  alb = mix(alb, stone_ * vec3f(1.45, 1.52, 1.28), 0.45 * lichen);
  alb *= (0.8 + 0.4 * fine.w) * (0.8 + 0.4 * grain.w) * open * mix(0.6, 1.0, low);
  let g = 0.22 * mid.xyz + 0.2 * fine.xyz + 0.16 * grain.xyz;
  return Skin(alb, normalize(facing - g + facing * dot(g, facing)));
}
`;

/** How a boulder's or a stone's rough surface takes the light (shaders.ts lit, shade). */
export const ROCK_LIT = /* wgsl */ `
// the sun on a face whose bumps (slope variance) are too small to draw: Oren-Nayar's diffuse and the bumps' own shadow
fn litRough(n: vec3f, l: vec3f, v: vec3f, variance: f32) -> f32 {
  let ci = dot(n, l);
  if (ci <= 0.0) { return 0.0; }
  if (variance <= 1e-6) { return ci; }
  let A = 1.0 - 0.5 * variance / (variance + 0.33);
  let B = 0.45 * variance / (variance + 0.09);
  let nv = dot(n, v);
  let azimuth = max(dot(l, v) - ci * nv, 0.0) / max(ci, max(nv, 0.01));
  let ci2 = ci * ci;
  let shadow = 0.4 * exp(-ci2 / (max(1.0 - ci2, 1e-6) * (variance + 1e-3)));
  return ci * (A + B * azimuth) * (1.0 - shadow);
}
// a rough solid surface at a place from the Eye: past, the share of the sun that reaches it; cavity, over 0 where it stands open and under it where it is sheltered
fn shadeRough(albedo: vec3f, n: vec3f, v: vec3f, variance: f32, cavity: f32, past: f32, at: vec3f) -> vec3f {
  return albedo * lightOn(n, past * litRough(n, lightWay(), v, variance), 0.75 + 0.35 * cavity, at) * (0.85 + 0.25 * cavity);
}
`;

// Each rock's shadow (src/landfall/shadow.ts), over shadow.js: half an ellipsoid on its ground (a person's is one too).
export const ROCK_SHADE = /* wgsl */ `
struct Shade { @builtin(position) at: vec4f, @location(0) @interpolate(flat) rock: vec4f }   // x, z, height, width
@vertex fn vs(@builtin(vertex_index) id: u32, @location(0) rock: vec4f) -> Shade {
  return Shade(boxOf(vec2f(rock.x, -rock.y), 0.5 * rock.w, rock.z, id), rock);
}
@fragment fn fs(v: Shade) -> Caster {
  let texel = floor(v.at.xy);
  let ground = groundOf(texel);
  let h = heightAt(ground.xz);
  let size = texelAt(texel);
  let ray = sunRay();
  let half_ = 0.5 * v.rock.w;
  let to = vec2f(v.rock.x, -v.rock.y) - ground.xz;
  let along = dot(to, ray.way);
  let aside = abs(dot(to, vec2f(-ray.way.y, ray.way.x))) / half_;
  if aside >= 1.0 || along < -half_ { discard; return Caster(); }
  // over the slice of it the ray crosses, the grazing ray's height
  let cut = sqrt(1.0 - aside * aside);
  let tall = v.rock.z * cut * clamp(half_ / size, 0.0, 1.0);   // under a texel it sinks away
  let deep = half_ * cut;
  let k = deep * ray.rise / max(tall, 1e-4);
  if along < deep * k / sqrt(1.0 + k * k) { discard; return Caster(); }   // on the lit side of the line the light grazes
  let over = heightAt(ground.xz + to) + sqrt(tall * tall + deep * deep * ray.rise * ray.rise) - along * ray.rise - h;
  return caster(over, along * DISC + 0.5 * size * ray.rise + abs(h) / 1024.0 + 0.1 * tall);
}
`;

const DRAW = /* wgsl */ `
@group(1) @binding(0) var<uniform> seed: vec4u;
struct Corner {
  @builtin(position) clip: vec4f,
  @location(0) at: vec3f,
  @location(1) facing: vec3f,
  @location(2) over: f32,
  @location(3) dry: f32,
  @location(4) slow: f32,
  @location(5) cleft_: f32,
  @location(6) @interpolate(flat) colour: vec3f,
  @location(7) @interpolate(flat) variance: f32,
  @location(8) @interpolate(flat) grain: f32,
  @location(9) skin: vec3f,
  @location(10) past: f32,
  @location(11) @interpolate(flat) of_: vec3f,    // which program paints it, its own chance, how high it is
  @location(12) on_: vec2f,                       // how far from the rock's middle, east and south
}
fn north(p: vec3f) -> vec3f { return vec3f(p.x, p.y, -p.z); }
fn pixel(at: vec3f) -> f32 { return pixelSize() * length(at); }
@vertex fn rock_vs(@location(0) place: vec4f, @location(1) face: vec4f, @location(2) size: vec4f, @location(3) stone: vec4f, @location(4) painted: vec2f) -> Corner {
  var out: Corner;
  out.at = north(place.xyz);
  out.facing = north(face.xyz);
  out.over = floor(place.w) / 4096.0;
  out.past = groundPast(out.at, max(out.over * size.z, 0.0));
  out.dry = (fract(place.w) - 0.5) * 4.0 * size.z;
  out.slow = floor(face.w) / 255.0;
  out.cleft_ = fract(face.w) / 0.99;
  out.colour = pow(stone.rgb, vec3f(2.2));
  out.of_ = vec3f(painted, size.z);
  out.on_ = place.xz - size.xy;
  out.variance = 0.4 * (1.0 - exp(-stone.w * stone.w / 0.4));
  // Larger outcrops show broad seams at the same scale as the ridges in their baked shape.
  out.grain = 1.0 / max(1.0, size.w * 0.4);
  // the skin's place is Landfall's: metres from the Eye, its height above the sea's zero
  out.skin = (place.xyz + vec3f(0.0, grid[0] + terrainClearance, 0.0)) * out.grain;
  // a corner the lens cannot show, or shows past the seam of a view all round, falls on the rock's middle: a triangle
  // never reaches across the screen
  let middle = clipOf(vec3f(size.x, place.y, -size.y));
  out.clip = clipOf(out.at);
  if (out.clip.z > 1.0 || abs(out.clip.x - middle.x) * view[3].x * pixelSize() > 3.14159) { out.clip = middle; }
  // a rock under a pixel is not drawn
  if (max(size.w, size.z) < pixel(out.at)) { out.clip = vec4f(2.0, 2.0, 2.0, 1.0); }
  return out;
}
@fragment fn rock_fs(p: Corner) -> @location(0) vec4f {
  if (p.dry < 0.0 || (seed.y != 0u && crest(p.at) > bitcast<f32>(seed.z))) { discard; return vec4f(0.0); }
  let v = normalize(-p.at);
  let low = smoothstep(-0.05, 0.35, p.over);
  let open = 1.0 - 0.55 * p.cleft_;
  let wet = mix(0.48, 1.0, smoothstep(0.025, 0.11 + 0.08 * p.slow, p.dry));
  let on = vec3f(p.on_.x, p.over * p.of_.z, p.on_.y);
  let stone = solidAt(p.of_.x, p.colour, p.of_.z, on, normalize(p.facing).y, p.of_.y, pixel(p.at));
  let skin = rockSkin(stone.tint * wet, north(normalize(p.facing)), p.skin, p.slow, open, low, pixel(p.at) * p.grain, seed.x);
  var n = north(skin.facing);
  if (dot(n, v) < 0.02) { n = normalize(n + v * (0.02 - dot(n, v))); }
  let snowy = snowedOn(skin.colour, normalize(p.facing).y, skin.colour.g * 7.0 - floor(skin.colour.g * 7.0));
  let lit = shadeRough(snowy, n, v, p.variance, mix(-0.6, 0.6, low) * open, p.past, p.at);
  return glowing(weathered(lit, p.at), stone.glow);
}
`;

/** a number to a share in [0, 1), Landfall's `fraction` (hash3 of its whole part in the rocks' stream) */
function fraction(n) {
  const mul = Math.imul;
  let h = (mul(n | 0, 0x27d4eb2f) ^ mul(STREAM.ROCK_SHAPE, 0x165667b1)) >>> 0;
  h = mul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = mul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 8) / 16777216;
}
/** @param {{x:number,z:number,height:number,width:number,number:number,colour:number[],roughness:number}} r */
export const rockConstants = (r) => [
  ...[r.x, r.z, r.height, r.width],
  ...[0, 1.7, 3.1].map((k) => fraction(r.number + k) * 50),
  fraction(r.number + 5.3) * 6.2832,
  ...r.colour,
  r.roughness,
];
/** An edge spans no more than some 25 pixels at the most zoom: the pixels draw what is finer. */
export const depthOf = (r) => {
  const footprint = Math.max(1, Math.hypot(r.x, r.z)) * MAX_PX_ANGLE;
  return Math.min(MAX_DEPTH, Math.max(1, Math.ceil(Math.log2((0.53 * r.width) / (25 * footprint)))));
};

/** An icosphere's unit ways (four numbers a corner) and triangles, each edge split `depth` times. */
export function icosphere(depth) {
  const t = (1 + Math.sqrt(5)) / 2;
  const unit = (p) => p.map((x) => x / Math.hypot(...p));
  const ways = [
    ...[
      [-1, t, 0],
      [1, t, 0],
      [-1, -t, 0],
      [1, -t, 0],
    ],
    ...[
      [0, -1, t],
      [0, 1, t],
      [0, -1, -t],
      [0, 1, -t],
    ],
    ...[
      [t, 0, -1],
      [t, 0, 1],
      [-t, 0, -1],
      [-t, 0, 1],
    ],
  ].map(unit);
  let faces = [
    ...[
      [0, 11, 5],
      [0, 5, 1],
      [0, 1, 7],
      [0, 7, 10],
      [0, 10, 11],
    ],
    ...[
      [1, 5, 9],
      [5, 11, 4],
      [11, 10, 2],
      [10, 7, 6],
      [7, 1, 8],
    ],
    ...[
      [3, 9, 4],
      [3, 4, 2],
      [3, 2, 6],
      [3, 6, 8],
      [3, 8, 9],
    ],
    ...[
      [4, 9, 5],
      [2, 4, 11],
      [6, 2, 10],
      [8, 6, 7],
      [9, 8, 1],
    ],
  ];
  for (let d = 0; d < depth; d++) {
    const known = new Map();
    const middle = (a, b) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (!known.has(key)) known.set(key, ways.push(unit(ways[a].map((x, i) => x + ways[b][i]))) - 1);
      return known.get(key);
    };
    faces = faces.flatMap(([a, b, c]) => {
      const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)];
      return [
        [a, ab, ca],
        [b, bc, ab],
        [c, ca, bc],
        [ab, bc, ca],
      ];
    });
  }
  return {
    corners: ways.length,
    ways: Float32Array.from(ways.flatMap((p) => [...p, 0])),
    triangles: Uint16Array.from(faces.flat()),
  };
}

// Revolve the scene's radius at each height. A ring of zero radius closes each end.
// Use the same corner layout, lighting, shadow, depth and departure as the baked meshes.
const sides = 96;
function revolved(r, land) {
  const base = land.height(r.x, -r.z) - land.eye;
  const rings = [0, ...r.radii, 0];
  const last = rings.length - 1;
  const y = (i) => r.height * Math.min(1, Math.max(0, (i - 1) / (last - 2)));
  const data = new Float32Array(rings.length * sides * 8);
  for (let i = 0; i <= last; i++) {
    const a = Math.max(0, i - 1),
      b = Math.min(last, i + 1);
    const slope = Math.atan2(rings[a] - rings[b], y(b) - y(a));
    for (let j = 0; j < sides; j++) {
      const angle = (j * 2 * Math.PI) / sides;
      const x = Math.cos(angle),
        z = Math.sin(angle);
      data.set(
        [
          r.x + x * rings[i],
          base + y(i),
          r.z + z * rings[i],
          Math.floor((4096 * y(i)) / r.height) + 0.75,
          x * Math.cos(slope),
          Math.sin(slope),
          z * Math.cos(slope),
          128,
        ],
        8 * (i * sides + j),
      );
    }
  }
  return data;
}
/** The ways to join its corners, the finest first: every so many of its rings, and of its sides. */
const JOINED = [
  { rings: 1, turn: 1 },
  { rings: 4, turn: 1 },
  { rings: 8, turn: 2 },
  { rings: 8, turn: 4 },
];
function surfaceOf(rows) {
  /** @type {number[]} */
  const triangles = [];
  const parts = JOINED.map(({ rings, turn }) => {
    const first = triangles.length;
    // (both ends, and between them the first ring, the last, and every so many)
    const used = Array.from({ length: rows }, (_, i) => i).filter(
      (i) => i === 0 || i >= rows - 2 || (i - 1) % rings === 0,
    );
    for (const [n, i] of used.slice(0, -1).entries())
      for (let j = 0; j < sides; j += turn) {
        const [here, over] = [i * sides, used[n + 1] * sides];
        const k = (j + turn) % sides;
        triangles.push(here + j, over + j, here + k, here + k, over + j, over + k);
      }
    return { first, count: triangles.length - first };
  });
  return { triangles, corners: rows * sides, parts };
}
/** Which of them draws a round form so many pixels wide and high: the coarsest that strays under a third of a pixel from a circle,
 * and whose rings are two pixels apart or less. */
function joinedFor(wide, high, rings) {
  const turns = Math.PI * Math.sqrt(wide / 2 / 0.6);
  const close = (one) => sides / one.turn >= turns && (high * one.rings) / rings <= 2;
  return Math.max(0, JOINED.findLastIndex(close));
}
function meshesOf(rocks) {
  // the rocks by the depth of their mesh, each depth's corners one run of the forms
  let corner = 0;
  let index = 0;
  const meshes = Array.from({ length: MAX_DEPTH + 2 }, (_, d) => ({
    d,
    rocks: rocks.filter((r) => (r.radii ? MAX_DEPTH + 1 : depthOf(r)) === d),
  }))
    .filter((m) => m.rocks.length > 0)
    .map((m) => {
      const { ways, triangles, corners, parts } =
        m.d > MAX_DEPTH ? surfaceOf(m.rocks[0].radii.length + 2) : icosphere(m.d);
      const mesh = { ...m, ways, triangles, corners, parts, first: corner, firstIndex: index };
      corner += mesh.corners * m.rocks.length;
      index += triangles.length;
      return mesh;
    });
  const indices = new Uint16Array(index + (index % 2));
  for (const m of meshes) indices.set(m.triangles, m.firstIndex);
  return { meshes, indices, corner };
}

function visibleMeshes(meshes, land) {
  let instance = 0;
  return meshes.flatMap((m) =>
    m.rocks.flatMap((r, k) => {
      const [out, tall] = [0.9 * r.width, 1.6 * r.height + 0.4 * r.width]; // the most a shape reaches, with its lean
      const [east, up, north] = [r.x, land.height(r.x, -r.z) - land.eye, -r.z];
      const rock = {
        r,
        draw: [m.triangles.length, 1, m.firstIndex, m.first + k * m.corners, instance++],
        box: [east - out, east + out, up - tall, up + tall, north - out, north + out],
        angle: Math.max(r.width, r.height) / Math.max(1e-3, Math.hypot(east, up, north) - out - tall),
        parts: m.parts?.map(({ first, count }) => [
          count,
          1,
          m.firstIndex + first,
          m.first + k * m.corners,
          instance - 1,
        ]),
      };
      return land.hides(east, north, out, up + tall) ? [] : [rock];
    }),
  );
}
/** Makes rocks ready to draw, some at a time: the scene's own, and those added since. */
function lotsBy({ device, gpu, bake, group, levels, seed, made }) {
  /** Rocks and what they are drawn from. @param {any[]} own @param {string[]} programs those that paint them */
  return function lotOf(own, programs) {
    const { meshes, indices, corner } = meshesOf(own);
    const indexBuffer = made('Arising rock indices', indices, GPUBufferUsage.INDEX);
    const instances = made(
      'Arising rock constants',
      Float32Array.from(
        meshes.flatMap((m) =>
          m.rocks.flatMap((r) => [
            r.x,
            r.z,
            r.height,
            r.width,
            ...r.colour,
            r.roughness,
            programAt(programs, r.program),
            formChance(r.number),
          ]),
        ),
      ),
      GPUBufferUsage.VERTEX,
    );
    const forms = gpu.buffer({
      label: 'Arising rock forms',
      size: corner * CORNER_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    /** What can be seen of the rocks on this terrain: each one's draw, its box from the Eye and its size, without those that
     * nearer land hides (the Eye does not move). */
    let standing = null;
    /** Work out every rock's shape on the terrain now in the grid. */
    function settle(land) {
      const encoder = device.createCommandEncoder({ label: 'Arising rock shapes' });
      const pass = encoder.beginComputePass();
      pass.setPipeline(bake);
      pass.setBindGroup(0, group);
      const held = [];
      for (const m of meshes) {
        if (!m.ways) {
          for (const [i, r] of m.rocks.entries())
            device.queue.writeBuffer(forms, (m.first + i * m.corners) * CORNER_BYTES, revolved(r, land));
          continue;
        }
        const mesh = new ArrayBuffer(32);
        new Uint32Array(mesh).set([m.corners, m.rocks.length, m.first, 0, seed]);
        new Float32Array(mesh)[3] = 1.1 / 2 ** m.d;
        const buffers = [
          made('Arising rock mesh', new Uint8Array(mesh), GPUBufferUsage.UNIFORM),
          made('Arising rock corners', m.ways, GPUBufferUsage.STORAGE),
          made('Arising rock numbers', Float32Array.from(m.rocks.flatMap(rockConstants)), GPUBufferUsage.STORAGE),
        ];
        held.push(...buffers);
        pass.setBindGroup(
          1,
          device.createBindGroup({
            layout: bake.getBindGroupLayout(1),
            entries: [...buffers, forms, levels].map((buffer, binding) => ({ binding, resource: { buffer } })),
          }),
        );
        pass.dispatchWorkgroups(Math.ceil(m.corners / WORKGROUP), m.rocks.length);
      }
      pass.end();
      device.queue.submit([encoder.finish()]);
      for (const buffer of held) gpu.free(buffer);
      standing = visibleMeshes(meshes, land);
    }
    return {
      ...{ indexBuffer, instances, forms, settle },
      inOrder: meshes.flatMap((m) => m.rocks),
      standing: () => standing,
      free: () => [indexBuffer, instances, forms].forEach(gpu.free),
    };
  };
}
/** The boulders as a layer of the picture. @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene */
export async function createRocks(
  { device, code, layout, group, formats, depth, shade, stats, pictureValues },
  { things: { rocks }, river },
) {
  const { seed } = estuary.meadow;
  const gpu = allocator(device, stats);
  const [baker, shadeModule] = await Promise.all([
    compileWGSL(device, 'Arising rock shapes', code + NOISE + SHAPE + BAKE),
    compileWGSL(device, "Arising rocks' shadows", shade.code + ROCK_SHADE),
  ]);
  const made = (label, data, usage) => {
    const buffer = gpu.buffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const seedLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: {} }],
  });
  const levels = made('Arising river levels', river.levels, GPUBufferUsage.STORAGE);
  const seedBuffer = made('Arising rock seed', Uint32Array.of(seed, 0, 0, 0), GPUBufferUsage.UNIFORM);
  const parting = made('Arising parting rocks', Uint32Array.of(seed, 1, 0, 0), GPUBufferUsage.UNIFORM);
  let leaving = null;
  let left = 0;
  const withSeed = (buffer) =>
    device.createBindGroup({
      layout: seedLayout,
      entries: [{ binding: 0, resource: { buffer } }],
    });
  const seedGroup = withSeed(seedBuffer);
  const away = withSeed(parting);
  const attributes = (first) => [0, 1].map((n) => ({ shaderLocation: first + n, offset: 16 * n, format: 'float32x4' }));
  /** What draws rocks painted by these, for each format. @param {string[]} known */
  const drawing = async (known) => {
    const all = code + NOISE + ROCK_SKIN + ROCK_LIT + SOLID_PAINTED_WGSL(known) + CREST + DRAW;
    const module = await compileWGSL(device, 'Arising rocks', all);
    const pipelines = new Map();
    const building = formats.map(async (format) => {
      pipelines.set(
        format,
        await device.createRenderPipelineAsync({
          label: `Arising rocks ${format}`,
          layout: device.createPipelineLayout({ bindGroupLayouts: [layout, seedLayout] }),
          vertex: {
            module,
            entryPoint: 'rock_vs',
            buffers: [
              { arrayStride: CORNER_BYTES, attributes: attributes(0) },
              {
                ...{ arrayStride: ROCK_BYTES, stepMode: 'instance' },
                attributes: [...attributes(2), { shaderLocation: 4, offset: 32, format: 'float32x2' }],
              },
            ],
          },
          fragment: { module, entryPoint: 'rock_fs', targets: [{ format }] },
          primitive: { cullMode: 'none' },
          depthStencil: depth.solid,
        }),
      );
      stats.pipelineBuilds++;
    });
    await Promise.all(building);
    return pipelines;
  };
  const baking = device.createComputePipelineAsync({
    label: 'Arising rock shapes',
    layout: device.createPipelineLayout({
      bindGroupLayouts: [
        layout,
        device.createBindGroupLayout({
          entries: ['uniform', 'read-only-storage', 'read-only-storage', 'storage', 'read-only-storage'].map(
            (type, binding) => ({
              binding,
              visibility: GPUShaderStage.COMPUTE,
              buffer: { type },
            }),
          ),
        }),
      ],
    }),
    compute: { module: baker, entryPoint: 'bake' },
  });
  const shadowing = device.createRenderPipelineAsync({
    label: "Arising rocks' shadows",
    layout: device.createPipelineLayout({ bindGroupLayouts: [shade.layout] }),
    vertex: {
      module: shadeModule,
      entryPoint: 'vs',
      buffers: [{ arrayStride: ROCK_BYTES, stepMode: 'instance', attributes: attributes(0).slice(0, 1) }],
    },
    fragment: { module: shadeModule, entryPoint: 'fs', targets: [shade.solid.target] },
    primitive: { topology: 'triangle-strip' },
    depthStencil: shade.solid.depthStencil,
  });
  let programs = programsIn(rocks);
  let [bake, shading, pipelines] = await Promise.all([baking, shadowing, drawing(programs)]);
  stats.pipelineBuilds += 2;
  const lotOf = lotsBy({ device, gpu, bake, group, levels, seed, made });
  /** the scene's own rocks, and those added since, if any */
  const lots = [lotOf(rocks, programs)];
  let ground = null;
  function setLand(land) {
    ground = land;
    for (const lot of lots) lot.settle(land);
  }
  function solid(pass, format, rows) {
    if (!ground) throw new Error('Rocks: set the land (setLand) before drawing them.');
    pass.setPipeline(pipelines.get(format));
    pass.setBindGroup(0, group);
    pass.setBindGroup(1, seedGroup);
    const camera = pictureValues();
    const pixel = Math.hypot(camera[4], camera[5], camera[6]);
    const outside = camera[14] < 0.5 ? frustum(camera, 1) : () => false; // the test is a perspective view's
    const shows = inRows(camera);
    for (const lot of lots) {
      pass.setVertexBuffer(0, lot.forms);
      pass.setVertexBuffer(1, lot.instances);
      pass.setIndexBuffer(lot.indexBuffer, 'uint16');
      for (const { r, draw, parts, box, angle } of lot.standing())
        if (angle >= pixel && !outside(...box) && shows(rows, ...box)) {
          const goes = leaving?.has(r);
          if (goes) pass.setBindGroup(1, away);
          const size = angle / pixel / Math.max(r.width, r.height);
          pass.drawIndexed(...(parts?.[joinedFor(r.width * size, r.height * size, r.radii.length)] ?? draw));
          if (goes) pass.setBindGroup(1, seedGroup);
        }
    }
  }
  function destroy() {
    for (const lot of lots) lot.free();
    for (const buffer of [parting, seedBuffer, levels]) gpu.free(buffer);
  }
  return {
    name: 'rocks',
    /** Draw these only so high, as they leave. @param {Set<any> | null} which @param {number} height @param {number} [share] how much of them has gone */
    leave(which, height, share = 0) {
      leaving = which;
      left = which ? share : 0;
      if (which) device.queue.writeBuffer(parting, 8, Float32Array.of(height));
    },
    /** how much of a rock has gone, 0 to 1 @param {any} rock */
    left: (rock) => (leaving?.has(rock) ? left : 0),
    /** Draw these rocks' shadows so much smaller. @param {Set<any>} which @param {number} size 0 to 1 */
    shadows(which, size) {
      for (const { inOrder, instances } of lots)
        for (const [i, r] of inOrder.entries())
          if (which.has(r))
            device.queue.writeBuffer(instances, i * ROCK_BYTES + 8, Float32Array.of(r.height * size, r.width * size));
      shade.renew();
    },
    solid,
    /** those that paint them (painted.ts) */
    programs: () => programs,
    /** what the rocks that stand now are drawn from: another whenever some are added */
    forms: () => lots[lots.length - 1].forms,
    /** The rocks that can be seen from the Eye, each with what draws its shape alone (painting.js). */
    shapes: () =>
      lots.flatMap(({ forms, indexBuffer, standing }) =>
        (standing() ?? []).map((/** @type {any} */ one) => ({
          ...one,
          /** @param {GPURenderPassEncoder} pass */
          lay(pass) {
            pass.setVertexBuffer(0, forms);
            pass.setIndexBuffer(indexBuffer, 'uint16');
            const [count, , first, corner] = one.draw;
            pass.drawIndexed(count, 1, first, corner);
          },
        })),
      ),
    shade(pass) {
      pass.setPipeline(shading);
      for (const { instances, inOrder } of lots) {
        pass.setVertexBuffer(0, instances);
        drawBoxes(pass, inOrder.length);
      }
    },
    /** Stands these beside the scene's own, in place of those added before. @param {any[]} added */
    async add(added) {
      const more = withMore(programs, added);
      if (more !== programs) pipelines = await drawing(more);
      programs = more;
      const gone = lots.splice(1);
      if (added.length > 0) lots.push(lotOf(added, programs));
      if (ground) lots[1]?.settle(ground);
      // (what the card is drawing now may still be of them)
      device.queue.onSubmittedWorkDone().finally(() => {
        for (const lot of gone) lot.free();
      });
      shade.renew();
    },
    setLand,
    destroy,
  };
}
