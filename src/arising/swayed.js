// @ts-check
// The wind as a movement of what is already drawn: a test (wind.html). The world is kept in three pictures, each hiding the one
// before: the land and the sky, the grass, what stands in it with leaves. Every screen a small map says how far the wind has
// pushed each patch since they were drawn, and one pass over the screen puts them together, each from where it was. What a tree
// uncovers is there, behind it.
import { allocator, compileWGSL } from './gpu.js';
import { clearance } from './radial.js';
import { HEIGHT_AT } from './shadow.js';

const { GPUTextureUsage, GPUShaderStage } = /** @type {any} */ (globalThis);
/** screen pixels to one of the map's, each way */
const EVERY = 6;

const WHOLE = /* wgsl */ `
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}`;

/** Once a view: what stands at each patch. Of the grass how far it is and how high over the ground; of the plants which one it
 * is, how far up it and how far away. Each with its share, which falls off a little way past its edge, for what the wind moves
 * out over it. */
// (functions of the grid, known only once the kernel has loaded)
const STANDING = () => /* wgsl */ `${WHOLE}
struct Plant { foot: vec3f, height: f32, crown: vec4f, stem: vec4f, own: vec4f }
@group(1) @binding(0) var without: texture_depth_2d;
@group(1) @binding(1) var grown: texture_depth_2d;
@group(1) @binding(2) var<storage, read> plants: array<Plant>;
@group(1) @binding(3) var heights: texture_2d<f32>;
@group(1) @binding(4) var between: sampler;${HEIGHT_AT()}struct Stands { @location(0) grass: vec4f, @location(1) plant: vec4f }
fn grassOf(p: vec2f) -> f32 {
  let at = clamp(vec2i(p), vec2i(0), vec2i(textureDimensions(grown)) - 1);
  let z = textureLoad(grown, at, 0);
  return select(0.0, 50.0 * z / (1.0 - z), z < textureLoad(without, at, 0));
}
@fragment fn standing_fs(@builtin(position) p: vec4f) -> Stands {
  var out: Stands;
  let middle = p.xy * ${EVERY}.0;
  let way = rayOf(middle);
  for (var ring = 0; ring < 6; ring++) {
    var sum = 0.0;
    var n = 0.0;
    let wide = select(f32(ring) * ${EVERY}.0, 2.0, ring == 0);
    for (var k = 0; k < 9; k++) {
      let far = grassOf(middle + wide * vec2f(f32(k % 3 - 1), f32(k / 3 - 1)));
      if far > 0.0 { sum += 1.0 / far; n += 1.0; }
    }
    if n == 0.0 { continue; }
    let far = n / sum;
    let at = way * far;
    out.grass = vec4f(far, clamp(at.y + ${clearance} - heightAt(at.xz), 0.0, 1.2), 1.0 - f32(ring) / 6.0, 0.0);
    break;
  }
  let level = length(way.xz);
  var best = 1.35;
  var near = 1e9;
  for (var i = 0u; i < arrayLength(&plants); i++) {
    let plant = plants[i];
    let foot = vec3f(plant.foot.xy, -plant.foot.z);
    let far = length(foot.xz);
    if plant.height <= 0.0 || dot(foot.xz, way.xz) <= 0.0 || level < 1e-3 { continue; }
    let at = way * (far / level);
    let up = (at.y - foot.y) / plant.height;
    let aside = abs(way.x * foot.z - way.z * foot.x) / level;
    // (inside its crown's width and its height, or how many times outside)
    let off = max(aside / (max(plant.crown.y, plant.crown.w) + 0.2), abs(up - 0.5) * 2.0);
    if off > 1.35 { continue; }
    if select(off < best, far < near, off <= 1.0 && best <= 1.0) {
      best = min(off, best);
      near = far;
      out.plant = vec4f(f32(i) + 1.0, clamp(up, 0.0, 1.2), far, 1.0 - smoothstep(1.0, 1.35, off));
    }
  }
  return out;
}`;

