import { allocator } from './gpu.js';

// Things that stand among the blocks of grass a view lists (blades.js): a compute pass finds the ones that show, once a
// listing, and only those are drawn. The blades and the flowers are both drawn so (blades.wgsl, flower_shapes.wgsl).

const MOST_JOBS = 256;
const ROW = 1024; // a dispatch's 64s lie in rows, as one way of it holds 65,535 at most (blades.wgsl, thingOf)
/** @typedef {{first: number, count: number, many: number, shape: number}} Job a group of blocks: the first, how many,
 * how many of the things one may hold, and which of the shapes they take */

const DRAWS = 64; // the bytes of three indirect draws, then how many of each shape found no room (blades.wgsl, Drawn)

/** @param {GPUDevice} device @param {any} stats the renderer's
 * @param {{label: string, bytes: number, corners: number[], most: number[], binding: number}} of a thing's record, the
 * corners of each of its three shapes, the most of each a view is known to show, and the binding its records are
 * written at (they are read at the next)
 * @param {(error: Error) => void} short told when more stood than there was room for; there is room at the next pick */
export function createPicked(device, stats, { label, bytes, corners, most, binding }, short) {
  const { VERTEX, COMPUTE } = GPUShaderStage;
  const gpu = allocator(device, stats);
  // what is worked out of a listing (the compute stage), and what is drawn of it (the vertex stage)
  const picks = device.createBindGroupLayout({
    label: `Arising ${label} picked`,
    entries: [
      { binding: 0, visibility: COMPUTE, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: COMPUTE, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: COMPUTE, buffer: { type: 'storage' } },
      { binding, visibility: COMPUTE, buffer: { type: 'storage' } },
      { binding: 9, visibility: COMPUTE, texture: { sampleType: 'unfilterable-float' } },
    ],
  });
  const drawn = device.createBindGroupLayout({
    label: `Arising ${label} drawn`,
    entries: [{ binding: binding + 1, visibility: VERTEX, buffer: { type: 'read-only-storage' } }],
  });
  /** the buffers: { cells, jobs, stand, draws }, and their two bind groups { pick, drawn } */
  let held = null;
  /** how many of each shape there is room for: all a view lists, up to the most that may stand */
  const limits = [...most];
  let room = [0, 0, 0];
  /** how many of each shape stood at the last pick read back */
  let stood = [0, 0, 0];

  function grow(cells, hits) {
    if (held) for (const buffer of [held.jobs, held.stand, held.draws]) gpu.free(buffer);
    const { STORAGE, INDIRECT, COPY_DST, COPY_SRC } = GPUBufferUsage;
    const make = (part, length, usage) => gpu.buffer({ label: `Arising ${label} ${part}`, size: length, usage });
    const size = room.reduce((n, r) => n + r) * bytes;
    if (size > device.limits.maxStorageBufferBindingSize)
      throw new Error(
        `Arising ${label}: ${room.join(' + ')} of them take ${size} bytes, and this GPU binds ${device.limits.maxStorageBufferBindingSize}. List fewer (blades.js, listCells).`,
      );
    const jobs = make('jobs', 32 * MOST_JOBS, STORAGE | COPY_DST);
    const stand = make('standing', size, STORAGE);
    const draws = make('draws', DRAWS, STORAGE | INDIRECT | COPY_DST | COPY_SRC);
    const entry = (at, buffer, length) => ({ binding: at, resource: { buffer, size: length } });
    held = {
      cells,
      hits,
      jobs,
      stand,
      draws,
      pick: device.createBindGroup({
        layout: picks,
        entries: [
          entry(0, jobs),
          entry(1, cells),
          entry(2, draws),
          entry(binding, stand),
          { binding: 9, resource: hits },
        ],
      }),
      drawn: device.createBindGroup({ layout: drawn, entries: [entry(binding + 1, stand)] }),
    };
  }

  /** Read how many stood, once the pick is submitted: one read at a time, and always the last pick's. */
  let reading = false;
  let unread = false;
  let ended = false;
  async function count() {
    if (reading) {
      unread = true;
      return;
    }
    reading = true;
    const back = gpu.buffer({
      label: `Arising ${label} count`,
      size: DRAWS,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    try {
      do {
        await Promise.resolve(); // (the picture's own commands are submitted by then)
        if (ended) return;
        unread = false;
        const encoder = device.createCommandEncoder({ label: `Arising ${label} count` });
        encoder.copyBufferToBuffer(held.draws, 0, back, 0, DRAWS);
        device.queue.submit([encoder.finish()]);
        stats.readbacks++;
        await back.mapAsync(GPUMapMode.READ);
        const read = new Uint32Array(back.getMappedRange().slice(0));
        back.unmap();
        const out = corners.map((_, shape) => read[12 + shape]);
        stood = corners.map((n, shape) => read[4 * shape] / n + out[shape]);
        if (out.some((n) => n > 0)) {
          const had = room.join(' + ');
          stood.forEach((n, shape) => {
            if (out[shape]) limits[shape] = Math.ceil(1.25 * n);
          });
          short(
            new Error(
              `Arising ${label}: ${stood.join(' + ')} stand in this view and there was room for ${had}, so ${out.reduce((a, b) => a + b)} were left out of a picture. The next picture has room. Raise \`most\` where these are described (blades.js, flowers.js).`,
            ),
          );
          return;
        }
      } while (unread);
    } finally {
      gpu.free(back);
      reading = false;
    }
  }

  /** Find the ones that show of a listing whose blocks are in the buffer `cells`, over the land as `hits` has it.
   * @param {Job[]} work */
  function pick(encoder, pipeline, shared, cells, work, hits) {
    const need = corners.map((_, shape) => {
      const listed = work.reduce((n, job) => (job.shape === shape ? n + job.count * job.many : n), 0);
      return Math.min(listed, limits[shape]);
    });
    if (held?.cells !== cells || held.hits !== hits || need.some((n, shape) => n > room[shape])) {
      room = need.map((n, shape) => Math.max(256, room[shape], Math.min(limits[shape], Math.ceil(1.25 * n))));
      grow(cells, hits);
    }
    // each shape's lie together, so one draw shows them, and are counted together
    const from = [0, room[0], room[0] + room[1]];
    const draws = new Uint32Array(DRAWS / 4);
    from.forEach((start, shape) => {
      draws.set([0, 1, shape * 2 ** 28 + start * corners[shape], 0], 4 * shape);
    });
    device.queue.writeBuffer(held.draws, 0, draws);
    if (!work.length) return;
    if (work.length > MOST_JOBS)
      throw new Error(`Arising ${label}: ${work.length} groups of blocks; room for ${MOST_JOBS}.`);
    const jobs = new Uint32Array(8 * work.length);
    let total = 0;
    work.forEach(({ first, count: blocks, many, shape }, i) => {
      jobs.set([first, blocks, many, shape, from[shape], room[shape], total, work.length], 8 * i);
      total += Math.ceil((blocks * many) / 64);
    });
    device.queue.writeBuffer(held.jobs, 0, jobs);
    const pass = encoder.beginComputePass({ label: `Arising ${label} picked` });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, shared);
    pass.setBindGroup(1, held.pick);
    pass.dispatchWorkgroups(Math.min(total, ROW), Math.ceil(total / ROW));
    pass.end();
    count().catch(short);
  }

  /** @param {number} [only] one shape alone */
  function draw(pass, pipeline, only) {
    if (!held) throw new Error(`Arising ${label}: pick the ones that show before drawing them.`);
    pass.setPipeline(pipeline);
    pass.setBindGroup(1, held.drawn);
    for (let shape = 0; shape < corners.length; shape++)
      if (only === undefined || only === shape) pass.drawIndirect(held.draws, 16 * shape);
  }

  function destroy() {
    ended = true;
    if (held) for (const buffer of [held.jobs, held.stand, held.draws]) gpu.free(buffer);
  }
  return { layouts: { picks, drawn }, pick, draw, destroy, stood: () => stood };
}
