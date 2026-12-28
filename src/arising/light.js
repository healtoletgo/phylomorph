import { smooth } from './curves.js';
import { DEPTH } from './depth.js';
import { allocator } from './gpu.js';
import { createLattice } from './noise.js';
import { RING_NUMBERS } from './ring.js';

/**
 * What stands on the land and is drawn over the picture, in the picture's own pass, tested against its depth.
 * `surface` is drawn first, on the land and the sea themselves, before the grass: it tests and writes no depth, so what
 * stands there is tested against the ground under it (depth.js).
 * `solid` writes depth. `blended` is drawn after every layer's solid part, premultiplied, and writes none.
 * `under` gives somewhere else to draw the whole picture, or null, and `over` then lays it on the page (look.js).
 * `shade` draws the share of the sun it leaves the ground into the shadow map (shadow.js), whose own bind group is set.
 * `reads` says whether it reads the depth of what is solid in this picture, which costs a pass of its own; `onSolids` is
 * then drawn over what is solid, before anything is blended.
 * `prepare` is called before the picture's pass, for what a layer makes anew each picture.
 * `wanted` says that it now lies over all that stands there: while it does nothing is live, for that would not be under it.
 * `live` says that it moves by itself and costs little: where the world is kept (turning.js) it is drawn over it at every screen.
 * Such a layer asks its context for `group` whenever it draws: it is the screen's own then.
 * `sways` says that what is solid of it goes with the wind, apart from the land.
 * `lights` says that what it blends is light on whatever is there, and so on each picture of a world kept in several.
 * `moving` says whether it changes by itself now, so that a view without any land needs pictures; none: it does not.
 * `rows` are those of the picture being drawn, where it is a part (parts.js): what cannot show in them need not be drawn.
 * `setLand` is given the land (ground.js), the same one for every layer, each time it changes.
 * `kept` moves what is its own of a kept picture, at every screen (water-kept.js).
 * @typedef {{surface?: (pass: GPURenderPassEncoder, format: GPUTextureFormat) => void,
 *   solid?: (pass: GPURenderPassEncoder, format: GPUTextureFormat, rows?: number[]) => void,
 *   blended?: (pass: GPURenderPassEncoder, format: GPUTextureFormat, rows?: number[]) => void, everywhere?: boolean, lights?: boolean, sways?: boolean, live?: boolean,
 *   reads?: () => boolean, onSolids?: (pass: GPURenderPassEncoder, format: GPUTextureFormat) => void,
 *   wanted?: () => boolean, under?: (width: number, height: number, format: GPUTextureFormat) => GPUTextureView | null,
 *   over?: (encoder: GPUCommandEncoder, to: GPUTextureView, format: GPUTextureFormat,
 *     timestampWrites?: GPURenderPassTimestampWrites) => void,
 *   shade?: (pass: GPURenderPassEncoder) => void, prepare?: (encoder: GPUCommandEncoder) => void,
 *   kept?: ReturnType<typeof import('./water-kept.js').createKept> & {time: () => number | null,
 *     group: () => GPUBindGroup | null, move: (encoder: GPUCommandEncoder, t: number) => void},
 *   moving?: () => boolean, setLand?: (land: import('./ground.js').Ground) => void, destroy: () => void}} Layer
 */
/** how high the sun is, in a picture's values (light.wgsl): the upward part of the way to it, 1 overhead, under 0 when it is
 * down @param {ArrayLike<number>} values */
export const sunUp = (values) => /** @type {number} */ (values[21]);
/** how high the moon is, the same @param {ArrayLike<number>} values */
export const moonUp = (values) => /** @type {number} */ (values[41]);
/** the season's own numbers in a picture's values (season.rs): the grass's colour; the snow, the leaves out, turned and
 * young; the flowers, the growth, the grass's height (between them lie the mist and the sun's disc)
 * @param {Float32Array} values */
export const seasonIn = (values) => [...values.subarray(28, 31), ...values.subarray(32, 39)];
/** the scene's clock as this picture has it, seconds @param {ArrayLike<number>} values */
export const clockIn = (values) => /** @type {number} */ (values[17]);
/** how full the breath of the scene is, 0 to 1 (breath.js) @param {ArrayLike<number>} values */
export const breathIn = (values) => /** @type {number} */ (values[45]);
/** how dark it is, 0 to 1, for what shines by itself: full a little after sunset (the stars and the meteors wait for more,
 * night.js) @param {ArrayLike<number>} values */
