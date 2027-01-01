// @ts-check
// The wind as a movement of what is already drawn. A picture is kept in three, each hiding the one before: the land and the sky
// with what is hard, the grass, what has leaves with all that is blended. Every screen a small map says how far the wind has
// pushed each patch since they were drawn, and turning.js puts them together, each from where it was. What a tree uncovers is
// there, behind it. (meta/history/2026-12-28-kept-world.md)
import { FORMAT } from './depth.js';
import { allocator, compileWGSL } from './gpu.js';
import { PLANT } from './plant-looks.ts';
import { eyeAt } from './radial.js';
import { HEIGHT_AT } from './shadow.js';
import { EVERY as ANSWERED, WET } from './water-wgsl.js';

const { GPUTextureUsage, GPUShaderStage } = /** @type {any} */ (globalThis);
/** screen pixels to one of the map's, each way */
export const EVERY = 6;

const WHOLE = /* wgsl */ `
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}`;

/** Once a view: how far the grass at each patch is and how high over the ground, with its share, which falls off a little way past
 * its edge, for what the wind moves out over it. */
// (functions of the grid, known only once the kernel has loaded)
const GRASS = () => /* wgsl */ `${WHOLE}
@group(1) @binding(0) var without: texture_depth_2d;
@group(1) @binding(1) var grown: texture_depth_2d;
@group(1) @binding(2) var heights: texture_2d<f32>;
@group(1) @binding(3) var between: sampler;${HEIGHT_AT()}
fn grassOf(p: vec2f) -> f32 {
  let at = clamp(vec2i(p), vec2i(0), vec2i(textureDimensions(grown)) - 1);
  let z = textureLoad(grown, at, 0);
  return select(0.0, 50.0 * z / (1.0 - z), z < textureLoad(without, at, 0));
}
@fragment fn grass_fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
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
    return vec4f(far, clamp(at.y + grid[${eyeAt}u] - grid[0] - heightAt(at.xz), 0.0, 1.2), 1.0 - f32(ring) / 6.0, 0.0);
  }
  return vec4f(0.0);
}`;

/** And which plant stands there, how far up it and how far away, with its share the same way: each plant draws the box about it,
 * what is in one before what is only near one, and the nearer first. */
