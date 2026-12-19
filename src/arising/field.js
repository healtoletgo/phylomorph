const format = 'rgba16float';
const devices = new WeakMap();
let nextDevice = 0;
let nextHandle = 0;

const kernel = (source) => `
${source}
@group(0) @binding(0) var destination: texture_storage_2d<rgba16float, write>;
@group(0) @binding(1) var<uniform> fieldSeed: f32;
@compute @workgroup_size(8, 8)
fn tabulate(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(destination);
  if (any(id.xy >= size)) { return; }
  let uv = (vec2f(id.xy) + 0.5) / vec2f(size);
  textureStore(destination, id.xy, field(uv, fieldSeed));
}
`;

export function createField(device, updateBindings) {
  if (!devices.has(device)) devices.set(device, ++nextDevice);
  const deviceGeneration = devices.get(device);
  const filtering = Object.freeze({
    addressModeU: 'repeat',
    addressModeV: 'clamp-to-edge',
    minFilter: 'linear',
    magFilter: 'linear',
  });
  const sampler = device.createSampler(filtering);
  const stats = { builds: 0, activeBytes: 0, generationMs: null, pipelineBuilds: 0, handle: null };
  let active;
  let lastSpec;
  let compiled;
  let revision = 0;
  let pending = Promise.resolve();
  let disposed = false;

  function prepare(input = lastSpec) {
    const { source, seed, width, height } = input ?? {};
    if (
      typeof source !== 'string' ||
      typeof seed !== 'number' ||
      !Number.isFinite(Math.fround(seed)) ||
      ![width, height].every(
        (side) => Number.isInteger(side) && side > 0 && side <= device.limits.maxTextureDimension2D,
      )
    ) {
      return Promise.reject(new Error('Invalid retained field descriptor.'));
    }
    const spec = { source, seed: Math.fround(seed), width, height };
    const token = revision;
    const result = pending.then(async () => {
      if (disposed || token !== revision) throw new Error('Retained field preparation was cancelled.');
      if (active && Object.keys(spec).every((key) => Object.is(spec[key], lastSpec[key]))) return stats.handle;
      const start = performance.now();
      if (compiled?.source !== source) {
        const module = device.createShaderModule({ label: 'Arising retained field', code: kernel(source) });
        const info = await module.getCompilationInfo();
        const errors = info.messages.filter(({ type }) => type === 'error');
        if (errors.length) {
          throw new Error(
            errors.map(({ lineNum, linePos, message }) => `Field WGSL ${lineNum}:${linePos}: ${message}`).join('\n'),
          );
        }
        const pipeline = await device.createComputePipelineAsync({
          label: 'Arising field tabulation',
          layout: 'auto',
          compute: { module, entryPoint: 'tabulate' },
        });
        compiled = { source, pipeline, definition: ++stats.pipelineBuilds };
      }
      if (disposed || token !== revision) throw new Error('Retained field preparation was cancelled.');
      const { pipeline, definition } = compiled;
      const texture = device.createTexture({
        label: 'Arising retained field',
        size: [width, height],
        format,
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
      });
      let params;
      try {
        params = device.createBuffer({ size: 4, usage: GPUBufferUsage.UNIFORM, mappedAtCreation: true });
        new Float32Array(params.getMappedRange())[0] = spec.seed;
        params.unmap();
        const view = texture.createView();
        const bindings = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: view },
            { binding: 1, resource: { buffer: params } },
          ],
        });
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindings);
        pass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
        pass.end();
        device.queue.submit([encoder.finish()]);
        await device.queue.onSubmittedWorkDone();
        if (disposed || token !== revision) throw new Error('Retained field preparation was cancelled.');
        updateBindings(view, sampler);
        active?.destroy();
        active = texture;
        lastSpec = spec;
        stats.builds++;
        stats.activeBytes = width * height * 8;
        stats.generationMs = performance.now() - start;
        stats.handle = Object.freeze({
          id: ++nextHandle,
          deviceGeneration,
          format,
          filtering,
          width,
          height,
          seed: spec.seed,
          definition,
          ready: true,
        });
        return stats.handle;
      } finally {
        params?.destroy();
        if (active !== texture) texture.destroy();
      }
    });
    // Keep later preparations available after a rejected dependency change.
    pending = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  function evict() {
    revision++;
    updateBindings(null, null);
    active?.destroy();
    active = undefined;
    stats.activeBytes = 0;
    stats.handle = null;
  }

  function destroy() {
    disposed = true;
    evict();
    compiled = undefined;
  }

  return { prepare, evict, destroy, stats };
}
