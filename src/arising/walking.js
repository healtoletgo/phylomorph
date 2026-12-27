import { ease } from './curves.js';
import { allocator, compileWGSL } from './gpu.js';
import { project } from './lens.js';
import { darkness } from './light.js';

// What plays `footprints`: prints of light laid one after another, left and right, on the land before the Eye. Each is light and not a
// thing: it is added to what is there, warm by day and by night, and it goes out after a while, though its score is over. Where each
// falls, and when, follows from its number alone (meta/design/leaves-made-of-less.md).
const FIRST = 4; // metres before the Eye to the first
const STRIDE = 0.66;
const ASIDE = 0.16; // metres each foot is from the middle of the way
const COMES = 0.5; // seconds to come, to stay, and to go
const STAYS = 7;
const GOES = 2.5;
const EARLY = 1.2; // seconds to go out, let go early
const FAR = 120; // the most that are laid in one walk: the last are some 80 m away, and hardly seen
const SEEN = 12; // the view is of the middle of so many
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

/** @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene */
export async function createWalking(context, { things: { rocks }, still }) {
  const { device, code, layout, group, formats, depth, stats, pictureValues, hits } = context;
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
  /** the walks going on, each by itself: one's prints still fade as the next begins @type {Set<ReturnType<typeof createWalk>>} */
  const walks = new Set();
  let bound = /** @type {GPUBindGroup|null} */ (null);
  let seen = /** @type {GPUTextureView|null} */ (null);
  /** what the prints are laid on, as the picture now has it */
  function onLand() {
    const picture = hits();
    if (!picture || picture === seen) return;
    seen = picture;
    bound = device.createBindGroup({ layout: own, entries: [{ binding: 0, resource: picture }] });
  }

  /** One walk. @param {{at: number[], way: number[], side: number, falls: number}[]} prints each, and when it falls: seconds from the first
   * @param {number} until when no more fall @param {import('./processes.js').With} with_ */
  function createWalk(prints, until, { time, alone }) {
    const { VERTEX, COPY_DST } = GPUBufferUsage;
    const held = gpu.buffer({
      ...{ label: 'Arising footprints', size: 4 * ROW * prints.length, usage: VERTEX | COPY_DST },
    });
    const long = /** @type {{falls: number}} */ (prints.at(-1)).falls + COMES + STAYS + GOES;
    /** when it was let go early, seconds (Infinity: it was not) */
    let gone = Infinity;
    let shown = 0;
    /** the share of a print that is lit */
    function lit(/** @type {{falls: number}} */ { falls }, /** @type {number} */ t) {
      if (still()) return Number(t < gone && t < Math.min(until, long));
      const last = 1 - ease((t - gone) / EARLY);
      return ease((t - falls) / COMES) * (1 - ease((t - falls - COMES - STAYS) / GOES)) * last;
    }
    function end() {
      if (walks.delete(one)) gpu.free(held);
    }
    function step() {
      const t = time.now();
      if (t > gone + EARLY || t > long) return end();
      const dark = darkness(pictureValues());
      const rows_ = prints.flatMap((print) => {
        const share = lit(print, t);
        return share > 0 ? [[...print.at, share, ...print.way, print.side, dark]] : [];
      });
      shown = rows_.length;
      if (shown) device.queue.writeBuffer(held, 0, Float32Array.from(rows_.flat()));
      return undefined;
    }
    const one = {
      prepare: () => alone(step),
      /** @param {GPURenderPassEncoder} pass */
      draw(pass) {
        if (!shown) return;
        pass.setVertexBuffer(0, held);
        pass.draw(4, shown);
      },
      moves: () => !time.paused(),
      end,
      /** (they are put out early) */
      stop() {
        if (gone === Infinity) gone = time.now();
      },
      /** Whether a point of the picture is on a print that is lit; `finger` is its least reach, pixels. */
      find: (v, w, h, x, y, finger) =>
        walks.has(one) &&
        prints.some((print) => {
          const place = /** @type {[number, number, number]} */ (print.at);
          const at = lit(print, time.now()) > 0.1 && project(v, place, w, h);
          return at && Math.hypot(x - at[0], y - at[1]) < finger;
        }),
    };
    return one;
  }
  return {
    name: 'footprints',
    /** what one takes when it begins (processes.js) */
    ...{ needs: ['steps'], uses: ['view'], rings: true },
    prepare() {
      if (walks.size) onLand();
      for (const one of walks) one.prepare();
    },
    blended(pass, format) {
      if (!walks.size || !bound) return;
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bound);
      for (const one of walks) one.draw(pass);
    },
    setLand(given) {
      land = given;
    },
    destroy() {
      for (const one of walks) one.end();
    },
    /** Walk along the bearing of `view`. @param {{interval: number}} of @param {any} _state
     * @param {{pan: number, tilt: number, fov: number}} view @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing | {hidden: string}} */
    begin({ interval }, _state, view, with_) {
      if (!land) throw new Error('Footprints: set the land (setLand) before they start.');
      const { height, water, eye } = land;
      const { time, until = Infinity } = with_;
      /** how many fall before their score is over (a thousandth of one is no step) */
      const count = Math.max(1, Math.ceil(until / interval - 0.001));
      const way = [Math.sin(view.pan * rad), Math.cos(view.pan * rad)];
      // (a long rock's end is farther out than half its width: rocks.js)
      const inRock = (east, north) => rocks.some((r) => Math.hypot(east - r.x, north + r.z) < 0.62 * r.width + 0.1);
      const prints = Array.from({ length: Math.min(count, FAR) }, (_, i) => {
        const [on, side] = [FIRST + i * STRIDE, i % 2 ? 1 : -1];
        const east = way[0] * on + way[1] * ASIDE * side;
        const north = way[1] * on - way[0] * ASIDE * side;
        return { east, north, side, falls: i * interval };
      })
        .filter(({ east, north }) => height(east, north) > water(east, north) && !inRock(east, north))
        .map(({ east, north, side, falls }) => ({
          ...{ at: [east, height(east, north) - eye + 0.02, north], way },
          ...{ side, falls },
        }));
      if (!prints.length) return { hidden: 'There is no ground to walk on that way.' };
      const walk = createWalk(prints, until, with_);
      walks.add(walk);
      const middle = prints[Math.floor(Math.min(SEEN, prints.length) / 2)].at;
      const tilt = Math.atan2(middle[1], Math.hypot(middle[0], middle[2])) / rad + 5;
      const at = () => Math.min(count, Math.floor(time.now() / interval) + 1);
      return {
        view: { pan: view.pan, tilt, fov: Math.max(46, view.fov) },
        ...(count > FAR && { passed: `The footprints go out of sight after ${FAR}.` }),
        moving: () => walks.has(walk),
        progress: () => (count === Infinity ? `step ${at()}` : `step ${at()} of ${count}`),
        ...{ stop: walk.stop, end: walk.end, find: walk.find },
        // (their score is over: those laid go out by themselves)
        finish() {},
      };
    },
    /** Whether one is going on. */
    moving: () => [...walks].some((one) => one.moves()),
  };
}
