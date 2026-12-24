import { allocator, compileWGSL } from './gpu.js';
import { clearance, columns, rings, sea } from './radial.js';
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

/**
 * @param {import('./light.js').LayerContext} context
 * @param {{water: any, store: Float32Array<ArrayBuffer>, rocks: any[], seed: number, wind: () => {windFrom: number, windSpeed: number}}} asked
 *   things.json's water and rocks, the river's store (water-store.js), the world's number and the weather
 * @returns {Promise<import('./light.js').Layer>}
 */
export async function createWater(context, { water, store, rocks, seed, wind }) {
  const { device, code, layout, group, formats, depth, stats, view, hits } = context;
  const gpu = allocator(device, stats);
  const { TEXTURE_BINDING, STORAGE_BINDING, COPY_DST } = GPUTextureUsage;
  const size = [rings + 1, columns];
  const picture = (label, dimensions, extra = {}) =>
    gpu.texture({ label, format: PICTURE, size: dimensions, usage: TEXTURE_BINDING | STORAGE_BINDING, ...extra });
  const river = gpu.texture({
    label: 'Arising river store',
    format: 'rgba32float',
    size,
    usage: TEXTURE_BINDING | COPY_DST,
  });
  device.queue.writeTexture({ texture: river }, store, { bytesPerRow: 16 * size[0] }, size);
  const bed = picture('Arising water bed', size);
  const placed = picture('Arising placed waves', [...size, 2]);
  const levels = Math.log2(WAVES_SIDE) + 1;
  const waves = picture('Arising waves', [WAVES_SIDE, WAVES_SIDE, water.waves.length], { mipLevelCount: levels });
  const buffer = (label, bytes, usage) => gpu.buffer({ label, size: bytes, usage: usage | GPUBufferUsage.COPY_DST });
  const perTile = water.waves[0].length;
  const all = water.waves.flat();
  const phases = new Float32Array(4 * all.length);
  const waveBuffer = buffer('Arising wave phases', phases.byteLength, GPUBufferUsage.STORAGE);
  const rockValues = Float32Array.from(rocks.flatMap((r) => [r.x, r.z, r.height, r.width]));
  const rockBuffer = buffer('Arising rocks in the water', rockValues.byteLength, GPUBufferUsage.STORAGE);
  device.queue.writeBuffer(rockBuffer, 0, rockValues);
  const values = new Float32Array(24);
  const uniform = buffer('Arising water', values.byteLength, GPUBufferUsage.UNIFORM);

  const linear = { minFilter: 'linear', magFilter: 'linear' };
  const smoothly = device.createSampler({ ...linear, addressModeV: 'repeat' });
  const repeating = device.createSampler({
    ...{ ...linear, mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' },
    maxAnisotropy: 8, // (without it far waves are only a little smoother)
  });

  const [wavesCode, placedCode, surfaceCode] = await Promise.all([
    compileWGSL(device, 'Arising waves', WAVES(perTile)),
    compileWGSL(device, 'Arising placed waves', code + PLACED()),
    compileWGSL(device, 'Arising water', code + SURFACE()),
  ]);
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
    ],
  });
  const hitsLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: FRAGMENT, texture: unfiltered }],
  });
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

  const array = (texture) => texture.createView({ dimension: '2d-array' });
  const entries = (...resources) => resources.map((resource, binding) => ({ binding, resource }));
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
  const surfaceGroup = device.createBindGroup({
    layout: surfaceLayout,
    entries: entries(riverView, bedView, smoothly, array(placed), array(waves), repeating, { buffer: uniform }),
  });
  const level = (baseMipLevel) => waves.createView({ dimension: '2d-array', baseMipLevel, mipLevelCount: 1 });
  const first = device.createBindGroup({
    layout: makeWaves.getBindGroupLayout(0),
    entries: entries({ buffer: waveBuffer }, level(0)),
  });
  const smaller = Array.from({ length: levels - 1 }, (_, i) =>
    device.createBindGroup({
      layout: makeSmaller.getBindGroupLayout(0),
      entries: [
        { binding: 1, resource: level(i + 1) },
        { binding: 2, resource: level(i) },
      ],
    }),
  );
  let hitsGroup, hitsView;
  /** the ground's height at the Eye, once the land has come */
  let eye = null;
  let [fresh, time] = [false, Number.NaN];
  let was = blowing(wind());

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
  /** the waves' picture now */
  function wave(encoder, t) {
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
  }
  return {
    name: 'water',
    setTerrain(packed) {
      eye = packed[0] + clearance;
      fresh = true;
    },
    prepare(encoder) {
      if (eye === null) return;
      if (fresh) place(encoder);
      const now = view()[17];
      const air = blowing(wind());
      if (now === time && air.join() === was.join() && !fresh) return;
      was = air;
      fresh = false;
      time = now;
      wave(encoder, now);
      values.set(swellAt(now));
      // (the ripples' clock wraps, to stay exact for hours)
      values.set([...air, now % 4096], 4);
      values.set([...matter(water.river), ...matter(water.sea)], 8);
      values.set([water.river.clear, water.sea.clear, sea - eye, eye], 16);
      new Uint32Array(values.buffer)[20] = seed;
      device.queue.writeBuffer(uniform, 0, values);
      stats.uploadedBytes += values.byteLength;
    },
    surface(pass, format) {
      const now = hits();
      if (eye === null || !now) return;
      if (now !== hitsView) {
        hitsView = now;
        hitsGroup = device.createBindGroup({ layout: hitsLayout, entries: entries(now) });
      }
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, surfaceGroup);
      pass.setBindGroup(2, hitsGroup);
      pass.draw(3);
    },
    destroy() {
      for (const held of [river, bed, placed, waves, blank, waveBuffer, rockBuffer, uniform]) gpu.free(held);
    },
  };
}