/** Every screen: how many pixels the wind now holds each patch from where it was drawn. */
const PUSH = /* wgsl */ `${WHOLE}
struct Plant { foot: vec3f, height: f32, crown: vec4f, stem: vec4f, own: vec4f }
@group(1) @binding(0) var grasses: texture_2d<f32>;
@group(1) @binding(1) var trees: texture_2d<f32>;
@group(1) @binding(2) var<storage, read> plants: array<Plant>;
@group(1) @binding(3) var drawn: texture_2d<f32>;   // what this was when the pictures were drawn
fn moved(at: vec3f, by: vec3f) -> vec2f {
  let a = project_evaluate(vec3f(0.0), at);
  let b = project_evaluate(vec3f(0.0), at + by);
  return select(vec2f(0.0), b.xy - a.xy, a.z != 0.0 && b.z != 0.0);
}
@fragment fn push_fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let way = rayOf(p.xy * ${EVERY}.0);
  var out = vec4f(0.0);
  let grass = textureLoad(grasses, vec2i(p.xy), 0);
  if grass.z > 0.0 && grass.x < 250.0 {
    let at = way * grass.x;
    let blown = pushAt(at, 0.0);
    // (blades.wgsl, curveOf and alongCurve, of a blade of the usual height)
    let up = grass.y;
    let flutter = 0.03 * sin(clock() * 3.1 + 9.0 * at.x + 7.0 * at.z);
    let lean = blown * GRASS_LEAN * 0.8 * (1.0 + flutter * 8.0);
    out = vec4f(moved(at, lean * up * (0.45 + 1.2 * up)), 0.0, 0.0);
  }
  let tree = textureLoad(trees, vec2i(p.xy), 0);
  if tree.w > 0.0 {
    let plant = plants[u32(tree.x) - 1u];
    let foot = vec3f(plant.foot.xy, -plant.foot.z);
    let at = way * (tree.z / max(length(way.xz), 1e-3));
    let blown = windAt(foot, 0.0);
    // (plants-wgsl.js, carry: the trunk leans and rocks)
    let rock = clock() * 6.5 / sqrt(max(plant.height, 1.0)) + fract((tree.x - 1.0) * 0.618) * 6.283;
    let lean = (blown * (1.0 + 0.5 * sin(rock)) + vec3f(blown.z, 0.0, -blown.x) * 0.22 * sin(0.83 * rock + 1.7))
      * 0.0055 * plant.height * tree.y * tree.y;
    // and its limbs each by themselves, in the gusts that reach them
    let gust = windAt(at, 0.0);
    let beat = clock() * 2.6 + 2.1 * at.x + 3.3 * at.y + 1.7 * at.z;
    let limb = (gust * sin(beat) + vec3f(0.0, length(gust) * 0.6 * sin(1.37 * beat + 2.0), 0.0))
      * 0.006 * min(plant.height * 0.25, 1.5) * smoothstep(0.05, 0.4, tree.y);
    out = vec4f(out.xy, moved(at, lean + limb));
  }
  return out - textureLoad(drawn, vec2i(p.xy), 0);
}`;

/** Two trees that cross sway each its own way, and in one picture the farther would tear along the nearer's edge, as thin grass
 * would before what is behind it: so what pushes them goes smoothly from one to the next, and on past their edges. Across, then down. */
const SMOOTHED = /* wgsl */ `${WHOLE}
@group(0) @binding(0) var push: texture_2d<f32>;
@group(0) @binding(1) var grasses: texture_2d<f32>;
@group(0) @binding(2) var trees: texture_2d<f32>;
fn along(p: vec2i, way: vec2i) -> vec4f {
  let most = vec2i(textureDimensions(push)) - 1;
  var sum = vec4f(0.0);
  var all = vec2f(1e-4);
  for (var i = -8; i <= 8; i++) {
    let at = clamp(p + i * way, vec2i(0), most);
    let share = vec2f(textureLoad(grasses, at, 0).z, textureLoad(trees, at, 0).w) * (1.0 - f32(i * i) / 81.0);
    sum += share.xxyy * textureLoad(push, at, 0);
    all += share;
  }
  return sum / all.xxyy;
}
@fragment fn across_fs(@builtin(position) p: vec4f) -> @location(0) vec4f { return along(vec2i(p.xy), vec2i(1, 0)); }
@fragment fn down_fs(@builtin(position) p: vec4f) -> @location(0) vec4f { return along(vec2i(p.xy), vec2i(0, 1)); }`;

