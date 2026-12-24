// The clouds of the V8 sky, as Landfall draws them, laid over the picture's sky.
import { CLOUD_FALL, CLOUD_SHADE, CLOUDS } from './clouds-wgsl.js';
import { allocator, compileWGSL } from './gpu.js';

const LATTICE = 256;
/** @type {GPUTextureFormat} */
const BROAD = 'rgba16float';
/** the pictures of what is smooth of them (clouds-wgsl.js, Broad) */
const BROADLY = ['base', 'climb', 'lumps', 'detail'];
/** where their drift and their change begin, and how fast each goes by itself and by the wind (skystate.ts) */
const DRIFT = [41.7, 6e-3, 0.22];
const CHANGE = [7.3, 0.07, 0.09];

/** The clouds' noise, a random byte a point of a square that repeats (Landfall's sky/noise.ts, to the bit). */
export function lattice() {
  const f = Math.fround;
  const part = (x) => f(x - Math.floor(x));
  const data = new Uint8Array(LATTICE * LATTICE);
  for (let y = 0; y < LATTICE; y++)
    for (let x = 0; x < LATTICE; x++) {
      const a = part(f(x * f(0.1031)));
      const b = part(f(y * f(0.1031)));
      const c = f(33.33);
      const d = f(f(f(a * f(b + c)) + f(b * f(a + c))) + f(a * f(a + c)));
      const sum = f(f(a + d) + f(b + d));
      data[y * LATTICE + x] = Math.round(part(f(sum * f(a + d))) * 255);
    }
  return data;
}

/** metres across the square of land their shadows are made for, and its two pictures' sides (shadow.ts) */
const SIDE = 60_000;
const POINT = 256;
const DISC = 128;
/** metres the shadows go for one unit of the clouds' drift */
const SLIDE = 1500 / ((0.95 * 2.5) / 2) / 2;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The clouds' shadows on the land: the light they let by, made anew when they have changed their shape or the sun has
 * moved, and slid along with them in between, so a shadow moves in every picture.
 * @param {import('./light.js').LayerContext} context
 */
