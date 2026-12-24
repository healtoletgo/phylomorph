import { allocator, compileWGSL } from './gpu.js';

// Where attention rests: a soft light on what is selected, the land or the sky, for as long as it is selected. It is light
// and not a veil: what is there is brightened, and nothing is laid over it (meta/design/brought-forward.md).

const WIDE = 0.075; // how far it reaches, as a share of the distance to the place: about as wide as a hand held out
const LEAST = 0.35; // metres, and at least so far
const SKY = 1000; // metres to a place in the sky: any distance, since the sky is measured by direction
const COMES = 0.9; // seconds to come, and to go

const ATTENTION = /* wgsl */ `
struct Resting { place: vec4f, share: f32, away: f32, reach: f32, sky: f32 }   // place.w: how dark it is
@group(1) @binding(0) var<uniform> resting: Resting;
@group(1) @binding(1) var ground: texture_2d<f32>;
@vertex fn resting_vs(@builtin(vertex_index) vertex: u32) -> @builtin(position) vec4f {
  let corner = vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0;
  let here = clipOf(resting.place.xyz);
  // (at the near side of the light, so what stands before it hides it)
  let front = clipOf(resting.place.xyz * max(1.0 - 1.5 * resting.reach / resting.away, 0.1));
  let wide = 2.2 * resting.reach / (pixelSize() * resting.away) / view[3].xy;
  return vec4f(here.xy + corner * wide * here.w, front.z / front.w * here.w, here.w);
}
@fragment fn resting_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let way = rayOf(pixel.xy);
  let far = abs(textureLoad(ground, vec2i(pixel.xy), 0).x);
  let middle = resting.place.xyz / resting.away;
  // on the land it is as round as the land lets it be; in the sky it is round
  let across = length(way - middle) * resting.away;
  let on = length(way * far - resting.place.xyz);
  let off = select(on, across, resting.sky > 0.5 || far == 0.0) / resting.reach;
  let edge = 1.0 - smoothstep(1.4, 2.1, across / resting.reach);
  let lit = exp(-1.6 * off * off) * edge * resting.share * (1.0 + 0.08 * sin(0.63 * clock()));
  return vec4f(vec3f(1.0, 0.86, 0.62) * lit * mix(0.75, 3.2, resting.place.w), 0.0);
}`;

const ease = (x) => x * x * (3 - 2 * x);

/** @param {import('./light.js').LayerContext} context @param {{still: () => boolean}} given */
export async function createAttention(context, { still }) {
  const { device, code, layout, group, formats, depth, stats, view, hits } = context;
  const gpu = allocator(device, stats);
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} },
      { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
    ],
  });
  const module = await compileWGSL(device, 'Arising attention', code + ATTENTION);
  // light on what is there: the picture times one and the light
  const light = /** @type {const} */ ({ srcFactor: 'dst', dstFactor: 'one' });
  const pipelines = new Map();
  for (const format of formats) {
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising attention ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
      vertex: { module, entryPoint: 'resting_vs' },
      fragment: { module, entryPoint: 'resting_fs', targets: [{ format, blend: { color: light, alpha: light } }] },
      primitive: { topology: 'triangle-strip' },
      depthStencil: depth.blended,
    });
    pipelines.set(format, pipeline);
    stats.pipelineBuilds++;
  }
  const { UNIFORM, COPY_DST } = GPUBufferUsage;
  const uniform = gpu.buffer({ label: 'Arising attention', size: 32, usage: UNIFORM | COPY_DST });
  let bound = /** @type {GPUBindGroup|null} */ (null);
  let seen = /** @type {GPUTextureView|null} */ (null);
  /** where it rests: the way there, and metres (0: the sky) @type {{way: number[], distance: number}|null} */
  let place = null;
  let wanted = false;
  let share = 0;
  let at = 0;
  return {
    name: 'attention',
    prepare() {
      const now = performance.now() / 1000;
      const step = still() ? 1 : Math.min(0.1, now - at) / COMES;
      at = now;
      share = Math.min(1, Math.max(0, share + (wanted ? step : -step)));
      if (!place || share === 0) return;
      const picture = hits();
      if (picture && picture !== seen) {
        seen = picture;
        const entries = [
          { binding: 0, resource: { buffer: uniform } },
          { binding: 1, resource: picture },
        ];
        bound = device.createBindGroup({ layout: own, entries });
      }
      const away = place.distance || SKY;
      const dark = 1 - ease(Math.min(1, Math.max(0, (view()[21] + 0.08) / 0.2)));
      const values = [...place.way.map((x) => x * away), dark];
      values.push(ease(share), away, Math.max(LEAST, WIDE * away), Number(place.distance === 0));
      device.queue.writeBuffer(uniform, 0, Float32Array.from(values));
    },
    blended(pass, format) {
      if (!place || share === 0 || !bound) return;
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bound);
      pass.draw(4);
    },
    destroy() {
      gpu.free(uniform);
    },
    /** Rest on a place: the way to it (east, up, north) and how far it is, metres, 0 for the sky. */
    rest(way, distance) {
      // (it comes anew in the new place, as a glance does)
      place = { way, distance };
      share = 0;
      wanted = true;
    },
    /** Nothing is selected now. */
    clear() {
      wanted = false;
    },
    /** whether it is on its way in or out, or breathing where it is */
    lit: () => wanted || share > 0,
  };
}
