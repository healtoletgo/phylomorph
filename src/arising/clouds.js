// The clouds of the V8 sky, as Landfall draws them, laid over the picture's sky.
import { CLOUDS } from './clouds-wgsl.js';
import { allocator, compileWGSL } from './gpu.js';

const LATTICE = 256;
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

/**
 * @param {import('./light.js').LayerContext} context
 * @param {{clouds: Record<string, number>, cover: number, wind: number, haze: number}} sky how much of each cloud there
 *   is, how much of the sky they hide, how hard the wind blows and how thick the haze is, each 0 to 1 (things.json)
 * @returns {Promise<import('./light.js').Layer>}
 */
export async function createClouds(context, { clouds, cover, wind, haze }) {
  const { device, code, layout, group, formats, depth, stats, view, hits } = context;
  const others = Object.keys(clouds).filter((genus) => clouds[genus] > 0 && genus !== 'cumulus');
  if (others.length)
    throw new Error(
      `The clouds: the scene's weather asks for ${others.join(', ')}, and only cumulus is drawn here. Write only cumulus in weather.clouds.`,
    );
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
          depthStencil: { format: depth, depthWriteEnabled: false, depthCompare: 'always' },
        });
        return /** @type {const} */ ([format, pipeline]);
      }),
    ),
  );
  stats.pipelineBuilds += pipelines.size;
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
  let hitsGroup, hitsView;
  let time = Number.NaN;
  const at = ([from, still, blown], t) => from + (still + blown * wind) * t;
  return {
    name: 'clouds',
    prepare() {
      const now = view()[17];
      if (now === time) return;
      time = now;
      values.set([at(DRIFT, now), at(CHANGE, now), wind, cover, clouds.cumulus, haze]);
      device.queue.writeBuffer(uniform, 0, values);
      stats.uploadedBytes += values.byteLength;
    },
    surface(pass, format) {
      const now = hits();
      if (!now || clouds.cumulus <= 0) return;
      if (now !== hitsView) {
        hitsView = now;
        hitsGroup = device.createBindGroup({ layout: hitsLayout, entries: [{ binding: 0, resource: now }] });
      }
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bindings);
      pass.setBindGroup(2, hitsGroup);
      pass.draw(3);
    },
    destroy() {
      gpu.free(noise);
      gpu.free(uniform);
    },
  };
}