export const darkness = (values) => 1 - smooth(-0.06, 0.1, sunUp(values));
/**
 * What a layer is made with. `code` goes before its own WGSL (light.wgsl: lightOn, weathered, shown, windAt, clipOf;
 * shadow.wgsl: landPast, groundPast; cover.wgsl: coverAt);
 * `layout` and `group` are bind group 0, which it holds; a layer's own resources are group 1. `pictureValues()` is
 * what the kernel worked out for this picture (rows of four: forward, right and up per pixel, the centre and the lens, then
 * the clock, the ways to the sun and to the light, the season and the moon: light.wgsl says each). `hits()` is where
 * each pixel's ray meets the land or the sea (hits.js), a new view when the picture's size changes. `solids()` is the depth of
 * what is solid, the land with it, in a picture whose layer said it `reads` it, and null else. `ring` is the ring of light
 * that runs out from a touch (ring.js). `lattice` is the noise
 * the soft things read (noise.js, LUMP).
 * @typedef {{device: GPUDevice, code: string, layout: GPUBindGroupLayout, group: GPUBindGroup,
 *   formats: GPUTextureFormat[], depth: typeof DEPTH, shade: import('./shadow.js').ShadeContext, stats: any, pictureValues: () => Float32Array,
 *   hits: () => GPUTextureView | null, solids: () => GPUTextureView | null, ring: GPUBuffer, lattice: {view: GPUTextureView, filter: GPUSampler}}} LayerContext
 */

/** where in the first of the light's buffers the part's top row is (parts.js) */
const TOP = 4 * (11 * 4 + 2);
/** The light, the lens and the wind the layers share: one bind group, filled once a picture. */
export function createLight(device, { code, lengths }, grid, shadow, cover, stirs, { hits, solids }, formats, stats) {
  const gpu = allocator(device, stats);
  const VERTEX = GPUShaderStage.VERTEX;
  const COMPUTE = GPUShaderStage.COMPUTE;
  const EVERY = VERTEX | COMPUTE | GPUShaderStage.FRAGMENT;
  /** the view and the kernel's functions, one uniform block a binding (0, then from 2): as many as the code declares */
  const blocks = [...code.matchAll(/@group\(0\) @binding\((\d+)\) var<uniform>/g)]
    .map((m) => Number(m[1]))
    .sort((a, b) => a - b);
  const last = blocks[blocks.length - 1];
  const layout = device.createBindGroupLayout({
    label: 'Arising light',
    entries: [
      ...blocks.map((binding) => ({ binding, visibility: EVERY, buffer: {} })),
      { binding: 1, visibility: EVERY, buffer: { type: 'read-only-storage' } },
      { binding: last + 1, visibility: EVERY, texture: {} },
      { binding: last + 2, visibility: EVERY, sampler: {} },
      { binding: last + 3, visibility: EVERY, texture: {} },
      ...shadow.people.layout(EVERY),
      ...stirs.layout(EVERY),
    ],
  });
  if (lengths.length !== blocks.length)
    throw new Error(`Light: the shader declares ${blocks.length} value blocks, the kernel gives ${lengths.length}.`);
  /** One set of the values, with the bind group that has them. @param {any[]} stirring */
  const valued = (stirring) => {
    const buffers = Array.from(lengths, (n) =>
      gpu.buffer({ label: 'Arising light', size: n * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
    );
    const group = device.createBindGroup({
      layout,
      entries: [
        ...blocks.map((binding, i) => ({ binding, resource: { buffer: buffers[i] } })),
        { binding: 1, resource: { buffer: grid } },
        { binding: last + 1, resource: shadow.view },
        { binding: last + 2, resource: shadow.filter },
        { binding: last + 3, resource: cover.map },
        ...shadow.people.entries,
        ...stirring,
      ],
    });
    let held = new Float32Array(lengths[0]);
    const write = (/** @type {Float32Array} */ values) => {
      held = values.slice(0, lengths[0]);
      let at = 0;
      for (const [i, n] of lengths.entries()) {
        device.queue.writeBuffer(buffers[i], 0, values, at, n);
        at += n;
      }
    };
    return { group, write, buffers, held: () => held };
  };
  const own = valued(stirs.entries);
  /** whose values what is drawn now reads */
  let force = own;
  const lattice = createLattice(gpu, device);
  const { UNIFORM, COPY_DST } = GPUBufferUsage;
  const ring = gpu.buffer({ label: 'Arising ring', size: 4 * RING_NUMBERS, usage: UNIFORM | COPY_DST });
  /** @type {LayerContext} */
  const context = {
    device,
    code,
    layout,
    get group() {
      return force.group;
    },
    formats,
    depth: DEPTH,
    shade: shadow.context,
    stats,
    pictureValues: () => force.held(),
    hits,
    solids,
    ring,
    lattice,
  };
  return {
    context,
    set: own.write,
    /** The part of the picture being drawn begins at this row (parts.js): light.wgsl's `pictureAt`, in the picture's own
     * values only, so that what is drawn on the screen meanwhile has none. @param {number} rows */
    top(rows) {
      device.queue.writeBuffer(own.buffers[0], TOP, new Float32Array([rows]));
    },
    /** The same, in the commands' own turn. @param {GPUCommandEncoder} encoder @param {GPUBuffer} from a row, as a float
     * @param {number} at */
    topFrom(encoder, from, at) {
      encoder.copyBufferToBuffer(from, at, own.buffers[0], TOP, 4);
    },
    valued,
    /** Does something with other values in force than the picture's own. @param {ReturnType<typeof valued>} one @param {() => void} doing */
    using(one, doing) {
      const before = force;
      force = one;
      try {
        doing();
      } finally {
        force = before;
      }
    },
    destroy() {
      for (const made of [...own.buffers, ring, lattice.texture]) gpu.free(made);
    },
  };
}
