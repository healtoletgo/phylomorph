// The light in the air round a rock that glows. Its colour and strength are the rock's own matter's, asked at a few spots of it,
// so a scene says a glow once and a rock that stops glowing has no light round it (meta/design/no-seed.md).

import { formChance } from '../language/hash.ts';
import { LAID } from './depth.js';
import { allocator, compileWGSL } from './gpu.js';
import { programAt, programsIn, SOLID_PAINTED_WGSL, withMore } from './painted.ts';

/** numbers a rock's light is drawn with */
const EACH = 12;
/** spots of a rock that are asked for its light: its top and four sides */
const SPOTS = 5;
/** the end of a program that gives no light (language/eval.ts): what it paints has none round it */
const DARK = /vec3f\(0\.0\)\);\s*$/;

const DRAW = /* wgsl */ `
struct Halo { @builtin(position) clip: vec4f, @location(0) p: vec2f, @location(1) @interpolate(flat) light: vec3f }
@vertex fn halo_vs(@builtin(vertex_index) id: u32, @location(0) foot: vec4f, @location(1) size: vec4f, @location(2) stone: vec4f) -> Halo {
  // (a spot as large as the whole rock is as bright as the rock is on the whole, so that a few of them tell)
  let whole = max(size.x, size.y);
  let own = pow(stone.rgb, vec3f(2.2));
  var light = vec3f(0.0);
  // (its top, then its four sides. How many comes with the rock: a compiler that knows it writes the rocks' whole painting out
  // as many times, and this small program was the longest of all to build)
  for (var i = 0; i < i32(stone.w); i++) {
    let a = 1.5708 * f32(i - 1);
    let side = vec3f(0.4 * size.y * cos(a), 0.5 * size.x, 0.4 * size.y * sin(a));
    let top = i == 0;
    light += solidAt(size.z, own, size.x, select(side, vec3f(0.0, size.x, 0.0), top), select(0.0, 1.0, top), size.w, whole).glow;
  }
  let p = vec2f(f32(id & 1u), f32(id >> 1u)) * 2.0 - 1.0;
  let far = length(foot.xyz);
  let right = normalize(vec3f(foot.z, 0.0, -foot.x));
  let wide = 0.5 * size.y + 0.9;
  var h: Halo;
  h.p = p;
  // (by day the eye is set for the sun, and sees half as much of it)
  h.light = 0.3 * light * foot.w * mix(1.1, 2.3, nightNow());
  // (drawn nearer along the same rays, so that the ground before the rock does not cut it off)
  let nearer = 1.0 - min(0.5, 1.9 * wide / far);
  h.clip = clipOf((foot.xyz + right * p.x * wide + vec3f(0.0, 0.5 * size.x + p.y * (0.5 * size.x + 0.53), 0.0)) * nearer);
  if (max(h.light.r, max(h.light.g, h.light.b)) < 0.002) { h.clip = vec4f(2.0, 2.0, 2.0, 1.0); }
  return h;
}
@fragment fn halo_fs(h: Halo) -> @location(0) vec4f {
  return vec4f(h.light * max(exp(-4.5 * dot(h.p, h.p)) - 0.0111, 0.0), 0.0);   // added to what is there
}`;

/** @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene */
export async function createHalos(
  { device, code, layout, group, formats, depth, stats },
  { things: { rocks }, layer },
) {
  const gpu = allocator(device, stats);
  const glowing = (/** @type {any[]} */ some) => some.filter((one) => !DARK.test(one.program));
  const authored = glowing(rocks);
  /** @type {readonly string[]} */
  let programs = programsIn(authored);
  let all = authored;
  let land = /** @type {import('./ground.js').Ground | null} */ (null);
  let values = new Float32Array(0);
  let buffer = /** @type {GPUBuffer | null} */ (null);

  /** What draws the light of what these paint, for each format. @param {readonly string[]} known */
  async function drawing(known) {
    const pipelines = /** @type {Map<GPUTextureFormat, GPURenderPipeline>} */ (new Map());
    if (known.length === 0) return pipelines;
    const module = await compileWGSL(device, 'Arising halos', code + SOLID_PAINTED_WGSL(known) + DRAW);
    await Promise.all(
      formats.map(async (format) => {
        pipelines.set(
          format,
          await device.createRenderPipelineAsync({
            label: `Arising halos ${format}`,
            layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
            vertex: {
              module,
              entryPoint: 'halo_vs',
              buffers: [
                {
                  ...{ arrayStride: 4 * EACH, stepMode: 'instance' },
                  attributes: [0, 1, 2].map((n) => ({ shaderLocation: n, offset: 16 * n, format: 'float32x4' })),
                },
              ],
            },
            fragment: { module, entryPoint: 'halo_fs', targets: [{ format, blend: LAID.over }] },
            primitive: { topology: 'triangle-strip' },
            depthStencil: depth.blended,
          }),
        );
        stats.pipelineBuilds++;
      }),
    );
    return pipelines;
  }
  let pipelines = await drawing(programs);

  function lay() {
    if (buffer) gpu.free(buffer);
    buffer = null;
    if (!land || all.length === 0) return;
    const { height, eye } = land;
    values = Float32Array.from(
      all.flatMap((r) => [
        ...[r.x, height(r.x, -r.z) - eye, -r.z, 1],
        ...[r.height, r.width, programAt(programs, r.program), formChance(r.number)],
        ...[...r.colour, SPOTS],
      ]),
    );
    const usage = GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST;
    buffer = gpu.buffer({ label: 'Arising halos', size: values.byteLength, usage });
    device.queue.writeBuffer(buffer, 0, values);
  }
  return {
    name: 'halos',
    prepare() {
      if (!buffer) return;
      // (a rock that is becoming something takes its light with it)
      let changed = false;
      for (const [i, r] of all.entries()) {
        const here = 1 - layer('rocks').left(r);
        if (values[EACH * i + 3] === Math.fround(here)) continue;
        values[EACH * i + 3] = here;
        changed = true;
      }
      if (changed) device.queue.writeBuffer(buffer, 0, values);
    },
    /** @param {GPURenderPassEncoder} pass @param {GPUTextureFormat} format */
    blended(pass, format) {
      if (!buffer || !land) return;
      pass.setPipeline(/** @type {GPURenderPipeline} */ (pipelines.get(format)));
      pass.setBindGroup(0, group);
      pass.setVertexBuffer(0, buffer);
      for (const [i, r] of all.entries()) {
        const top = land.height(r.x, -r.z) - land.eye + r.height;
        if (!land.hides(r.x, -r.z, r.width / 2, top)) pass.draw(4, 1, 0, i);
      }
    },
    /** Light these too, in place of those added before. @param {any[]} added */
    async add(added) {
      const more = withMore(programs, glowing(added));
      if (more !== programs) pipelines = await drawing(more);
      programs = more;
      all = [...authored, ...glowing(added)];
      lay();
    },
    /** @param {import('./ground.js').Ground} now */
    setLand(now) {
      land = now;
      lay();
    },
    destroy() {
      if (buffer) gpu.free(buffer);
    },
  };
}
