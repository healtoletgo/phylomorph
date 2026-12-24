import { body } from './clock.js';
import { allocator, compileWGSL } from './gpu.js';

// The night's other moons. Each goes the moon's own way across the sky some hours before it or after it, and the same sun
// lights them all, so each has its own phase. They light nothing on the land. How one looks is Arising's own moon (day.rs, lunar),
// with some dark ground on it.
const APART = 1.8; // hours between two of them
const RADIUS = 0.045; // radians: the moon's, as it is drawn
const ROW = 8; // numbers a moon: the way to it and its radius; its colour

const MOONS = /* wgsl */ `
struct Moon { @builtin(position) clip: vec4f, @location(0) p: vec2f, @location(1) @interpolate(flat) way: vec4f, @location(2) @interpolate(flat) tint: vec4f }
fn rightOf(way: vec3f) -> vec3f { return normalize(vec3f(way.z, 0.0, -way.x) + vec3f(1e-6, 0.0, 0.0)); }
@vertex fn moon_vs(@builtin(vertex_index) i: u32, @location(0) way: vec4f, @location(1) tint: vec4f) -> Moon {
  let corner = (vec2f(f32(i & 1u), f32(i >> 1u)) * 2.0 - 1.0) * 1.2;
  let right = rightOf(way.xyz);
  let up = cross(way.xyz, right);
  let at = (way.xyz + (right * corner.x + up * corner.y) * way.w) * 1e6;
  return Moon(clipOf(at), corner, way, tint);
}
fn mottled(p: vec2f) -> f32 {
  return 0.55 * sin(3.1 * p.x + 1.7 * sin(2.3 * p.y)) * sin(2.7 * p.y + 1.1) + 0.3 * sin(7.3 * p.x - 4.1 * p.y) * sin(5.9 * p.y + 2.0 * p.x);
}
@fragment fn moon_fs(m: Moon) -> @location(0) vec4f {
  let r = length(m.p);
  let pixel = pixelSize() / m.way.w;
  let there = clamp((1.0 - r) / pixel + 0.5, 0.0, 1.0);
  let right = rightOf(m.way.xyz);
  let up = cross(m.way.xyz, right);
  let mu = sqrt(max(1.0 - r * r, 0.0));
  let n = (right * m.p.x + up * m.p.y) / max(r, 1.0) - m.way.xyz * mu;
  let mu0 = dot(n, sunWay());
  let phase = (1.0 - dot(sunWay(), m.way.xyz)) * 0.5;
  let lit = 2.0 * max(mu0, 0.0) / max(mu0 + mu, 1e-3) * (1.0 + 0.5 * smoothstep(0.7, 1.0, phase));
  let dark = 1.0 - smoothstep(-0.12, 0.1, sunWay().y);
  let face = vec3f(1.0, 0.93, 0.79) * 0.88 * lit * (0.55 + 0.45 * dark) * (0.9 + 0.13 * mottled(m.p * 1.6 + m.tint.w));
  let shine = vec3f(0.34, 0.42, 0.57) * 0.031 * (1.4 - phase) * dark;
  let way = normalize(m.way.xyz + (right * m.p.x + up * m.p.y) * m.way.w);
  // (it covers the stars behind it, and goes under the horizon as the land's edge does)
  let up_ = smoothstep(-0.01, 0.03, way.y);
  return vec4f(display(expose_evaluate(skyAt(way)) + m.tint.rgb * (face + shine)) * there * up_, there * up_);
}`;

/** what each is tinted, and how large it is beside the moon: they go round again after the last */
const KINDS = [
  { tint: [1, 0.86, 0.74], size: 0.62 },
  { tint: [0.8, 0.92, 1], size: 0.44 },
  { tint: [0.98, 0.9, 1], size: 0.8 },
  { tint: [0.86, 1, 0.92], size: 0.34 },
];

/** @param {import('./light.js').LayerContext} context @param {() => any} current the view, with its `moons` */
export async function createMoons(context, current) {
  const { device, code, layout, group, formats, depth, stats } = context;
  const gpu = allocator(device, stats);
  const module = await compileWGSL(device, 'Arising moons', code + MOONS);
  const over = /** @type {const} */ ({ srcFactor: 'one', dstFactor: 'one-minus-src-alpha' });
  const rows = {
    ...{ arrayStride: 4 * ROW, stepMode: /** @type {const} */ ('instance') },
    attributes: [0, 1].map((i) => ({
      ...{ shaderLocation: i, offset: 16 * i },
      format: /** @type {const} */ ('float32x4'),
    })),
  };
  const pipelines = new Map();
  for (const format of formats) {
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising moons ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      vertex: { module, entryPoint: 'moon_vs', buffers: [rows] },
      fragment: { module, entryPoint: 'moon_fs', targets: [{ format, blend: { color: over, alpha: over } }] },
      primitive: { topology: 'triangle-strip' },
      depthStencil: depth.blended,
    });
    pipelines.set(format, pipeline);
    stats.pipelineBuilds++;
  }
  let held = /** @type {GPUBuffer|null} */ (null);
  let many = 0;
  let known = '';
  return {
    name: 'moons',
    prepare() {
      const { moons, date, hour, latitude } = current();
      const key = [moons, date, hour, latitude].join();
      if (key === known) return;
      known = key;
      many = Math.max(0, moons - 1);
      if (!many) return;
      const values = Array.from({ length: many }, (_, i) => {
        // one before it, one after it, two before it, ...
        const by = APART * (Math.floor(i / 2) + 1) * (i % 2 ? 1 : -1);
        const [yaw, pitch] = body({ date, hour: hour + by, latitude }, 1).map((x) => (x * Math.PI) / 180);
        const { tint, size } = KINDS[i % KINDS.length];
        const way = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
        return [...way, RADIUS * size, ...tint, 7 * i + 3];
      }).flat();
      if (!held || held.size < 4 * values.length) {
        if (held) gpu.free(held);
        const { VERTEX, COPY_DST } = GPUBufferUsage;
        held = gpu.buffer({ label: 'Arising moons', size: 4 * values.length, usage: VERTEX | COPY_DST });
      }
      device.queue.writeBuffer(held, 0, Float32Array.from(values));
    },
    blended(pass, format) {
      if (!many || !held) return;
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setVertexBuffer(0, held);
      pass.draw(4, many);
    },
    destroy() {
      if (held) gpu.free(held);
    },
  };
}
