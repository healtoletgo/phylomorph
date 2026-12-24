import { allocator } from './gpu.js';
import { columns, rings } from './radial.js';

/** squares to a side of the stones' table, which wraps (src/landfall/stone-forms.ts STONE_SIDE) */
const STONE_SIDE = 512;

/**
 * What covers the ground, for the shaders: the meadow's map (cover.wgsl reads it) and the table of the small stones
 * (blades.wgsl), as ground-cover.ts makes them. Until they are made the land is all grass, nowhere hollow, and holds no stone.
 * @param {GPUDevice} device @param {any} stats
 */
export function createCover(device, stats) {
  const gpu = allocator(device, stats);
  const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST;
  const size = [rings + 1, columns];
  const map = gpu.texture({ label: 'Arising ground cover', size, format: 'rgba8unorm', usage });
  const table = gpu.texture({
    label: 'Arising small stones',
    size: [STONE_SIDE, STONE_SIDE],
    format: 'rgba32float',
    usage,
  });
  const write = (texture, data, bytes, [w, h]) =>
    device.queue.writeTexture({ texture }, data, { bytesPerRow: w * bytes }, [w, h]);
  const grass = new Uint8Array(size[0] * size[1] * 4);
  for (let i = 0; i < grass.length; i += 4) grass.set([255, 0, 0, 128], i);
  write(map, grass, 4, size);
  return {
    /** how many times `set` has changed it */
    version: 0,
    map: map.createView(),
    table: table.createView(),
    /** @param {{map: Uint8Array, table: Float32Array}} made */
    set(made) {
      this.version++;
      write(map, made.map, 4, size);
      write(table, made.table, 16, [STONE_SIDE, STONE_SIDE]);
    },
    destroy() {
      gpu.free(map);
      gpu.free(table);
    },
  };
}
