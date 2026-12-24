import { compileWGSL } from './gpu.js';

const FULL = /* wgsl */ `
@vertex fn full(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}`;
const FORMAT = 'rgba8unorm';

/** An array of square pictures with all their smaller copies, empty: `paint` fills one, `shrink` makes the copies. */
export function pictures(gpu, label, side, count) {
  return gpu.texture({
    label,
    format: FORMAT,
    size: [side, side, count],
    mipLevelCount: Math.log2(side) + 1,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
  });
}

function pass(encoder, texture, level, layer, pipeline, group) {
  const view = texture.createView({
    dimension: '2d',
    baseMipLevel: level,
    mipLevelCount: 1,
    baseArrayLayer: layer,
    arrayLayerCount: 1,
  });
  const p = encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] });
  p.setPipeline(pipeline);
  if (group) p.setBindGroup(0, group);
  p.draw(3);
  p.end();
}

/** Paint every picture of `texture` once with `code`'s fragment stage `fs`, which reads its own number in the override `which`. */
export async function paint(device, label, texture, code) {
  const module = await compileWGSL(device, label, code + FULL);
  const pipelines = await Promise.all(
    Array.from({ length: texture.depthOrArrayLayers }, (_, which) =>
      device.createRenderPipelineAsync({
        label,
        layout: 'auto',
        vertex: { module, entryPoint: 'full' },
        fragment: { module, entryPoint: 'fs', targets: [{ format: FORMAT }], constants: { which } },
      }),
    ),
  );
  const encoder = device.createCommandEncoder({ label });
  for (const [layer, pipeline] of pipelines.entries()) pass(encoder, texture, 0, layer, pipeline);
  device.queue.submit([encoder.finish()]);
}

/** Make every smaller copy of every picture: each texel the mean of the four it stands for. */
export async function shrink(device, texture) {
  const module = await compileWGSL(
    device,
    'Arising smaller pictures',
    `${FULL}
@group(0) @binding(0) var larger: texture_2d<f32>;
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let p = 2 * vec2i(at.xy);
  return 0.25 * (textureLoad(larger, p, 0) + textureLoad(larger, p + vec2i(1, 0), 0)
    + textureLoad(larger, p + vec2i(0, 1), 0) + textureLoad(larger, p + vec2i(1, 1), 0));
}`,
  );
  const pipeline = await device.createRenderPipelineAsync({
    label: 'Arising smaller pictures',
    layout: 'auto',
    vertex: { module, entryPoint: 'full' },
    fragment: { module, entryPoint: 'fs', targets: [{ format: FORMAT }] },
  });
  const encoder = device.createCommandEncoder({ label: 'Arising smaller pictures' });
  for (let layer = 0; layer < texture.depthOrArrayLayers; layer++)
    for (let level = 1; level < texture.mipLevelCount; level++) {
      const larger = texture.createView({
        dimension: '2d',
        baseMipLevel: level - 1,
        mipLevelCount: 1,
        baseArrayLayer: layer,
        arrayLayerCount: 1,
      });
      const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: larger }],
      });
      pass(encoder, texture, level, layer, pipeline, group);
    }
  device.queue.submit([encoder.finish()]);
}
