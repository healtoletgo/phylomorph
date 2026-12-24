import { allocator } from './gpu.js';

// The meadow's flowers near enough to see (crates/arising/src/flower_shapes.wgsl): of the blocks of grass a view lists
// (blades.js), a compute pass finds the flowers that stand, once a listing, and only those are drawn.

const TUFT = 3; // blades.wgsl's
// A flower's corners, by its size on screen (flower_shapes.wgsl): its stem, petals and middle; a stem and a triangle a
// petal; a stem and a square.
const FLOWER_CORNERS = [84, 33, 9];
const FLOWER_SHARE = 0.6; // meadow.wgsl's
/** The flowers a group of blocks may show at this view: [the finest shape that shows, how many a block], or null. */
function flowersOf(group, { rings, px }) {
  const ring = rings[group.ring];
  const size = 0.1 / (ring.near * px + 1e-9); // pixels across, at the most
  if (size < 2.1) return null; // (meadow.wgsl, flowerSeen: none is drawn)
  const tufts = Math.min(group.slots / TUFT, (FLOWER_SHARE * ring.most * ring.sub ** 2) / TUFT + ring.sub ** 2);
  return [size > 40 ? 0 : size > 6 ? 1 : 2, Math.ceil(tufts)];
}
const FLOWER_BYTES = 80; // flower_shapes.wgsl's Flower
const MOST_JOBS = 256;

/** @param {GPUDevice} device @param {any} stats the renderer's */
export function createFlowers(device, stats) {
  const { VERTEX, COMPUTE } = GPUShaderStage;
  const gpu = allocator(device, stats);
  // what is worked out of a listing (flower_cs), and what is drawn of it (flower_vs)
  const picks = device.createBindGroupLayout({
    label: 'Arising flowers picked',
    entries: [
      { binding: 0, visibility: COMPUTE, buffer: { hasDynamicOffset: true } },
      { binding: 1, visibility: COMPUTE, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: COMPUTE, buffer: { type: 'storage' } },
      { binding: 3, visibility: COMPUTE, buffer: { type: 'storage' } },
    ],
  });
  const drawn = device.createBindGroupLayout({
    label: 'Arising flowers drawn',
    entries: [{ binding: 4, visibility: VERTEX, buffer: { type: 'read-only-storage' } }],
  });
  /** the buffers: { room, cells, jobs, stand, draws }, and their two bind groups { pick, drawn } */
  let held = null;

  function grow(room, cells) {
    destroy();
    const { UNIFORM, STORAGE, INDIRECT, COPY_DST } = GPUBufferUsage;
    const make = (label, bytes, usage) => gpu.buffer({ label: `Arising flowers ${label}`, size: bytes, usage });
    const size = Math.max(4096, Math.ceil(1.5 * room));
    const jobs = make('jobs', 256 * MOST_JOBS, UNIFORM | COPY_DST);
    const stand = make('standing', size * FLOWER_BYTES, STORAGE);
    const draws = make('draws', 48, STORAGE | INDIRECT | COPY_DST);
    const entry = (binding, buffer, bytes) => ({ binding, resource: { buffer, size: bytes } });
    held = {
      room: size,
      cells,
      jobs,
      stand,
      draws,
      pick: device.createBindGroup({
        layout: picks,
        entries: [entry(0, jobs, 32), entry(1, cells), entry(2, stand), entry(3, draws)],
      }),
      drawn: device.createBindGroup({ layout: drawn, entries: [entry(4, stand)] }),
    };
  }

  /** Find the flowers that stand on the nearest `rings` rings of a listing, whose blocks are in the buffer `cells`. */
  function pick(encoder, pipeline, shared, cells, listed, rings) {
    const work = [];
    for (const group of listed.groups) {
      const some = group.ring < rings && flowersOf(group, listed);
      if (some) work.push({ first: group.first, count: group.count, level: some[0], many: some[1], base: 0 });
    }
    // each shape's flowers lie together, so one draw shows them: room for every flower that could stand
    let room = 0;
    const from = FLOWER_CORNERS.map((_, level) => {
      const start = room;
      for (const job of work)
        if (job.level === level) {
          job.base = start;
          room += job.count * job.many;
        }
      return start;
    });
    if (held?.room < room || held?.cells !== cells) grow(room, cells);
    device.queue.writeBuffer(
      held.draws,
      0,
      new Uint32Array(from.flatMap((start, level) => [0, 1, level * 2 ** 28 + start * FLOWER_CORNERS[level], 0])),
    );
    if (!work.length) return;
    if (work.length > MOST_JOBS) throw new Error(`Flowers: ${work.length} groups of blocks; room for ${MOST_JOBS}.`);
    const jobs = new Uint32Array(64 * work.length);
    work.forEach(({ first, count, many, level, base }, i) => {
      jobs.set([first, count, many, level, base], 64 * i);
    });
    device.queue.writeBuffer(held.jobs, 0, jobs);
    const pass = encoder.beginComputePass({ label: 'Arising flowers picked' });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, shared);
    work.forEach(({ count, many }, i) => {
      pass.setBindGroup(1, held.pick, [256 * i]);
      pass.dispatchWorkgroups(Math.ceil((count * many) / 64));
    });
    pass.end();
  }

  function draw(pass, pipeline) {
    if (!held) throw new Error('Flowers: pick the ones that stand before drawing them.');
    pass.setPipeline(pipeline);
    pass.setBindGroup(1, held.drawn);
    for (let level = 0; level < FLOWER_CORNERS.length; level++) pass.drawIndirect(held.draws, 16 * level);
  }

  function destroy() {
    if (held) for (const buffer of [held.jobs, held.stand, held.draws]) gpu.free(buffer);
  }
  return { layouts: { picks, drawn }, pick, draw, destroy };
}
