import { allocator, compileWGSL, readTexture } from './gpu.js';

async function compileHits(device, spec, format, rendererStats) {
  const module = await compileWGSL(device, 'Arising retained hits', spec.hits);
  const pipeline = await device.createRenderPipelineAsync({
    label: 'Arising hits preparation',
    layout: 'auto',
    vertex: { module, entryPoint: 'vs' },
    fragment: { module, entryPoint: 'fs', targets: [{ format }] },
  });
  rendererStats.pipelineBuilds++;
  return pipeline;
}

export async function createHits(device, spec, rendererStats, updateBindings) {
  const format = spec.format ?? 'rg32float';
  const bytes = format === 'rg32float' ? 8 : 16;
  const pipeline = await compileHits(device, spec, format, rendererStats);
  const values = new Float32Array(spec.values);
  const prepared = new Float32Array(values.length);
  const gpu = allocator(device, rendererStats);
  const uniform = gpu.buffer({
    label: 'Arising hits uniforms',
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const grid = spec.gridBytes
    ? gpu.buffer({
        label: 'Arising height samples and bounds',
        size: spec.gridBytes,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      })
    : null;
  const entries = [{ binding: 0, resource: { buffer: uniform } }];
  if (grid) {
    entries.push({ binding: 1, resource: { buffer: grid } });
  }
  let changed = false;
  function setGrid(data) {
    if (data.byteLength !== grid.size) throw new Error('Wrong grid size');
    device.queue.writeBuffer(grid, 0, data);
    rendererStats.uploadedBytes += data.byteLength;
    stats.uploadedBytes += data.byteLength;
    changed = true;
  }
  const bindings = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries });
  const stats = { builds: 0, activeBytes: 0, uploadedBytes: 0 };
  let texture;
  let view;

  function setHits(next) {
    if (next.length !== values.length) throw new Error('Invalid retained hits uniform count.');
    values.set(next);
  }

  function resized(width, height) {
    return texture?.width !== width || texture?.height !== height;
  }

  function needsBuild(width, height) {
    return changed || resized(width, height) || values.some((value, i) => !Object.is(value, prepared[i]));
  }

  /** Whether they have to be found again; then `band` finds them. */
  function begin(width, height) {
    if (!needsBuild(width, height)) return false;
    device.queue.writeBuffer(uniform, 0, values);
    prepared.set(values);
    changed = false;
    stats.uploadedBytes += values.byteLength;
    rendererStats.uploadedBytes += values.byteLength;
    if (resized(width, height)) {
      if (texture) gpu.free(texture);
      texture = gpu.texture({
        label: 'Arising retained hits',
        format,
        size: [width, height],
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
      });
      view = texture.createView();
      updateBindings(view);
      stats.activeBytes = width * height * bytes + (grid?.size ?? 0);
    }
    stats.builds++;
    return true;
  }
  /** Finds those of one band of the picture: so many rows from a row. */
  function band(encoder, [from, rows], timestampWrites) {
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view, loadOp: from ? 'load' : 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }],
      timestampWrites,
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindings);
    pass.setScissorRect(0, from, texture.width, rows);
    pass.draw(3);
    pass.end();
  }
  /** What was found is of a picture that was let go: it is found again. */
  function forget() {
    changed = true;
  }

  // Diagnostic only. Keep signed depths intact, including for grazing rays.
  async function readHits() {
    const packed = await readTexture(device, texture, bytes);
    rendererStats.readbacks++;
    rendererStats.submissions++;
    return new Float32Array(packed.buffer);
  }

  function destroy() {
    if (grid) gpu.free(grid);
    if (texture) gpu.free(texture);
    gpu.free(uniform);
    stats.activeBytes = 0;
  }

  return { stats, grid, setHits, setGrid, readHits, needsBuild, begin, band, forget, destroy };
}
