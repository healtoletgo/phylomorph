import { allocator, compileWGSL } from './gpu.js';

// Where attention rests: a soft light on what is selected, the land or the sky, for as long as it is selected. It is light
// and not a veil: what is there is brightened, and nothing is laid over it (meta/design/brought-forward.md).

const WIDE = 0.075; // how far it reaches, as a share of the distance to the place: about as wide as a hand held out
const HAND = 0.16; // metres, on a person: as wide as a hand laid there
const LEAST = 0.35; // metres, and at least so far
const SKY = 1000; // metres to a place in the sky: any distance, since the sky is measured by direction
// The land answers a touch: one ring of light runs out over it from the place.
const WAVE = { long: 3.2, far: 1.7 }; // seconds, and times the distance to the place
const COMES = 0.9; // seconds to come, and to go

const ATTENTION = /* wgsl */ `
// place.w: how dark it is; wave: where the ring runs out from, and how far that is; ring: how far it has run, metres
struct Resting { place: vec4f, share: f32, away: f32, reach: f32, sky: f32, wave: vec4f, ring: f32, strong: f32 }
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
  let off = select(on, across, resting.sky > 0.5 || far == 0.0) / resting.reach;
  let edge = 1.0 - smoothstep(1.4, 2.1, across / resting.reach);
  let lit = exp(-1.6 * off * off) * edge * resting.share * (1.0 + 0.08 * sin(0.63 * clock()));
  return vec4f(vec3f(1.0, 0.86, 0.62) * lit * mix(1.15, 3.2, resting.place.w), 0.0);
}`;

const WAVES = /* wgsl */ `
@vertex fn wave_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  let near = max(resting.wave.w - resting.ring, 0.25 * resting.wave.w);
  return vec4f(xy[i], near / (near + 50.0), 1.0);
}
@fragment fn wave_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let far = abs(textureLoad(ground, vec2i(pixel.xy), 0).x);
  if far == 0.0 { return vec4f(0.0); }
  let on = rayOf(pixel.xy) * far - resting.wave.xyz;
  let wide = 0.05 * resting.wave.w + 0.10 * resting.ring;
  let off = (length(on.xz) - resting.ring) / wide;
  // (steep before it, long behind it)
  let lit = exp(-off * off * select(0.8, 5.0, off > 0.0)) * resting.strong;
  return vec4f(vec3f(1.0, 0.88, 0.66) * lit * mix(0.55, 2.4, resting.place.w), 0.0);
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
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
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
  const uniform = gpu.buffer({ label: 'Arising attention', size: 64, usage: UNIFORM | COPY_DST });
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
  let wave = { from: [0, 0, 0], began: -Infinity, long: 1, far: 0 };
  let strong = 0;
  const runOut = (way, distance, far, long) => {
    wave = { from: way.map((x) => x * distance), began: performance.now() / 1000, long, far };
  };
  return {
    name: 'attention',
    prepare() {
      const now = performance.now() / 1000;
      const step = still() ? 1 : Math.min(0.1, now - at) / COMES;
      at = now;
      share = Math.min(1, Math.max(0, share + (wanted ? step : -step)));
      const t = (now - wave.began) / wave.long;
      strong = t < 1 && !still() ? Math.sin(Math.PI * Math.sqrt(t)) : 0;
      if (!place || (share === 0 && strong === 0)) return;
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
      values.push(ease(share) * led, away, reach || Math.max(LEAST, WIDE * away));
      values.push(Number(round || place.distance === 0));
      values.push(...wave.from, Math.hypot(...wave.from), wave.far * t, strong, 0, 0);
      device.queue.writeBuffer(uniform, 0, Float32Array.from(values));
    },
    blended(pass, format) {
      const by = pipelines.get(format);
      if (!place || !bound || !by) return;
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bound);
      if (share > 0) {
        pass.setPipeline(by.rest);
        pass.draw(4);
      }
      if (strong > 0) {
        pass.setPipeline(by.wave);
        pass.draw(3);
      }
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
    /** Rest on a place of a person's body, as a hand would. */
    feel(way, distance) {
      this.rest(way, distance, false);
      reach = HAND;
      round = true;
    },
    /** Be led (attending.js): rest on a place, so strong, 0 to 1, with no coming anew. `wide`: how far
     * it reaches, metres, 0 for the usual. `onPerson`: it is on a body and not on the land. */
    lead({ way, distance, wide, onPerson }, strength) {
      place = { way, distance };
      reach = onPerson ? HAND : wide;
      round = onPerson;
      led = strength;
      wanted = true;
    },
    /** Send a ring of light over the land from a place, so far (m) in so long (s). */
    runOut,
    /** Nothing is selected now. */
    clear() {
      wanted = false;
    },
    /** whether it is on its way in or out, or breathing where it is */
    lit: () => wanted || share > 0 || strong > 0,
  };
}