const TOGETHER = /* wgsl */ `${WHOLE}
@group(0) @binding(0) var land: texture_2d<f32>;
@group(0) @binding(1) var grass: texture_2d<f32>;
@group(0) @binding(2) var trees: texture_2d<f32>;
@group(0) @binding(3) var push: texture_2d<f32>;
@group(0) @binding(4) var smoothly: sampler;
@fragment fn together_fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(land));
  let at = p.xy / size;
  // where what is here now was: first as if all about it had moved as this place has, then as that place has
  let to_map = size / (${EVERY}.0 * vec2f(textureDimensions(push)));
  let first = textureSampleLevel(push, smoothly, at * to_map, 0.0) / size.xyxy;
  let g = at - textureSampleLevel(push, smoothly, (at - first.xy) * to_map, 0.0).xy / size;
  let t = at - textureSampleLevel(push, smoothly, (at - first.zw) * to_map, 0.0).zw / size;
  let blades = textureSampleLevel(grass, smoothly, g, 0.0);
  let leaves = textureSampleLevel(trees, smoothly, t, 0.0);
  let under = textureLoad(land, vec2i(p.xy), 0).rgb * (1.0 - blades.a) + blades.rgb;
  return vec4f(under * (1.0 - leaves.a) + leaves.rgb, 1.0);
}`;

/**
 * @param {any} context what the layers are made with (light.js) @param {GPUTextureFormat} format @param {any} depth how the
 *   nearest grass meets what is drawn @param {() => GPUBuffer} plants the table of what stands with leaves
 */
