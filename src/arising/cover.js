import { allocator } from './gpu.js';
import { columns, rings } from './radial.js';

/** squares to a side of the stones' table, which wraps (src/arising/stone-forms.ts STONE_SIDE) */
const STONE_SIDE = 512;

/**
 * What scripts/arising-cover.ts worked out when the scene was compiled. `cover` is things.json's, which says where each
 * run of cover.bin lies.
 * @param {{stamp: string, bytes: number, runs: Record<string, [number, number]>, draws: any[]}} cover
 * @param {ArrayBuffer} bin
 */
export function readCover({ stamp, bytes, runs, draws }, bin) {
  const head = Array.from(new Uint8Array(bin, 0, Math.min(32, bin.byteLength)), (b) => b.toString(16).padStart(2, '0'));
  if (bin.byteLength !== bytes || head.join('') !== stamp)
    throw new Error(
      `cover.bin is not the one things.json was made with (${bin.byteLength} bytes, not ${bytes}, or other ones). Reload the page; if that does not help, run npm run arising.`,
    );
  const run = (Kind, [at, length]) => new Kind(bin, at, length);
  return {
    ...{ map: run(Uint8Array, runs.map), beds: run(Uint8Array, runs.beds), table: run(Float32Array, runs.table) },
    stones: {
      ...{ corners: run(Float32Array, runs.corners), indices: run(Uint16Array, runs.indices) },
      ...{ stones: run(Float32Array, runs.stones), draws },
    },
  };
}

/**
 * What covers the ground, for the shaders: the meadow's map (cover.wgsl reads it) and the table of the small stones
 * (blades.wgsl), as ground-cover.ts makes them. Until they have come the land is all grass, nowhere hollow, and holds no stone.
 * @param {GPUDevice} device @param {any} stats
 */
export function createCover(device, stats) {
  const gpu = allocator(device, stats);
  const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST;
  const size = [rings + 1, columns];
  // (the populations of flowers lie after it, a point to a point, and then those of grass: cover.wgsl, bedsAt, grassesWhole)
  const map = gpu.texture({
    label: 'Arising ground cover',
    size: [rings + 1, 3 * columns],
    format: 'rgba8unorm',
    usage,
  });
  const table = gpu.texture({
    label: 'Arising small stones',
    size: [STONE_SIDE, STONE_SIDE],
    format: 'rgba32float',
    usage,
  });
  const write = (texture, data, bytes, [w, h], y = 0) =>
    device.queue.writeTexture({ texture, origin: [0, y] }, data, { bytesPerRow: w * bytes }, [w, h]);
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
    /** where the populations grow (bed-map.ts) @param {Uint8Array} beds */
    setBeds(beds) {
      this.version++;
      if (beds.length) write(map, beds, 4, [size[0], 2 * columns], columns);
    },
    destroy() {
      gpu.free(map);
      gpu.free(table);
    },
  };
}
