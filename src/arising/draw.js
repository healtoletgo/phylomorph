import { createBlades } from './blades.js';
import { buildInTurns } from './builds.js';
import { createCover } from './cover.js';
import { createFloor, createMask, createReach, DEPTH, FORMAT } from './depth.js';
import { allocator, compileWGSL, readTexture } from './gpu.js';
import { ground } from './ground.js';
import { createHits } from './hits.js';
import { clockIn, createLight } from './light.js';
import { message } from './messages.js';
import { createParts, PARTS } from './parts.js';
import { createPiece } from './piece.js';
import { columns, eyeAt, rings } from './radial.js';
import { createShadow } from './shadow.js';
import { createStirs } from './stirs.js';
import { createSwayed } from './swayed.js';
import { createApart } from './turning.js';

/** A picture's rows in so many bands: the first of each, and how many. @param {number} height @param {number} many */
function rowsOf(height, many) {
  const from = Array.from({ length: many + 1 }, (_, i) => Math.round((i * height) / many));
  return from.slice(1).map((end, i) => [from[i], end - from[i]]);
}

/** The same pass, that says when it is told to draw. @param {any} pass @param {() => void} drew */
function counted(pass, drew) {
  for (const how of ['draw', 'drawIndexed', 'drawIndirect', 'drawIndexedIndirect']) {
    const does = pass[how].bind(pass);
    pass[how] = (/** @type {any[]} */ ...given) => {
      drew();
      does(...given);
    };
  }
  return pass;
}

/** the layers that are the sky's, which paper leaves as they are; and those it takes the place of (painting.js) */
const SKY = ['moons', 'night', 'clouds'];
const UNDER_PAINTING = ['mist', 'airborne', 'plants', 'water', 'rocks', 'stones', 'people', 'painting'];
/** the most bands that what stands in the picture is cut into: its corners are worked out again for each */
const PART_BANDS = 8;

/** ms between one asking for the graphics chip and the next */
const ASKS = [250, 500, 1000, 2000, 4000];
/** The graphics chip. Just after one has hung a browser starts its graphics anew and has none to give for a moment, and that is
 * when a scene that lost it opens again: so it is asked for more than once. @param {GPU} gpu */
async function adapterOf(gpu) {
  for (const wait of [...ASKS, 0]) {
    const adapter = await gpu.requestAdapter();
    if (adapter) return adapter;
    if (!wait) break;
    message(`The browser has no graphics chip to give now (WebGPU adapter). Asking again in ${wait / 1000} s.`);
    await new Promise((done) => setTimeout(done, wait));
  }
  throw new Error(
    `The browser gave no graphics chip (WebGPU adapter), asked ${ASKS.length + 1} times. If this page has worked here before, quit the browser and open it again.`,
  );
}

/** `landSpec`: the land and all that stands on it; without one the code draws the whole picture (design/live.js). With one, layers
 * can be made as soon as this is given, and nothing is drawn before `ready`: on a phone the picture's own programs take ten
 * seconds, and the layers' are built beside them. `beside` is begun when those programs are, and is given back.
 * @template T @param {{hits: string, values: Float32Array, format: string, gridBytes: number, blades: string,
 * light: {code: string, lengths: Uint32Array}, beside: (device: GPUDevice) => Promise<T>} | null} [landSpec] */
export async function createDraw(canvas, code, uniforms, fail = (error) => reportError(error), landSpec = null) {
  if (!navigator.gpu) throw new Error('Sky draw requires WebGPU.');
  const adapter = await adapterOf(navigator.gpu);
  const timestamp = adapter.features.has('timestamp-query');
  const device = await adapter.requestDevice({ requiredFeatures: timestamp ? ['timestamp-query'] : [] });
  const turns = buildInTurns(device);
  const { vendor, architecture, device: deviceName, description } = adapter.info ?? {};
  const info = { vendor, architecture, device: deviceName, description };
  device.addEventListener('uncapturederror', ({ error }) =>
    fail(new Error(error.message, { cause: error }), 'Rendering the scene'),
  );
  device.lost.then(({ reason, message: why }) => {
    if (reason !== 'destroyed')
      fail(new Error(`GPU device lost (${reason}). ${why} Reload the scene to reconnect.`), 'Rendering the scene');
  });
  try {
    const renderer = await setup(device, info, canvas, code, uniforms, landSpec, fail);
    renderer.stats.turns = turns;
    if (!landSpec) await renderer.ready;
    const { destroy } = renderer;
    // (added to, and not copied: a copy would read `bladeStats` once, now, before there is any grass)
    return Object.assign(renderer, {
      ...{ device, turns },
      destroy() {
        destroy();
        device.destroy();
      },
    });
  } catch (error) {
    device.destroy();
    throw error;
  }
}