const PLANTS = /* wgsl */ `
struct Plant { foot: vec3f, height: f32, crown: vec4f, stem: vec4f, own: vec4f }
@group(1) @binding(0) var<storage, read> plants: array<Plant>;
@group(1) @binding(1) var grown: texture_depth_2d;
/** how far past its own width and height it still counts */
const PAST = 1.35;
struct Box { @builtin(position) at: vec4f, @location(0) @interpolate(flat) plant: u32 }
struct Stands { @location(0) plant: vec4f, @builtin(frag_depth) depth: f32 }
fn wideOf(plant: Plant) -> f32 { return max(plant.crown.y, plant.crown.w) + 0.2; }
@vertex fn box_vs(@builtin(vertex_index) k: u32, @builtin(instance_index) i: u32) -> Box {
  let plant = plants[i];
  let foot = vec3f(plant.foot.xy, -plant.foot.z);
  let far = length(foot.xz);
  let none = Box(vec4f(2.0, 2.0, 2.0, 1.0), i);
  if plant.height <= 0.0 || plant.stem.y == 0.0 { return none; }
  let wide = PAST * wideOf(plant);
  var least = vec2f(1.0);
  var most = vec2f(-1.0);
  var shown = 0;
  let aside = vec3f(foot.z, 0.0, -foot.x) * wide / max(far, 1e-3);
  for (var c = 0; c < 4; c++) {
    let up = 0.5 + 0.5 * PAST * f32((c & 2) - 1);
    let at = clipOf(foot + aside * f32(2 * (c & 1) - 1) + vec3f(0.0, up * plant.height, 0.0));
    if at.w <= 0.0 || at.z < 0.0 || at.z > at.w { continue; }
    shown++;
    least = min(least, at.xy / at.w);
    most = max(most, at.xy / at.w);
  }
  // (close by, or half past the lens: then it is looked for everywhere)
  let near = far < 1.5 * wide;
  if shown == 0 && !near { return none; }
  if shown < 4 || near { least = vec2f(-1.0); most = vec2f(1.0); }
  let corner = select(least, most, vec2<bool>((k & 1u) == 1u, k >= 2u));
  // (the map is a little larger than the picture)
  let size = vec2f(textureDimensions(grown));
  let share = size / (${EVERY}.0 * (ceil(size / ${EVERY}.0) + 1.0));
  let pixel = clamp(vec2f(corner.x, -corner.y) * 0.5 + 0.5, vec2f(-0.1), vec2f(1.1)) * share * 2.0 - 1.0;
  return Box(vec4f(pixel.x, -pixel.y, 0.5, 1.0), i);
}
@fragment fn box_fs(box: Box) -> Stands {
  let way = rayOf(box.at.xy * ${EVERY}.0);
  let level = length(way.xz);
  let plant = plants[box.plant];
  let foot = vec3f(plant.foot.xy, -plant.foot.z);
  let far = length(foot.xz);
  if dot(foot.xz, way.xz) <= 0.0 || level < 1e-3 { discard; }
  let at = way * (far / level);
  let up = (at.y - foot.y) / plant.height;
  let aside = abs(way.x * foot.z - way.z * foot.x) / level;
  // (inside its crown's width and its height, or how many times outside)
  let off = max(aside / wideOf(plant), abs(up - 0.5) * 2.0);
  if off > PAST { discard; }
  let depth = select(0.5 + 0.49 * (off - 1.0) / (PAST - 1.0), 0.5 * far / (far + 50.0), off <= 1.0);
  return Stands(vec4f(f32(box.plant) + 1.0, clamp(up, 0.0, 1.2), far, 1.0 - smoothstep(1.0, PAST, off)), depth);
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
@group(0) @binding(1) var shares: texture_2d<f32>;
fn along(p: vec2i, way: vec2i) -> vec4f {
  let most = vec2i(textureDimensions(push)) - 1;
  var sum = vec4f(0.0);
  var all = vec2f(1e-4);
  for (var i = -8; i <= 8; i++) {
    let at = clamp(p + i * way, vec2i(0), most);
    let share = textureLoad(shares, at, 0).xy * (1.0 - f32(i * i) / 81.0);
    sum += share.xxyy * textureLoad(push, at, 0);
    all += share;
  }
  return sum / all.xxyy;
}
@fragment fn across_fs(@builtin(position) p: vec4f) -> @location(0) vec4f { return along(vec2i(p.xy), vec2i(1, 0)); }
@fragment fn down_fs(@builtin(position) p: vec4f) -> @location(0) vec4f { return along(vec2i(p.xy), vec2i(0, 1)); }`;

/** Once a view: the shares of the grass and of what has leaves, by themselves. The maps they come from are four times as wide to
 * read, and smoothing reads 34 of them a patch at every screen. */
const SHARES = /* wgsl */ `${WHOLE}
@group(0) @binding(0) var grasses: texture_2d<f32>;
@group(0) @binding(1) var trees: texture_2d<f32>;
@fragment fn shares_fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  return vec4f(textureLoad(grasses, vec2i(p.xy), 0).z, textureLoad(trees, vec2i(p.xy), 0).w, 0.0, 0.0);
}`;

/** Every screen, last: from how far away what shows at each patch now was pushed there. First as if all about it had moved as this
 * patch has, then as that place has. It is as smooth as the push itself, so it is found here and not at every pixel. */
const FROM = /* wgsl */ `${WHOLE}
@group(0) @binding(0) var push: texture_2d<f32>;
@group(0) @binding(1) var smoothly: sampler;
@fragment fn from_fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let to_map = 1.0 / vec2f(textureDimensions(push));
  let first = textureLoad(push, vec2i(p.xy), 0) / ${EVERY}.0;
  return vec4f(textureSampleLevel(push, smoothly, (p.xy - first.xy) * to_map, 0.0).xy,
    textureSampleLevel(push, smoothly, (p.xy - first.zw) * to_map, 0.0).zw);
}`;

/** @typedef {{land: GPUTextureView, grass: GPUTextureView, leaves: GPUTextureView, push: GPUTextureView, depth: GPUTexture, all: GPUTexture[], textures: GPUTexture[],
 *   wet: GPUTexture, answers: GPUTexture, clock: number, watered: boolean, look: (() => Promise<void>) | null, asked: object | null,
 *   pushed: GPUBindGroup | null, stands: (encoder: GPUCommandEncoder, group: GPUBindGroup, without: GPUTexture, grown: GPUTexture) => void,
 *   maps: Record<'grasses' | 'trees' | 'shares' | 'drawn' | 'first' | 'half' | 'whole', GPUTextureView>, smoothed: GPUBindGroup[], from: GPUBindGroup, shared: GPUBindGroup, table: GPUBuffer | null}} Kept */
