import { allocator, compileWGSL } from './gpu.js';
import { pictures, shrinking } from './pictures.js';
import { PLANT } from './plant-looks.ts';
import { ASIDE, PICTURED_ROW, TREE_PICTURE_WGSL } from './plants-wgsl.js';
import { columns, du, r0, rings, sea } from './radial.js';

// The trees as the water turns them back, Landfall's (src/landfall/trees.ts, picture; meta/design/water-trees.md). From the
// fixed Eye a tree in the water is always seen from the same side, so a small still picture of each is enough: its colour
// before any light, and the share of each pixel it covers. It is lit in the picture that shows it (mirror.js).
const SIDE = 128;
const TALL = 0.04; // the least height over distance of a tree that is pictured (trees.ts, SEEN_FROM)
const WAVES = 0.12; // how much lower than off a level surface the waves may send a ray, its climb a metre
const LEAST = 2; // metres, the least of a tree: a fern has the pine's number, and is lower
const ROOM = 1.08; // how much larger than the tree its picture is, so its edge is never the picture's
/**
 * The trees that some water the Eye sees can turn back to it, by their numbers in the table, the farthest first.
 * @param {{plants: Float32Array, reach: Float32Array, behind: Uint8Array}} laid
 * @param {{heights: Float32Array, eye: number}} land
 * @param {Float32Array} levels the river's, as the heights are laid (water-store.js)
 */
export function mirroredTrees({ plants, reach, behind }, { heights, eye }, levels) {
  const radius = Float64Array.from({ length: rings + 1 }, (_, i) => r0 * Math.expm1(i * du));
  const wrap = (/** @type {number} */ c) => ((c % columns) + columns) % columns;
  /** @type {Map<number, number[][]>} the water seen along a bearing: how far it is, and its level over the Eye */
  const seen = new Map();
  const waterAlong = (/** @type {number} */ column) => {
    const had = seen.get(column);
    if (had) return had;
    const found = [];
    let steepest = Number.NEGATIVE_INFINITY;
    for (let i = 1; i <= rings; i++) {
      const ground = heights[i * columns + column];
      const level = Math.max(sea, levels[i * columns + column]);
      const climb = (Math.max(ground, level) - eye) / radius[i];
      if (level > ground && climb >= steepest - 1e-4) found.push([radius[i], level - eye]);
      steepest = Math.max(steepest, climb);
    }
    seen.set(column, found);
    return found;
  };
  const trees = [];
  for (let i = 0; i < behind.length; i++) {
    const [x, y, z, height] = plants.subarray(i * PLANT, i * PLANT + 4);
    const far = Math.hypot(x, z);
    if (behind[i] || plants[i * PLANT + 8] === 0) continue;
    if (height < Math.max(LEAST, TALL * Math.hypot(far, y))) continue;
    const middle = Math.round(Math.atan2(z, x) / du);
    const half = ROOM * reach[2 * i];
    const wide = Math.ceil((Math.atan2(half, far) + ASIDE) / du);
    let any = false;
    for (let c = middle - wide; c <= middle + wide && !any; c++) {
      const off = c * du - Math.atan2(z, x);
      const [ahead, aside] = [far * Math.cos(off), far * Math.abs(Math.sin(off))];
      // (as mirror.js has it: whether the tree stands across this bearing from that water, and low enough to be met)
      any = waterAlong(wrap(c)).some(
        ([r, level]) =>
          r < ahead &&
          aside <= half + ASIDE * (ahead - r) &&
          level + Math.max(-level / r - WAVES, 0) * (ahead - r) <= y + height,
      );
    }
    if (any) trees.push(i);
  }
  return trees;
}

/**
 * The pictures of the trees in the water, once their program is built.
 * @param {import('./light.js').LayerContext} context
 * @param {{laid: any, trees: number[], pieces: GPUBuffer, table: GPUBuffer, leaves: GPUTexture,
 *   matters: GPUBuffer, count: number, programs: string[]}} asked the plants as they are
 *   laid (plants-laid.js), which of them, their pieces and their table, the foliage's pictures, the matters
 *   that the plants are of, how many, and each program they have
 */
