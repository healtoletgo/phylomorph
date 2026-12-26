import { ease } from './curves.js';
import { allocator, compileWGSL } from './gpu.js';
import { darkness } from './light.js';
import { RING } from './ring.js';

// Where attention rests: a soft light on what is selected, the land or the sky, for as long as it is selected. It is light
// and not a veil: what is there is brightened, and nothing is laid over it (meta/design/brought-forward.md).

const WIDE = 0.075; // how far it reaches, as a share of the distance to the place: about as wide as a hand held out
export const HAND = 0.16; // metres, on a person: as wide as a hand laid there
const LEAST = 0.35; // metres, and at least so far
const SKY = 1000; // metres to a place in the sky: any distance, since the sky is measured by direction
// What is touched answers: one ring of light runs out over it from the place.
const WAVE = { long: 3.2, far: 1.7 }; // seconds, and times the distance to the place
const OVER = { long: 2.6, more: 0.12, far: 1.3 }; // seconds over a thing, and more for each metre of it; times how large it is
const COMES = 0.9; // seconds to come, and to go

const ATTENTION = /* wgsl */ `
// place.w: how dark it is
struct Resting { place: vec4f, share: f32, away: f32, reach: f32, sky: f32 }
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
  // on the land it is as round as the land lets it be; in the sky, and on a person, it is round
  let across = length(way - middle) * resting.away;
  let on = length(way * far - resting.place.xyz);
  // (light on the land lights no sky, nor a tree before it: it would end in a line at the horizon)
  if far == 0.0 && resting.sky < 0.5 { discard; return vec4f(0.0); }
  let off = select(on, across, resting.sky > 0.5) / resting.reach;
  let edge = 1.0 - smoothstep(1.4, 2.1, across / resting.reach);
  let lit = exp(-1.6 * off * off) * edge * resting.share * (1.0 + 0.08 * sin(0.63 * clock()));
  return vec4f(vec3f(1.0, 0.86, 0.62) * lit * mix(1.15, 3.2, resting.place.w), 0.0);
}`;

const WAVES = /* wgsl */ `${RING}
@group(1) @binding(2) var solids: texture_depth_2d;
@group(1) @binding(3) var<uniform> ring: Ring;
@vertex fn wave_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0.0, 1.0);
}
@fragment fn wave_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  // what shows there, whatever it is: a trunk, a leaf, someone's back or the land (clipOf's depth, the other way about)
  let depth = textureLoad(solids, vec2i(pixel.xy), 0);
  if depth >= 1.0 { discard; return vec4f(0.0); }
  let much = ringAt(rayOf(pixel.xy) * 50.0 * depth / (1.0 - depth), ring);
  if much < 0.002 { discard; return vec4f(0.0); }
  return vec4f(ringLight(much, ring), 0.0);
}`;

