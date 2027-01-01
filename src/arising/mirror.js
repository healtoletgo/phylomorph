import { allocator, compileWGSL } from './gpu.js';
import { seasonIn } from './light.js';
import { ASIDE, PICTURED } from './plants-wgsl.js';
import { columns, rings } from './radial.js';

// What the water mirrors of the land, Landfall's (src/landfall/mirror.ts), worked out once a place. The Eye never moves, so
// the ray a level surface turns back from any point goes on straight away from the Eye, along that point's own bearing: the
// land it meets is one profile, the same whatever the view or the hour. The store holds no light: what the ray meets is
// lit in the picture that shows it. It is as wide as every second ring and as tall as the bearings. Its layers:
// 0 to 2: how far the land is (log2 of 1 + metres) at STEPS equal shares of the steepest tangent ahead, four a layer;
// 3: that tangent, `rim`, seen from the water's level there; the two nearest trees that stand across the bearing (their
// places among those pictured, from 1; 0: none); how steeply the land climbs there to the north; 4: the land's own colour,
// and how steeply it climbs to the east. (The slope is kept, for working it out in the picture took a third of the mirror's
// time, and slowed even the water that shows no land.)
const STEPS = 12;
const RIM = STEPS / 4;
const COLOUR = RIM + 1;
export const MIRROR_LAYERS = COLOUR + 1;
const width = () => Math.floor(rings / 2) + 1;

const FARTHEST = 40000; // metres: nothing is met
const MAKE = () => /* wgsl */ `
${PICTURED}
@group(1) @binding(3) var<storage, read> trees: array<Pictured>;
@group(1) @binding(0) var river: texture_2d<f32>;   // its level, metres over the sea's zero
@group(1) @binding(1) var made: texture_storage_2d_array<rgba16float, write>;
@group(1) @binding(2) var<uniform> snow: vec4f;    // the snow line, and whether there is snow over it
const TAPS = 112;
const FARTHEST = ${FARTHEST}.0;
/** how steeply the land climbs to the east and to the north, over a hundredth of its distance */
fn slopeAt(r: f32, bearing: f32) -> vec2f {
  return terrainSlope(vec2f(cos(bearing), -sin(bearing)) * max(r, 0.01), max(0.01 * r, 0.5));
}
@compute @workgroup_size(8, 8) fn profile_cs(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= ${width()}u || id.y >= ${columns}u) { return; }
  let row = 2u * id.x;
  let r = terrainRadius(row);
  // the water's level there, or the land's own height where it is dry
  let level = max(max(terrainSea, textureLoad(river, vec2u(row, id.y), 0).x), grid[row * ${columns}u + id.y]);
  let first = 0.5 * (r + terrainR0) * terrainDu;
  let grow = pow(FARTHEST / first, 1.0 / f32(TAPS - 1));
  var tans: array<f32, TAPS>;
  var rim = 0.0;
  var s = first;
  for (var k = 0; k < TAPS; k++) {
    let ring = log(1.0 + (r + s) / terrainR0) / terrainDu;
    tans[k] = (terrainPlace(f32(id.y), ring) - level) / s;
    rim = max(rim, tans[k]);
    s *= grow;
  }
  var far: array<f32, ${STEPS}>;
  var j = 0;
  var before = 0.0;
  s = first;
  for (var k = 0; k < TAPS && j < ${STEPS}; k++) {
    while (j < ${STEPS}) {
      let want = rim * (f32(j) + 0.5) / ${STEPS}.0;
      if (tans[k] < want) { break; }
      let part = select(clamp((want - before) / max(tans[k] - before, 1e-6), 0.0, 1.0), 1.0, k == 0);
      far[j] = log2(1.0 + s * pow(grow, part - 1.0));
      j++;
    }
    before = tans[k];
    s *= grow;
  }
  for (; j < ${STEPS}; j++) { far[j] = log2(1.0 + FARTHEST); }
  for (var k = 0; k < ${RIM}; k++) {
    textureStore(made, id.xy, k, vec4f(far[4 * k], far[4 * k + 1], far[4 * k + 2], far[4 * k + 3]));
  }
  // the two nearest trees whose picture stands across this bearing (a little wider: a ripple turns the ray)
  let bearing = f32(id.y) * terrainDu;
  let out_ = vec2f(cos(bearing), sin(bearing));
  var two = vec2f(0.0);
  var near = vec2f(FARTHEST);
  for (var i = 0u; i < arrayLength(&trees); i++) {
    let tree = trees[i];
    let away = dot(tree.foot.xz, out_) - r;
    let aside = abs(dot(tree.foot.xz, vec2f(-out_.y, out_.x)));
    if (tree.half <= 0.0 || away <= 0.0 || aside > tree.half + ${ASIDE} * away) { continue; }
    if (away < near.x) { near = vec2f(away, near.x); two = vec2f(f32(i + 1u), two.x); }
    else if (away < near.y) { near.y = away; two.y = f32(i + 1u); }
  }
  textureStore(made, id.xy, ${RIM}, vec4f(rim, two, slopeAt(r, bearing).y));
}
// the ground's means (land.wgsl), under the share of it that is meadow: its grass and the flowers in it
@compute @workgroup_size(8, 8) fn colour_cs(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= ${width()}u || id.y >= ${columns}u) { return; }
  const WIDE = 1e6;
  let r = max(terrainRadius(2u * id.x), 0.01);
  let bearing = f32(id.y) * terrainDu;
  let way = vec2f(cos(bearing), -sin(bearing));   // east, north
  let p = way * r;
  let ground = terrainSurface(r, way, terrainAzimuth(way));
  let high = max(ground.x - terrainSea, 0.2);   // (under the sea, the shore's own ground)
  let grown = view[9].z;
  let land = landAt(vec3f(p.x, high, p.y), ground.yz, WIDE, vec3f(snow.xy, seasonNow().snow), 1.0 - grown);
  let stands = clamp(land.stand, 0.0, 1.0) * grown;
  let grass = mix(MEADOW_ROOT, MEADOW_TIP, 0.8) * meadowTint(meadowGrain(vec2f(p.x, -p.y), WIDE)) * grassMean(p) * view[7].xyz;
  var colour = mix(land.colour, grass, stands);
  if (stands > 0.01) {
    let place = vec3f(p.x, ground.x, -p.y);
    let lost = flowersLost(place, 1.0, 0.2, 0.0);
    colour = mix(colour, lost.xyz, lost.w * view[9].x * stands);
  }
  textureStore(made, id.xy, ${COLOUR}, vec4f(colour, slopeAt(r, bearing).x));
}
`;

