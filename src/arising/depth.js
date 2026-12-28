// The picture's depth, and how each of its parts meets it. The distances every pixel sees (hits.js) are laid down first,
// for nothing but the depth; then the land, the sea and the sky, and what lies on them; then what is solid, nearest wins;
// then what is blended over them all.
// Not this: solid things first, marking a stencil, and the land only where it is unmarked. It costs 11 to 24% less on a
// Mac and is right there in Chrome and in Safari, but Shawn's iPhone left land black (307ed21b, 2026-12-23).
import { allocator, compileWGSL } from './gpu.js';

/** @type {GPUTextureFormat} */
export const FORMAT = 'depth32float';

/** @type {Record<'solid' | 'behind' | 'blended', GPUDepthStencilState>} */
export const DEPTH = {
  /** hides what is farther */
  solid: { format: FORMAT, depthWriteEnabled: true, depthCompare: 'less' },
  /** the land, the sea, the sky and what lies on them: drawn at 0 over the whole canvas, so everywhere but on a 0 (createMask) */
  behind: { format: FORMAT, depthWriteEnabled: false, depthCompare: 'less' },
  /** over all of them, where nothing nearer hides it */
  blended: { format: FORMAT, depthWriteEnabled: false, depthCompare: 'less' },
};

/** How a colour is laid on a picture. A picture's alpha is how much of what is behind it still comes through: nothing where
 * something solid stands. So a world kept in several pictures goes together again exactly (swayed.js).
 * @type {Record<'solid' | 'over' | 'through' | 'added' | 'lit', GPUBlendState>} */
export const LAID = {
  solid: { color: { srcFactor: 'one', dstFactor: 'zero' }, alpha: { srcFactor: 'zero', dstFactor: 'zero' } },
  /** its colour is already times its alpha, how much it covers */
  over: {
    color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
    alpha: { srcFactor: 'zero', dstFactor: 'one-minus-src-alpha' },
  },
  /** the same, but its alpha is how much it lets by */
  through: {
    color: { srcFactor: 'one', dstFactor: 'src-alpha' },
    alpha: { srcFactor: 'zero', dstFactor: 'src-alpha' },
  },
  /** light of its own */
  added: { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } },
  /** light on what is there: the picture times one and the light */
  lit: { color: { srcFactor: 'dst', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } },
};

// (the distance, d / (d + 50): 1 for the sky; clipOf in light.wgsl says the same)
const FLOOR = /* wgsl */ `
@group(0) @binding(0) var hits: texture_2d<f32>;
@group(0) @binding(1) var<uniform> part: vec4f; // where the part being drawn begins (parts.js)
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
// (Safari refuses a pipeline whose shader gives no colour to a target, even one that is never written)
struct Floor { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }
@fragment fn floor_fs(@builtin(position) p: vec4f) -> Floor {
  let h = textureLoad(hits, vec2i(p.xy + part.xy), 0).x;
  let d = abs(h);
  return Floor(vec4f(0.0), select(d / (d + 50.0), 1.0, h == 0.0));
}`;

/** Lays down the depth of the land and the sea, before anything is drawn. @param {GPUDevice} device @param {GPUBuffer} top */
export async function createFloor(device, top, formats, stats) {
  const module = await compileWGSL(device, 'Arising depth', FLOOR);
  const layout = device.createBindGroupLayout({
    label: 'Arising depth',
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, buffer: {} },
    ],
  });
  const pipelines = new Map();
  for (const format of formats) {
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising depth ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      vertex: { module, entryPoint: 'whole' },
      fragment: { module, entryPoint: 'floor_fs', targets: [{ format, writeMask: 0 }] },
      depthStencil: { format: FORMAT, depthWriteEnabled: true, depthCompare: 'always' },
    });
    pipelines.set(format, pipeline);
    stats.pipelineBuilds++;
  }
  let from, group;
  return (pass, format, hits) => {
    if (hits !== from) {
      from = hits;
      const entries = [
        { binding: 0, resource: hits },
        { binding: 1, resource: { buffer: top } },
      ];
      group = device.createBindGroup({ layout, entries });
    }
    pass.setPipeline(pipelines.get(format));
    pass.setBindGroup(0, group);
    pass.draw(3);
  };
}

// The picture's order (draw.js): what is solid first, in a pass of its own that keeps its depth. Then a mask, 0 where something solid is before the land, so that the land there is
// turned away before it is lit; and after the land the depths themselves again, for what is blended.
const MASK = /* wgsl */ `
@group(0) @binding(0) var hits: texture_2d<f32>;
@group(0) @binding(1) var solids: texture_depth_2d;
@group(0) @binding(2) var<uniform> part: vec4f; // where the part being drawn begins (parts.js)
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
struct Laid { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }
@fragment fn mask_fs(@builtin(position) p: vec4f) -> Laid {
  let d = abs(textureLoad(hits, vec2i(p.xy + part.xy), 0).x);
  let floor_ = select(d / (d + 50.0), 1.0, d == 0.0);
  // (two of a float's steps: the floor's own depth, worked out again, may differ by one)
  return Laid(vec4f(0.0), select(1.0, 0.0, textureLoad(solids, vec2i(p.xy), 0) < floor_ - 1.2e-7));
}
@fragment fn again_fs(@builtin(position) p: vec4f) -> Laid {
  return Laid(vec4f(0.0), textureLoad(solids, vec2i(p.xy), 0));
}`;

