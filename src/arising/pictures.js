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
  p.setBindGroup(0, group);
  p.draw(3);
  p.end();
}

/** Paint every picture of `texture`, in two steps: `made` works out two numbers a pixel, and `finish` what they give, from a
 * pixel's own and its neighbours'. One small program each does it for all of them: worked out in one step the first was in the
 * program five times, and there was one for each picture, 4 to 12 s of building on a slow phone (the A14, 2026-12-28).
 * @param {GPUDevice} device @param {string} label @param {GPUTexture} texture
 * @param {{code: string, entry: string}} made @param {{code: string, entry: string}} finish */
export async function paint(device, label, texture, made, finish) {
  const program = async ({ code, entry }, format) => {
    const module = await compileWGSL(device, label, code);
    return device.createRenderPipelineAsync({
      label: `${label}, ${entry}`,
      layout: 'auto',
      vertex: { module, entryPoint: 'whole' },
      fragment: { module, entryPoint: entry, targets: [{ format }] },
    });
  };
  const [first, second] = await Promise.all([program(made, 'rg32float'), program(finish, FORMAT)]);
  const { width, height, depthOrArrayLayers: count } = texture;
  const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING;
  const between = device.createTexture({ label, size: [width, height], format: 'rg32float', usage });
  const encoder = device.createCommandEncoder({ label });
  const view = between.createView();
  const layout = second.getBindGroupLayout(0);
  const group = device.createBindGroup({ layout, entries: [{ binding: 0, resource: view }] });
  const drawn = (to, pipeline, which, read) => {
    const p = encoder.beginRenderPass({ colorAttachments: [{ view: to, loadOp: 'clear', storeOp: 'store' }] });
    p.setPipeline(pipeline);
    if (read) p.setBindGroup(0, read);
    p.draw(3, 1, 0, which);
    p.end();
  };
  for (let which = 0; which < count; which++) {
    drawn(view, first, which);
    const only = { mipLevelCount: 1, baseArrayLayer: which, arrayLayerCount: 1 };
    drawn(texture.createView({ dimension: '2d', ...only }), second, which, group);
  }
  device.queue.submit([encoder.finish()]);
  between.destroy();
}

/** @type {WeakMap<GPUDevice, Promise<(encoder: GPUCommandEncoder, texture: GPUTexture) => void>>} */
const shrinkers = new WeakMap();
/** What makes every smaller copy of every picture: each texel the mean of the four it stands for. Its program is built once.
 * @param {GPUDevice} device */
export function shrinking(device) {
  const had = shrinkers.get(device);
  if (had) return had;
  const making = buildShrinking(device);
  shrinkers.set(device, making);
  return making;
}
async function buildShrinking(device) {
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
  return (encoder, texture) => {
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
  };
}
/** Make every smaller copy of every picture now. */
export async function shrink(device, texture) {
  const all = await shrinking(device);
  const encoder = device.createCommandEncoder({ label: 'Arising smaller pictures' });
  all(encoder, texture);
  device.queue.submit([encoder.finish()]);
}
