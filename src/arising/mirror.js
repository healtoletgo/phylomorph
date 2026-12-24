import { allocator, compileWGSL } from './gpu.js';
import { clearance, columns, du, r0, rings, sea } from './radial.js';

// What the water mirrors of the land, Landfall's (src/landfall/mirror.ts), worked out once a place. The Eye never moves, so
// the ray a level surface turns back from any point goes on straight away from the Eye, along that point's own bearing: the
// land it meets is one profile, the same whatever the view or the hour. The store holds no light: what the ray meets is
// lit in the picture that shows it. It is as wide as every second ring and as tall as the bearings. Its layers:
// 0 to 2: how far the land is (log2 of 1 + metres) at STEPS equal shares of the steepest tangent ahead, four a layer;
// 3: that tangent, `rim`, seen from the water's level there; 4: the land's own colour, and its height over the Eye.
const STEPS = 12;
const RIM = STEPS / 4;
const COLOUR = RIM + 1;
export const MIRROR_LAYERS = COLOUR + 1;
const width = () => Math.floor(rings / 2) + 1;

const MAKE = () => /* wgsl */ `
@group(1) @binding(0) var river: texture_2d<f32>;   // its level, metres over the sea's zero
@group(1) @binding(1) var made: texture_storage_2d_array<rgba16float, write>;
@group(1) @binding(2) var<uniform> paint: vec4f;    // the snow line, and whether there is snow over it
const TAPS = 112;
const FARTHEST = 40000.0;
fn radiusOf(row: u32) -> f32 { return ${r0}.0 * (exp(f32(row) * ${du}) - 1.0); }
@compute @workgroup_size(8, 8) fn profile_cs(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= ${width()}u || id.y >= ${columns}u) { return; }
  let row = 2u * id.x;
  let r = radiusOf(row);
  let eye = grid[0] + ${clearance};
  // the water's level there, or the land's own height where it is dry
  let level = max(max(${sea}, textureLoad(river, vec2u(row, id.y), 0).x), grid[row * ${columns}u + id.y]);
  let first = max(0.5 * r * ${du}, 0.05);
  let grow = pow(FARTHEST / first, 1.0 / f32(TAPS - 1));
  var tans: array<f32, TAPS>;
  var rim = 0.0;
  var s = first;
  for (var k = 0; k < TAPS; k++) {
    let ring = log(1.0 + (r + s) / ${r0}.0) / ${du};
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
  textureStore(made, id.xy, ${RIM}, vec4f(rim, 0.0, 0.0, 0.0));
}
// the ground's means (land.wgsl), under the share of it that is meadow: its grass and the flowers in it
@compute @workgroup_size(8, 8) fn colour_cs(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= ${width()}u || id.y >= ${columns}u) { return; }
  const WIDE = 1e6;
  let r = max(radiusOf(2u * id.x), 0.01);
  let bearing = f32(id.y) * ${du};
  let way = vec2f(cos(bearing), -sin(bearing));   // east, north
  let p = way * r;
  let ground = terrainSurface(r, way, terrainAzimuth(way));
  let high = ground.x - terrainSea;
  let grown = view[9].z;
  let land = landAt(vec3f(p.x, high, p.y), ground.yz, WIDE, vec3f(paint.xy, seasonNow().snow), 1.0 - grown);
  let stands = clamp(land.stand, 0.0, 1.0) * grown;
  let grass = mix(MEADOW_ROOT, MEADOW_TIP, 0.8) * meadowTint(meadowGrain(vec2f(p.x, -p.y), WIDE)) * view[7].xyz;
  var colour = mix(land.colour, grass, stands);
  if (stands > 0.01) {
    let place = vec3f(p.x, ground.x, -p.y);
    colour = mix(colour, flowerMean(place), flowerCovers(place, 1.0, 0.2) * view[9].x * stands);
  }
  textureStore(made, id.xy, ${COLOUR}, vec4f(colour, ground.x - grid[0] - ${clearance}));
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
/** The land a ray r that leaves the water at p (x, z; its height over the Eye) meets: its colour in the light and through
 * the air between; and the share of the ray's spread (radians) that meets land and not sky. */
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
  if (rim <= 0.0 || tanE > 1.5 * rim + soft) { return vec4f(0.0); }   // open water, or a ray well over the land
  var s = mirrorFar(q, clamp(tanE / max(rim, 1e-4), 0.0, 1.0));
  q.y = here.y + turn * s / (R + s);
  rim = mirrorAt(q, ${RIM}).x;
  let share = clamp((rim - tanE) / soft + 0.5, 0.0, 1.0) * smoothstep(0.0, 0.004, rim);
  if (share <= 0.0) { return vec4f(0.0); }
  s = mirrorFar(q, clamp(tanE / max(rim, 1e-4), 0.0, 1.0));
  let met = p + way * s;
  let seen = mirrorAt(polarOf(met), ${COLOUR});
  let at = north(vec3f(met.x, seen.w, met.y));
  let slope = terrainSlope(at.xz, max(0.01 * length(met), 0.5));
  let n = normalize(vec3f(-slope.x, 1.0, -slope.y));
  let colour = seen.rgb * lightOn(n, max(dot(n, lightWay()), 0.0) * landPast(at, 0.0), 0.85, at);
  // (the eye's night comes with the water's own colour)
  return vec4f(air_evaluate(colour, north(vec3f(way.x * s, seen.w, way.y * s))), share);
}`;