// biome-ignore lint/complexity/noExcessiveLinesPerFunction: the renderer's pipelines, hits and blades are built together
async function setup(device, info, canvas, code, uniforms, landSpec, fail) {
  const stats = {
    adapter: info,
    uploadedBytes: 0,
    pipelineBuilds: 0,
    submissions: 0,
    readbacks: 0,
    liveAllocations: 0,
    bufferBytes: 0,
  };
  const gpu = allocator(device, stats);

  const context = canvas.getContext('webgpu');
  const format = navigator.gpu.getPreferredCanvasFormat();
  // (one format, the canvas's own: a pipeline for another takes a phone as long again to build)
  const formats = [format];
  // The pictures this renderer can show: the one it was made with, and a bench's variants (addPicture), each a map from
  // target format to pipeline; `pipelines` is the one drawn.
  const pictures = new Map();
  let pipelines = new Map();
  pictures.set('', pipelines);
  let retained = [null, null];
  let uniformBuffer;
  let lastWidth = 0;
  let lastHeight = 0;
  let hits;
  let blades = null;
  let light = null;
  let shadow = null;
  let cover = null;
  let stirs = null;
  /** what a kept picture is made in, a part at a time (parts.js) */
  let parts = null;
  /** the stirs and the values of the light once more, as they are this moment: what moves a kept picture while another is made */
  let stirsNow = null;
  let lightNow = null;
  /** and as the screen has them, where one looks now: for the layers that are live */
  let lightSeen = null;
  /** What stands on the land (light.js, Layer), in the order it was added. */
  const layers = [];
  /** the picture's depth, and the mask's (depth.js) */
  const depths = new Map();
  /** whether the picture's depth is to be read back (seen) */
  let copied = false;
  /** the depth of what is solid in the picture being made, for a blended layer that says it `reads` it */
  let solidDepth = /** @type {GPUTextureView | null} */ (null);
  const reach = landSpec ? createReach(device, stats) : null;
  let mask = null;
  /** While the scene is drawn as paper (painting.js) no way meets the land: the sky's own programs then draw it wherever the paper's
   * mask lets them, and are none the wiser. */
  let isPainted = false;
  const nothing = landSpec
    ? gpu.texture({
        label: 'Arising nowhere',
        size: [1, 1],
        format: 'rgba32float',
        usage: GPUTextureUsage.TEXTURE_BINDING,
      })
    : null;
  const nowhere = nothing?.createView() ?? null;
  /** whether the scene is drawn as paper now */
  const asPainted = () => drawn.find((layer) => layer.instead)?.instead() ?? false;

  function updateBindings(view, sampler) {
    retained = [view, sampler];
    for (const entry of pictures.values().flatMap((map) => map.values())) {
      const resources = [{ binding: 0, resource: { buffer: uniformBuffer } }];
      if (view) resources.push({ binding: 1, resource: view });
      if (sampler) resources.push({ binding: 2, resource: sampler });
      if (shadow) resources.push({ binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.filter });
      if (shadow) resources.push(...shadow.people.entries, ...stirs.entries);
      if (cover) resources.push({ binding: 4, resource: cover.map }, { binding: 5, resource: cover.table });
      if (parts) resources.push({ binding: 6, resource: { buffer: parts.top } });
      // (Painted has the sky alone of it, and may be the first look there is: before any way has met the land)
      if (nowhere)
        entry.sky = device.createBindGroup({
          layout: entry.pipeline.getBindGroupLayout(0),
          entries: [...resources.filter(({ binding }) => binding !== 1), { binding: 1, resource: nowhere }],
        });
      entry.bindings =
        landSpec && !view
          ? null
          : device.createBindGroup({ layout: entry.pipeline.getBindGroupLayout(0), entries: resources });
    }
    // The same observation must redraw once after its retained values change.
    lastWidth = 0;
  }

  let mainModule, floor;
  let compileFor;
  /** until all is built that a picture is drawn with @type {Promise<void>} */
  let ready;
  let beside = /** @type {Promise<any> | null} */ (null);
  /** the land's grid as it was last given, which may be before there are blades */
  let laid = null;
  try {
    if (!context) throw new Error('Sky canvas could not open a WebGPU context.');
    // (first of all, for the grass and the light wait for it)
    const finding = landSpec && createHits(device, landSpec, stats, updateBindings);
    const module = await compileWGSL(device, 'Arising sky', code);

    uniformBuffer = gpu.buffer({
      size: uniforms.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    // (before the picture's layout, which has its bindings)
    if (landSpec) {
      [stirs, stirsNow] = [createStirs(device, gpu), createStirs(device, gpu)];
      [shadow, parts] = await Promise.all([createShadow(device, stats), createParts(device, format, stats)]);
    }
    // The retained image supports exact texel loads and needs no filtering feature.
    const layout = landSpec
      ? device.createPipelineLayout({
          bindGroupLayouts: [
            device.createBindGroupLayout({
              entries: [
                { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} },
                { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
                { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
                { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
                { binding: 4, visibility: GPUShaderStage.FRAGMENT, texture: {} },
                {
                  binding: 5,
                  visibility: GPUShaderStage.FRAGMENT,
                  texture: { sampleType: 'unfilterable-float' },
                },
                ...shadow.people.layout(GPUShaderStage.FRAGMENT),
                ...stirs.layout(GPUShaderStage.FRAGMENT),
                { binding: 6, visibility: GPUShaderStage.FRAGMENT, buffer: {} },
              ],
            }),
          ],
        })
      : 'auto';
    async function compile(targetFormat, source = mainModule, into = pipelines) {
      const pipeline = await device.createRenderPipelineAsync({
        label: `Arising sky ${targetFormat}`,
        layout,
        vertex: { module: source, entryPoint: 'vs' },
        fragment: { module: source, entryPoint: 'fs', targets: [{ format: targetFormat }] },
        depthStencil: landSpec ? DEPTH.behind : undefined,
      });
      into.set(targetFormat, { pipeline, bindings: null });
      stats.pipelineBuilds++;
    }

    mainModule = module;
    compileFor = compile;
    if (landSpec) {
      cover = createCover(device, stats);
    }
    const stand = async () => {
      if (!landSpec) return;
      [floor, mask, blades] = await Promise.all([
        createFloor(device, parts.top, formats, stats),
        createMask(device, parts.top, formats, stats),
        createBlades(device, landSpec.blades, hits.grid, shadow, cover, stirs, formats, stats, (error) =>
          fail(error, 'Drawing the meadow'),
        ),
      ]);
      if (laid) blades.setTerrain(laid);
    };
    // The picture's pipeline and the blades' are the longest to build when the browser has not kept them: side by side.
    const picture = compile(format);
    if (landSpec) {
      beside = landSpec.beside(device);
      // (a mistake in the picture's program is told of at once)
      hits = await Promise.race([finding, picture.then(() => finding)]);
      if (!hits.grid) throw new Error('Blades need the terrain grid: give the draw a hits spec with gridBytes.');
    }
    ready = Promise.all([picture, stand()]).then(() => updateBindings(...retained));
    if (landSpec) {
      const now = { hits: () => (isPainted ? nowhere : retained[0]), solids: () => solidDepth };
      light = createLight(device, landSpec.light, hits.grid, shadow, cover, stirs, now, formats, stats);
      [lightNow, lightSeen] = [light.valued(stirsNow.entries), light.valued(stirsNow.entries)];
    }
    stats.hits = hits?.stats ?? null;
    context.configure({ device, format, alphaMode: 'opaque' });
  } catch (error) {
    hits?.destroy();
    blades?.destroy();
    light?.destroy();
    shadow?.destroy();
    cover?.destroy();
    stirs?.destroy();
    stirsNow?.destroy();
    parts?.destroy();
    uniformBuffer?.destroy();
    throw error;
  }

  function depthFor(name, width, height) {
    let held = depths.get(name);
    if (held?.width === width && held.height === height && !copied) return held;
    if (held) gpu.free(held);
    held = gpu.texture({
      label: `Arising ${name} depth`,
      size: [width, height],
      format: FORMAT,
      usage:
        GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | (copied ? GPUTextureUsage.COPY_SRC : 0),
    });
    depths.set(name, held);
    return held;
  }

  /** Each pixel's way followed to the land, in bands, when the view's are not already found (hits.js). */
  function* findLand(width, height, bands, open, writes, step) {
    const wanted = hits.begin(width, height);
    if (writes) writes.record(wanted);
    let found = !wanted;
    try {
      for (const band of wanted ? bands('finding the land') : []) {
        const timed = writes && {
          querySet: writes.querySet,
          beginningOfPassWriteIndex: writes.index,
          endOfPassWriteIndex: writes.index + 1,
        };
        yield* step('finding the land', () => hits.band(open(), band, timed), 1);
      }
      found = true;
    } finally {
      if (!found) hits.forget();
    }
  }

  function* prepared(those, open, step) {
    for (const layer of those) {
      if (layer.prepare) yield* step(`${layer.name}, prepared`, () => layer.prepare(open()));
    }
  }

  /** What is left to do when a kept picture is put together: what moves its water at every screen, and what is asked of it. */
  function* finished(those, { step, open, kept, width, height, bands, placed, all }) {
    kept.clock = clockIn(light.context.pictureValues());
    const depth = depthFor('picture', width, height);
    const how = { step, open, kept, depth, width, bands: (label) => bands(label) };
    for (const layer of those) if (layer.kept) yield* layer.kept.draw(how);
    if (all && reach) reach.encode(open(), kept.depth.createView(), width, height, placed);
  }

  /**
   * The picture, step by step. All at once (`encode`) the steps are one piece of work; apart (turning.js) they are given to the chip
   * a piece at a time, each holding as much as `how` says it has room for (piece.js), and what covers the whole picture is cut
   * into as many bands as it says for its name.
   * @param {{open: () => GPUCommandEncoder, writes?: any, how?: import('./piece.js').Cutting | null,
   *   placed?: ((way: number[]) => number[] | null) | null, kept?: import('./swayed.js').Kept | null, all?: boolean}} how `all`: false leaves out what is live. `kept`: the
   *   picture is laid in three, for the wind to move, and not on `view`
   */
  function* drawing(
    values,
    view,
    targetFormat,
    width,
    height,
    { open, writes, how = null, placed = null, kept = null, all = true },
  ) {
    const bands = (label, most) => rowsOf(height, cut?.(label, most) ?? 1);
    let [pass, draws] = [/** @type {any} */ (null), 0]; // the pass, and how often anything was drawn, apart
    const piece = createPiece(how, () => draws);
    const [cut, step] = [how?.cut, piece.step];
    // four timestamps a frame: the hits pass's begin and end, the picture's begin and end (`writes.index` is the first)
    yield* step('shadows', () => shadow?.encode(open(), layers));
    if (hits) yield* findLand(width, height, bands, open, writes, step);
    const standing = all ? [...drawn] : drawn.filter((layer) => !layer.live);
    yield* step('picking the grass', () => blades && bladesOn && blades.pick(open(), retained[0]));
    yield* prepared(standing, open, step);
    const { pipeline, bindings } = pipelines.get(targetFormat);
    if (!bindings) throw new Error('Retained input is not ready.');
    device.queue.writeBuffer(uniformBuffer, 0, values);
    stats.uploadedBytes += values.byteLength;
    const room = kept ? parts.room(width, height) : null; // (kept in three: made a part at a time, parts.js)
    let [part, rows] = [null, height]; // the part being made, and the rows it has
    /** what is drawn on now: one picture, or of the three first the land, the sky and what is hard */
    let to = view;
    // (what is blended may read how far what is solid is: then it has a pass of its own, with the depth kept)
    const reads = (all && !room && !!reach?.wanted()) || standing.some((layer) => layer.reads?.());
    /** `on`: a pass that goes on with the last one's picture and depth */
    const begin = (opens, closes, held, on = false) => {
      pass = open().beginRenderPass({
        colorAttachments: [
          {
            view: room ? to.createView() : to,
            loadOp: opens ? 'clear' : 'load',
            storeOp: 'store',
            clearValue: [0, 0, 0, 1],
          },
        ],
        depthStencilAttachment:
          held &&
          (held === solidDepth
            ? { view: held, depthReadOnly: true }
            : {
                view: held.createView(),
                depthClearValue: 1,
                depthLoadOp: on ? 'load' : 'clear',
                depthStoreOp: closes && !cut ? 'discard' : 'store',
              }),
        // (a pass in the middle keeps no time: one that asks for neither end is refused, and the picture with it)
        timestampWrites:
          writes && (opens || closes)
            ? {
                querySet: writes.querySet,
                ...(opens && { beginningOfPassWriteIndex: writes.index + 2 }),
                ...(closes && { endOfPassWriteIndex: writes.index + 3 }),
              }
            : undefined,
      });
      // (the whole view, placed so that the part's rows are the ones in its textures)
      if (part) pass.setViewport(0, -part.top, width, height, 0, 1);
      if (cut) pass = counted(pass, () => draws++);
      piece.passed(
        () => pass.end(),
        () => begin(false, false, held, true),
      );
    };
    const end = () => {
      pass.end();
      piece.passed(null, null);
    };
    /** how a label's rows are cut: in parts, each part by itself, in its share of the bands */
    const bandsOf = (label, most) =>
      room ? rowsOf(rows, cut(label, Math.ceil((most ?? PARTS * 4) / PARTS))) : bands(label, most);
    /** a part of the picture: apart, in as many bands as keep the chip free for turning. One that draws nothing now counts for
     * nothing. In a kept picture `paint` is told the band's rows of the whole picture, and draws what may show in them */
    function* banded(label, paint, most) {
      if (!cut) return paint();
      for (const [from, high] of bandsOf(label, most))
        yield* step(
          label,
          () => {
            pass.setScissorRect(0, from, width, high);
            paint(part ? [part.top + from, part.top + from + high] : undefined);
          },
          0,
          true,
        );
      pass.setScissorRect(0, 0, width, room ? room.high : height);
    }
    const land = () => {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindings);
      pass.draw(3);
      for (const layer of standing) layer.surface?.(pass, targetFormat);
    };
    if (kept && !blades) throw new Error('Kept pictures: there is no grass here, and so no depth to keep.');
    function* grass() {
      if (!blades || !bladesOn) return;
      if (!cut) return blades.encode(pass, targetFormat);
      for (const [kind, { label, corners }] of blades.kinds.entries())
        for (const [shape, many] of corners.entries()) {
          const paint = () => blades.encode(pass, targetFormat, kind, shape);
          yield* banded(`${label} of ${many} corners`, paint, PART_BANDS);
        }
    }
    function* solids(those) {
      for (const layer of those)
        if (layer.solid)
          yield* banded(`${layer.name}, solid`, (band) => layer.solid(pass, targetFormat, band), PART_BANDS);
    }
    /** light on what is there: on each of the three. Kept so, it begins its own passes, and none is to be open before it */
    const onAll = (held, paint) => {
      if (!room) return paint();
      for (const [i, each] of [room.land, room.grass, room.leaves].entries()) {
        if (i) end();
        to = each;
        begin(false, false, held, true);
        paint();
      }
    };
    /** the whole picture, or the part of it that `part` says */
    function* region() {
      const depth = part ? part.depth : blades ? depthFor('picture', width, height) : undefined;
      let last = depth;
      if (depth) {
        // what is solid first, then the land only where it shows (depth.js, createMask)
        begin(true, false, depth);
        floor(pass, targetFormat, retained[0]);
        if (!part) yield* grass();
        yield* solids(part ? standing.filter((layer) => !layer.sways) : standing);
        end();
        last = part ? part.grown : depthFor('mask', width, height);
        const held = depth.createView();
        begin(false, !reads && !part, last);
        const paint = (from, high) => {
          pass.setScissorRect(0, from, width, high);
          mask(pass, targetFormat, 'mask', retained[0], held);
          land();
          mask(pass, targetFormat, 'again', retained[0], held);
        };
        for (const [from, high] of bandsOf('the land and the sky'))
          yield* step('the land and the sky', () => paint(from, high));
        if (cut) pass.setScissorRect(0, 0, width, room ? room.high : height);
      } else {
        begin(true, true);
        land();
      }
      if (part) {
        // the grass, and what has leaves with all that is blended, each on nothing: where they are not, the land comes through
        end();
        to = room.grass;
        begin(true, false, last, true);
        yield* grass();
        end();
        // (what the wind moves needs the depth as it is now, without what stands with leaves)
        open().copyTextureToTexture({ texture: last }, { texture: part.final }, [width, room.high]);
        last = part.final;
        to = room.leaves;
        begin(true, false, last, true);
        yield* solids(standing.filter((layer) => layer.sways));
      }
      if (reads && depth) {
        end();
        solidDepth = (part ? last : depth).createView();
        last = solidDepth;
        if (all && !part) reach?.encode(open(), solidDepth, width, height, placed);
        if (!room) begin(false, true, solidDepth);
        const onSolids = () => {
          for (const layer of standing) layer.onSolids?.(pass, targetFormat);
        };
        yield* step('on what is solid', () => onAll(last, onSolids), 0, true);
      }
      for (const layer of standing) {
        if (!layer.blended) continue;
        const paint = (band) => layer.blended(pass, targetFormat, band);
        if (part && layer.lights) {
          end();
          yield* step(`${layer.name}, blended`, () => onAll(last, paint), 0, true);
        } else yield* banded(`${layer.name}, blended`, paint, layer.everywhere ? undefined : PART_BANDS);
      }
      end();
      solidDepth = null;
    }
    if (room) {
      yield* parts.make(room, kept, { open, light, depthFor, step }, (one) => {
        part = one;
        rows = one.rows;
        to = room.land;
        return region();
      });
      yield* finished(standing, { step, open, kept, width, height, bands, placed, all });
    } else yield* region();
    yield* piece.left();
  }
  /** The scene as cut paper: the sky as ever, where no paper will hide it, then the sheets, and over them what is practised. */
  function paintedDrawing(values, view, targetFormat, width, height, encoder, writes) {
    const paper = drawn.find((layer) => layer.instead);
    const sky = drawn.filter((layer) => SKY.includes(layer.name));
    const over = drawn.filter((layer) => !SKY.includes(layer.name) && !UNDER_PAINTING.includes(layer.name));
    device.queue.writeBuffer(uniformBuffer, 0, values);
    stats.uploadedBytes += values.byteLength;
    shadow.encode(encoder, layers, true);
    // (the people go on breathing and moving, though it is their sheets that show)
    for (const layer of [...sky, ...drawn.filter(({ name }) => name === 'people'), ...over]) layer.prepare?.(encoder);
    paper.cut(encoder);
    const depth = depthFor('picture', width, height);
    const { pipeline, sky: bound } = pipelines.get(targetFormat);
    const far = depth.createView();
    const reads = over.some((layer) => layer.reads?.());
    /** a pass: the picture, and then, where a layer reads how far what shows is, one that goes on with it */
    const begin = (first, last_) =>
      encoder.beginRenderPass({
        colorAttachments: [{ view, loadOp: first ? 'clear' : 'load', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
        depthStencilAttachment: first
          ? { view: far, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' }
          : { view: far, depthReadOnly: true },
        timestampWrites: writes && {
          querySet: writes.querySet,
          ...(first && { beginningOfPassWriteIndex: writes.index }),
          ...(last_ && { endOfPassWriteIndex: writes.index + 3 }),
        },
      });
    let pass = begin(true, !reads);
    paper.ground(pass, targetFormat, 'mask');
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bound);
    pass.draw(3);
    for (const layer of sky) layer.surface?.(pass, targetFormat);
    paper.ground(pass, targetFormat, 'land');
    paper.cards(pass, targetFormat);
    for (const layer of over) layer.solid?.(pass, targetFormat);
    if (reads) {
      pass.end();
      solidDepth = far;
      pass = begin(false, true);
      for (const layer of over) layer.onSolids?.(pass, targetFormat);
    }
    for (const layer of [...sky, ...over]) layer.blended?.(pass, targetFormat);
    pass.end();
    solidDepth = null;
    reach?.encode(encoder, far, width, height);
  }
  /** The whole picture in one piece of work. */
  function encode(values, view, targetFormat, width, height, writes) {
    // (what another picture was being made of is this one's now)
    apart?.drop();
    const encoder = device.createCommandEncoder();
    const painted = asPainted();
    isPainted = painted;
    if (painted) {
      paintedDrawing(values, view, targetFormat, width, height, encoder, writes);
      return encoder;
    }
    for (const _ of drawing(values, view, targetFormat, width, height, { open: () => encoder, writes }));
    return encoder;
  }

  function submit(encoder) {
    device.queue.submit([encoder.finish()]);
    stats.submissions++;
  }

  const last = new Float32Array(uniforms.length);
  let lastHitsBuild;
  /** the heights now in the grid, the river's levels once they are known, and the land they make (ground.js), one for
   * every layer and kept for a layer added later */
  let heights = /** @type {Float32Array | null} */ (null);
  let eye = 0;
  let levels = /** @type {Float32Array | undefined} */ (undefined);
  let land = /** @type {import('./ground.js').Ground | null} */ (null);
  function setLand() {
    if (!heights) throw new Error('setLevels: set the grid (setGrid) before the water that lies on it.');
    const made = ground(heights, eye, levels);
    land = made;
    for (const layer of layers) layer.setLand?.(made);
    return made;
  }
  /** whether what is live is drawn at every screen, over what is kept */
  const lively = () => !drawn.some((layer) => layer.wanted?.());
  let bladesOn = true;
  /** what turns a finished picture while the next is made, once the chip is found too slow (turning.js) */
  let apart = /** @type {Awaited<ReturnType<typeof createApart>> | null} */ (null);
  /** the layers drawn: every one of them, but what a bench leaves out */
  let drawn = [];
  let layersOn = true;
  const timing = createTiming(device, stats, submit);
  const idle = () => device.queue.onSubmittedWorkDone();

  /** whether a picture of these values would be the one before it */
  function same(values, width, height) {
    const resized = width !== lastWidth || height !== lastHeight;
    const hitsChanged = hits && !isPainted && (lastHitsBuild !== hits.stats.builds || hits.needsBuild(width, height));
    return (
      !resized &&
      !hitsChanged &&
      !(reach?.wanted() && !(apart && lively())) &&
      values.every((value, index) => value === last[index])
    );
  }
  function drew(values, width, height) {
    last.set(values);
    lastWidth = width;
    lastHeight = height;
    lastHitsBuild = hits?.stats.builds;
  }
  function draw(values, width = canvas.width, height = canvas.height) {
    if (same(values, width, height)) return false;
    const view = context.getCurrentTexture().createView();
    submit(encode(values, view, format, width, height, timing.writes()));
    drew(values, width, height);
    return true;
  }
  /** What turns a finished picture while the next is made. `prepare` gives a view's values, and sets all that its picture is drawn
   * with; `moveOn` gives this moment's wind to what is kept; `placed` says where a view shows a way; `plants` is the table of
   * what stands with leaves. */
  async function makeApart({ prepare, moveOn, placed, plants }) {
    const [swayed] = await Promise.all([
      createSwayed(light.context, format, plants),
      ...layers.map((layer) => layer.kept?.build()),
    ]);
    const water = () => drawn.find((layer) => layer.kept)?.kept;
    apart = await createApart(device, context, format, stats, swayed, {
      water,
      begin(view, roomFor, width, height, how, open) {
        const values = prepare(view, width, height);
        if (same(values, width, height)) return null;
        // (as this view has it, now that it is prepared)
        const all = !lively();
        const into = roomFor(true);
        into.live = !all;
        drew(values, width, height);
        const seen = (way) => placed(view, way, width, height);
        const kept = into.stands ? into : null;
        return {
          of: into,
          steps: drawing(values, into.land, format, width, height, { open, how, placed: seen, kept, all }),
        };
      },
      /** the wind of this moment, where `view` looks @param {any} view */
      moves(view, width, height, encoder) {
        const { light: lit, stirs: all, at, touches } = moveOn(view, width, height);
        lightNow.write(lit);
        stirsNow.set(all, at, touches);
        if (encoder) water()?.move(encoder, clockIn(lit));
        return lightNow.group;
      },
      /** What is live, over a screen that shows `view` from what is kept. @param {any} view */
      over(view, width, height) {
        lightSeen.write(moveOn(view, width, height).light);
        const live = drawn.filter((layer) => layer.live);
        const using = (doing) => light.using(lightSeen, () => live.forEach(doing));
        return {
          prepare: (encoder) => using((layer) => layer.prepare?.(encoder)),
          paint(pass) {
            using((layer) => layer.solid?.(pass, format));
            using((layer) => layer.blended?.(pass, format));
          },
          /** whether it is asked how far something is: of all that shows, what is live with it */
          asked: () => !!reach?.wanted(),
          answer: (encoder, depth) =>
            reach?.encode(encoder, depth, width, height, (way) => placed(view, way, width, height)),
        };
      },
      stale: () => lastWidth === 0 || (!!reach?.wanted() && !lively()),
      // (the picture begun last was never finished)
      forget() {
        lastWidth = 0;
      },
    });
    return apart;
  }

  function destroy() {
    apart?.destroy();
    hits?.destroy();
    blades?.destroy();
    for (const layer of layers) layer.destroy();
    light?.destroy();
    shadow?.destroy();
    cover?.destroy();
    stirs?.destroy();
    stirsNow?.destroy();
    parts?.destroy();
    for (const held of depths.values()) gpu.free(held);
    context?.unconfigure();
    timing.destroy();
    gpu.free(uniformBuffer);
    pictures.clear();
    if (nothing) gpu.free(nothing);
  }

  return {
    ...{ ready, beside },
    draw,
    /** whether the scene is drawn as cut paper now, or would be if it were cut */
    asPainted,
    makeApart,
    format,
    ...createReadback(device, format, stats, encode, submit),
    /** A picture to read: its colours as the screen has them, four bytes a pixel, and how far what each pixel shows is,
     * metres (Infinity: the sky). @returns {Promise<{colours: Uint8Array, far: Float32Array}>} */
    async seen(values, width, height) {
      const size = [width, height];
      const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC;
      const picture = device.createTexture({ label: 'Arising seen', size, format, usage });
      try {
        copied = true;
        let encoder;
        try {
          encoder = encode(values, picture.createView(), format, width, height);
        } finally {
          copied = false;
        }
        // (the colours go with the picture's own commands; its depth is kept until the next picture of another size)
        const colours = readTexture(device, picture, 4, encoder, submit);
        const depth = readTexture(device, depths.get('picture'), 4);
        stats.readbacks += 2;
        const [bytes, deep] = await Promise.all([colours, depth]);
        if (format === 'bgra8unorm')
          for (let i = 0; i < bytes.length; i += 4) [bytes[i], bytes[i + 2]] = [bytes[i + 2], bytes[i]];
        const far = new Float32Array(deep.buffer).map((d) => (d < 1 ? (50 * d) / (1 - d) : Number.POSITIVE_INFINITY));
        return { colours: bytes, far };
      } finally {
        picture.destroy();
        lastWidth = 0;
      }
    },
    stats,
    idle,
    timestamp: timing.timestamp,
    startTiming: timing.startTiming,
    finishTiming: timing.finishTiming,
    cancelTiming: timing.cancelTiming,
    destroy,
    setHits: hits?.setHits,
    /** The blades' values for the next picture (Mountains.bladeValues, bladeLengths). */
    setBlades: landSpec ? (values, lengths) => blades.set(values, lengths) : undefined,
    /** What is painted to move there, `t` seconds on the clock, and the touches whose rings run (stirs.js). */
    setStirs: stirs ? (all, t, touches) => stirs.set(all, t, touches) : undefined,
    /** What a layer is made with (light.js), and the light's values for the next picture (Mountains.lightValues). */
    light: light?.context,
    setLight: light
      ? (values) => {
          light.set(values);
          shadow.setSun(values.subarray(24, 27)); // (the view's last row: the way to the light on the land)
        }
      : undefined,
    /** Draw this layer from now on: its surface on the land and the sea, its solid part after the blades, its blended part last.
     * @param {import('./light.js').Layer} layer */
    addLayer(layer) {
      apart?.drop();
      layers.push(layer);
      if (layersOn) drawn.push(layer);
      // (pictures kept before its programs are built have none of its water to move: they are made again)
      if (apart)
        layer.kept
          ?.build()
          .then(() => apart?.drop())
          .catch((error) => fail(error, 'Building what moves water in a kept picture, which stands still until then'));
      if (land) layer.setLand?.(land);
      shadow.renew();
      lastWidth = 0;
    },
    /** Let a layer go. @param {import('./light.js').Layer} layer */
    removeLayer(layer) {
      apart?.drop();
      for (const list of [layers, drawn]) if (list.includes(layer)) list.splice(list.indexOf(layer), 1);
      layer.destroy();
      shadow.renew();
      lastWidth = 0;
    },
    /** What a layer holds has changed by itself: the next picture is drawn though the view is the same. */
    redraw() {
      lastWidth = 0;
    },
    /** Whether anything drawn over or on the land changes by itself, wherever one looks. */
    moving: () => layers.some((layer) => layer.moving?.()),
    /** Bench only: leave the layers and every shadow out of the picture. */
    showLayers(on) {
      layersOn = on;
      drawn = on ? [...layers] : [];
      shadow?.show(on);
      lastWidth = 0;
    },
    /** Bench only: the names of the layers drawn at every screen over what is kept. */
    liveLayers: () => layers.filter((layer) => layer.live).map((layer) => layer.name),
    /** Bench only: leave this one layer out of the picture (its shadow stays), or none (null). */
    leaveOut(name) {
      if (name !== null && !layers.some((layer) => layer.name === name))
        throw new Error(
          `leaveOut: no layer named ${JSON.stringify(name)}. The layers are ${layers.map((l) => l.name).join(', ')}.`,
        );
      drawn = layers.filter((layer) => layer.name !== name);
      lastWidth = 0;
    },
    /** Bench only: build another picture (its own shader, the same bindings and resources) before any timing; `usePicture` swaps to it. */
    async addPicture(name, source, length) {
      if (length * 4 > uniformBuffer.size)
        throw new Error(
          `addPicture: the picture ${JSON.stringify(name)} reads ${length * 4} bytes of values, more than the ${uniformBuffer.size} the buffer holds. Build the biggest picture first.`,
        );
      if (!name || pictures.has(name))
        throw new Error(
          `addPicture: the name ${JSON.stringify(name)} is empty or taken. Give each picture its own name.`,
        );
      const map = new Map();
      const module = await compileWGSL(device, 'Arising sky', source);
      await compileFor(format, module, map);
      pictures.set(name, map);
      updateBindings(...retained);
    },
    usePicture(name) {
      const map = pictures.get(name);
      if (!map) throw new Error(`usePicture: no picture named ${JSON.stringify(name)}. Add it with addPicture first.`);
      pipelines = map;
      lastWidth = 0;
    },
    showBlades(on) {
      bladesOn = on;
      lastWidth = 0;
    },
    get bladeStats() {
      return blades?.stats;
    },
    /** What covers the ground (cover.js), once it is made. */
    setCover(made) {
      apart?.drop();
      cover.set(made);
      lastWidth = 0;
    },
    /** The populations of flowers there are now, and the map of where they grow. */
    setBeds(all, map) {
      apart?.drop();
      for (const one of [stirs, stirsNow]) one.setBeds(all);
      cover.setBeds(map);
      lastWidth = 0;
    },
    setGrid(data) {
      apart?.drop();
      hits.setGrid(data);
      eye = data[eyeAt];
      shadow?.setTerrain(hits.grid, eye - data[0]);
      laid = data;
      blades?.setTerrain(data);
      heights = data.subarray(0, columns * (rings + 1));
      setLand();
    },
    /** The river's levels (water-store.js), as the heights are laid. Gives the land, with its water.
     * @param {Float32Array} given */
    setLevels(given) {
      levels = given;
      return setLand();
    },
    readHits: hits?.readHits,
    /** Metres to what shows at a pixel, whatever stands there; the next picture answers. */
    reach: reach?.at,
  };
}

function createReadback(device, format, stats, encode, submit) {
  const gpu = allocator(device, stats);
  async function readPixels(values, width, height) {
    const texture = gpu.texture({
      size: [width, height],
      format,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });
    try {
      const encoder = encode(values, texture.createView(), format, width, height);
      const bytes = await readTexture(device, texture, 4, encoder, (e) => {
        submit(e);
        stats.readbacks++;
      });
      // (whoever reads it is given red first, whichever the canvas has first)
      if (format === 'bgra8unorm')
        for (let i = 0; i < bytes.length; i += 4) [bytes[i], bytes[i + 2]] = [bytes[i + 2], bytes[i]];
      return bytes;
    } finally {
      gpu.free(texture);
    }
  }

  async function compare(values, width, height, points) {
    const bytes = await readPixels(values, width, height);
    return points.map(([x, y]) => {
      const offset = (y * width + x) * 4;
      return [bytes[offset], bytes[offset + 1], bytes[offset + 2]];
    });
  }

  return { compare, pixels: readPixels };
}

function createTiming(device, stats, submit) {
  const gpu = allocator(device, stats);
  const timestamp = device.features.has('timestamp-query');
  let timing;

  // Two slots, allocated once (grown only for a larger count), reused: a slot still mapping is skipped, never queued.
  const ring = [{}, {}];

  function claim(count) {
    const slot = ring.find((s) => !s.busy);
    if (!slot) return undefined;
    if (!slot.queries || slot.capacity < count * 4) {
      if (slot.queries) {
        gpu.free(slot.queries);
        gpu.free(slot.resolved);
        gpu.free(slot.readback);
      }
      const size = count * 32;
      slot.capacity = count * 4;
      slot.queries = gpu.querySet({ type: 'timestamp', count: slot.capacity });
      slot.resolved = gpu.buffer({ size, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
      slot.readback = gpu.buffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    }
    return slot;
  }

  function startTiming(count) {
    if (!timestamp) return false;
    if (timing) throw new Error('Sky timing is already active.');
    const slot = claim(count);
    if (!slot) return false;
    slot.busy = true;
    timing = { count: 0, hitsRan: [], limit: count * 4, slot };
    return true;
  }

  function cancelTiming() {
    if (!timing) return;
    timing.slot.busy = false;
    timing = undefined;
  }

  async function finishTiming() {
    if (!timing) throw new Error('Sky timing was not started (every slot of the timing ring was in use).');
    const { count, hitsRan, slot } = timing;
    const { queries, resolved, readback } = slot;
    timing = undefined;
    const size = count * 32;
    try {
      const encoder = device.createCommandEncoder();
      encoder.resolveQuerySet(queries, 0, count * 4, resolved, 0);
      encoder.copyBufferToBuffer(resolved, 0, readback, 0, size);
      submit(encoder);
      stats.readbacks++;
      await readback.mapAsync(GPUMapMode.READ, 0, size);
      const times = new BigUint64Array(readback.getMappedRange(0, size));
      const ms = (from, to) => Number(times[to] - times[from]) / 1e6;
      // the hits pass is only encoded when the view changed; `parts` is each frame's hits pass and picture pass alone
      const parts = Array.from({ length: count }, (_, i) => ({
        hits: hitsRan[i] ? ms(i * 4, i * 4 + 1) : 0,
        // the passes overlap on the GPU (the picture's own begin comes before the hits pass has ended): the picture is counted
        // from the hits pass's end, so the two never overlap and sum to the frame
        picture: hitsRan[i] ? ms(i * 4 + 1, i * 4 + 3) : ms(i * 4 + 2, i * 4 + 3),
        // the draw's first and last timestamps, absolute (ms), for a span of many frames
        start: Number(times[i * 4 + (hitsRan[i] ? 0 : 2)]) / 1e6,
        end: Number(times[i * 4 + 3]) / 1e6,
      }));
      const totals = Array.from({ length: count }, (_, i) => (hitsRan[i] ? ms(i * 4, i * 4 + 3) : parts[i].picture));
      return Object.assign(totals, { parts });
    } finally {
      if (readback.mapState === 'mapped') readback.unmap();
      slot.busy = false;
    }
  }

  function writes() {
    let timestampWrites;
    if (timing) {
      const index = timing.count * 4;
      if (index >= timing.limit) throw new Error('Sky timing sample count exceeded.');
      timestampWrites = { querySet: timing.slot.queries, index };
      timing.hitsRan.push(false);
      timestampWrites.record = (ran) => {
        timing.hitsRan[index / 4] = ran;
      };
      timing.count++;
    }
    return timestampWrites;
  }

  return {
    timestamp,
    startTiming,
    finishTiming,
    cancelTiming,
    writes,
    destroy() {
      for (const s of ring) {
        if (s.queries) gpu.free(s.queries);
        if (s.resolved) gpu.free(s.resolved);
        if (s.readback) gpu.free(s.readback);
      }
    },
  };
}
