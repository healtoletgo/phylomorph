// @ts-check
// A kept picture made a part at a time, each part in small textures of its own. A phone's chip fetches the whole of a target
// and puts it back for every pass, however little the pass draws (the A14, about 5 ms a piece on the whole picture). The
// whole view is placed in a part by a viewport moved up by the part's top, so what a shader reads at its pixel's place in
// the picture adds that top: `top` says it to the land and its depth (below), light.wgsl's `pictureAt` to the layers.
// Colours are copied into the picture part by part. Depths can only be copied whole, so they are laid into the full ones at
// the end. (meta/design/free.md, step 4)
import { FORMAT } from './depth.js';
import { allocator, compileWGSL } from './gpu.js';

const { GPUTextureUsage, GPUBufferUsage } = /** @type {any} */ (globalThis);
/** how many parts a picture is cut into, each the picture's whole width */
export const PARTS = 8;

const LAY = /* wgsl */ `
@group(0) @binding(0) var part: texture_depth_2d;
struct Laid { @builtin(position) at: vec4f, @location(0) @interpolate(flat) which: u32 }
@vertex fn whole(@builtin(vertex_index) i: u32, @builtin(instance_index) which: u32) -> Laid {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return Laid(vec4f(xy[i], 0, 1), which);
}
@fragment fn lay_fs(l: Laid) -> @builtin(frag_depth) f32 {
  return textureLoad(part, vec2u(l.at.xy) - vec2u(0, l.which * textureDimensions(part).y), 0);
}`;

/**
 * @typedef {{top: number, rows: number, depth: GPUTexture, grown: GPUTexture, final: GPUTexture}} Part its place in the
 *   picture, and its depths: of the floor and what is solid; with the grass; with all that is solid
 * @typedef {{width: number, height: number, high: number, land: GPUTexture, grass: GPUTexture, leaves: GPUTexture,
 *   parts: Part[]}} Parts the colours are one set for every part, `high` rows of them
 */

/** @param {GPUDevice} device @param {GPUTextureFormat} format */
export async function createParts(device, format, stats) {
  const gpu = allocator(device, stats);
  const module = await compileWGSL(device, 'Arising part', LAY);
  const lay = await device.createRenderPipelineAsync({
    label: 'Arising part depth, laid',
    layout: 'auto',
    vertex: { module, entryPoint: 'whole' },
    fragment: { module, entryPoint: 'lay_fs', targets: [] },
    depthStencil: { format: FORMAT, depthWriteEnabled: true, depthCompare: 'always' },
  });
  stats.pipelineBuilds++;
  /** where the part being drawn begins in the picture: x, 0; y, its top row */
  const top = gpu.buffer({ label: 'Arising part', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  let held = /** @type {Parts | null} */ (null);
  const free = () => {
    if (!held) return;
    for (const one of [held.land, held.grass, held.leaves]) gpu.free(one);
    for (const part of held.parts) for (const one of [part.depth, part.grown, part.final]) gpu.free(one);
    held = null;
  };
  /** @param {number} width @param {number} height @returns {Parts} */
  function room(width, height) {
    if (held?.width === width && held.height === height) return held;
    free();
    // (even: a chip reads a picture's detail from pixels two by two, and those must be the same two as in the whole)
    const high = 2 * Math.ceil(height / (2 * PARTS));
    const { RENDER_ATTACHMENT, TEXTURE_BINDING, COPY_SRC, COPY_DST } = GPUTextureUsage;
    const colour = () =>
      gpu.texture({
        label: 'Arising part',
        size: [width, high],
        format,
        usage: RENDER_ATTACHMENT | COPY_SRC,
      });
    const deep = () =>
      gpu.texture({
        label: 'Arising part depth',
        size: [width, high],
        format: FORMAT,
        usage: RENDER_ATTACHMENT | TEXTURE_BINDING | COPY_SRC | COPY_DST,
      });
    const parts = [];
    for (let at = 0; at < height; at += high)
      parts.push({ top: at, rows: Math.min(high, height - at), depth: deep(), grown: deep(), final: deep() });
    held = { width, height, high, land: colour(), grass: colour(), leaves: colour(), parts };
    const rows = new Float32Array(PARTS + 1);
    rows.set(parts.map((part) => part.top));
    device.queue.writeBuffer(rowsAt, 0, rows);
    return held;
  }
  /** where each part begins, and after the last the top again */
  const rowsAt = gpu.buffer({
    label: "Arising parts' rows",
    size: 4 * (PARTS + 1),
    usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
  });
  /** Lays one of the parts' depths into the whole picture's. @param {GPUCommandEncoder} encoder @param {Parts} of
   * @param {'depth' | 'grown' | 'final'} which @param {GPUTexture} to */
  function layDepth(encoder, of, which, to) {
    const pass = encoder.beginRenderPass({
      colorAttachments: [],
      depthStencilAttachment: {
        ...{ view: to.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
      },
    });
    pass.setPipeline(lay);
    for (const [i, part] of of.parts.entries()) {
      const entries = [{ binding: 0, resource: part[which].createView() }];
      pass.setScissorRect(0, part.top, of.width, part.rows);
      pass.setBindGroup(0, device.createBindGroup({ layout: lay.getBindGroupLayout(0), entries }));
      pass.draw(3, 1, 0, i);
    }
    pass.end();
  }
  /** A kept picture, part by part and then put together, step by step (piece.js). `draw` draws one part, into `of`'s colours.
   * @param {Parts} of @param {import('./swayed.js').Kept} kept @param {{open: () => GPUCommandEncoder, light: any,
   *   depthFor: (name: string, width: number, height: number) => GPUTexture, step: import('./piece.js').Step}} how
   * @param {(part: Part) => Generator<import('./piece.js').Piece>} draw */
  function* make(of, kept, { open, light, depthFor, step }, draw) {
    const { width, height } = of;
    /** says it in the commands themselves, in their turn: a piece may end one part and begin the next */
    const turns = (/** @type {number} */ i) => {
      const encoder = open();
      encoder.copyBufferToBuffer(rowsAt, 4 * i, top, 4, 4);
      light.topFrom(encoder, rowsAt, 4 * i);
    };
    let done = false;
    try {
      for (const [at, one] of of.parts.entries()) {
        turns(at);
        yield* draw(one);
        yield* step('a part, put in its place', () => {
          for (const [i, from] of [of.land, of.grass, of.leaves].entries()) {
            const into = { texture: kept.textures[i], origin: [0, one.top] };
            open().copyTextureToTexture({ texture: from }, into, [width, one.rows]);
          }
        });
      }
      turns(of.parts.length);
      done = true;
    } finally {
      // (a picture let go half way, with nothing left to give to the chip: all else is drawn from the top. Never of one that
      // is done, for this comes before the commands not yet given, and the last part's mist was lit as if at the top)
      if (!done) {
        device.queue.writeBuffer(top, 4, new Float32Array([0]));
        light.top(0);
      }
    }
    const [depth, grown] = [depthFor('picture', width, height), depthFor('mask', width, height)];
    yield* step("the parts' depth", () => layDepth(open(), of, 'depth', depth), 1);
    yield* step("the parts' depth with grass", () => layDepth(open(), of, 'grown', grown), 1);
    yield* step('what the wind moves', () => kept.stands(open(), light.context.group, depth, grown));
    yield* step("the parts' depth, whole", () => layDepth(open(), of, 'final', kept.depth), 1);
  }
  return {
    top,
    room,
    make,
    destroy() {
      free();
      gpu.free(top);
      gpu.free(rowsAt);
    },
  };
}