async function createShade({ device, shade, stats, view }, { own, bindings }) {
  const gpu = allocator(device, stats);
  const { FRAGMENT } = GPUShaderStage;
  const { TEXTURE_BINDING, RENDER_ATTACHMENT } = GPUTextureUsage;
  const [making, falling] = await Promise.all([
    compileWGSL(device, "Arising clouds' light", CLOUD_SHADE),
    compileWGSL(device, "Arising clouds' shadows", shade.code + CLOUD_FALL),
  ]);
  const read = device.createBindGroupLayout({
    label: "Arising clouds' light",
    entries: [
      { binding: 0, visibility: FRAGMENT, buffer: {} },
      { binding: 1, visibility: FRAGMENT, texture: {} },
      { binding: 2, visibility: FRAGMENT, sampler: {} },
    ],
  });
  const pipeline = (module, entryPoint, bindGroupLayouts, target) =>
    device.createRenderPipelineAsync({
      label: `Arising clouds, ${entryPoint}`,
      layout: device.createPipelineLayout({ bindGroupLayouts }),
      vertex: { module, entryPoint: 'whole' },
      fragment: { module, entryPoint, targets: [target] },
    });
  const light = { format: /** @type {const} */ ('r8unorm') };
  const empty = device.createBindGroupLayout({ entries: [] });
  const [toPoint, toDisc, fall] = await Promise.all([
    pipeline(making, 'point_fs', [empty, own, read], light),
    pipeline(making, 'disc_fs', [empty, own, read], light),
    pipeline(falling, 'fall_fs', [shade.layout, read], shade.over.target),
  ]);
  stats.pipelineBuilds += 3;
  const picture = (label, side) =>
    gpu.texture({ label, size: [side, side], ...light, usage: TEXTURE_BINDING | RENDER_ATTACHMENT });
  const point = picture("Arising clouds' light", POINT);
  const disc = picture("Arising clouds' light, of the whole sun", DISC);
  // (a picture cannot be read while it is drawn: the first pass is given another in its place)
  const blank = picture('Arising no clouds', 1);
  const values = new Float32Array(12);
  const uniform = gpu.buffer({
    label: "Arising clouds' light",
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const clamped = device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
  const reading = (texture) =>
    device.createBindGroup({
      layout: read,
      entries: [{ buffer: uniform }, texture.createView(), clamped].map((resource, binding) => ({ binding, resource })),
    });
  const [fromBlank, fromPoint, fromDisc] = [blank, point, disc].map(reading);
  const [pointView, discView] = [point, disc].map((texture) => texture.createView());
  let key = '';
  let madeAt = 0;
  return {
    /** `drift` and `change`: how far the clouds have gone, and how far their shapes have turned; then how much cloud there is */
    encode(encoder, drift, change, { cumulus, cover }) {
      const now = view();
      const [x, y, z] = now.subarray(20, 23);
      const falloff = now[23];
      // (a sun near the horizon casts them long and out of place, and one that has set none)
      const strength = smooth(0.03, 0.1, y);
      const wanted = [Math.round(drift / 0.04), Math.round(change / 0.03), Math.round(cumulus * 250), x, y, z].join(
        ' ',
      );
      const stale = strength > 0 && wanted !== key;
      if (stale) {
        key = wanted;
        madeAt = drift;
      }
      const by = (drift - madeAt) * SLIDE;
      // the drawn disc on the clouds' plane: an ellipse, the longer the lower the sun
      const sin = Math.max(y, 0.05);
      const level = Math.max(Math.hypot(x, z), 1e-4);
      const wide = (1.5 * Math.sqrt(Math.log(2.2) / falloff) * 1500) / sin / SIDE;
      const [east, north] = [(x / level) * wide, (z / level) * wide];
      values.set([x, y, z, strength, east / sin, north / sin, -north, east, -by, -0.15 * by, 1 - cover, 0]);
      device.queue.writeBuffer(uniform, 0, values);
      stats.uploadedBytes += values.byteLength;
      const draw = (label, into, pipe, groups, loadOp) => {
        const pass = encoder.beginRenderPass({
          label,
          colorAttachments: [{ view: into, loadOp, storeOp: 'store' }],
        });
        pass.setPipeline(pipe);
        for (const [i, group] of groups) pass.setBindGroup(i, group);
        pass.draw(3);
        pass.end();
      };
      if (stale) {
        draw(
          "Arising clouds' light",
          pointView,
          toPoint,
          [
            [1, bindings],
            [2, fromBlank],
          ],
          'clear',
        );
        draw(
          "Arising clouds' light, of the whole sun",
          discView,
          toDisc,
          [
            [1, bindings],
            [2, fromPoint],
          ],
          'clear',
        );
        stats.cloudShades = (stats.cloudShades ?? 0) + 1;
      }
      draw(
        "Arising clouds' shadows",
        shade.over.view,
        fall,
        [
          [0, shade.group],
          [1, fromDisc],
        ],
        'load',
      );
    },
    destroy() {
      for (const held of [point, disc, blank, uniform]) gpu.free(held);
    },
  };
}

/**
 * @param {import('./light.js').LayerContext} context
 * @param {{weather: () => Record<'cumulus' | 'cover' | 'wind' | 'haze', number>}} sky read each picture: how much cloud there is, how
 *   much of the sky it hides, how hard the wind blows and how thick the haze is, each 0 to 1 (sky-amounts.ts)
 * @returns {Promise<import('./light.js').Layer>}
 */
export async function createClouds(context, { weather }) {
  const { device, code, layout, group, formats, depth, stats, view, hits } = context;
  const gpu = allocator(device, stats);
  const { FRAGMENT } = GPUShaderStage;
  const own = device.createBindGroupLayout({
    label: 'Arising clouds',
    entries: [
      { binding: 0, visibility: FRAGMENT, buffer: {} },
      { binding: 1, visibility: FRAGMENT, texture: {} },
      { binding: 2, visibility: FRAGMENT, sampler: {} },
    ],
  });
  const hitsLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
      ...BROADLY.map((_, i) => ({ binding: i + 1, visibility: FRAGMENT, texture: {} })),
    ],
  });
  const landLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: FRAGMENT, texture: { sampleType: 'unfilterable-float' } }],
  });
  const module = await compileWGSL(device, 'Arising clouds', code + CLOUDS);
  // their own colour, already times what they cover, and the picture's behind by the share they let by
  const over = { srcFactor: 'one', dstFactor: 'src-alpha' };
  const keep = { srcFactor: 'zero', dstFactor: 'one' };
  const pipelines = new Map(
    await Promise.all(
      formats.map(async (format) => {
        const pipeline = await device.createRenderPipelineAsync({
          label: `Arising clouds ${format}`,
          layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own, hitsLayout] }),
          vertex: { module, entryPoint: 'clouds_vs' },
          fragment: { module, entryPoint: 'clouds_fs', targets: [{ format, blend: { color: over, alpha: keep } }] },
          depthStencil: depth.behind,
        });
        return /** @type {const} */ ([format, pipeline]);
      }),
    ),
  );
  const broadly = await device.createRenderPipelineAsync({
    label: "Arising clouds' broad shape",
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own, landLayout] }),
    vertex: { module, entryPoint: 'clouds_vs' },
    fragment: { module, entryPoint: 'broad_fs', targets: BROADLY.map(() => ({ format: BROAD })) },
  });
  stats.pipelineBuilds += pipelines.size + 1;
  const noise = gpu.texture({
    label: 'Arising clouds noise',
    format: 'r8unorm',
    size: [LATTICE, LATTICE],
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const layoutOf = { bytesPerRow: LATTICE };
  device.queue.writeTexture({ texture: noise }, lattice(), layoutOf, [LATTICE, LATTICE]);
  const values = new Float32Array(8);
  const uniform = gpu.buffer({
    label: 'Arising clouds',
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const smoothly = device.createSampler({
    ...{ minFilter: 'linear', magFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' },
  });
  const bindings = device.createBindGroup({
    layout: own,
    entries: [
      { binding: 0, resource: { buffer: uniform } },
      { binding: 1, resource: noise.createView() },
      { binding: 2, resource: smoothly },
    ],
  });
  const shades = await createShade(context, { own, bindings });
  let hitsGroup, landGroup, hitsView;
  /** what is smooth of the clouds at every second pixel each way (BROADLY) @type {GPUTexture[]} */
  let broad = [];
  function fitBroad() {
    const size = [view()[12], view()[13]].map(Math.ceil); // (half the canvas)
    if (broad.length && broad[0].width === size[0] && broad[0].height === size[1]) return;
    for (const old of broad) gpu.free(old);
    const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
    broad = BROADLY.map((what) =>
      gpu.texture({ label: `Arising clouds' ${what}, broadly`, format: BROAD, size, usage }),
    );
    hitsView = undefined;
  }
  /** The bindings of what each pixel's way meets, made again when that is. Whether there is any yet. */
  function fitHits() {
    const now = hits();
    if (now && now !== hitsView) {
      hitsView = now;
      const views = [now, ...broad.map((made) => made.createView())];
      hitsGroup = device.createBindGroup({
        layout: hitsLayout,
        entries: views.map((resource, binding) => ({ binding, resource })),
      });
      landGroup = device.createBindGroup({ layout: landLayout, entries: [{ binding: 0, resource: now }] });
    }
    return Boolean(now);
  }
  /** the scene's clock when they last moved; how far they have gone, and how far their shapes have turned. Added up picture
   * by picture, so that a change of wind moves them on from where they are. */
  let time = 0;
  const gone = { drift: DRIFT[0], change: CHANGE[0] };
  let sky = weather();
  let written = '';
  return {
    name: 'clouds',
    prepare(encoder) {
      const now = view()[17];
      const before = sky;
      sky = weather();
      const { cumulus, cover, wind, haze } = sky;
      gone.drift += (DRIFT[1] + DRIFT[2] * wind) * (now - time);
      gone.change += (CHANGE[1] + CHANGE[2] * wind) * (now - time);
      time = now;
      const next = [gone.drift, gone.change, wind, cover, cumulus, haze];
      if (next.join() !== written) {
        written = next.join();
        values.set(next);
        device.queue.writeBuffer(uniform, 0, values);
        stats.uploadedBytes += values.byteLength;
      }
      // (the shadow map may have been made anew for another sun although the clock is held; and the last cloud to go takes
      // its shadow with it)
      if (cumulus > 0 || before.cumulus > 0) shades.encode(encoder, gone.drift, gone.change, sky);
      if (cumulus <= 0) return;
      fitBroad();
      if (!fitHits()) return;
      const pass = encoder.beginRenderPass({
        label: "Arising clouds' broad shape",
        colorAttachments: broad.map((made) => ({ view: made.createView(), loadOp: 'clear', storeOp: 'store' })),
      });
      pass.setPipeline(broadly);
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bindings);
      pass.setBindGroup(2, landGroup);
      pass.draw(3);
      pass.end();
    },
    surface(pass, format) {
      if (sky.cumulus <= 0 || !fitHits()) return;
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bindings);
      pass.setBindGroup(2, hitsGroup);
      pass.draw(3);
    },
    destroy() {
      shades.destroy();
      for (const made of broad) gpu.free(made);
      gpu.free(noise);
      gpu.free(uniform);
    },
  };
}
