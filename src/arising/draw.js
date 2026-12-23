import { FORMAT as BLADE_DEPTH, createBlades } from './blades.js';
import { createField } from './field.js';
import { createHits } from './hits.js';

/** @typedef {{source:string,width:number,height:number,seed:number} |
 * {hits:string|null,values:Float32Array,direct?:boolean,format?:string,gridBytes?:number}} DrawSpec */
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

// biome-ignore lint/complexity/noExcessiveLinesPerFunction: the renderer's pipelines, hits and blades are built together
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
  // The pictures this renderer can show: the one it was made with, and a bench's variants (addPicture), each a map from
  // target format to pipeline; `pipelines` is the one drawn.
  const pictures = new Map();
  // the pictures built with no depth attachment and no frag_depth (a bench's depthWrite off)
  const depthless = new Set();
  let pipelines = new Map();
  pictures.set('', pipelines);
  let retained = [null, null];
  let uniformBuffer;
  let lastWidth = 0;
  let lastHeight = 0;
  const hitsSpec = fieldSpec?.hits || fieldSpec?.direct ? fieldSpec : null;
  const field = fieldSpec && !hitsSpec ? createField(device, updateBindings) : null;
  let hits;
  let blades = null;
  let bladeDepth = null;
  stats.field = field?.stats ?? null;

  function updateBindings(view, sampler) {
    retained = [view, sampler];
    for (const entry of pictures.values().flatMap((map) => map.values())) {
      const resources = [{ binding: 0, resource: { buffer: uniformBuffer } }];
      if (view) resources.push({ binding: 1, resource: view });
      if (sampler) resources.push({ binding: 2, resource: sampler });
      entry.bindings =
        (field || hitsSpec) && !view
          ? null
          : device.createBindGroup({ layout: entry.pipeline.getBindGroupLayout(0), entries: resources });
    }
    // The same observation must redraw once after its retained values change.
    lastWidth = 0;
  }

  let mainModule;
  let compileFor;
  async function shaderModule(source) {
    const module = device.createShaderModule({ label: 'Arising sky', code: source });
    const diagnostics = await module.getCompilationInfo();
    const errors = diagnostics.messages.filter(({ type }) => type === 'error');
    if (errors.length) {
      throw new Error(
        errors.map(({ lineNum, linePos, message }) => `Sky WGSL ${lineNum}:${linePos}: ${message}`).join('\n'),
      );
    }
    return module;
  }

  try {
    if (canvas && !context) throw new Error('Sky canvas could not open a WebGPU context.');
    const module = await shaderModule(code);

    uniformBuffer = device.createBuffer({
      size: uniforms.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    stats.liveAllocations++;

    // The retained image supports exact texel loads and needs no filtering feature.
    const layout =
      hitsSpec && !hitsSpec.direct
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
    async function compile(targetFormat, source = mainModule, into = pipelines, depth = true) {
      const pipeline = await device.createRenderPipelineAsync({
        label: `Arising sky ${targetFormat}`,
        layout,
        vertex: { module: source, entryPoint: 'vs' },
        fragment: { module: source, entryPoint: 'fs', targets: [{ format: targetFormat }] },
        // the picture writes its depth when blades are drawn over it (the blades are tested against it)
        depthStencil:
          fieldSpec?.blades && depth
            ? { format: BLADE_DEPTH, depthWriteEnabled: true, depthCompare: 'always' }
            : undefined,
      });
      into.set(targetFormat, { pipeline, bindings: null });
      stats.pipelineBuilds++;
    }

    mainModule = module;
    compileFor = compile;
    await compile('rgba8unorm');
    if (format !== 'rgba8unorm') await compile(format);
    if (field) await field.prepare(fieldSpec);
    else if (hitsSpec) hits = await createHits(device, hitsSpec, stats, updateBindings);
    else updateBindings(null, null);
    if (fieldSpec?.blades) {
      if (!hits?.grid) throw new Error('Blades need the terrain grid: give the draw a hits spec with gridBytes.');
      blades = await createBlades(
        device,
        fieldSpec.blades,
        hits.grid,
        format === 'rgba8unorm' ? ['rgba8unorm'] : ['rgba8unorm', format],
        stats,
      );
    }
    stats.hits = hits?.stats ?? null;
    context?.configure({ device, format, alphaMode: 'opaque' });
  } catch (error) {
    field?.destroy();
    hits?.destroy();
    blades?.destroy();
    uniformBuffer?.destroy();
    throw error;
  }

  function encode(values, view, targetFormat, width, height, writes) {
    // four timestamps a frame: the hits pass's begin and end, the picture pass's begin and end (`writes.index` is the first)
    let timestampWrites;
    const encoder = device.createCommandEncoder();
    if (writes) {
      const { querySet, index } = writes;
      timestampWrites = { querySet, beginningOfPassWriteIndex: index + 2, endOfPassWriteIndex: index + 3 };
    }
    if (hits) {
      const prepared = hits.encode(
        encoder,
        width,
        height,
        writes && {
          querySet: writes.querySet,
          beginningOfPassWriteIndex: writes.index,
          endOfPassWriteIndex: writes.index + 1,
        },
      );
      if (writes) writes.record(prepared);
    }
    const { pipeline, bindings } = pipelines.get(targetFormat);
    if (!bindings) throw new Error('Retained input is not ready.');
    device.queue.writeBuffer(uniformBuffer, 0, values);
    stats.uploadedBytes += values.byteLength;
    let depthStencilAttachment;
    if (blades && depthAttached) {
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
    if (blades && bladesOn) {
      if (!depthAttached)
        throw new Error('The blades are tested against the picture depth: show them only with depthWrite on.');
      blades.encode(pass, targetFormat);
    }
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
  let lastHitsBuild;
  let bladesOn = true;
  let depthAttached = true;
  const timing = createTiming(device, stats, submit);
  const idle = () => device.queue.onSubmittedWorkDone();

  /** `times` above 1 (bench only) draws the same frame again, hits pass included, each with its own timestamps. */
  function draw(values, width = canvas?.width, height = canvas?.height, times = 1) {
    if (field && !field.stats.handle) return false;
    const resized = width !== lastWidth || height !== lastHeight;
    const hitsChanged = hits && (lastHitsBuild !== hits.stats.builds || hits.needsBuild(width, height));
    if (!resized && !hitsChanged && values.every((value, index) => value === last[index])) return false;
    if (!context && (width !== targetWidth || height !== targetHeight)) {
      if (target) target.destroy();
      else stats.liveAllocations++;
      target = device.createTexture({ size: [width, height], format, usage: GPUTextureUsage.RENDER_ATTACHMENT });
      targetView = target.createView();
      targetWidth = width;
      targetHeight = height;
    }

    const view = context ? context.getCurrentTexture().createView() : targetView;
    for (let n = 0; n < times; n++) {
      if (n > 0) hits?.again();
      submit(encode(values, view, format, width, height, timing.writes()));
    }
    last.set(values);
    lastWidth = width;
    lastHeight = height;
    lastHitsBuild = hits?.stats.builds;
    return true;
  }

  function destroy() {
    field?.destroy();
    hits?.destroy();
    blades?.destroy();
    bladeDepth?.destroy();
    context?.unconfigure();
    timing.destroy();
    target?.destroy();
    uniformBuffer.destroy();
    pictures.clear();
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
    setHits: hits?.setHits,
    /** The blades' values for the next picture (Mountains.bladeValues, bladeLengths). */
    setBlades: blades ? (values, lengths) => blades.set(values, lengths) : undefined,
    /** Bench only: draw the picture without its blades (what they cost is the difference). */
    /** Bench only: build another picture (its own shader, the same bindings and resources) before any timing; `usePicture` swaps to it. */
    async addPicture(name, source, length, depth = true) {
      if (length * 4 > uniformBuffer.size)
        throw new Error(
          `addPicture: the picture ${JSON.stringify(name)} reads ${length * 4} bytes of values, more than the ${uniformBuffer.size} the buffer holds. Build the biggest picture first.`,
        );
      if (!name || pictures.has(name))
        throw new Error(
          `addPicture: the name ${JSON.stringify(name)} is empty or taken. Give each picture its own name.`,
        );
      const map = new Map();
      const module = await shaderModule(source);
      await compileFor('rgba8unorm', module, map, depth);
      if (format !== 'rgba8unorm') await compileFor(format, module, map, depth);
      if (!depth) depthless.add(map);
      pictures.set(name, map);
      updateBindings(...retained);
    },
    usePicture(name) {
      const map = pictures.get(name);
      if (!map) throw new Error(`usePicture: no picture named ${JSON.stringify(name)}. Add it with addPicture first.`);
      pipelines = map;
      depthAttached = !depthless.has(map);
      lastWidth = 0;
    },
    /** Bench only: another shader for the blades' pass (addVariant), swapped in by `useBlades`; `limitRings` draws the nearest share. */
    addBlades: (name, source) => blades.addVariant(name, source),
    useBlades: (name) => blades.use(name),
    limitRings: (share) => blades.limitRings(share),
    showBlades(on) {
      bladesOn = on;
      lastWidth = 0;
    },
    bladeStats: blades?.stats,
    setGrid(data) {
      hits.setGrid(data);
      blades?.setTerrain(data);
    },
    readHits: hits?.readHits,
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
    timing = { count: 0, hitsRan: [], queries: device.createQuerySet({ type: 'timestamp', count: count * 4 }) };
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
    const { count, queries, hitsRan } = timing;
    timing = undefined;
    const size = count * 32;
    const resolved = device.createBuffer({ size, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
    const readback = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    stats.liveAllocations += 2;
    try {
      const encoder = device.createCommandEncoder();
      encoder.resolveQuerySet(queries, 0, count * 4, resolved, 0);
      encoder.copyBufferToBuffer(resolved, 0, readback, 0, size);
      submit(encoder);
      stats.readbacks++;
      await readback.mapAsync(GPUMapMode.READ);
      const times = new BigUint64Array(readback.getMappedRange());
      const ms = (from, to) => Number(times[to] - times[from]) / 1e6;
      // the hits pass is only encoded when the view changed; `parts` is each frame's hits pass and picture pass alone
      const parts = Array.from({ length: count }, (_, i) => ({
        hits: hitsRan[i] ? ms(i * 4, i * 4 + 1) : 0,
        // the passes overlap on the GPU (the picture's own begin comes before the hits pass has ended): the picture is counted
        // from the hits pass's end, so the two never overlap and sum to the frame
        picture: hitsRan[i] ? ms(i * 4 + 1, i * 4 + 3) : ms(i * 4 + 2, i * 4 + 3),
        // the draw's first and last timestamps, absolute (ms), for a frame drawn more than once
        start: Number(times[i * 4 + (hitsRan[i] ? 0 : 2)]) / 1e6,
        end: Number(times[i * 4 + 3]) / 1e6,
      }));
      const totals = Array.from({ length: count }, (_, i) => (hitsRan[i] ? ms(i * 4, i * 4 + 3) : parts[i].picture));
      return Object.assign(totals, { parts });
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
      const index = timing.count * 4;
      if (index >= timing.queries.count) throw new Error('Sky timing sample count exceeded.');
      timestampWrites = { querySet: timing.queries, index };
      timing.hitsRan.push(false);
      timestampWrites.record = (ran) => {
        timing.hitsRan[index / 4] = ran;
      };
      timing.count++;
    }
    return timestampWrites;
  }

  return { timestamp, startTiming, finishTiming, cancelTiming, writes, destroy: () => timing?.queries.destroy() };
}
