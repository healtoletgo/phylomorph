import { allocator } from './gpu.js';

// Things that stand among the blocks of grass a view lists (blades.js): a compute pass finds the ones that show, once a
// listing, and only those are drawn. The blades and the flowers are both drawn so (blades.wgsl, flower_shapes.wgsl).

const MOST_JOBS = 256;
/** @typedef {{first: number, count: number, many: number, shape: number}} Job a group of blocks: the first, how many,
 * how many of the things one may hold, and which of the shapes they take */

/** @param {GPUDevice} device @param {any} stats the renderer's
 * @param {{label: string, bytes: number, corners: number[], binding: number}} of a thing's record, the corners of each
 * of its three shapes, and the binding its records are written at (they are read at the next) */
export function createPicked(device, stats, { label, bytes, corners, binding }) {
  const { VERTEX, COMPUTE } = GPUShaderStage;
  const gpu = allocator(device, stats);
  // what is worked out of a listing (the compute stage), and what is drawn of it (the vertex stage)
  const picks = device.createBindGroupLayout({
    label: `Arising ${label} picked`,
    entries: [
      { binding: 0, visibility: COMPUTE, buffer: { hasDynamicOffset: true } },
      { binding: 1, visibility: COMPUTE, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: COMPUTE, buffer: { type: 'storage' } },
      { binding, visibility: COMPUTE, buffer: { type: 'storage' } },
    ],
  });
  const drawn = device.createBindGroupLayout({
    label: `Arising ${label} drawn`,
    entries: [{ binding: binding + 1, visibility: VERTEX, buffer: { type: 'read-only-storage' } }],
  });
  /** the buffers: { room, cells, jobs, stand, draws }, and their two bind groups { pick, drawn } */
  let held = null;

  function grow(room, cells) {
    destroy();
    const { UNIFORM, STORAGE, INDIRECT, COPY_DST } = GPUBufferUsage;
    const make = (part, size, usage) => gpu.buffer({ label: `Arising ${label} ${part}`, size, usage });
    const limit = Math.floor(device.limits.maxStorageBufferBindingSize / bytes);
    if (room > limit)
      throw new Error(
        `Arising ${label}: this view lists ${room}, and the GPU holds ${limit}. List fewer (blades.js, listCells).`,
      );
    const most = Math.min(limit, Math.max(4096, Math.ceil(1.25 * room)));
    const jobs = make('jobs', 256 * MOST_JOBS, UNIFORM | COPY_DST);
    const stand = make('standing', most * bytes, STORAGE);
    const draws = make('draws', 48, STORAGE | INDIRECT | COPY_DST);
    const entry = (at, buffer, size) => ({ binding: at, resource: { buffer, size } });
    held = {
      room: most,
      cells,
      jobs,
      stand,
      draws,
      pick: device.createBindGroup({
        layout: picks,
        entries: [entry(0, jobs, 32), entry(1, cells), entry(2, draws), entry(binding, stand)],
      }),
      drawn: device.createBindGroup({ layout: drawn, entries: [entry(binding + 1, stand)] }),
    };
  }

  /** Find the ones that show of a listing whose blocks are in the buffer `cells`.
   * @param {Job[]} work */
  function pick(encoder, pipeline, shared, cells, work) {
    // each shape's lie together, so one draw shows them, and are counted together: room for every one that could stand
    let room = 0;
    const from = corners.map((_, shape) => {
      const start = room;
      for (const job of work) if (job.shape === shape) room += job.count * job.many;
      return start;
    });
    if (held?.room < room || held?.cells !== cells) grow(room, cells);
    device.queue.writeBuffer(
      held.draws,
      0,
      new Uint32Array(from.flatMap((start, shape) => [0, 1, shape * 2 ** 28 + start * corners[shape], 0])),
    );
    if (!work.length) return;
    if (work.length > MOST_JOBS)
      throw new Error(`Arising ${label}: ${work.length} groups of blocks; room for ${MOST_JOBS}.`);
    const jobs = new Uint32Array(64 * work.length);
    work.forEach((job, i) => {
      jobs.set([job.first, job.count, job.many, job.shape, from[job.shape]], 64 * i);
    });
    device.queue.writeBuffer(held.jobs, 0, jobs);
    const pass = encoder.beginComputePass({ label: `Arising ${label} picked` });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, shared);
    work.forEach(({ count, many }, i) => {
      pass.setBindGroup(1, held.pick, [256 * i]);
      pass.dispatchWorkgroups(Math.ceil((count * many) / 64));
    });
    pass.end();
  }

  function draw(pass, pipeline) {
    if (!held) throw new Error(`Arising ${label}: pick the ones that show before drawing them.`);
    pass.setPipeline(pipeline);
    pass.setBindGroup(1, held.drawn);
    for (let shape = 0; shape < corners.length; shape++) pass.drawIndirect(held.draws, 16 * shape);
  }

  function destroy() {
    if (held) for (const buffer of [held.jobs, held.stand, held.draws]) gpu.free(buffer);
  }
  return { layouts: { picks, drawn }, pick, draw, destroy };
}
