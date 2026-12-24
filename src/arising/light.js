import { FORMAT } from './blades.js';
import { allocator } from './gpu.js';

/**
 * What stands on the land and is drawn over the picture, in the picture's own pass, tested against its depth.
 * `solid` writes depth. `blended` is drawn after every layer's solid part, premultiplied, and writes none.
 * `setTerrain` is given the packed height grid (radial.js packGrid) each time the land changes.
 * @typedef {{solid: (pass: GPURenderPassEncoder, format: GPUTextureFormat) => void,
 *   blended?: (pass: GPURenderPassEncoder, format: GPUTextureFormat) => void,
 *   setTerrain?: (packed: Float32Array) => void, destroy: () => void}} Layer
 */
/**
 * What a layer is made with. `code` goes before its own WGSL (light.wgsl: lightOn, weathered, shown, windAt, clipOf);
 * `layout` and `group` are bind group 0, which it holds; a layer's own resources are group 1. `view()` is the camera as
 * the kernel gives it (rows of four: forward, right and up per pixel, then the centre and the lens).
 * @typedef {{device: GPUDevice, code: string, layout: GPUBindGroupLayout, group: GPUBindGroup,
 *   formats: GPUTextureFormat[], depth: GPUTextureFormat, stats: any, view: () => Float32Array}} LayerContext
 */

/** The light, the lens and the wind the layers share: one bind group, filled once a picture. */
export function createLight(device, { code, lengths }, grid, formats, stats) {
  const gpu = allocator(device, stats);
  const VERTEX = GPUShaderStage.VERTEX;
  const COMPUTE = GPUShaderStage.COMPUTE;
  const EVERY = VERTEX | COMPUTE | GPUShaderStage.FRAGMENT;
  /** the view and the kernel's functions, one uniform block a binding (0, then from 2): as many as the code declares */
  const blocks = [...code.matchAll(/@group\(0\) @binding\((\d+)\) var<uniform>/g)]
    .map((m) => Number(m[1]))
    .sort((a, b) => a - b);
  const layout = device.createBindGroupLayout({
    label: 'Arising light',
    entries: [
      ...blocks.map((binding) => ({ binding, visibility: EVERY, buffer: {} })),
      { binding: 1, visibility: VERTEX | COMPUTE, buffer: { type: 'read-only-storage' } },
    ],
  });
  if (lengths.length !== blocks.length)
    throw new Error(`Light: the shader declares ${blocks.length} value blocks, the kernel gives ${lengths.length}.`);
  const buffers = Array.from(lengths, (n) =>
    gpu.buffer({ label: 'Arising light', size: n * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
  );
  const group = device.createBindGroup({
    layout,
    entries: [
      ...blocks.map((binding, i) => ({ binding, resource: { buffer: buffers[i] } })),
      { binding: 1, resource: { buffer: grid } },
    ],
  });
  let view = new Float32Array(24);

  function set(values) {
    let at = 0;
    for (const [i, n] of lengths.entries()) {
      device.queue.writeBuffer(buffers[i], 0, values, at, n);
      at += n;
    }
    view = values.slice(0, 24);
  }
  /** @type {LayerContext} */
  const context = {
    device,
    code,
    layout,
    group,
    formats,
    depth: FORMAT,
    stats,
    view: () => view,
  };
  return {
    context,
    set,
    destroy() {
      for (const buffer of buffers) gpu.free(buffer);
    },
  };
}
