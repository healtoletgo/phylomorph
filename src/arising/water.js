import { allocator, compileWGSL } from './gpu.js';
import { clockIn } from './light.js';
import { createMirror, MIRROR_LAYERS } from './mirror.js';
import { PICTURED_ROW } from './plants-wgsl.js';
import { columns, rings, sea } from './radial.js';
import { CREST } from './regions.js';
import { estuary } from './shape.js';
import { createKept, createScreen } from './water-kept.js';
import { PLACED, SURFACE, swellAt, WAVES, WAVES_SIDE } from './water-wgsl.js';

// The water, Landfall's (src/landfall/water.ts): one surface, the sea at its level and the river at its own, a pass over
// the picture that shades the pixels whose ray meets the ground under it. Its waves are a small picture made once a
// frame and what each place makes of its water, worked out once a terrain; nothing is simulated.
const PICTURE = 'rgba16float';

/** each wave as the shader takes it, its phase worked out here, exact at any time */
function setPhases(phases, waves, t) {
  for (const [i, w] of waves.entries())
    phases.set([w.along, w.across, w.slope, (w.omega * t + w.phase) % (2 * Math.PI)], 4 * i);
}

const matter = ({ colour, roughness }) => [...colour.map((c) => c ** 2.2), roughness];
/** the mean wind as the shader takes it: the way it blows (x, z) and its speed */
const blowing = ({ windFrom, windSpeed }) => {
  const bearing = (windFrom * Math.PI) / 180;
  return [-Math.sin(bearing), Math.cos(bearing), windSpeed];
};

/** the river's store as a texture @param {GPUDevice} device @param {ReturnType<typeof allocator>} gpu
 * @param {Float32Array<ArrayBuffer>} store @param {number[]} size */
function riverOf(device, gpu, store, size) {
  const { TEXTURE_BINDING, COPY_DST } = GPUTextureUsage;
  const of = { label: 'Arising river store', format: 'rgba32float', size, usage: TEXTURE_BINDING | COPY_DST };
  const texture = gpu.texture(of);
  device.queue.writeTexture({ texture }, store, { bytesPerRow: 16 * size[0] }, size);
  return texture;
}

/** how the store and the pictures are read: the bearings repeat, and so does the wave picture @param {GPUDevice} device */
function samplersOf(device) {
  const linear = { minFilter: 'linear', magFilter: 'linear' };
  const smoothly = device.createSampler({ ...linear, addressModeV: 'repeat' });
  const repeating = device.createSampler({
    ...{ ...linear, mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' },
    maxAnisotropy: 8, // (without it far waves are only a little smoother)
  });
  return { smoothly, repeating };
}

/** A wave picture with the values that go with it: the picture's own, and the screen's, which moves a kept one by it.
 * `values` is shared, and written whole each time; `eyeNow` gives the ground's height at the Eye. */
function waveSetOf({ device, stats, water, makeWaves, makeSmaller, mips, wavePicture, buffer }, values, eyeNow) {
  const all = water.waves.flat();
  const phases = new Float32Array(4 * all.length);
  const waves = wavePicture();
  const waveBuffer = buffer('Arising wave phases', phases.byteLength, GPUBufferUsage.STORAGE);
  const uniform = buffer('Arising water', values.byteLength, GPUBufferUsage.UNIFORM);
  const level = (baseMipLevel) => waves.createView({ dimension: '2d-array', baseMipLevel, mipLevelCount: 1 });
  const first = device.createBindGroup({
    layout: makeWaves.getBindGroupLayout(0),
    entries: entries({ buffer: waveBuffer }, level(0)),
  });
  const smaller = smallerOf(device, makeSmaller, level, mips);
  /** the waves' picture and the values at time `t`, with the wind `air` */
  function make(encoder, t, air) {
    setPhases(phases, all, t);
    device.queue.writeBuffer(waveBuffer, 0, phases);
    stats.uploadedBytes += phases.byteLength;
    const pass = encoder.beginComputePass({ label: 'Arising waves' });
    for (const [i, own] of [first, ...smaller].entries()) {
      pass.setPipeline(i === 0 ? makeWaves : makeSmaller);
      pass.setBindGroup(0, own);
      const groups = Math.ceil(WAVES_SIDE / 2 ** i / 8);
      pass.dispatchWorkgroups(groups, groups, water.waves.length);
    }
    pass.end();
    values.set(swellAt(t));
    // (the ripples' clock wraps, to stay exact for hours)
    values.set([...air, t % 4096], 4);
    values.set([...matter(water.river), ...matter(water.sea)], 8);
    const eye = /** @type {number} */ (eyeNow());
    values.set([water.river.clear, water.sea.clear, sea - eye, eye], 16);
    new Uint32Array(values.buffer)[20] = estuary.meadow.seed;
    device.queue.writeBuffer(uniform, 0, values);
    stats.uploadedBytes += values.byteLength;
  }
  return { waves, uniform, make, held: [waves, waveBuffer, uniform] };
}

/** The water a way (east, up, north) meets, and how far its surface is; null: none
 * @param {import('./ground.js').Ground} land @param {number[]} way @param {number} distance metres, to the bed or the sea */
function meeting(land, way, distance) {
  if (!(distance > 0)) return null;
  const [east, up, north] = way.map((x) => x * distance);
  const level = land.water(east, north) - land.eye;
  if (up > level + 0.02) return null;
  const at = way[1] < 0 ? Math.min(1, level / up) : 1;
  return { owner: level + land.eye > sea ? 'River' : 'Sea', distance: distance * at };
}

const array = (texture) => texture.createView({ dimension: '2d-array' });
const entries = (...resources) => resources.map((resource, binding) => ({ binding, resource }));

/** what makes each smaller size of the waves' picture from the one before it */
const smallerOf = (device, pipeline, level, mips) =>
  Array.from({ length: mips - 1 }, (_, i) =>
    device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 1, resource: level(i + 1) },
        { binding: 2, resource: level(i) },
      ],
    }),
  );