/** Lays down the mask (`mask`), and after the land the depths of what is solid (`again`). @param {GPUDevice} device @param {GPUBuffer} top */
export async function createMask(device, top, formats, stats) {
  const module = await compileWGSL(device, 'Arising mask', MASK);
  const visibility = GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({
    label: 'Arising mask',
    entries: [
      { binding: 0, visibility, texture: { sampleType: 'unfilterable-float' } },
      { binding: 1, visibility, texture: { sampleType: 'depth' } },
      { binding: 2, visibility, buffer: {} },
    ],
  });
  const pipelines = new Map();
  for (const format of formats)
    for (const step of ['mask', 'again']) {
      const pipeline = await device.createRenderPipelineAsync({
        label: `Arising ${step} ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
        vertex: { module, entryPoint: 'whole' },
        fragment: { module, entryPoint: `${step}_fs`, targets: [{ format, writeMask: 0 }] },
        depthStencil: { format: FORMAT, depthWriteEnabled: true, depthCompare: 'always' },
      });
      pipelines.set(step + format, pipeline);
      stats.pipelineBuilds++;
    }
  /** @param {GPURenderPassEncoder} pass @param {'mask' | 'again'} step */
  return (pass, format, step, hits, solids) => {
    pass.setPipeline(pipelines.get(step + format));
    pass.setBindGroup(
      0,
      device.createBindGroup({
        layout,
        entries: [
          { binding: 0, resource: hits },
          { binding: 1, resource: solids },
          { binding: 2, resource: { buffer: top } },
        ],
      }),
    );
    pass.draw(3);
  };
}

const REACH = /* wgsl */ `
@group(0) @binding(0) var solids: texture_depth_2d;
@group(0) @binding(1) var<uniform> pixel: vec4u;
@group(0) @binding(2) var<storage, read_write> depth: f32;
@compute @workgroup_size(1) fn reach() { depth = textureLoad(solids, pixel.xy, 0); }`;

/** How far it is to what shows at a pixel, whatever that is: asked of the picture's own depth when the next picture is drawn.
 * @param {GPUDevice} device */
export function createReach(device, stats) {
  const gpu = allocator(device, stats);
  const { UNIFORM, STORAGE, COPY_DST, COPY_SRC, MAP_READ } = GPUBufferUsage;
  const made = compileWGSL(device, 'Arising reach', REACH).then((module) => {
    stats.pipelineBuilds++;
    return device.createComputePipelineAsync({
      label: 'Arising reach',
      layout: 'auto',
      compute: { module, entryPoint: 'reach' },
    });
  });
  let pipeline = /** @type {GPUComputePipeline | null} */ (null);
  /** @type {{at: number[], way: number[], tell: (metres: number|null) => void, fail: (error: unknown) => void} | null} */
  let asked = null;
  async function answer({ tell, fail }, read, held) {
    try {
      await Promise.resolve(); // (the picture's own commands are submitted by then)
      stats.readbacks++;
      await read.mapAsync(GPUMapMode.READ);
      const [depth] = new Float32Array(read.getMappedRange());
      tell(depth < 1 ? (50 * depth) / (1 - depth) : 0);
    } catch (error) {
      fail(error);
    } finally {
      for (const buffer of held) gpu.free(buffer);
    }
  }
  return {
    /** Metres to what shows at a pixel of the picture; 0: the sky; null: another was asked for since. @returns {Promise<number|null>} */
    async at(x, y, way) {
      pipeline ??= await made;
      return new Promise((tell, fail) => {
        // (one press at a time: an older one is no longer wanted)
        asked?.tell(null);
        asked = { at: [x, y], way, tell, fail };
      });
    },
    wanted: () => asked !== null,
    /** @param {GPUCommandEncoder} encoder @param {GPUTextureView} solids
     * @param {((way: number[]) => number[] | null) | null} [placed] where the picture shows a way, if it isn't the page's view */
    encode(encoder, solids, width, height, placed = null) {
      if (!asked || !pipeline) return;
      const there = placed ? placed(asked.way) : [Math.min(asked.at[0], width - 1), Math.min(asked.at[1], height - 1)];
      // (one that doesn't show it yet: the next will)
      if (!there || there[0] < 0 || there[1] < 0 || there[0] >= width || there[1] >= height) return;
      const one = asked;
      asked = null;
      const pixel = gpu.buffer({ label: 'Arising reach pixel', size: 16, usage: UNIFORM | COPY_DST });
      const place = [...there.map(Math.floor), 0, 0];
      device.queue.writeBuffer(pixel, 0, Uint32Array.from(place));
      const depth = gpu.buffer({ label: 'Arising reach', size: 4, usage: STORAGE | COPY_SRC });
      const read = gpu.buffer({ label: 'Arising reach read', size: 4, usage: COPY_DST | MAP_READ });
      const bound = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: solids },
          { binding: 1, resource: { buffer: pixel } },
          { binding: 2, resource: { buffer: depth } },
        ],
      });
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bound);
      pass.dispatchWorkgroups(1);
      pass.end();
      encoder.copyBufferToBuffer(depth, 0, read, 0, 4);
      void answer(one, read, [pixel, depth, read]);
    },
  };
}
