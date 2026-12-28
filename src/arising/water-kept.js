// @ts-check
// The water of a kept picture, moved at every screen (turning.js). With the picture, each of its water pixels leaves the slope
// it was drawn with, and every fourth how its colour answers to a tilt (water-wgsl.js, KEPT). At a screen the slope now is
// found from the same wave pictures at the clock of now, and the colour changed by the difference. The waves, their ripples and
// the current's streaks of slope move; foam, the web of light on the bed, what is painted to move there, and what is mirrored
// stand until the next picture.
import { allocator, compileWGSL } from './gpu.js';
import { CREST } from './regions.js';
import { EVERY, KEPT, SURFACE, WET } from './water-wgsl.js';

const { GPUBufferUsage, GPUTextureUsage, GPUShaderStage, GPUMapMode } = /** @type {any} */ (globalThis);

/** the most bands a picture is cut into (turning.js) */
export const MOST_BANDS = 32;

/** What the screen reads of the water, at the numbers SLOPES has them. @param {GPUDevice} device */
export function movingLayout(device) {
  const visibility = GPUShaderStage.FRAGMENT;
  return device.createBindGroupLayout({
    label: 'Arising water, on the screen',
    entries: [
      { binding: 0, visibility, texture: { sampleType: 'unfilterable-float' } },
      { binding: 2, visibility, sampler: {} },
      { binding: 3, visibility, texture: { viewDimension: '2d-array' } },
      { binding: 4, visibility, texture: { viewDimension: '2d-array' } },
      { binding: 5, visibility, sampler: {} },
      { binding: 6, visibility, buffer: {} },
    ],
  });
}

/** @param {GPUDevice} device @param {[GPUTextureView, GPUSampler, GPUTextureView, GPUTextureView, GPUSampler, GPUBuffer]} read
 * in the order of their bindings */
export function movingGroup(device, [store, smoothly, placed, waves, repeating, uniform]) {
  return device.createBindGroup({
    layout: movingLayout(device),
    entries: [
      { binding: 0, resource: store },
      { binding: 2, resource: smoothly },
      { binding: 3, resource: placed },
      { binding: 4, resource: waves },
      { binding: 5, resource: repeating },
      { binding: 6, resource: { buffer: uniform } },
    ],
  });
}

/** For a screen with no water to move: nothing it reads is ever looked at. @param {GPUDevice} device
 * @param {ReturnType<typeof allocator>} gpu */
export function noWater(device, gpu) {
  const usage = GPUTextureUsage.TEXTURE_BINDING;
  const one = gpu.texture({ label: 'Arising no water', size: [1, 1], format: 'rgba32float', usage });
  const many = gpu.texture({ label: 'Arising no water', size: [1, 1, 2], format: 'rgba16float', usage });
  const array = many.createView({ dimension: '2d-array' });
  const uniform = gpu.buffer({ label: 'Arising no water', size: 96, usage: GPUBufferUsage.UNIFORM });
  const plain = device.createSampler();
  return movingGroup(device, [one.createView(), plain, array, array, plain, uniform]);
}

/**
 * The passes that leave with a kept picture what moves its water. Their programs are built when first a picture is to be
 * kept, never at the opening.
 * @param {import('./light.js').LayerContext} context
 * @param {{surfaceLayout: GPUBindGroupLayout, hitsLayout: GPUBindGroupLayout,
 *   groups: () => {surface: GPUBindGroup, hits: GPUBindGroup} | null}} water what the water's own pass reads, once it is all there
 */
