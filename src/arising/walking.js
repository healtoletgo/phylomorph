import { allocator, compileWGSL } from './gpu.js';
import { ground } from './ground.js';
import { project } from './lens.js';
import { clearance, columns, rings } from './radial.js';

// Footfalls: prints of light laid one after another, left and right, on the land before the Eye. Each is light and not a
// thing: it is added to what is there, warm by day and by night, and it goes out after a while.
const FIRST = 4; // metres before the Eye to the first
const STRIDE = 0.66;
const ASIDE = 0.16; // metres each foot is from the middle of the way
const COMES = 0.5; // seconds to come, to stay, and to go
const STAYS = 7;
const GOES = 2.5;
const REACH = 0.55; // metres its light goes
const ROW = 8; // numbers a print: its place from the Eye, its share; the way it points, which foot, how dark it is
const rad = Math.PI / 180;

const PRINTS = /* wgsl */ `
@group(1) @binding(0) var ground: texture_2d<f32>;
struct Print { @builtin(position) clip: vec4f, @location(0) @interpolate(flat) at: vec4f, @location(1) @interpolate(flat) how: vec4f }
@vertex fn print_vs(@builtin(vertex_index) i: u32, @location(0) at: vec4f, @location(1) how: vec4f) -> Print {
  let corner = vec2f(f32(i & 1u), f32(i >> 1u)) * 2.0 - 1.0;
  let away = length(at.xyz);
  let here = clipOf(at.xyz);
  let front = clipOf(at.xyz * max(1.0 - ${REACH} / away, 0.1));
  let wide = 1.6 * ${REACH} / (pixelSize() * away) / view[3].xy;
  return Print(vec4f(here.xy + corner * wide * here.w, front.z / front.w * here.w, here.w), at, how);
}
fn oval(p: vec2f, middle: vec2f, size: vec2f) -> f32 {
  let q = (p - middle) / size;
  return exp(-1.4 * pow(dot(q, q), 2.0));
}
@fragment fn print_fs(s: Print) -> @location(0) vec4f {
  let far = abs(textureLoad(ground, vec2i(s.clip.xy), 0).x);
  if far == 0.0 { return vec4f(0.0); }
  let off = rayOf(s.clip.xy) * far - s.at.xyz;
  // along the foot and across it, on the ground
  // (a little over life size)
  let p = vec2f(dot(off.xz, s.how.xy), dot(off.xz, vec2f(s.how.y, -s.how.x)) * s.how.z) / 1.5;
  let foot = max(max(oval(p, vec2f(0.07, -0.008), vec2f(0.085, 0.052)), oval(p, vec2f(-0.085, 0.004), vec2f(0.055, 0.036))),
    0.85 * oval(p, vec2f(-0.01, 0.014), vec2f(0.09, 0.03)));
  let round_ = exp(-9.0 * dot(off, off) / (${REACH} * ${REACH}) * 0.8);
  let lit = (foot + 0.16 * round_) * s.at.w;
  return vec4f(vec3f(1.0, 0.82, 0.52) * lit * mix(0.42, 0.62, s.how.w), 0.0);
}`;

const ease = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/**
 * @param {import('./light.js').LayerContext} context
 * @param {{rocks: {x: number, z: number, width: number}[], levels: Float32Array, still: () => boolean}} given `rocks` as things.json
 *   has them, `levels` the river's (water-store.js)
 */
