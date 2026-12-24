import { compileWGSL } from './gpu.js';
import { NOISE } from './noise.js';

// Low fog: it lies in the hollows and over the water, and thins with height, so the peaks and the sky stand clear of it.
// The air before the Eye is cut into shells, each drawn over the whole picture at its own distance: what stands on the
// land hides the shells behind it, and the land ends the shell it is in.
const SHELLS = 12;
const FIRST = 5; // metres to the first, and each so many times as far as the one before
const GROWS = 1.85;

/** The mist at a place, and all of it before one: what the shells draw, and what a thing that is drawn after them and hides
 * nothing (a leaf) must mix in by itself. It wants NOISE. */
export const MIST = /* wgsl */ `
fn mistSwirl(p: vec2f, footprint: f32) -> f32 {
  return mix(0.5, vnoise(p / 90.0, 4409u), resolved(90.0, footprint)) * 0.5
    + mix(0.5, vnoise(p / 31.0 + vec2f(5.2, 1.7), 4410u), resolved(31.0, footprint)) * 0.3
    + mix(0.5, vnoise(p / 9.0, 4411u), resolved(9.0, footprint)) * 0.2;
}
/** how far the wind has taken it: half as fast as it blows */
fn mistMoved() -> vec2f { return 0.5 * windGone() * normalize(windAt(vec3f(0.0), 1e6).xz + vec2f(1e-6, 0.0)); }
/** how much of the light a metre of it takes there */
fn mistAt(at: vec3f, moved: vec2f, footprint: f32) -> f32 {
  let n = mistSwirl(at.xz - moved + vec2f(0.6 * at.y), footprint);
  // it lies on the land, deeper in a hollow, and its top rises and falls; under it the fog is even, over it it thins
  let land = terrainHeight(at.xz);
  let deep = (1.0 + 9.0 * n * n + 3.0 * mistNow()) * exp(-max(land - 4.0, 0.0) / 22.0);
  let high = at.y - max(land + deep, -9.0 + 6.0 * n);
  return 0.016 * mistNow() * exp(-max(high, 0.0) / (0.7 + 0.35 * deep))
    * smoothstep(0.12, 0.6, n + 0.35 * mistNow()) * smoothstep(0.3, 2.5, deep);
}
/** the light it scatters: the sky's from all round, and the sun's, most of it onward */
fn mistLight(at: vec3f) -> vec3f {
  let onward = 0.16 + 0.9 * pow(max(dot(normalize(at), lightWay()), 0.0), 8.0);
  return weathered(fill_evaluate(vec3f(0.0, 1.0, 0.0)) * 0.85 + direct_evaluate(vec3f(0.0)) * onward * 0.55, at);
}
/** all of it before a place: its light, and the share it hides */
fn mistBefore(at: vec3f) -> vec4f {
  let way = normalize(at);
  // (none lies so high up)
  let far = min(length(at), select(1e9, 60.0 / way.y, way.y > 0.0));
  if mistNow() <= 0.0 || far <= ${FIRST}.0 { return vec4f(0.0); }
  let moved = mistMoved();
  let many = log(far / ${FIRST}.0);
  var thick = 0.0;
  for (var i = 0; i < 8; i++) {
    let d = ${FIRST}.0 * exp(many * (f32(i) + 0.5) / 8.0);
    thick += mistAt(way * d, moved, pixelSize() * d) * d * many / 8.0;
  }
  return vec4f(mistLight(0.6 * at), 1.0 - exp(-thick));
}`;

const SHELL = /* wgsl */ `
@group(1) @binding(0) var ground: texture_2d<f32>;
struct Shell { @builtin(position) clip: vec4f, @location(0) @interpolate(flat) from_: f32, @location(1) @interpolate(flat) moved: vec2f }
@vertex fn mist_vs(@builtin(vertex_index) i: u32, @builtin(instance_index) shell: u32) -> Shell {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  // the farthest first
  let from_ = ${FIRST}.0 * pow(${GROWS}, f32(${SHELLS - 1}u - shell));
  return Shell(vec4f(xy[i], from_ / (from_ + 50.0), 1.0), from_, mistMoved());
}
@fragment fn mist_fs(s: Shell) -> @location(0) vec4f {
  let way = rayOf(s.clip.xy);
  let hit = abs(textureLoad(ground, vec2i(s.clip.xy), 0).x);
  let long = min(s.from_ * ${GROWS}, select(hit, 1e9, hit == 0.0)) - s.from_;
  // (nothing so high up holds any)
  if long <= 0.0 || min(way.y * s.from_, way.y * (s.from_ + long)) > 60.0 { return vec4f(0.0); }
  // each pixel looks at its own share of a step, so that no step is seen as an edge
  let start = fract(52.9829189 * fract(0.06711056 * s.clip.x + 0.00583715 * s.clip.y));
  var thick = 0.0;
  for (var i = 0; i < 3; i++) {
    let d = s.from_ + long * (f32(i) + start) / 3.0;
    thick += mistAt(way * d, s.moved, pixelSize() * d);
  }
  let there = 1.0 - exp(-thick / 3.0 * long);
  if there < 0.002 { return vec4f(0.0); }
  return vec4f(shown(mistLight(way * (s.from_ + 0.5 * long))) * there, there);
}`;

/**
 * @param {import('./light.js').LayerContext} context
 * @param {() => number} amount how much there is, 0 to 1, read each picture */
export async function createMist(context, amount) {
  const { device, code, layout, group, formats, depth, stats, hits } = context;
  const own = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } }],
  });
  const module = await compileWGSL(device, 'Arising mist', code + NOISE + MIST + SHELL);
  const over = /** @type {const} */ ({ srcFactor: 'one', dstFactor: 'one-minus-src-alpha' });
  const pipelines = new Map();
  for (const format of formats) {
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising mist ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
      vertex: { module, entryPoint: 'mist_vs' },
      fragment: { module, entryPoint: 'mist_fs', targets: [{ format, blend: { color: over, alpha: over } }] },
      depthStencil: depth.blended,
    });
    pipelines.set(format, pipeline);
    stats.pipelineBuilds++;
  }
  let bound = /** @type {GPUBindGroup|null} */ (null);
  let seen = /** @type {GPUTextureView|null} */ (null);
  let now = 0;
  return {
    name: 'mist',
    prepare() {
      now = amount();
      if (now <= 0) return;
      const picture = hits();
      if (picture && picture !== seen) {
        seen = picture;
        const entries = [{ binding: 0, resource: picture }];
        bound = device.createBindGroup({ layout: own, entries });
      }
    },
    blended(pass, format) {
      if (now <= 0 || !bound) return;
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bound);
      pass.draw(3, SHELLS);
    },
    destroy() {},
  };
}