/** the trees pictured for the water, and their rows (plants-mirrored.js) @typedef {{texture: GPUTexture, rows: GPUBuffer}} Trees */
/** What each program of the water reads. @param {GPUDevice} device */
function layoutsOf(device) {
  const { COMPUTE, FRAGMENT } = GPUShaderStage;
  const unfiltered = { sampleType: 'unfilterable-float' };
  const written = { format: PICTURE, viewDimension: '2d-array' };
  const placedLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: COMPUTE, texture: unfiltered },
      { binding: 1, visibility: COMPUTE, texture: {} },
      { binding: 2, visibility: COMPUTE, sampler: {} },
      { binding: 3, visibility: COMPUTE, storageTexture: written },
      { binding: 4, visibility: COMPUTE, buffer: { type: 'read-only-storage' } },
    ],
  });
  const surfaceLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: FRAGMENT, texture: unfiltered },
      { binding: 1, visibility: FRAGMENT, texture: {} },
      { binding: 2, visibility: FRAGMENT, sampler: {} },
      { binding: 3, visibility: FRAGMENT, texture: { viewDimension: '2d-array' } },
      { binding: 4, visibility: FRAGMENT, texture: { viewDimension: '2d-array' } },
      { binding: 5, visibility: FRAGMENT, sampler: {} },
      { binding: 6, visibility: FRAGMENT, buffer: {} },
      { binding: 7, visibility: FRAGMENT, texture: { viewDimension: '2d-array' } },
      { binding: 8, visibility: FRAGMENT, texture: { viewDimension: '2d-array' } },
      { binding: 9, visibility: FRAGMENT, buffer: { type: 'read-only-storage' } },
    ],
  });
  const hitsLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: FRAGMENT, texture: unfiltered }],
  });
  return { placedLayout, surfaceLayout, hitsLayout };
}

/** The water's programs, once they are built: what makes its pictures, and what draws it, by the format it draws to.
 * @param {import('./light.js').LayerContext} context @param {ReturnType<typeof layoutsOf>} layouts @param {number} perTile waves a picture */
