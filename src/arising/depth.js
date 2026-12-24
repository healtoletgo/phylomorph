// The picture's depth, and the order its parts are drawn in. The distances every pixel sees (hits.js) are laid down first,
// for nothing but the depth; then what is solid (the grass, the stones, the rocks, the wood), nearest wins, each marking the
// pixels it covers; then the land, the sea and the sky, and what lies on them, only in the pixels left unmarked, since
// lighting what the grass then covers was wasted work; then what is blended over them all.
import { compileWGSL } from './gpu.js';

/** @type {GPUTextureFormat} */
export const FORMAT = 'depth24plus-stencil8';
const MARK = 1;
const marks = /** @type {const} */ ({ compare: 'always', passOp: 'replace' });
const unmarked = /** @type {const} */ ({ compare: 'equal' });

/** @type {Record<'solid' | 'behind' | 'blended', GPUDepthStencilState>} */
export const DEPTH = {
  /** hides what is farther, and marks its pixels */
  solid: { format: FORMAT, depthWriteEnabled: true, depthCompare: 'less', stencilFront: marks, stencilBack: marks },
  /** the land, the sea, the sky and what lies on them: only where nothing solid is */
  behind: {
    format: FORMAT,
    depthWriteEnabled: false,
    depthCompare: 'always',
    stencilFront: unmarked,
    stencilBack: unmarked,
    stencilWriteMask: 0,
  },
  /** over all of them, where nothing nearer hides it */
  blended: { format: FORMAT, depthWriteEnabled: false, depthCompare: 'less', stencilWriteMask: 0 },
};
export const drawSolid = (pass) => pass.setStencilReference(MARK);
export const drawBehind = (pass) => pass.setStencilReference(0);

// (the distance, d / (d + 50): 1 for the sky; clipOf in light.wgsl says the same)
const FLOOR = /* wgsl */ `
@group(0) @binding(0) var hits: texture_2d<f32>;
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
// (Safari refuses a pipeline whose shader gives no colour to a target, even one that is never written)
struct Floor { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }
@fragment fn floor_fs(@builtin(position) p: vec4f) -> Floor {
  let h = textureLoad(hits, vec2i(p.xy), 0).x;
  let d = abs(h);
  return Floor(vec4f(0.0), select(d / (d + 50.0), 1.0, h == 0.0));
}`;

/** Lays down the depth of the land and the sea, before anything is drawn. @param {GPUDevice} device */
export async function createFloor(device, formats, stats) {
  const module = await compileWGSL(device, 'Arising depth', FLOOR);
  const layout = device.createBindGroupLayout({
    label: 'Arising depth',
    entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } }],
  });
  const pipelines = new Map();
  for (const format of formats) {
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising depth ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      vertex: { module, entryPoint: 'whole' },
      fragment: { module, entryPoint: 'floor_fs', targets: [{ format, writeMask: 0 }] },
      depthStencil: { format: FORMAT, depthWriteEnabled: true, depthCompare: 'always', stencilWriteMask: 0 },
    });
    pipelines.set(format, pipeline);
    stats.pipelineBuilds++;
  }
  let from, group;
  return (pass, format, hits) => {
    if (hits !== from) {
      from = hits;
      group = device.createBindGroup({ layout, entries: [{ binding: 0, resource: hits }] });
    }
    pass.setPipeline(pipelines.get(format));
    pass.setBindGroup(0, group);
    pass.draw(3);
  };
}