export function createKept(context, { surfaceLayout, hitsLayout, groups }) {
  const { device, code, layout, depth, stats } = context;
  let pipelines = /** @type {GPURenderPipeline[] | null} */ (null);
  let building = /** @type {Promise<void> | null} */ (null);
  const { QUERY_RESOLVE, COPY_SRC, COPY_DST, MAP_READ } = GPUBufferUsage;
  /** how many samples of each band are water */
  const queries = device.createQuerySet({ label: 'Arising water, kept', type: 'occlusion', count: MOST_BANDS });
  /** Asks whether a picture just given to the chip has any water: one with none costs its screens nothing for it. Until the
   * answer is there it is taken to have some. @param {import('./swayed.js').Kept} kept @param {number} count its bands */
  async function look(kept, count) {
    const asked = {};
    kept.asked = asked;
    const size = 8 * count;
    const found = device.createBuffer({ label: 'Arising water seen', size, usage: QUERY_RESOLVE | COPY_SRC });
    const back = device.createBuffer({ label: 'Arising water seen', size, usage: COPY_DST | MAP_READ });
    try {
      const encoder = device.createCommandEncoder({ label: 'Arising water seen' });
      encoder.resolveQuerySet(queries, 0, count, found, 0);
      encoder.copyBufferToBuffer(found, 0, back, 0, size);
      device.queue.submit([encoder.finish()]);
      stats.readbacks++;
      await back.mapAsync(GPUMapMode.READ);
      const any = new Uint32Array(back.getMappedRange()).some((n) => n > 0);
      // (its textures may hold another picture by now)
      if (kept.asked === asked) kept.watered = any;
    } finally {
      found.destroy();
      back.destroy();
    }
  }
  async function build() {
    const module = await compileWGSL(device, 'Arising water, kept', code + CREST + SURFACE() + KEPT());
    const of = device.createPipelineLayout({ bindGroupLayouts: [layout, surfaceLayout, hitsLayout] });
    const made = (/** @type {string} */ entryPoint, /** @type {number} */ targets, /** @type {any} */ deep) =>
      device.createRenderPipelineAsync({
        label: `Arising water, kept: ${entryPoint}`,
        layout: of,
        vertex: { module, entryPoint: 'water_vs' },
        fragment: { module, entryPoint, targets: Array(targets).fill({ format: WET }) },
        depthStencil: deep,
      });
    pipelines = await Promise.all([
      made('wet_fs', 1, { ...depth.behind, depthCompare: 'less-equal' }),
      made('answers_fs', 2, undefined),
    ]);
    stats.pipelineBuilds += 2;
  }
  return {
    build: () => (building ??= build()),
    free: () => queries.destroy(),
    /**
     * @param {{step: import('./piece.js').Step, open: () => GPUCommandEncoder, kept: import('./swayed.js').Kept,
     *   depth: GPUTexture, bands: (label: string, most?: number) => number[][], width: number}} how `depth`: of the floor and
     *   what is solid, as the water's own pass is tested against
     */
    *draw({ step, open, kept, depth: solid, bands, width }) {
      const read = pipelines && groups();
      kept.watered = !!read;
      kept.look = null;
      kept.asked = null;
      const two = [0, 1].map((baseArrayLayer) =>
        kept.answers.createView({ dimension: '2d', baseArrayLayer, arrayLayerCount: 1 }),
      );
      const passes = [
        { label: 'the water left for moving', to: [kept.wet.createView()], by: 1, deep: solid.createView() },
        { label: "the water's answers", to: two, by: EVERY, deep: null },
      ];
      for (const [which, { label, to, by, deep }] of passes.entries()) {
        const parts = bands(label);
        for (const [i, [from, high]] of parts.entries()) {
          const paint = () => {
            const pass = open().beginRenderPass({
              colorAttachments: to.map((view) => ({ view, loadOp: i ? 'load' : 'clear', storeOp: 'store' })),
              ...(deep && { depthStencilAttachment: { view: deep, depthReadOnly: true }, occlusionQuerySet: queries }),
            });
            // (cleared though nothing is drawn: a room used again has another picture's water in it)
            if (read) {
              const top = Math.floor(from / by);
              const end = Math.ceil((from + high) / by);
              pass.setScissorRect(0, top, Math.ceil(width / by), end - top);
              pass.setPipeline(/** @type {GPURenderPipeline[]} */ (pipelines)[which]);
              pass.setBindGroup(0, context.group);
              pass.setBindGroup(1, read.surface);
              pass.setBindGroup(2, read.hits);
              if (deep) pass.beginOcclusionQuery(i);
              pass.draw(3);
              if (deep) pass.endOcclusionQuery();
            }
            pass.end();
          };
          yield* step(label, paint, 1);
        }
        if (deep && read) kept.look = () => look(kept, parts.length);
      }
    },
  };
}

/**
 * The screen's own wave picture, at its own clock, made when first a kept picture is moved, and what a kept picture is
 * drawn and moved with.
 * @param {import('./light.js').LayerContext} context @param {ReturnType<typeof createKept>} passes
 * @param {{riverView: GPUTextureView, smoothly: GPUSampler, placed: GPUTextureView, repeating: GPUSampler,
 *   waveSet: () => {waves: GPUTexture, uniform: GPUBuffer, held: any[],
 *     make: (encoder: GPUCommandEncoder, t: number, air: number[]) => void}}} water
 * @param {{ready: () => boolean, air: () => number[]}} now whether the land has come, and the mean wind
 */
export function createScreen({ device }, passes, { riverView, smoothly, placed, repeating, waveSet }, now) {
  let own = /** @type {{set: ReturnType<typeof waveSet>, group: GPUBindGroup, at: number} | null} */ (null);
  return {
    build: passes.build,
    draw: passes.draw,
    /** the clock at which the screen's water stands; null: it has none */
    time: () => own?.at ?? null,
    group: () => own?.group ?? null,
    /** what it holds, to be freed with the water */
    held: () => own?.set.held ?? [],
    /** @param {GPUCommandEncoder} encoder @param {number} t */
    move(encoder, t) {
      if (!now.ready()) return;
      if (!own) {
        const set = waveSet();
        const waves = set.waves.createView({ dimension: '2d-array' });
        const group = movingGroup(device, [riverView, smoothly, placed, waves, repeating, set.uniform]);
        own = { set, group, at: Number.NaN };
      }
      if (own.at === t) return;
      own.at = t;
      own.set.make(encoder, t, now.air());
    },
  };
}