async function programsOf(
  { device, code, layout, formats, depth, stats },
  { placedLayout, surfaceLayout, hitsLayout },
  perTile,
) {
  const [wavesCode, placedCode, surfaceCode] = await Promise.all([
    compileWGSL(device, 'Arising waves', WAVES(perTile)),
    compileWGSL(device, 'Arising placed waves', code + PLACED()),
    compileWGSL(device, 'Arising water', code + CREST + SURFACE()),
  ]);
  const compute = (label, module, entryPoint, from) =>
    device.createComputePipelineAsync({ label, layout: from, compute: { module, entryPoint } });
  const placing = device.createPipelineLayout({ bindGroupLayouts: [layout, placedLayout] });
  const [makeWaves, makeSmaller, makeBed, makePlaced, ...surfaces] = await Promise.all([
    compute('Arising waves', wavesCode, 'waves_cs', 'auto'),
    compute('Arising smaller waves', wavesCode, 'smaller_cs', 'auto'),
    compute('Arising water bed', placedCode, 'bed_cs', placing),
    compute('Arising placed waves', placedCode, 'placed_cs', placing),
    ...formats.map((format) =>
      device.createRenderPipelineAsync({
        label: `Arising water ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, surfaceLayout, hitsLayout] }),
        vertex: { module: surfaceCode, entryPoint: 'water_vs' },
        fragment: { module: surfaceCode, entryPoint: 'water_fs', targets: [{ format }] },
        depthStencil: depth.behind,
      }),
    ),
  ]);
  stats.pipelineBuilds += 4 + surfaces.length;
  const pipelines = new Map(formats.map((format, i) => [format, surfaces[i]]));
  return { makeWaves, makeSmaller, makeBed, makePlaced, pipelines };
}

/**
 * @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene
 * @returns {Promise<import('./light.js').Layer & {mirrorLand: (of: {land: string, snow: () => number[]}) => Promise<void>, mirrorTrees: (trees: Trees) => void, meets: (way: number[], distance: number) => {owner: string, distance: number} | null}>} `meets` says
 *   which water is met so far along a way (east, up, north), and how far its surface is
 */
export async function createWater(context, { things: { water, rocks }, river: { store }, state }) {
  const { device, group, stats, pictureValues, hits } = context;
  const gpu = allocator(device, stats);
  const { TEXTURE_BINDING, STORAGE_BINDING } = GPUTextureUsage;
  const size = [rings + 1, columns];
  const picture = (label, dimensions, extra = {}) =>
    gpu.texture({ label, format: PICTURE, size: dimensions, usage: TEXTURE_BINDING | STORAGE_BINDING, ...extra });
  const river = riverOf(device, gpu, store, size);
  const bed = picture('Arising water bed', size);
  const placed = picture('Arising placed waves', [...size, 2]);
  const mips = Math.log2(WAVES_SIDE) + 1;
  const wavePicture = () =>
    picture('Arising waves', [WAVES_SIDE, WAVES_SIDE, water.waves.length], { mipLevelCount: mips });
  const buffer = (label, bytes, usage) => gpu.buffer({ label, size: bytes, usage: usage | GPUBufferUsage.COPY_DST });
  const perTile = water.waves[0].length;
  const rockValues = Float32Array.from(rocks.flatMap((r) => [r.x, r.z, r.height, r.width]));
  const rockBuffer = buffer('Arising rocks in the water', rockValues.byteLength, GPUBufferUsage.STORAGE);
  device.queue.writeBuffer(rockBuffer, 0, rockValues);
  /** the land and its water's level @type {import('./ground.js').Ground|null} */
  let land = null;
  const values = new Float32Array(24);

  const { smoothly, repeating } = samplersOf(device);
  const layouts = layoutsOf(device);
  const { placedLayout, surfaceLayout, hitsLayout } = layouts;
  const programs = await programsOf(context, layouts, perTile);
  const { makeWaves, makeSmaller, makeBed, makePlaced, pipelines } = programs;
  const parts = { device, stats, water, makeWaves, makeSmaller, mips, wavePicture, buffer };
  const waveSet = () => waveSetOf(parts, values, () => eye);
  const drawnSet = waveSet();
  const { uniform } = drawnSet;

  const [riverView, bedView] = [river.createView(), bed.createView()];
  // (a picture cannot be read while it is written: the bed is made with the waves in its place)
  const blank = picture('Arising no bed', [1, 1]);
  const placedGroup = (from, into) =>
    device.createBindGroup({
      layout: placedLayout,
      entries: entries(riverView, from, smoothly, array(into), { buffer: rockBuffer }),
    });
  const bedGroup = placedGroup(blank.createView(), bed);
  const wavesGroup = placedGroup(bedView, placed);
  // (until the mirror is made it is one empty point: no land ahead anywhere; and one tree of no width stands in for the trees)
  const noMirror = picture('Arising no mirror', [1, 1, MIRROR_LAYERS]);
  const noTree = buffer('Arising no tree', 4 * PICTURED_ROW, GPUBufferUsage.STORAGE);
  let mirror = /** @type {Awaited<ReturnType<typeof createMirror>>|null} */ (null);
  let trees = /** @type {Trees} */ ({ texture: noMirror, rows: noTree });
  const surfaceNow = () =>
    device.createBindGroup({
      layout: surfaceLayout,
      entries: entries(
        ...[riverView, bedView, smoothly, array(placed), array(drawnSet.waves), repeating, { buffer: uniform }],
        ...[array(mirror?.texture ?? noMirror), array(trees.texture), { buffer: trees.rows }],
      ),
    });
  let surfaceGroup = surfaceNow();
  let gone = false;
  let hitsGroup, hitsView;
  /** the ground's height at the Eye, once the land has come */
  let eye = null;
  let [fresh, time] = [false, Number.NaN];
  let was = blowing(state());

  /** the land has changed: its bed, and what each place makes of its water */
  function place(encoder) {
    const pass = encoder.beginComputePass({ label: 'Arising placed waves' });
    pass.setBindGroup(0, group);
    for (const [pipeline, own] of [
      [makeBed, bedGroup],
      [makePlaced, wavesGroup],
    ]) {
      pass.setPipeline(pipeline);
      pass.setBindGroup(1, own);
      pass.dispatchWorkgroups(Math.ceil(size[0] / 8), Math.ceil(size[1] / 8));
    }
    pass.end();
  }
  function hitsNow() {
    const now = hits();
    if (eye === null || !now) return null;
    if (now !== hitsView) {
      hitsView = now;
      hitsGroup = device.createBindGroup({ layout: hitsLayout, entries: entries(now) });
    }
    return hitsGroup;
  }
  const passes = createKept(context, {
    surfaceLayout,
    hitsLayout,
    groups: () => {
      const found = hitsNow();
      return found && { surface: surfaceGroup, hits: found };
    },
  });
  const kept = createScreen(
    context,
    passes,
    { riverView, smoothly, placed: array(placed), repeating, waveSet },
    {
      ready: () => eye !== null,
      air: () => blowing(state()),
    },
  );
  return {
    name: 'water',
    leave(height) {
      values[21] = height;
      values[22] = Number(height < 2);
      device.queue.writeBuffer(uniform, 84, values, 21, 2);
    },
    setLand(given) {
      land = given;
      eye = given.eye;
      fresh = true;
      mirror?.setLand();
    },
    prepare(encoder) {
      if (eye === null) return;
      if (fresh) place(encoder);
      mirror?.prepare(encoder);
      const now = clockIn(pictureValues());
      const air = blowing(state());
      if (now === time && air.join() === was.join() && !fresh) return;
      was = air;
      fresh = false;
      time = now;
      drawnSet.make(encoder, now, air);
    },
    kept,
    surface(pass, format) {
      const found = hitsNow();
      if (!found) return;
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, surfaceGroup);
      pass.setBindGroup(2, found);
      pass.draw(3);
    },
    meets: (way, distance) => land && meeting(land, way, distance),
    /** The land's own colours, which the painting reads too (mirror.js); null until they are made. */
    landColours: () => mirror && { view: mirror.coloursView, prepare: mirror.colours },
    /** Makes the mirror of the land (mirror.js), which shows from the next picture on; until then the water shows the sky. */
    async mirrorLand(of) {
      const made = await createMirror(context, { river, ...of });
      if (gone) return made.destroy();
      mirror = made;
      // (the trees may have come while it was made)
      made.setTrees(trees.rows);
      surfaceGroup = surfaceNow();
    },
    /** The trees that stand in the mirror (plants-mirrored.js), from the next picture on; the plants keep them. */
    mirrorTrees(given) {
      trees = given;
      mirror?.setTrees(given.rows);
      surfaceGroup = surfaceNow();
    },
    destroy() {
      gone = true;
      passes.free();
      mirror?.destroy();
      for (const held of [noTree, river, bed, placed, blank, noMirror, rockBuffer, ...drawnSet.held, ...kept.held()])
        gpu.free(held);
    },
  };
}
