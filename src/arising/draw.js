export async function createDraw(canvas, code, uniforms, fail = (message) => reportError(new Error(message))) {
  if (!navigator.gpu) throw new Error('Sky draw requires WebGPU.');
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('Sky draw could not find a WebGPU adapter.');
  const timestamp = adapter.features.has('timestamp-query');
  const device = await adapter.requestDevice({ requiredFeatures: timestamp ? ['timestamp-query'] : [] });
  const { vendor, architecture, device: deviceName, description } = adapter.info ?? {};
  const info = { vendor, architecture, device: deviceName, description };
  device.addEventListener('uncapturederror', ({ error }) => fail(error.message));
  device.lost.then(({ reason, message }) => {
    if (reason !== 'destroyed') fail(`Sky GPU device lost: ${message}`);
  });
  try {
    const renderer = await setup(device, info, canvas, code, uniforms);
    return {
      ...renderer,
      offscreen: (source, values) => setup(device, info, null, source, values),
      destroy() {
        renderer.destroy();
        device.destroy();
      },
    };
  } catch (error) {
    device.destroy();
    throw error;
  }
}

async function setup(device, info, canvas, code, uniforms) {
  const timestamp = device.features.has('timestamp-query');
  const stats = {
    adapter: info,
    uploadedBytes: 0,
    pipelineBuilds: 0,
    submissions: 0,
    readbacks: 0,
    liveAllocations: 0,
  };

  const context = canvas?.getContext('webgpu');
  const format = context ? navigator.gpu.getPreferredCanvasFormat() : 'rgba8unorm';
  const pipelines = new Map();
  let uniformBuffer;

  try {
    if (canvas && !context) throw new Error('Sky canvas could not open a WebGPU context.');
    const module = device.createShaderModule({ label: 'Arising sky', code });
    const diagnostics = await module.getCompilationInfo();
    const errors = diagnostics.messages.filter(({ type }) => type === 'error');
    if (errors.length) {
      throw new Error(
        errors.map(({ lineNum, linePos, message }) => `Sky WGSL ${lineNum}:${linePos}: ${message}`).join('\n'),
      );
    }

    uniformBuffer = device.createBuffer({
      size: uniforms.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    stats.liveAllocations++;

    async function compile(targetFormat) {
      const pipeline = await device.createRenderPipelineAsync({
        label: `Arising sky ${targetFormat}`,
        layout: 'auto',
        vertex: { module, entryPoint: 'vs' },
        fragment: { module, entryPoint: 'fs', targets: [{ format: targetFormat }] },
      });
      const bindings = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
      });
      pipelines.set(targetFormat, { pipeline, bindings });
      stats.pipelineBuilds++;
    }

    await compile('rgba8unorm');
    if (format !== 'rgba8unorm') await compile(format);
    context?.configure({ device, format, alphaMode: 'opaque' });
  } catch (error) {
    uniformBuffer?.destroy();
    throw error;
  }

  function encode(values, view, targetFormat, timestampWrites) {
    device.queue.writeBuffer(uniformBuffer, 0, values);
    stats.uploadedBytes += values.byteLength;
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
      timestampWrites,
    });
    const { pipeline, bindings } = pipelines.get(targetFormat);
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindings);
    pass.draw(3);
    pass.end();
    return encoder;
  }

  function submit(encoder) {
    device.queue.submit([encoder.finish()]);
    stats.submissions++;
  }

  const last = new Float32Array(uniforms.length);
  let lastWidth = 0;
  let lastHeight = 0;
  let target;
  let targetView;
  let timing;
  const idle = () => device.queue.onSubmittedWorkDone();

  function draw(values, width = canvas?.width, height = canvas?.height) {
    const resized = width !== lastWidth || height !== lastHeight;
    if (!resized && values.every((value, index) => value === last[index])) return false;
    if (!context && resized) {
      if (target) target.destroy();
      else stats.liveAllocations++;
      target = device.createTexture({ size: [width, height], format, usage: GPUTextureUsage.RENDER_ATTACHMENT });
      targetView = target.createView();
    }

    let timestampWrites;
    if (timing) {
      const index = timing.count * 2;
      if (index >= timing.queries.count) throw new Error('Sky timing sample count exceeded.');
      timestampWrites = {
        querySet: timing.queries,
        beginningOfPassWriteIndex: index,
        endOfPassWriteIndex: index + 1,
      };
      timing.count++;
    }
    const view = context ? context.getCurrentTexture().createView() : targetView;
    submit(encode(values, view, format, timestampWrites));
    last.set(values);
    lastWidth = width;
    lastHeight = height;
    return true;
  }

  async function compare(values, width, height, points) {
    const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
    const texture = device.createTexture({
      size: [width, height],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });
    const buffer = device.createBuffer({
      size: bytesPerRow * height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    stats.liveAllocations += 2;
    try {
      const encoder = encode(values, texture.createView(), 'rgba8unorm');
      encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow }, [width, height]);
      submit(encoder);
      stats.readbacks++;
      await buffer.mapAsync(GPUMapMode.READ);
      const bytes = new Uint8Array(buffer.getMappedRange());
      return points.map(([x, y]) => {
        const offset = y * bytesPerRow + x * 4;
        return [bytes[offset], bytes[offset + 1], bytes[offset + 2]];
      });
    } finally {
      buffer.destroy();
      texture.destroy();
      stats.liveAllocations -= 2;
    }
  }

  function startTiming(count) {
    if (!timestamp) return false;
    if (timing) throw new Error('Sky timing is already active.');
    timing = { count: 0, queries: device.createQuerySet({ type: 'timestamp', count: count * 2 }) };
    stats.liveAllocations++;
    return true;
  }

  async function finishTiming() {
    const { count, queries } = timing;
    timing = undefined;
    const size = count * 16;
    const resolved = device.createBuffer({ size, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
    const readback = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    stats.liveAllocations += 2;
    try {
      const encoder = device.createCommandEncoder();
      encoder.resolveQuerySet(queries, 0, count * 2, resolved, 0);
      encoder.copyBufferToBuffer(resolved, 0, readback, 0, size);
      submit(encoder);
      stats.readbacks++;
      await readback.mapAsync(GPUMapMode.READ);
      const times = new BigUint64Array(readback.getMappedRange());
      return Array.from({ length: count }, (_, i) => Number(times[i * 2 + 1] - times[i * 2]) / 1e6);
    } finally {
      resolved.destroy();
      readback.destroy();
      queries.destroy();
      stats.liveAllocations -= 3;
    }
  }

  function destroy() {
    context?.unconfigure();
    timing?.queries.destroy();
    target?.destroy();
    uniformBuffer.destroy();
    pipelines.clear();
    stats.liveAllocations = 0;
  }

  return { draw, compare, stats, idle, timestamp, startTiming, finishTiming, destroy };
}