export async function createMirroredTrees({ device, code, layout, group, stats, pictureValues }, asked) {
  const { trees, pieces, table, leaves, matters, count, programs, side = SIDE } = asked;
  let { laid } = asked;
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own = device.createBindGroupLayout({
    label: 'Arising trees in the water',
    entries: [
      ...[0, 1, 2].map((binding) => ({
        ...{ binding, visibility: VERTEX | FRAGMENT },
        buffer: { type: /** @type {GPUBufferBindingType} */ ('read-only-storage') },
      })),
      { binding: 3, visibility: FRAGMENT, texture: { viewDimension: '2d-array' } },
      { binding: 4, visibility: FRAGMENT, sampler: {} },
      { binding: 5, visibility: VERTEX | FRAGMENT, buffer: {} },
    ],
  });
  const label = 'Arising trees in the water';
  const over = /** @type {const} */ ({ srcFactor: 'one', dstFactor: 'one-minus-src-alpha' });
  /** what pictures them, for plants whose shoots look these ways @param {string[]} known */
  const built = async (known) => {
    const module = await compileWGSL(device, label, code + TREE_PICTURE_WGSL(side, count, known));
    stats.pipelineBuilds++;
    return device.createRenderPipelineAsync({
      label,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
      vertex: { module, entryPoint: 'vs' },
      fragment: { module, entryPoint: 'fs', targets: [{ format: 'rgba8unorm', blend: { color: over, alpha: over } }] },
      primitive: { topology: 'triangle-strip' },
    });
  };
  let [pipeline, shrink] = await Promise.all([built(programs), shrinking(device)]);
  const gpu = allocator(device, stats);
  const texture = pictures(gpu, label, side, trees.length);
  const values = new Float32Array(PICTURED_ROW * trees.length);
  for (const [k, i] of trees.entries()) {
    const plant = laid.plants.subarray(i * PLANT, (i + 1) * PLANT);
    const [half, tall] = [ROOM * laid.reach[2 * i], ROOM * laid.reach[2 * i + 1]];
    values.set([...plant.subarray(0, 3), half, tall, ...plant.subarray(4, 7)], k * PICTURED_ROW);
  }
  const { STORAGE, COPY_DST } = GPUBufferUsage;
  const rows = gpu.buffer({ label, size: values.byteLength, usage: STORAGE | COPY_DST });
  const linear = device.createSampler({ minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear' });
  const bind = (/** @type {GPUBuffer} */ drawn, /** @type {GPUBuffer} */ all) =>
    device.createBindGroup({
      layout: own,
      entries: [
        ...[drawn, all, rows].map((buffer) => ({ buffer })),
        ...[leaves.createView({ dimension: '2d-array' }), linear, { buffer: matters }],
      ].map((resource, binding) => ({ binding, resource })),
    });
  let bound = bind(pieces, table);
  let [was, grown] = ['', ''];
  return {
    texture,
    rows,
    /** half its picture's width and its height as it is now, metres @param {number} k which of them */
    sized: (k) => [3, 4].map((n) => values[k * PICTURED_ROW + n] * laid.plants[trees[k] * PLANT + 11]),
    /** Builds what pictures these ways too, and gives what puts it to use. @param {string[]} known */
    async learn(known) {
      const next = await built(known);
      return () => {
        pipeline = next;
      };
    },
    /** The plants have moved to other buffers, with the same places in them. @param {GPUBuffer} drawn @param {GPUBuffer} all
     * @param {any} now them all */
    moved(drawn, all, now) {
      bound = bind(drawn, all);
      laid = now;
    },
    /** @param {GPUCommandEncoder} encoder */
    prepare(encoder) {
      const size = trees.map((i) => laid.plants[i * PLANT + 11]);
      if (size.join() !== grown) {
        grown = size.join();
        for (const [k, share] of size.entries()) values[k * PICTURED_ROW + 8] = share;
        device.queue.writeBuffer(rows, 0, values);
      }
      // what a tree's colour hangs on, in steps: the snow, its leaves out, turned and young (light.wgsl, seasonNow)
      const season = Array.from(pictureValues().subarray(32, 36), (x) => Math.round(16 * x)).join();
      if (season === was) return;
      was = season;
      for (const [k, i] of trees.entries()) {
        const [baseArrayLayer, one] = [k, 1];
        const pass = encoder.beginRenderPass({
          label,
          colorAttachments: [
            {
              view: texture.createView({ dimension: '2d', baseArrayLayer, arrayLayerCount: one, mipLevelCount: one }),
              ...{ loadOp: 'clear', storeOp: 'store' },
            },
          ],
        });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.setBindGroup(1, bound);
        // (its first corner says which row it is)
        pass.draw(4, laid.first[i + 1] - laid.first[i], 4 * k, laid.first[i]);
        pass.end();
      }
      shrink(encoder, texture);
    },
    destroy() {
      gpu.free(texture);
      gpu.free(rows);
    },
  };
}