/**
 * Builds the programs that make the mirror. @param {import('./light.js').LayerContext} context
 * @param {{land: string, snow: () => number[]}} asked the land's WGSL (Mountains.landCode) with what it wants beside it; the
 *   snow line, and 1 if there is snow over it, else 0
 * @returns a maker: given the river's store, the mirror, which `prepare` works out again when what it is made of has changed
 */
export async function createMirror({ device, code, layout, group, stats, view }, { land, snow }) {
  const module = await compileWGSL(device, 'Arising mirror', code + land + MAKE());
  const COMPUTE = GPUShaderStage.COMPUTE;
  const own = device.createBindGroupLayout({
    label: 'Arising mirror',
    entries: [
      { binding: 0, visibility: COMPUTE, texture: { sampleType: 'unfilterable-float' } },
      { binding: 1, visibility: COMPUTE, storageTexture: { format: 'rgba16float', viewDimension: '2d-array' } },
      { binding: 2, visibility: COMPUTE, buffer: {} },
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

  return (/** @type {GPUTexture} */ river) => {
    const gpu = allocator(device, stats);
    const { TEXTURE_BINDING, STORAGE_BINDING } = GPUTextureUsage;
    const size = [width(), columns];
    const texture = gpu.texture({
      ...{ label: 'Arising mirror', format: 'rgba16float', size: [...size, MIRROR_LAYERS] },
      usage: TEXTURE_BINDING | STORAGE_BINDING,
    });
    const { UNIFORM, COPY_DST } = GPUBufferUsage;
    const paint = gpu.buffer({ label: 'Arising mirror snow', size: 16, usage: UNIFORM | COPY_DST });
    const bound = device.createBindGroup({
      layout: own,
      entries: [river.createView(), texture.createView({ dimension: '2d-array' }), { buffer: paint }].map(
        (resource, binding) => ({ binding, resource }),
      ),
    });
    let fresh = true;
    let was = '';
    return {
      texture,
      setLand() {
        fresh = true;
      },
      /** @param {GPUCommandEncoder} encoder */
      prepare(encoder) {
        const v = view();
        // what the land's colour hangs on: the grass's, the snow that lies, the flowers, how far the grass is up
        const now = [...v.subarray(28, 31), v[32], v[36], v[38], ...snow()];
        const key = now.join();
        if (!fresh && key === was) return;
        device.queue.writeBuffer(paint, 0, Float32Array.from([...snow(), 0, 0]));
        const pass = encoder.beginComputePass({ label: 'Arising mirror' });
        pass.setBindGroup(0, group);
        pass.setBindGroup(1, bound);
        for (const pipeline of fresh ? [profile, colour] : [colour]) {
          pass.setPipeline(pipeline);
          pass.dispatchWorkgroups(Math.ceil(size[0] / 8), Math.ceil(size[1] / 8));
        }
        pass.end();
        fresh = false;
        was = key;
      },
      destroy() {
        gpu.free(texture);
        gpu.free(paint);
      },
    };
  };
}