/** What the water's own shader reads of it (water-wgsl.js: polarOf, smoothly, north). */
export const MIRRORED = () => /* wgsl */ `
// (textureDimensions tells the store from the empty one there is until it is made)
fn mirrorAt(q: vec2f, layer: i32) -> vec4f {
  let at = vec2f((q.x / (2.0 * DU) + 0.5) / f32(textureDimensions(mirror).x), (q.y / DU + 0.5) / COLUMNS);
  return textureSampleLevel(mirror, smoothly, at, layer, 0.0);
}
/** how far the land is at a share of the steepest tangent ahead */
fn mirrorFar(q: vec2f, share: f32) -> f32 {
  let x = clamp(share * ${STEPS}.0 - 0.5, 0.0, ${STEPS - 1}.0);
  let a = i32(x);
  let b = min(a + 1, ${STEPS - 1});
  let va = mirrorAt(q, a / 4);
  var vb = va;
  if (a / 4 != b / 4) { vb = mirrorAt(q, b / 4); }
  return exp2(mix(va[a % 4], vb[b % 4], x - f32(a))) - 1.0;
}
${PICTURED}
@group(1) @binding(8) var treePictures: texture_2d_array<f32>;
@group(1) @binding(9) var<storage, read> trees: array<Pictured>;
fn treesAcross(q: vec2f) -> vec2f {
  let c = i32(COLUMNS);
  let column = i32(floor(q.y / DU + 0.5));
  let row = min(i32(q.x / (2.0 * DU) + 0.5), i32(textureDimensions(mirror).x) - 1);
  return textureLoad(mirror, vec2i(row, ((column % c) + c) % c % i32(textureDimensions(mirror).y)), ${RIM}, 0).yz;
}
struct Met { colour: vec4f, far: f32 }   // its lit colour times the share it covers, and that share; how far it is
/** A tree (from 1; 0: none) as a ray meets it that leaves the water at p, level over the Eye, climbing tanE a metre along way. */
fn treeMirrored(which: f32, p: vec2f, level: f32, way: vec2f, tanE: f32, spread: f32) -> Met {
  let none = Met(vec4f(0.0), ${FARTHEST}.0);
  if (which < 0.5) { return none; }
  let i = i32(which + 0.5) - 1;
  let tree = trees[i];
  let grown = tree.grown.x;
  if (grown <= 0.0) { return none; }
  let away = normalize(tree.foot.xz);
  let across = vec2f(-away.y, away.x);
  let far = dot(tree.foot.xz - p, away) / max(dot(way, away), 0.2);
  if (far <= 0.0) { return none; }
  let met = vec3f(p.x + way.x * far, level + tanE * far, p.y + way.y * far);
  let at = vec2f(dot(met.xz - tree.foot.xz, across), met.y - tree.foot.y) / grown;
  let uv = vec2f(0.5 + 0.5 * at.x / tree.half, 1.0 - at.y / tree.tall);
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return none; }
  // (the wider the ray has spread, the smaller the size of the picture)
  let texel = min(2.0 * tree.half, tree.tall) * grown / f32(textureDimensions(treePictures).x);
  let seen = textureSampleLevel(treePictures, repeating, uv, i, log2(max(0.5 * spread * far / texel, 1.0)));
  if (seen.a < 0.004) { return none; }
  let root = seen.rgb / seen.a;
  // its crown is round to the light
  let e = clamp(vec2f(at.x, at.y - tree.middle) / tree.radii, vec2f(-1.0), vec2f(1.0));
  let front = sqrt(max(1.0 - dot(e, e), 0.0));
  let n = north(normalize(vec3f(across.x * e.x - away.x * front, e.y + 0.15, across.y * e.x - away.y * front)));
  let place = north(met);
  let sun = smoothstep(-0.35, 0.8, dot(n, lightWay())) * landPast(place, max(met.y - tree.foot.y, 0.0));
  return Met(vec4f(root * root * lightOn(n, sun, 0.8, place), 1.0) * seen.a, far);
}
/** The land and the trees a ray r that leaves the water at p (x, z; level over the Eye) meets: their colour in the light and
 * through the air between; and the share of the ray's spread (radians) that meets them and not sky. */
fn landMirrored(p: vec2f, level: f32, r: vec3f, spread: f32) -> vec4f {
  let R = max(length(p), 1e-3);
  let flat_ = max(length(r.xz), 1e-4);
  let tanE = r.y / flat_;
  let away = p / R;
  let way = r.xz / flat_;
  let turn = clamp(atan2(away.x * way.y - away.y * way.x, dot(away, way)), -0.9, 0.9);
  let here = polarOf(p);
  let soft = 2.0 * spread + 0.004;
  // the bearing of what it meets, seen from the Eye, is not the water's: twice round settles it
  var q = vec2f(here.x, here.y + 0.5 * turn);
  var rim = mirrorAt(q, ${RIM}).x;
  let landAhead = rim > 0.0 && tanE <= 1.5 * rim + soft;
  var two = treesAcross(q);
  if (!landAhead && two.x < 0.5) { return vec4f(0.0); }   // open water, or a ray well over the land
  var s = ${FARTHEST}.0;
  if (two.x > 0.5) { s = max(length(trees[i32(two.x + 0.5) - 1].foot.xz) - R, 0.0); }
  if (landAhead) { s = min(s, mirrorFar(q, clamp(tanE / max(rim, 1e-4), 0.0, 1.0))); }
  q.y = here.y + turn * s / (R + s);
  rim = mirrorAt(q, ${RIM}).x;
  let share = clamp((rim - tanE) / soft + 0.5, 0.0, 1.0) * smoothstep(0.0, 0.004, rim);
  two = treesAcross(q);
  let first = treeMirrored(two.x, p, level, way, tanE, spread);
  var stand = first.colour;
  var tree = first.far;
  if (stand.a < 0.99) {
    let second = treeMirrored(two.y, p, level, way, tanE, spread);
    stand += (1.0 - stand.a) * second.colour;
    tree = min(tree, second.far);
  }
  var ground = 0.0;
  if (share > 0.0) { s = mirrorFar(q, clamp(tanE / max(rim, 1e-4), 0.0, 1.0)); }
  // whichever is nearer stands before the other
  let behind = tree < s;
  if (share > 0.0 && !(behind && stand.a >= 0.99)) {
    let met = p + way * s;
    let there = polarOf(met);
    let seen = mirrorAt(there, ${COLOUR});
    let n = normalize(vec3f(-seen.w, 1.0, -mirrorAt(there, ${RIM}).w));
    let at = north(vec3f(met.x, level + tanE * s, met.y));
    ground = select(share, share * (1.0 - stand.a), behind);
    if (!behind) { stand *= 1.0 - share; }
    stand += vec4f(seen.rgb * lightOn(n, max(dot(n, lightWay()), 0.0) * landPast(at, 0.0), 0.85, at), 1.0) * ground;
  }
  if (stand.a <= 0.0) { return stand; }
  // All of it is seen through the air once, from as far as it is on the mean: the air works out the sky at the horizon, dear
  // even to carry. (The eye's night comes with the water's own colour.)
  let far = mix(tree, s, ground / stand.a);
  return vec4f(hazed(hazeAt(north(vec3f(way.x * far, level + tanE * far, way.y * far))), stand.rgb / stand.a), stand.a);
}`;

