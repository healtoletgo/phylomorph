import { used } from './used.js';

/** Make a shader module and throw, naming `label`, line and column and the source line, if it does not compile. */
export async function compileWGSL(device, label, whole) {
  const code = used(whole);
  const module = device.createShaderModule({ label, code });
  const info = await module.getCompilationInfo();
  const errors = info.messages.filter(({ type }) => type === 'error');
  if (errors.length) {
    const lines = code.split('\n');
    throw new Error(
      errors
        .map(
          ({ lineNum, linePos, message }) =>
            `${label} WGSL ${lineNum}:${linePos}: ${message}\n  ${lines[lineNum - 1] ?? ''}`,
        )
        .join('\n'),
    );
  }
  return module;
}

/** Create and free buffers, textures and query sets through one door, so `stats.liveAllocations` counts what is alive:
 * nothing else touches that count. (readTexture's own buffer lives for one call and is not counted.) */
export function allocator(device, stats) {
  const made = (object) => {
    stats.liveAllocations++;
    return object;
  };
  return {
    /** A buffer the GPU has no room for says so by its name: all a later frame would say is that it is invalid. */
    buffer(descriptor) {
      device.pushErrorScope('out-of-memory');
      const buffer = made(device.createBuffer(descriptor));
      stats.bufferBytes = (stats.bufferBytes ?? 0) + buffer.size;
      const [held, size] = [stats.bufferBytes, buffer.size].map((bytes) => (bytes / 1e6).toFixed(1));
      device.popErrorScope().then((error) => {
        if (!error) return;
        const what = `The GPU has no room for "${descriptor.label ?? 'an unnamed buffer'}", ${size} MB (${held} MB of buffers in all)`;
        reportError(new Error(`${what}. Reload the page. ${error.message}`, { cause: error }));
      });
      return buffer;
    },
    texture: (descriptor) => made(device.createTexture(descriptor)),
    querySet: (descriptor) => made(device.createQuerySet(descriptor)),
    free(object) {
      if (object instanceof GPUBuffer) stats.bufferBytes -= object.size;
      object.destroy();
      stats.liveAllocations--;
    },
  };
}

/** Read a texture back: the bytes with their rows packed (no padding). `encoder` may already hold the draw into it;
 * `submit` finishes and submits it. A failed map rejects with the browser's own error. */
export async function readTexture(device, texture, bytesPerPixel, encoder = device.createCommandEncoder(), submit) {
  const { width, height } = texture;
  const rowSize = width * bytesPerPixel;
  const bytesPerRow = Math.ceil(rowSize / 256) * 256;
  const buffer = device.createBuffer({
    size: bytesPerRow * height,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  try {
    encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow }, [width, height]);
    if (submit) submit(encoder);
    else device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const mapped = new Uint8Array(buffer.getMappedRange());
    const packed = new Uint8Array(rowSize * height);
    for (let y = 0; y < height; y++)
      packed.set(mapped.subarray(y * bytesPerRow, y * bytesPerRow + rowSize), y * rowSize);
    return packed;
  } finally {
    buffer.destroy();
  }
}