/** @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene */
export async function createAttention(context, { still, clock }) {
  const { device, code, layout, group, formats, depth, stats, pictureValues, hits, solids, ring } = context;
  const gpu = allocator(device, stats);
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} },
      { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
    ],
  });
  const over = device.createBindGroupLayout({
    entries: [
      { binding: 2, visibility: FRAGMENT, texture: { sampleType: 'depth' } },
      { binding: 3, visibility: FRAGMENT, buffer: {} },
    ],
  });
  const module = await compileWGSL(device, 'Arising attention', code + ATTENTION + WAVES);
  // light on what is there: the picture times one and the light
  const light = /** @type {const} */ ({ srcFactor: 'dst', dstFactor: 'one' });
  /** @type {Map<GPUTextureFormat, {rest: GPURenderPipeline, wave: GPURenderPipeline}>} */
  const pipelines = new Map();
  /** @param {'resting' | 'wave'} what @param {GPUPrimitiveTopology} topology @param {GPUTextureFormat} format */
  const made = (what, topology, format) => {
    stats.pipelineBuilds++;
    return device.createRenderPipelineAsync({
      label: `Arising attention ${what} ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, what === 'wave' ? over : own] }),
      vertex: { module, entryPoint: `${what}_vs` },
      fragment: { module, entryPoint: `${what}_fs`, targets: [{ format, blend: { color: light, alpha: light } }] },
      primitive: { topology },
      depthStencil: depth.blended,
    });
  };
  for (const format of formats) {
    const [rest, wave] = await Promise.all([
      made('resting', 'triangle-strip', format),
      made('wave', 'triangle-list', format),
    ]);
    pipelines.set(format, { rest, wave });
  }
  const { UNIFORM, COPY_DST } = GPUBufferUsage;
  const uniform = gpu.buffer({ label: 'Arising attention', size: 32, usage: UNIFORM | COPY_DST });
  let bound = /** @type {GPUBindGroup|null} */ (null);
  let seen = /** @type {GPUTextureView|null} */ (null);
  /** where it rests: the way there, and metres (0: the sky) @type {{way: number[], distance: number}|null} */
  let place = null;
  /** how far the light reaches, metres; 0: the usual share of the distance */
  let reach = 0;
  /** whether it is as round as in the sky, as it is on a person */
  let round = false;
  let wanted = false;
  let share = 0;
  let at = 0;
  /** how strong the light is, while something leads it */
  let led = 1;
  /** the ring: from where, when it began, how long it takes (s) and how far it goes (m); and how strong it is now */
  let wave = { from: [0, 0, 0], began: -Infinity, long: 1, far: 0, size: 0 };
  let strong = 0;
  let ringing = false; // whether its buffer says it is there
  const runOut = (way, distance, far, long, size = 0) => {
    wave = { from: way.map((x) => x * distance), began: clock(), long, far, size };
  };
  return {
    name: 'attention',
    prepare() {
      const now = clock();
      const step = still() ? 1 : Math.min(0.1, Math.max(0, now - at)) / COMES;
      at = now;
      share = Math.min(1, Math.max(0, share + (wanted ? step : -step)));
      const t = Math.max(0, now - wave.began) / wave.long;
      strong = t < 1 && !still() ? Math.sin(Math.PI * Math.sqrt(t)) : 0;
      const dark = darkness(pictureValues());
      if (strong > 0 || ringing) {
        const { from, far, size } = wave;
        const wide = size ? 0.07 * size + 0.05 * far * t : 0.05 * Math.hypot(...from) + 0.1 * far * t;
        device.queue.writeBuffer(ring, 0, Float32Array.of(...from, far * Math.min(t, 1), strong, wide, size, dark));
      }
      ringing = strong > 0;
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
      const values = [...place.way.map((x) => x * away), dark];
      values.push(ease(share) * led, away, reach || Math.max(LEAST, WIDE * away));
      values.push(Number(round || place.distance === 0));
      device.queue.writeBuffer(uniform, 0, Float32Array.from(values));
    },
    reads: () => strong > 0,
    /** the ring, on whatever is solid */
    onSolids(pass, format) {
      const depths = solids();
      const by = pipelines.get(format);
      if (strong <= 0 || !depths || !by) return;
      const entries = [
        { binding: 2, resource: depths },
        { binding: 3, resource: { buffer: ring } },
      ];
      pass.setPipeline(by.wave);
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, device.createBindGroup({ layout: over, entries }));
      pass.draw(3);
    },
    blended(pass, format) {
      const by = pipelines.get(format);
      if (!place || !bound || !by || share <= 0) return;
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bound);
      pass.setPipeline(by.rest);
      pass.draw(4);
    },
    destroy() {
      gpu.free(uniform);
    },
    /** Rest on a place: the way to it (east, up, north) and how far it is, metres, 0 for the sky. `waves`: whether a ring
     * of light runs out from it too. */
    rest(way, distance, waves) {
      // (it comes anew in the new place, as a glance does)
      place = { way, distance };
      reach = 0;
      round = false;
      share = 0;
      wanted = true;
      led = 1;
      wave.began = -Infinity;
      if (waves && distance) runOut(way, distance, WAVE.far * distance, WAVE.long);
    },
    /** Rest on a place of a thing's surface, and send a ring of light over it. `size`: how large it is, metres; `hand`:
     * whether the light is as wide as a hand laid there, as on a person. */
    feel(way, distance, size, hand) {
      this.rest(way, distance, false);
      if (hand) reach = HAND;
      round = true;
      runOut(way, distance, OVER.far * size, OVER.long + OVER.more * size, size);
    },
    /** Be led (attending.js): rest on a place, so strong, 0 to 1, with no coming anew. `wide`: how far
     * it reaches, metres, 0 for the usual. `solid`: it is on what stands, and not on the land. */
    lead({ way, distance, wide, solid }, strength) {
      place = { way, distance };
      reach = wide;
      round = solid;
      led = strength;
      wanted = true;
    },
    /** Send a ring of light over the land from a place, so far (m) in so long (s); or over a thing, so large (m). */
    runOut,
    /** Nothing is selected now. */
    clear() {
      wanted = false;
    },
    /** whether it is on its way in or out, or breathing where it is */
    moving: () => wanted || share > 0 || strong > 0,
  };
}