export async function createWalking(context, { rocks, levels, still }) {
  const { device, code, layout, group, formats, depth, stats, view, hits } = context;
  const gpu = allocator(device, stats);
  const own = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } }],
  });
  const module = await compileWGSL(device, 'Arising walking', code + PRINTS);
  const light = /** @type {const} */ ({ srcFactor: 'one', dstFactor: 'one' });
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
      label: `Arising walking ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
      vertex: { module, entryPoint: 'print_vs', buffers: [rows] },
      fragment: { module, entryPoint: 'print_fs', targets: [{ format, blend: { color: light, alpha: light } }] },
      primitive: { topology: 'triangle-strip' },
      depthStencil: depth.blended,
    });
    pipelines.set(format, pipeline);
    stats.pipelineBuilds++;
  }
  let land = /** @type {import('./ground.js').Ground|null} */ (null);
  /** @type {{at: number[], way: number[], side: number, falls: number}[]} each print, and when it falls: seconds from the first */
  let prints = [];
  /** the walk they are of @type {{time: import('./time.js').Time, alone: (work: () => void) => void}|null} */
  let now = null;
  let began = 0;
  let long = 0;
  /** when it was let go, seconds (Infinity: it was not) */
  let gone = Infinity;
  let held = /** @type {GPUBuffer|null} */ (null);
  let bound = /** @type {GPUBindGroup|null} */ (null);
  let seen = /** @type {GPUTextureView|null} */ (null);
  /** the share of a print that is lit */
  function lit({ falls }, at) {
    const t = at - began;
    if (still()) return Number(at < gone && t < long);
    const last = 1 - ease((at - gone) / 1.2);
    return ease((t - falls) / COMES) * (1 - ease((t - falls - COMES - STAYS) / GOES)) * last;
  }
  function end() {
    prints = [];
    now = null;
  }
  function prepare() {
    if (!now || !held) return;
    const at = now.time.now();
    if (at - began > long || at > gone + 1.2) return end();
    const picture = hits();
    if (picture && picture !== seen) {
      seen = picture;
      bound = device.createBindGroup({ layout: own, entries: [{ binding: 0, resource: picture }] });
    }
    const dark = 1 - ease((view()[21] + 0.08) / 0.2);
    const values = prints.flatMap((one) => [...one.at, lit(one, at), ...one.way, one.side, dark]);
    device.queue.writeBuffer(held, 0, Float32Array.from(values));
  }
  return {
    name: 'walking',
    /** what one takes when it begins (processes.js) */
    ...{ needs: ['steps'], uses: [] },
    prepare: () => now?.alone(prepare),
    blended(pass, format) {
      if (!prints.length || !held || !bound) return;
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bound);
      pass.setVertexBuffer(0, held);
      pass.draw(4, prints.length);
    },
    setTerrain(packed) {
      land = ground(packed.slice(0, columns * (rings + 1)), packed[0] + clearance, levels);
    },
    destroy() {
      if (held) gpu.free(held);
    },
    /** Walk along the bearing of `gaze`. @param {{count: number, interval: number}} of @param {any} _view
     * @param {{yaw: number, pitch: number, fov: number}} gaze @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing | {hidden: string}} */
    begin({ count, interval }, _view, gaze, { time, alone }) {
      if (!land) throw new Error('Walking: set the terrain (setTerrain) before it starts.');
      const { height, water, eye } = land;
      const way = [Math.sin(gaze.yaw * rad), Math.cos(gaze.yaw * rad)];
      // (a long rock's end is farther out than half its width: rocks.js)
      const inRock = (east, north) => rocks.some((r) => Math.hypot(east - r.x, north + r.z) < 0.62 * r.width + 0.1);
      const steps = Array.from({ length: count }, (_, i) => {
        const [on, side] = [FIRST + i * STRIDE, i % 2 ? 1 : -1];
        const east = way[0] * on + way[1] * ASIDE * side;
        const north = way[1] * on - way[0] * ASIDE * side;
        return { east, north, side, falls: i * interval };
      });
      const dry = steps.filter(({ east, north }) => height(east, north) > water(east, north) && !inRock(east, north));
      if (!dry.length) return { hidden: 'There is no ground to walk on that way.' };
      prints = dry.map(({ east, north, side, falls }) => ({
        ...{ at: [east, height(east, north) - eye + 0.02, north], way },
        ...{ side, falls },
      }));
      const size = 4 * ROW * prints.length;
      if (!held || held.size < size) {
        if (held) gpu.free(held);
        const { VERTEX, COPY_DST } = GPUBufferUsage;
        held = gpu.buffer({ label: 'Arising footprints', size, usage: VERTEX | COPY_DST });
      }
      const mine = { time, alone };
      now = mine;
      began = time.now();
      long = (count - 1) * interval + COMES + STAYS + GOES;
      gone = Infinity;
      const middle = prints[Math.floor(prints.length / 2)].at;
      const pitch = Math.atan2(middle[1], Math.hypot(middle[0], middle[2])) / rad + 5;
      return {
        gaze: { yaw: gaze.yaw, pitch, fov: Math.max(46, gaze.fov) },
        moving: () => now === mine,
        progress: () => `step ${Math.min(count, Math.floor((time.now() - began) / interval) + 1)} of ${count}`,
        /** (they are put out early) */
        stop() {
          if (now === mine && gone === Infinity) gone = time.now();
        },
        end: () => now === mine && end(),
        /** Whether a point of the picture is on a print that is lit; `finger` is its least reach, pixels. */
        find: (v, w, h, x, y, finger) =>
          now === mine &&
          prints.some((one) => {
            const place = /** @type {[number, number, number]} */ (one.at);
            const at = lit(one, time.now()) > 0.1 && project(v, place, w, h);
            return at && Math.hypot(x - at[0], y - at[1]) < finger;
          }),
      };
    },
    /** Whether one is going on. */
    moving: () => now !== null,
  };
}
