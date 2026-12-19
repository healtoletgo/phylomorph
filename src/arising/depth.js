const format = 'rg32float';

export async function createDepth(device, spec, rendererStats, updateBindings) {
  const module = device.createShaderModule({ label: 'Arising retained depth', code: spec.depth });
  const info = await module.getCompilationInfo();
  const errors = info.messages.filter(({ type }) => type === 'error');
  if (errors.length) {
    throw new Error(
      errors.map(({ lineNum, linePos, message }) => `Depth WGSL ${lineNum}:${linePos}: ${message}`).join('\n'),
    );
  }
  const pipeline = await device.createRenderPipelineAsync({
    label: 'Arising depth preparation',
    layout: 'auto',
    vertex: { module, entryPoint: 'vs' },
    fragment: { module, entryPoint: 'fs', targets: [{ format }] },
  });
  rendererStats.pipelineBuilds++;
  const values = new Float32Array(spec.values);
  const prepared = new Float32Array(values.length);
  const uniform = device.createBuffer({
    label: 'Arising depth uniforms',
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  rendererStats.liveAllocations++;
  const bindings = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uniform } }],
  });
  const stats = { builds: 0, activeBytes: 0, uploadedBytes: 0 };
  let texture;
  let view;

  function setDepth(next) {
    if (next.length !== values.length) throw new Error('Invalid retained depth uniform count.');
    values.set(next);
  }

  function resized(width, height) {
    return texture?.width !== width || texture?.height !== height;
  }

  function needsBuild(width, height) {
    return resized(width, height) || values.some((value, i) => !Object.is(value, prepared[i]));
  }

  function encode(encoder, width, height, timestampWrites) {
    if (!needsBuild(width, height)) return false;
    if (resized(width, height)) {
      if (texture) texture.destroy();
      else rendererStats.liveAllocations++;
      texture = device.createTexture({
        label: 'Arising retained depth',
        format,
        size: [width, height],
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      });
      view = texture.createView();
      updateBindings(view);
      stats.activeBytes = width * height * 8;
    }
    device.queue.writeBuffer(uniform, 0, values);
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }],
      timestampWrites,
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindings);
    pass.draw(3);
    pass.end();
    prepared.set(values);
    stats.builds++;
    stats.uploadedBytes += values.byteLength;
    rendererStats.uploadedBytes += values.byteLength;
    return true;
  }

  function destroy() {
    if (texture) {
      texture.destroy();
      rendererStats.liveAllocations--;
    }
    uniform.destroy();
    rendererStats.liveAllocations--;
    stats.activeBytes = 0;
  }

  return { stats, setDepth, needsBuild, encode, destroy };
}