/**
 * The mirror, once its programs are built. `prepare` works it out again when what it is made of has changed.
 * @param {import('./light.js').LayerContext} context
 * @param {{river: GPUTexture, land: string, snow: () => number[]}} asked the river's store; the land's WGSL
 *   (Mountains.landCode) with what it wants beside it; the snow line, and 1 if there is snow over it, else 0; it draws
 *   nothing until `setTrees` has given it the rows of the trees pictured
 */
export async function createMirror({ device, code, layout, group, stats, pictureValues }, { river, land, snow }) {
  const module = await compileWGSL(device, 'Arising mirror', code + land + MAKE());
  const COMPUTE = GPUShaderStage.COMPUTE;
  const own = device.createBindGroupLayout({
    label: 'Arising mirror',
    entries: [
      { binding: 0, visibility: COMPUTE, texture: { sampleType: 'unfilterable-float' } },
      { binding: 1, visibility: COMPUTE, storageTexture: { format: 'rgba16float', viewDimension: '2d-array' } },
      { binding: 2, visibility: COMPUTE, buffer: {} },
      { binding: 3, visibility: COMPUTE, buffer: { type: 'read-only-storage' } },
    ],
  });
  const from = device.createPipelineLayout({ bindGroupLayouts: [layout, own] });
  const [profile, colour] = await Promise.all(
    ['profile_cs', 'colour_cs'].map((entryPoint) =>
      device.createComputePipelineAsync({
        label: `Arising mirror ${entryPoint}`,
        layout: from,
        compute: { module, entryPoint },
      }),
    ),
  );
  stats.pipelineBuilds += 2;

  const gpu = allocator(device, stats);
  const { TEXTURE_BINDING, STORAGE_BINDING } = GPUTextureUsage;
  const size = [width(), columns];
  const texture = gpu.texture({
    ...{ label: 'Arising mirror', format: 'rgba16float', size: [...size, MIRROR_LAYERS] },
    usage: TEXTURE_BINDING | STORAGE_BINDING,
  });
  const { UNIFORM, COPY_DST } = GPUBufferUsage;
  const lies = gpu.buffer({ label: 'Arising mirror snow', size: 16, usage: UNIFORM | COPY_DST });
  const bind = (/** @type {GPUBuffer} */ rows) =>
    device.createBindGroup({
      layout: own,
      entries: [
        ...[river.createView(), texture.createView({ dimension: '2d-array' }), { buffer: lies }, { buffer: rows }],
      ].map((resource, binding) => ({ binding, resource })),
    });
  let bound = /** @type {GPUBindGroup|null} */ (null);
  /** whether the land's outline is to be worked out again, and what its colours were worked out for */
  let fresh = true;
  let was = '';
  /** @param {GPUCommandEncoder} encoder @param {GPUComputePipeline} pipeline */
  function work(encoder, pipeline) {
    const pass = encoder.beginComputePass({ label: 'Arising mirror' });
    pass.setBindGroup(0, group);
    pass.setBindGroup(1, bound);
    pass.setPipeline(pipeline);
    pass.dispatchWorkgroups(Math.ceil(size[0] / 8), Math.ceil(size[1] / 8));
    pass.end();
  }
  /** The land's own colours, which both looks read: worked out again when the land, the season or the snow has changed.
   * @param {GPUCommandEncoder} encoder */
  function colours(encoder) {
    const key = [...seasonIn(pictureValues()), ...snow()].join();
    if (key === was) return;
    device.queue.writeBuffer(lies, 0, Float32Array.from([...snow(), 0, 0]));
    work(encoder, colour);
    was = key;
  }
  return {
    texture,
    colours,
    /** the land's own colours as one picture: every second ring by the bearings */
    coloursView: texture.createView({ dimension: '2d', baseArrayLayer: COLOUR, arrayLayerCount: 1 }),
    setLand() {
      fresh = true;
      was = '';
    },
    /** @param {GPUBuffer} rows */
    setTrees(rows) {
      bound = bind(rows);
      fresh = true;
    },
    /** @param {GPUCommandEncoder} encoder */
    prepare(encoder) {
      if (fresh) work(encoder, profile);
      fresh = false;
      colours(encoder);
    },
    destroy() {
      gpu.free(texture);
      gpu.free(lies);
    },
  };
}
