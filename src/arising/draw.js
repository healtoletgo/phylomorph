import { FORMAT as BLADE_DEPTH, createBlades } from './blades.js';
import { createDepth } from './depth.js';
import { createField } from './field.js';

/** @typedef {{source:string,width:number,height:number,seed:number} |
 * {depth:string|null,values:Float32Array,direct?:boolean,format?:string,gridBytes?:number}} DrawSpec */
/** @param {DrawSpec|null} fieldSpec */
export async function createDraw(canvas, code, uniforms, fail = (error) => reportError(error), fieldSpec = null) {
  if (!navigator.gpu) throw new Error('Sky draw requires WebGPU.');
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('Sky draw could not find a WebGPU adapter.');
  const timestamp = adapter.features.has('timestamp-query');
  const device = await adapter.requestDevice({ requiredFeatures: timestamp ? ['timestamp-query'] : [] });
  const { vendor, architecture, device: deviceName, description } = adapter.info ?? {};
  const info = { vendor, architecture, device: deviceName, description };
  device.addEventListener('uncapturederror', ({ error }) =>
    fail(new Error(error.message, { cause: error }), 'Rendering the scene'),
  );
  device.lost.then(({ reason, message }) => {
    if (reason !== 'destroyed')
      fail(new Error(`GPU device lost (${reason}). ${message} Reload the scene to reconnect.`), 'Rendering the scene');
  });
  try {
    const renderer = await setup(device, info, canvas, code, uniforms, fieldSpec);
    return {
      ...renderer,
      device,
      /** @param {DrawSpec|null} spec */
      offscreen: (source, values, spec = null) => setup(device, info, null, source, values, spec),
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

// biome-ignore lint/complexity/noExcessiveLinesPerFunction: the renderer's pipelines, depth and blades are built together
async function setup(device, info, canvas, code, uniforms, fieldSpec) {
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
  let lastWidth = 0;
  let lastHeight = 0;
  const depthSpec = fieldSpec?.depth || fieldSpec?.direct ? fieldSpec : null;
  const field = fieldSpec && !depthSpec ? createField(device, updateBindings) : null;
  let depth;
  let blades = null;
  let bladeDepth = null;
  stats.field = field?.stats ?? null;

  function updateBindings(view, sampler) {
    for (const entry of pipelines.values()) {
      const resources = [{ binding: 0, resource: { buffer: uniformBuffer } }];
      if (view) resources.push({ binding: 1, resource: view });
      if (sampler) resources.push({ binding: 2, resource: sampler });
      entry.bindings =
        (field || depthSpec) && !view
          ? null
          : device.createBindGroup({ layout: entry.pipeline.getBindGroupLayout(0), entries: resources });
    }
    // The same observation must redraw once after its retained values change.
    lastWidth = 0;
  }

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

    // The retained image supports exact texel loads and needs no filtering feature.
    const layout =
      depthSpec && !depthSpec.direct
        ? device.createPipelineLayout({
            bindGroupLayouts: [
              device.createBindGroupLayout({
                entries: [
                  { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} },
                  { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
                ],
              }),
            ],
          })
        : 'auto';
    async function compile(targetFormat) {
      const pipeline = await device.createRenderPipelineAsync({
        label: `Arising sky ${targetFormat}`,
        layout,
        vertex: { module, entryPoint: 'vs' },
        fragment: { module, entryPoint: 'fs', targets: [{ format: targetFormat }] },
        // the picture writes its depth when blades are drawn over it (the blades are tested against it)
        depthStencil: fieldSpec?.blades
          ? { format: BLADE_DEPTH, depthWriteEnabled: true, depthCompare: 'always' }
          : undefined,
      });
      pipelines.set(targetFormat, { pipeline, bindings: null });
      stats.pipelineBuilds++;
    }

    await compile('rgba8unorm');
    if (format !== 'rgba8unorm') await compile(format);
    if (field) await field.prepare(fieldSpec);
    else if (depthSpec) depth = await createDepth(device, depthSpec, stats, updateBindings);
    else updateBindings(null, null);
    if (fieldSpec?.blades) {
      if (!depth?.grid) throw new Error('Blades need the terrain grid: give the draw a depth spec with gridBytes.');
      blades = await createBlades(
        device,
        fieldSpec.blades,
        depth.grid,
        format === 'rgba8unorm' ? ['rgba8unorm'] : ['rgba8unorm', format],
        stats,
      );
    }
    stats.depth = depth?.stats ?? null;
    context?.configure({ device, format, alphaMode: 'opaque' });
  } catch (error) {
    field?.destroy();
    depth?.destroy();
    blades?.destroy();
    uniformBuffer?.destroy();
    throw error;
  }

  function encode(values, view, targetFormat, width, height, writes) {
    let timestampWrites = writes;
    const encoder = device.createCommandEncoder();
    if (depth) {
      const { querySet, beginningOfPassWriteIndex, endOfPassWriteIndex } = timestampWrites ?? {};
      const prepared = depth.encode(encoder, width, height, timestampWrites && { querySet, beginningOfPassWriteIndex });
      // A cold frame measures the full GPU interval from preparation through shading.
      if (prepared && timestampWrites) timestampWrites = { querySet, endOfPassWriteIndex };
    }
    const { pipeline, bindings } = pipelines.get(targetFormat);
    if (!bindings) throw new Error('Retained input is not ready.');
    device.queue.writeBuffer(uniformBuffer, 0, values);
    stats.uploadedBytes += values.byteLength;
    let depthStencilAttachment;
    if (blades) {
      if (bladeDepth?.width !== width || bladeDepth?.height !== height) {
        bladeDepth?.destroy();
        bladeDepth = device.createTexture({
          label: 'Arising blades depth',
          size: [width, height],
          format: BLADE_DEPTH,
          usage: GPUTextureUsage.RENDER_ATTACHMENT,
        });
      }
      depthStencilAttachment = {
        view: bladeDepth.createView(),
        depthClearValue: 1,
        depthLoadOp: 'clear',
        depthStoreOp: 'discard',
      };
    }
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
      depthStencilAttachment,
      timestampWrites,
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindings);
    pass.draw(3);
    if (blades && bladesOn) blades.encode(pass, targetFormat);
    pass.end();
    return encoder;
  }

  function submit(encoder) {
    device.queue.submit([encoder.finish()]);
    stats.submissions++;
  }

  const last = new Float32Array(uniforms.length);
  let target;
  let targetWidth = 0;
  let targetHeight = 0;
  let targetView;
  let lastDepthBuild;
  let bladesOn = true;
  const timing = createTiming(device, stats, submit);
  const idle = () => device.queue.onSubmittedWorkDone();

  function draw(values, width = canvas?.width, height = canvas?.height) {
    if (field && !field.stats.handle) return false;
    const resized = width !== lastWidth || height !== lastHeight;
    const depthChanged = depth && (lastDepthBuild !== depth.stats.builds || depth.needsBuild(width, height));
    if (!resized && !depthChanged && values.every((value, index) => value === last[index])) return false;
    if (!context && (width !== targetWidth || height !== targetHeight)) {
      if (target) target.destroy();
      else stats.liveAllocations++;
      target = device.createTexture({ size: [width, height], format, usage: GPUTextureUsage.RENDER_ATTACHMENT });
      targetView = target.createView();
      targetWidth = width;
      targetHeight = height;
    }

    const view = context ? context.getCurrentTexture().createView() : targetView;
    submit(encode(values, view, format, width, height, timing.writes()));
    last.set(values);
    lastWidth = width;
    lastHeight = height;
    lastDepthBuild = depth?.stats.builds;
    return true;
  }

  function destroy() {
    field?.destroy();
    depth?.destroy();
    blades?.destroy();
    bladeDepth?.destroy();
    context?.unconfigure();
    timing.destroy();
    target?.destroy();
    uniformBuffer.destroy();
    pipelines.clear();
    stats.liveAllocations = 0;
  }

  return {
    draw,
    ...createReadback(device, stats, encode, submit),
    stats,
    idle,
    timestamp: timing.timestamp,
    startTiming: timing.startTiming,
    finishTiming: timing.finishTiming,
    cancelTiming: timing.cancelTiming,
    destroy,
    prepare: field?.prepare,
    evict: field?.evict,
    setDepth: depth?.setDepth,
    /** The blades' values for the next picture (Mountains.bladeValues, bladeLengths). */
    setBlades: blades ? (values, lengths) => blades.set(values, lengths) : undefined,
    /** Bench only: draw the picture without its blades (what they cost is the difference). */
    showBlades(on) {
      bladesOn = on;
      lastWidth = 0;
    },
    bladeStats: blades?.stats,
    setGrid: depth?.setGrid,
    readDepth: depth?.readDepth,
  };
}

function createReadback(device, stats, encode, submit) {
  async function readPixels(values, width, height, read) {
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
      const encoder = encode(values, texture.createView(), 'rgba8unorm', width, height);
      encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow }, [width, height]);
      submit(encoder);
      stats.readbacks++;
      await buffer.mapAsync(GPUMapMode.READ);
      const bytes = new Uint8Array(buffer.getMappedRange());
      return read(bytes, bytesPerRow);
    } finally {
      buffer.destroy();
      texture.destroy();
      stats.liveAllocations -= 2;
    }
  }

  function compare(values, width, height, points) {
    return readPixels(values, width, height, (bytes, bytesPerRow) =>
      points.map(([x, y]) => {
        const offset = y * bytesPerRow + x * 4;
        return [bytes[offset], bytes[offset + 1], bytes[offset + 2]];
      }),
    );
  }

  function pixels(values, width, height) {
    return readPixels(values, width, height, (bytes, bytesPerRow) => {
      const rowSize = width * 4;
      const packed = new Uint8Array(rowSize * height);
      for (let y = 0; y < height; y++) {
        const offset = y * bytesPerRow;
        packed.set(bytes.subarray(offset, offset + rowSize), y * rowSize);
      }
      return packed;
    });
  }

  return { compare, pixels };
}

function createTiming(device, stats, submit) {
  const timestamp = device.features.has('timestamp-query');
  let timing;

  function startTiming(count) {
    if (!timestamp) return false;
    if (timing) throw new Error('Sky timing is already active.');
    timing = { count: 0, queries: device.createQuerySet({ type: 'timestamp', count: count * 2 }) };
    stats.liveAllocations++;
    return true;
  }

  function cancelTiming() {
    if (!timing) return;
    timing.queries.destroy();
    stats.liveAllocations--;
    timing = undefined;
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

  function writes() {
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
    return timestampWrites;
  }

  return { timestamp, startTiming, finishTiming, cancelTiming, writes, destroy: () => timing?.queries.destroy() };
}