/**
 * @param {import('./light.js').LayerContext} context @param {GPUTextureFormat} format
 * @param {() => GPUBuffer} plants the table of what stands with leaves
 */
export async function createSwayed({ device, code, layout, shade, stats }, format, plants) {
  const gpu = allocator(device, stats);
  const [grassy, planted, pushing, smoothing, sharing, fromWhere] = await Promise.all([
    compileWGSL(device, 'Arising grass that sways', code + GRASS()),
    compileWGSL(device, 'Arising plants that sway', code + PLANTS),
    compileWGSL(device, 'Arising push', code + PUSH),
    compileWGSL(device, 'Arising push, smoothed', SMOOTHED),
    compileWGSL(device, 'Arising push, its shares', SHARES),
    compileWGSL(device, 'Arising push, from where', FROM),
  ]);
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const deep = { visibility: FRAGMENT, texture: { sampleType: 'depth' } };
  const plain = { visibility: FRAGMENT, texture: { sampleType: 'unfilterable-float' } };
  const table = { visibility: FRAGMENT, buffer: { type: 'read-only-storage' } };
  const layoutOf = (/** @type {any[]} */ entries) =>
    device.createBindGroupLayout({ entries: entries.map((entry, binding) => ({ binding, ...entry })) });
  const grassLayout = layoutOf([
    ...[deep, deep],
    ...[
      { visibility: FRAGMENT, texture: {} },
      { visibility: FRAGMENT, sampler: {} },
    ],
  ]);
  const plantsLayout = layoutOf([
    { ...table, visibility: VERTEX | FRAGMENT },
    { ...deep, visibility: VERTEX },
  ]);
  const pushLayout = layoutOf([plain, plain, table, plain]);
  const pipeline = (
    /** @type {string} */ label,
    /** @type {GPUShaderModule} */ module,
    /** @type {string} */ entryPoint,
    /** @type {GPUTextureFormat[]} */ formats,
    /** @type {any} */ own,
  ) =>
    device.createRenderPipelineAsync({
      label,
      layout: own ? device.createPipelineLayout({ bindGroupLayouts: own }) : 'auto',
      vertex: { module, entryPoint: 'whole' },
      fragment: { module, entryPoint, targets: formats.map((one) => ({ format: one })) },
    });
  const two = layoutOf([plain, plain]);
  const fromLayout = layoutOf([
    { visibility: FRAGMENT, texture: {} },
    { visibility: FRAGMENT, sampler: {} },
  ]);
  const smoothly = device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
  const [ofGrass, boxes, pushes, across, down, shares, from] = await Promise.all([
    pipeline('Arising grass that sways', grassy, 'grass_fs', ['rgba32float'], [layout, grassLayout]),
    device.createRenderPipelineAsync({
      label: 'Arising plants that sway',
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, plantsLayout] }),
      vertex: { module: planted, entryPoint: 'box_vs' },
      fragment: { module: planted, entryPoint: 'box_fs', targets: [{ format: 'rgba32float' }] },
      primitive: { topology: 'triangle-strip' },
      depthStencil: { format: FORMAT, depthWriteEnabled: true, depthCompare: 'less' },
    }),
    pipeline('Arising push', pushing, 'push_fs', ['rgba16float'], [layout, pushLayout]),
    pipeline('Arising push, across', smoothing, 'across_fs', ['rgba16float'], [two]),
    pipeline('Arising push, down', smoothing, 'down_fs', ['rgba16float'], [two]),
    pipeline('Arising push, its shares', sharing, 'shares_fs', ['rg8unorm'], [two]),
    pipeline('Arising push, from where', fromWhere, 'from_fs', ['rgba16float'], [fromLayout]),
  ]);
  stats.pipelineBuilds += 7;
  const { TEXTURE_BINDING, RENDER_ATTACHMENT } = GPUTextureUsage;
  const usage = TEXTURE_BINDING | RENDER_ATTACHMENT;
  const bind = (/** @type {any} */ to, /** @type {any[]} */ resources) =>
    device.createBindGroup({
      layout: to,
      entries: resources.map((resource, binding) => ({ binding, resource })),
    });
  function draw(
    /** @type {GPUCommandEncoder} */ encoder,
    /** @type {GPUTextureView[]} */ to,
    /** @type {any} */ how,
    /** @type {GPUBindGroup[]} */ own,
  ) {
    const pass = encoder.beginRenderPass({
      colorAttachments: to.map((view) => ({ view, loadOp: 'clear', storeOp: 'store' })),
    });
    pass.setPipeline(how);
    for (const [i, one] of own.entries()) pass.setBindGroup(i, one);
    pass.draw(3);
    pass.end();
  }
  const none = gpu.texture({ label: 'Arising no push', size: [1, 1], format: 'rgba16float', usage });
  return {
    /** Room for a picture in three, and for what says how the wind has moved it. @param {number} width @param {number} height @returns {Kept} */
    room(width, height) {
      const size = [Math.ceil(width / EVERY) + 1, Math.ceil(height / EVERY) + 1];
      const all = /** @type {GPUTexture[]} */ ([]);
      const made = (/** @type {GPUTextureFormat} */ of, /** @type {number[]} */ wide, label = 'Arising sway') => {
        const one = gpu.texture({ label, size: wide, format: of, usage });
        all.push(one);
        return one.createView();
      };
      const textures = [0, 1, 2].map(() => {
        const copied = usage | GPUTextureUsage.COPY_DST;
        const one = gpu.texture({ label: 'Arising kept', size: [width, height], format, usage: copied });
        all.push(one);
        return one;
      });
      const [land, grass, leaves] = textures.map((one) => one.createView());
      // (how far all that is solid in it is, for what is drawn over it at every screen)
      const depth = gpu.texture({ label: 'Arising kept depth', size: [width, height], format: FORMAT, usage });
      all.push(depth);
      // (what moves its water, water-kept.js)
      const wet = gpu.texture({ label: 'Arising kept water', size: [width, height], format: WET, usage });
      const answered = [Math.ceil(width / ANSWERED), Math.ceil(height / ANSWERED), 2];
      const answers = gpu.texture({ label: "Arising kept water's answers", size: answered, format: WET, usage });
      all.push(wet, answers);
      const [grasses, trees] = [made('rgba32float', size), made('rgba32float', size)];
      const nearest = made(FORMAT, size);
      const shared = made('rg8unorm', size);
      const [drawn, first, half, whole, push] = [0, 1, 2, 3, 4].map(() => made('rgba16float', size));
      return {
        ...{ land, grass, leaves, textures, push, depth, wet, answers, all, pushed: null, table: null },
        ...{ clock: 0, watered: false, look: null, asked: null },
        maps: { grasses, trees, shares: shared, drawn, first, half, whole },
        shared: bind(two, [grasses, trees]),
        smoothed: [first, half].map((one) => bind(two, [one, shared])),
        from: bind(fromLayout, [whole, smoothly]),
        /** What stands where, and how the wind holds it as it is drawn: once the grass is drawn and before the trees are.
         * `group`: the values it is drawn with. */
        stands(encoder, group, without, grown) {
          this.table = plants();
          const buffer = { buffer: this.table };
          draw(encoder, [grasses], ofGrass, [
            group,
            bind(grassLayout, [without.createView(), grown.createView(), ...shade.heights]),
          ]);
          const pass = encoder.beginRenderPass({
            colorAttachments: [{ view: trees, loadOp: 'clear', storeOp: 'store' }],
            depthStencilAttachment: {
              ...{ view: nearest, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' },
            },
          });
          pass.setPipeline(boxes);
          pass.setBindGroup(0, group);
          pass.setBindGroup(1, bind(plantsLayout, [buffer, grown.createView()]));
          pass.draw(4, this.table.size / (4 * PLANT));
          pass.end();
          draw(encoder, [shared], shares, [this.shared]);
          draw(encoder, [drawn], pushes, [group, bind(pushLayout, [grasses, trees, buffer, none.createView()])]);
          this.pushed = bind(pushLayout, [grasses, trees, buffer, drawn]);
        },
      };
    },
    /** How far the wind of this moment (`group`) holds it all from where it was drawn. @param {GPUCommandEncoder} encoder
     * @param {Kept} kept @param {GPUBindGroup} group */
    push(encoder, kept, group) {
      const { maps, pushed, smoothed } = kept;
      if (!pushed) throw new Error('Swayed: nothing says yet what stands in these pictures. Draw them first.');
      // (the plants are others now, and the numbers of these no longer theirs: it stays as it is until it is drawn again)
      if (kept.table !== plants()) return;
      draw(encoder, [maps.first], pushes, [group, pushed]);
      draw(encoder, [maps.half], across, [smoothed[0]]);
      draw(encoder, [maps.whole], down, [smoothed[1]]);
      draw(encoder, [kept.push], from, [kept.from]);
    },
    destroy: () => gpu.free(none),
  };
}
