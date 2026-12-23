async function compileHits(device, spec, format, rendererStats) {
  const module = device.createShaderModule({ label: 'Arising retained hits', code: spec.hits });
  const info = await module.getCompilationInfo();
  const errors = info.messages.filter(({ type }) => type === 'error');
  if (errors.length) {
    throw new Error(
      errors.map(({ lineNum, linePos, message }) => `Hits WGSL ${lineNum}:${linePos}: ${message}`).join('\n'),
    );
  }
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
  const pipeline = spec.direct ? null : await compileHits(device, spec, format, rendererStats);
  const values = new Float32Array(spec.values);
  const prepared = new Float32Array(values.length);
  const uniform = device.createBuffer({
    label: 'Arising hits uniforms',
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  rendererStats.liveAllocations++;
  const grid = spec.gridBytes
    ? device.createBuffer({
        label: 'Arising height samples and bounds',
        size: spec.gridBytes,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      })
    : null;
  const entries = [{ binding: 0, resource: { buffer: uniform } }];
  if (grid) {
    entries.push({ binding: 1, resource: { buffer: grid } });
    rendererStats.liveAllocations++;
  }
  let changed = false;
  function setGrid(data) {
    if (data.byteLength !== grid.size) throw new Error('Wrong grid size');
    device.queue.writeBuffer(grid, 0, data);
    rendererStats.uploadedBytes += data.byteLength;
    stats.uploadedBytes += data.byteLength;
    changed = true;
  }
  const bindings =
    pipeline &&
    device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries,
    });
  const stats = { builds: 0, activeBytes: 0, uploadedBytes: 0 };
  if (spec.direct) {
    updateBindings({ buffer: grid }, { buffer: uniform });
    stats.activeBytes = grid.size;
  }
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
    return changed || (pipeline && resized(width, height)) || values.some((value, i) => !Object.is(value, prepared[i]));
  }

  /** Bench only: run the pass again on the next draw although nothing changed. */
  function again() {
    changed = true;
  }

  function encode(encoder, width, height, timestampWrites) {
    if (!needsBuild(width, height)) return false;
    device.queue.writeBuffer(uniform, 0, values);
    prepared.set(values);
    changed = false;
    stats.uploadedBytes += values.byteLength;
    rendererStats.uploadedBytes += values.byteLength;
    if (!pipeline) return false;
    if (resized(width, height)) {
      if (texture) texture.destroy();
      else rendererStats.liveAllocations++;
      texture = device.createTexture({
        label: 'Arising retained hits',
        format,
        size: [width, height],
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
      });
      view = texture.createView();
      updateBindings(view);
      stats.activeBytes = width * height * bytes + (grid?.size ?? 0);
    }
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }],
      timestampWrites,
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindings);
    pass.draw(3);
    pass.end();
    stats.builds++;
    return true;
  }

  // Diagnostic only. Keep signed depths intact, including for grazing rays.
  async function readHits() {
    const { width, height } = texture;
    const bytesPerRow = Math.ceil((width * bytes) / 256) * 256;
    const buffer = device.createBuffer({
      size: height * bytesPerRow,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    try {
      const encoder = device.createCommandEncoder();
      encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow }, [width, height]);
      device.queue.submit([encoder.finish()]);
      rendererStats.readbacks++;
      rendererStats.submissions++;
      await buffer.mapAsync(GPUMapMode.READ);
      const src = new Float32Array(buffer.getMappedRange());
      const stride = (width * bytes) / 4;
      const packed = new Float32Array(stride * height);
      for (let i = 0; i < height; i++)
        packed.set(src.subarray((i * bytesPerRow) / 4, (i * bytesPerRow) / 4 + stride), i * stride);
      return packed;
    } finally {
      buffer.destroy();
    }
  }

  function destroy() {
    if (grid) {
      grid.destroy();
      rendererStats.liveAllocations--;
    }
    if (texture) {
      texture.destroy();
      rendererStats.liveAllocations--;
    }
    uniform.destroy();
    rendererStats.liveAllocations--;
    stats.activeBytes = 0;
  }

  return { stats, grid, setHits, setGrid, readHits, needsBuild, again, encode, destroy };
}