export async function createSwayed({ device, code, layout, group, shade, stats }, format, depth, plants) {
  const gpu = allocator(device, stats);
  const [standing, pushing, smoothing, together] = await Promise.all([
    compileWGSL(device, 'Arising standing', code + STANDING()),
    compileWGSL(device, 'Arising push', code + PUSH),
    compileWGSL(device, 'Arising push, smoothed', SMOOTHED),
    compileWGSL(device, 'Arising swayed', TOGETHER),
  ]);
  const { FRAGMENT } = GPUShaderStage;
  const deep = { visibility: FRAGMENT, texture: { sampleType: 'depth' } };
  const plain = { visibility: FRAGMENT, texture: { sampleType: 'unfilterable-float' } };
  const table = { visibility: FRAGMENT, buffer: { type: 'read-only-storage' } };
  const layoutOf = (/** @type {any[]} */ entries) =>
    device.createBindGroupLayout({ entries: entries.map((entry, binding) => ({ binding, ...entry })) });
  const standingLayout = layoutOf([
    ...[deep, deep, table],
    ...[
      { visibility: FRAGMENT, texture: {} },
      { visibility: FRAGMENT, sampler: {} },
    ],
  ]);
  const pushLayout = layoutOf([plain, plain, table, plain]);
  const pipeline = (
    /** @type {string} */ label,
    /** @type {GPUShaderModule} */ module,
    /** @type {string} */ entryPoint,
    /** @type {GPUTextureFormat[]} */ formats,
    /** @type {any} */ own,
    /** @type {any} */ more = {},
  ) =>
    device.createRenderPipelineAsync({
      label,
      layout: own ? device.createPipelineLayout({ bindGroupLayouts: own }) : 'auto',
      vertex: { module, entryPoint: 'whole' },
      fragment: { module, entryPoint, targets: formats.map((one) => ({ format: one })) },
      ...more,
    });
  const over = { depthStencil: { format: depth, depthWriteEnabled: false, depthCompare: 'always' } };
  const smoothLayout = layoutOf([plain, plain, plain]);
  const [stands, pushes, across, down, alone, under] = await Promise.all([
    pipeline('Arising standing', standing, 'standing_fs', ['rgba32float', 'rgba32float'], [layout, standingLayout]),
    pipeline('Arising push', pushing, 'push_fs', ['rgba16float'], [layout, pushLayout]),
    pipeline('Arising push, across', smoothing, 'across_fs', ['rgba16float'], [smoothLayout]),
    pipeline('Arising push, down', smoothing, 'down_fs', ['rgba16float'], [smoothLayout]),
    pipeline('Arising swayed', together, 'together_fs', [format], null),
    pipeline('Arising swayed, under the nearest', together, 'together_fs', [format], null, over),
  ]);
  stats.pipelineBuilds += 6;
  const smoothly = device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
  const { TEXTURE_BINDING, RENDER_ATTACHMENT, COPY_DST } = GPUTextureUsage;
  /** @type {any} */
  let held = null;
  const bind = (/** @type {any} */ to, /** @type {any[]} */ resources) =>
    device.createBindGroup({
      layout: to,
      entries: resources.map((resource, binding) => ({ binding, resource })),
    });
  function draw(
    /** @type {GPUCommandEncoder} */ encoder,
    /** @type {GPUTexture[]} */ to,
    /** @type {any} */ how,
    /** @type {GPUBindGroup[]} */ own,
  ) {
    const pass = encoder.beginRenderPass({
      colorAttachments: to.map((one) => ({ view: one.createView(), loadOp: 'clear', storeOp: 'store' })),
    });
    pass.setPipeline(how);
    for (const [i, one] of own.entries()) pass.setBindGroup(i, one);
    pass.draw(3);
    pass.end();
  }
  function letGo() {
    if (held) for (const one of held.all) gpu.free(one);
    held = null;
  }
  return {
    /** Takes a view's pictures (draw.js, keep), as the wind has them now. @param {GPUCommandEncoder} encoder @param {any} kept */
    take(encoder, kept) {
      letGo();
      const [land] = kept.pictures;
      const size = [Math.ceil(land.width / EVERY) + 1, Math.ceil(land.height / EVERY) + 1];
      const map = (/** @type {GPUTextureFormat} */ of, /** @type {number[]} */ wide) =>
        gpu.texture({ label: 'Arising sway', size: wide, format: of, usage: TEXTURE_BINDING | RENDER_ATTACHMENT });
      const [grasses, trees] = [map('rgba32float', size), map('rgba32float', size)];
      const [drawn, push, half, whole] = [size, size, size, size].map((one) => map('rgba16float', one));
      const none = map('rgba16float', [1, 1]);
      const live = gpu.texture({
        ...{ label: 'Arising depth of what is kept', size: [land.width, land.height], format: depth },
        usage: RENDER_ATTACHMENT | COPY_DST,
      });
      const views = [grasses, trees].map((one) => one.createView());
      const buffer = { buffer: plants() };
      const [without, grown] = kept.depths;
      draw(encoder, [grasses, trees], stands, [
        group,
        bind(standingLayout, [without.createView(), grown.createView(), buffer, ...shade.heights]),
      ]);
      const empty = encoder.beginRenderPass({
        colorAttachments: [{ view: none.createView(), loadOp: 'clear', storeOp: 'store' }],
      });
      empty.end();
      draw(encoder, [drawn], pushes, [group, bind(pushLayout, [...views, buffer, none.createView()])]);
      const all = [...kept.pictures, whole].map((one) => one.createView());
      held = {
        ...{ push, half, whole, live, depth: kept.depths[2], size: [land.width, land.height] },
        all: [...kept.pictures, ...kept.depths, grasses, trees, drawn, push, half, whole, none, live],
        pushed: bind(pushLayout, [...views, buffer, drawn.createView()]),
        smoothed: [push, half].map((one) => bind(smoothLayout, [one.createView(), ...views])),
        together: [alone, under].map((one) => bind(one.getBindGroupLayout(0), [...all, smoothly])),
      };
    },
    /** One screen. `nearest` draws the grass at one's feet into the pass, over the rest.
     * @param {GPUCommandEncoder} encoder @param {GPUTextureView | null} to nowhere: only the maps are made, to time them @param {((pass: GPURenderPassEncoder) => void) | null} nearest */
    encode(encoder, to, nearest) {
      if (!held) throw new Error('Swayed: take the pictures of a view before moving them.');
      draw(encoder, [held.push], pushes, [group, held.pushed]);
      draw(encoder, [held.half], across, [held.smoothed[0]]);
      draw(encoder, [held.whole], down, [held.smoothed[1]]);
      if (!to) return;
      if (nearest) encoder.copyTextureToTexture({ texture: held.depth }, { texture: held.live }, held.size);
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: to, loadOp: 'clear', storeOp: 'store' }],
        ...(nearest && {
          depthStencilAttachment: { view: held.live.createView(), depthLoadOp: 'load', depthStoreOp: 'discard' },
        }),
      });
      pass.setPipeline(nearest ? under : alone);
      pass.setBindGroup(0, held.together[nearest ? 1 : 0]);
      pass.draw(3);
      nearest?.(pass);
      pass.end();
    },
    destroy: letGo,
  };
}
