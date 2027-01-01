// The plants of the estuary: trees, ferns and shrubs, as Landfall makes and draws them.

import { BARK, BARK_FACING, BARK_SIDE, BARKS } from './bark-wgsl.js';
import { inRows } from './blades.js';
import { LAID } from './depth.js';
import { allocator, compileWGSL } from './gpu.js';
import { clockIn } from './light.js';
import { paint, pictures, shrink } from './pictures.js';
import { MORE_MATTERS, mattersOf, PLANT, programsOf } from './plant-looks.ts';
import { inOrder } from './plants-added.js';
import { layPlants } from './plants-laid.js';
import { createMirroredTrees, mirroredTrees } from './plants-mirrored.js';
import { createStand } from './plants-stand.js';
import { LEAF_HIDES, LIT_WGSL, PLANTS_WGSL, SHADE_WGSL, SWAY_WGSL, WOOD_PLACES_WGSL } from './plants-wgsl.js';
import { drawBoxes } from './shadow.js';

/**
 * How the wind moves the plants, made anew when the clock has moved: the wind at each plant, and each limb's swing.
 * @param {import('./light.js').LayerContext} context
 */
async function buildSway({ device, code, layout, stats }) {
  const module = await compileWGSL(device, "Arising plants' sway", code + SWAY_WGSL);
  const { COMPUTE } = GPUShaderStage;
  const own = device.createBindGroupLayout({
    label: "Arising plants' sway",
    entries: ['read-only-storage', 'read-only-storage', 'read-only-storage', 'storage', 'storage'].map(
      (type, binding) => ({ binding, visibility: COMPUTE, buffer: { type } }),
    ),
  });
  const pipelines = await Promise.all(
    ['winds_cs', 'swings_cs'].map((entryPoint) =>
      device.createComputePipelineAsync({
        label: `Arising plants, ${entryPoint}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
        compute: { module, entryPoint },
      }),
    ),
  );
  stats.pipelineBuilds += pipelines.length;
  return { own, pipelines };
}
function createSway({ device, group, stats, pictureValues }, { own, pipelines }, { table, limbs, owners, plants }) {
  const gpu = allocator(device, stats);
  const made = (label, size) => gpu.buffer({ label, size, usage: GPUBufferUsage.STORAGE });
  const winds = made("Arising plants' winds", 8 * plants);
  const swings = made("Arising limbs' swings", 32 * owners.length);
  const held = gpu.buffer({
    label: "Arising limbs' plants",
    size: owners.byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(held, 0, owners);
  const bindings = device.createBindGroup({
    layout: own,
    entries: [table, limbs, held, winds, swings].map((buffer, binding) => ({ binding, resource: { buffer } })),
  });
  const counts = [plants, owners.length].map((n) => Math.ceil(n / 64));
  let time = Number.NaN;
  return {
    winds,
    swings,
    prepare(encoder) {
      const now = clockIn(pictureValues());
      if (now === time) return;
      time = now;
      const pass = encoder.beginComputePass({ label: "Arising plants' sway" });
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bindings);
      for (const [i, pipeline] of pipelines.entries()) {
        pass.setPipeline(pipeline);
        pass.dispatchWorkgroups(counts[i]);
      }
      pass.end();
    },
    destroy() {
      for (const buffer of [winds, swings, held]) gpu.free(buffer);
    },
  };
}

const LIT_BYTES = 64; // a piece as it is drawn (plants-wgsl.js, Lit)

/** What finds the wood among the lit pieces (plants-wgsl.js, WOOD_PLACES_WGSL). @param {GPUDevice} device @param {any} stats */
async function buildPlaces(device, stats) {
  const label = "Arising plants' wood";
  const module = await compileWGSL(device, label, WOOD_PLACES_WGSL);
  const pipeline = await device.createComputePipelineAsync({
    label,
    layout: 'auto',
    compute: { module, entryPoint: 'places_cs' },
  });
  stats.pipelineBuilds++;
  return pipeline;
}

/** @param {import('./light.js').LayerContext} context @param {number} count how many matters the plants may be of
 * @param {string[]} programs those they have */
async function buildLit({ device, code, layout, stats }, count, programs) {
  const [module, places] = await Promise.all([
    compileWGSL(device, "Arising plants' light", code + LIT_WGSL(count, programs)),
    buildPlaces(device, stats),
  ]);
  const visibility = GPUShaderStage.COMPUTE;
  const own = device.createBindGroupLayout({
    label: "Arising plants' light",
    entries: [
      ...Array.from({ length: 7 }, (_, binding) => ({
        binding,
        visibility,
        buffer: { type: /** @type {GPUBufferBindingType} */ (binding < 6 ? 'read-only-storage' : 'storage') },
      })),
      { binding: 7, visibility, texture: {} },
      { binding: 8, visibility, sampler: {} },
      ...[9, 10].map((binding) => ({ binding, visibility, buffer: {} })),
    ],
  });
  const pipeline = await device.createComputePipelineAsync({
    label: "Arising plants' light",
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
    compute: { module, entryPoint: 'lit_cs' },
  });
  stats.pipelineBuilds++;
  return { own, pipeline, places };
}
/**
 * The pieces in view, lit: made anew for every picture, one after another in the order they are drawn.
 * @param {import('./light.js').LayerContext} context
 */
function createLit(context, { own, pipeline, places: finding }, { table, limbs, sway, pieces, wood, matters }) {
  const { device, group, stats, lattice, ring } = context;
  const gpu = allocator(device, stats);
  let runs, lit, bindings, woodRuns, places, found;
  /** room for so many runs, pieces and wood: each time the need passes it, an eighth more than that */
  function room(ofRuns, ofPieces, ofWood) {
    const { STORAGE, COPY_DST } = GPUBufferUsage;
    const short = (buffer, size) => !buffer || buffer.size < size;
    if (!short(runs, 8 * ofRuns) && !short(lit, LIT_BYTES * ofPieces) && !short(places, 4 * ofWood)) return false;
    const grown = (buffer, label, bytes, count, usage) => {
      if (!short(buffer, bytes * count)) return buffer;
      if (buffer) gpu.free(buffer);
      return gpu.buffer({ label, size: bytes * Math.ceil(1.125 * Math.max(count, 64)), usage });
    };
    runs = grown(runs, 'Arising plants in view', 8, ofRuns, STORAGE | COPY_DST);
    lit = grown(lit, 'Arising plant pieces, lit', LIT_BYTES, ofPieces, STORAGE);
    woodRuns = grown(woodRuns, 'Arising wood in view', 16, runs.size / 8, STORAGE | COPY_DST);
    places = grown(places, 'Arising wood among the lit', 4, ofWood, STORAGE);
    found = device.createBindGroup({
      layout: finding.getBindGroupLayout(0),
      entries: [woodRuns, wood, places].map((buffer, binding) => ({ binding, resource: { buffer } })),
    });
    bindings = device.createBindGroup({
      layout: own,
      entries: [
        ...[table, limbs, sway.winds, sway.swings, pieces, runs, lit].map((buffer) => ({ buffer })),
        lattice.view,
        lattice.filter,
        { buffer: ring },
        { buffer: matters },
      ].map((resource, binding) => ({ binding, resource })),
    });
    return true;
  }
  room(1, 1, 1);
  return {
    get lit() {
      return lit;
    },
    get places() {
      return places;
    },
    /** `list`: each run's first place among the lit and its first piece; `woodRuns`: its first place among the wood in view, its
     * first of the wood, and how far its pieces' numbers are from their places; says whether what it fills has moved */
    encode(encoder, { list, total, woodRuns: ofRuns, wood: ofWood }) {
      const moved = room(list.length + 1, total, ofWood);
      const words = Uint32Array.from([list.length, total, ...list.flat()]);
      device.queue.writeBuffer(runs, 0, words);
      const wooden = Uint32Array.from([ofRuns.length, ofWood, 0, 0, ...ofRuns.flat()]);
      device.queue.writeBuffer(woodRuns, 0, wooden);
      stats.uploadedBytes += words.byteLength + wooden.byteLength;
      if (total === 0) return moved;
      const pass = encoder.beginComputePass({ label: "Arising plants' light" });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bindings);
      pass.dispatchWorkgroups(Math.ceil(total / 64));
      if (ofWood > 0) {
        pass.setPipeline(finding);
        pass.setBindGroup(0, found);
        pass.dispatchWorkgroups(Math.ceil(ofWood / 64));
      }
      pass.end();
      return moved;
    },
    destroy() {
      for (const held of [runs, lit, woodRuns, places]) gpu.free(held);
    },
  };
}

/**
 * Which plants a view can show, as runs [from, to) of their order. A plant is a ball round its middle: against the four
 * sides of a perspective view, and for the other lenses against the cone round the canvas's corners.
 */
export function visible(view, plants, reach, first, behind) {
  const count = first.length - 1;
  const [f, r, u] = [0, 4, 8].map((i) => [view[i], view[i + 1], view[i + 2]]);
  const flat = view[14] < 0.5;
  // the sides' inward normals: forward x half the canvas in pixels, each way across and up (right and up are per pixel)
  const px = Math.hypot(r[0], r[1], r[2]);
  const sides = [
    [r, view[12]],
    [r, -view[12]],
    [u, view[13]],
    [u, -view[13]],
  ].map(([way, half]) => {
    const s = Math.sign(half);
    const n = [0, 1, 2].map((k) => f[k] * Math.abs(half) * px + (s * way[k]) / px);
    const long = Math.hypot(...n);
    return n.map((x) => x / long);
  });
  // how far from the view's middle a corner is, as an angle (the widest any lens but the perspective one shows)
  const corner = Math.hypot(view[12], view[13]) * px;
  const widest = view[14] < 1.5 ? 2 * Math.atan(corner / 2) : corner;
  const runs = [];
  let from = -1;
  for (let i = 0; i < count; i++) {
    let seen = first[i + 1] > first[i] && !behind[i];
    if (seen) {
      const out = reach[2 * i];
      const up = reach[2 * i + 1];
      const x = plants[i * PLANT];
      const y = plants[i * PLANT + 1] + up / 2;
      const z = -plants[i * PLANT + 2];
      const ball = 1.1 * Math.sqrt(out * out + (up * up) / 4) + 0.3; // (Math.hypot is several times slower)
      if (flat) {
        for (let k = 0; k < 4 && seen; k++) seen = sides[k][0] * x + sides[k][1] * y + sides[k][2] * z > -ball;
      } else {
        const far = Math.hypot(x, y, z);
        const off = Math.acos(Math.max(-1, Math.min(1, (f[0] * x + f[1] * y + f[2] * z) / far)));
        seen = far <= ball || off - Math.asin(ball / far) < widest;
      }
    }
    if (seen && from < 0) from = i;
    if (!seen && from >= 0) {
      runs.push([from, i]);
      from = -1;
    }
  }
  if (from >= 0) runs.push([from, count]);
  return runs;
}

/** so many pieces that do not show are drawn with their neighbours rather than cost a draw of their own */
const GAP = 64;
/** Puts [from, to) at the end of the ranges, which come in order. @param {number[][]} ranges */
function append(ranges, from, to) {
  if (to <= from) return;
  const last = ranges.at(-1);
  if (last && from - last[1] <= GAP) last[1] = to;
  else ranges.push([from, to]);
}

/**
 * The pieces of those plants in view that may show in a picture's rows: ranges of the lit, and of the wood in view.
 * A plant's box reaches as far down as out, for what hangs below its foot, and by much more for the wind: with less
 * room, single pixels of far plants were lost (measured against the whole).
 */
function inBand(runs, rows, { plants, reach, first, firstWood }, shows) {
  /** @type {{lit: number[][], wood: number[][]}} */
  const found = { lit: [], wood: [] };
  let [lit, wood] = [0, 0];
  for (const [a, b] of runs)
    for (let i = a; i < b; i++) {
      const [count, ofWood] = [first[i + 1] - first[i], firstWood[i + 1] - firstWood[i]];
      const at = i * PLANT;
      const sway = 0.15 * plants[at + 3] + 1;
      const out = reach[2 * i] + sway;
      const [x, y, z] = [plants[at], plants[at + 1], -plants[at + 2]];
      // (while it grows, its leaves hang where they were not laid)
      const may =
        plants[at + 11] < 1 || shows(rows, x - out, x + out, y - out, y + reach[2 * i + 1] + sway, z - out, z + out);
      if (may) {
        append(found.lit, lit, lit + count);
        append(found.wood, wood, wood + ofWood);
      }
      lit += count;
      wood += ofWood;
    }
  return found;
}

/** Draws what is solid of these pieces: the wood, and the depth of the leaves that hide others.
 * @param {{lit: number[][], wood: number[][]}} found @param {number[][]} hiders
 * @param {(way: string, count: number, first: number, corners?: number) => void} draw */
function solidOf({ lit, wood }, hiders, draw) {
  for (const [from, to] of wood) draw('solid', to - from, from);
  for (const [first, count] of hiders)
    for (const [from, to] of lit) {
      const [a, b] = [Math.max(first, from), Math.min(first + count, to)];
      if (b > a) draw('hiding', b - a, a, 8);
    }
}
/** Draws what is blended of these pieces, in the order they are listed, the farthest first: the hiders in their outlines.
 * @param {{lit: number[][]}} found @param {number[][]} hiders
 * @param {(way: string, count: number, first: number, corners?: number) => void} draw */
function blendedOf({ lit }, hiders, draw) {
  for (const [from, to] of lit) {
    let at = from;
    for (const [first, count] of [...hiders, [to, 0]]) {
      const [a, b] = [Math.max(first, from), Math.min(first + count, to)];
      if (b < a || (count && b === a)) continue;
      draw('blended', a - at, at);
      draw('outlined', b - a, a, 8);
      at = b;
    }
  }
}

/** The ways a piece is drawn, for each target format: solid wood, the depth of whole leaves, and the rest,
 * blended, the leaves of near plants in their outlines. */
async function createPipelines({ device, code, layout, formats, depth, stats }, own, count, programs) {
  const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout, own] });
  const ways = {
    solid: { corners: 'wood_vs', pixels: 'solid', target: { blend: LAID.solid } },
    hiding: { corners: 'hiding_vs', pixels: 'hiding', target: { writeMask: 0 } },
    blended: { corners: 'vs', pixels: 'blended', target: { blend: LAID.over } },
    outlined: { corners: 'leaf_vs', pixels: 'blended', target: { blend: LAID.over } },
  };
  const pipelines = { solid: new Map(), hiding: new Map(), blended: new Map(), outlined: new Map() };
  const module = await compileWGSL(device, 'Arising plants', code + PLANTS_WGSL(count, programs));
  await Promise.all(
    formats.flatMap((format) =>
      Object.entries(ways).map(async ([way, { corners, pixels, target }]) => {
        const pipeline = await device.createRenderPipelineAsync({
          label: `Arising plants, ${way}, ${format}`,
          layout: pipelineLayout,
          vertex: { module, entryPoint: corners },
          fragment: { module, entryPoint: pixels, targets: [{ format, ...target }] },
          primitive: { topology: 'triangle-strip' },
          // (a leaf is not hidden by its own depth)
          depthStencil: pixels === 'blended' ? { ...depth.blended, depthCompare: 'less-equal' } : depth.solid,
        });
        stats.pipelineBuilds++;
        pipelines[way].set(format, pipeline);
      }),
    ),
  );
  return pipelines;
}

/** What was made, and when, ms from the page's start. @template T @param {Promise<T>} making @returns {Promise<[T, number]>} */
const timed = async (making) => [await making, performance.now()];

/** What a piece is drawn with: the lit pieces, the leaves' pictures and the bark's, and the outlines. @param {GPUDevice} device */
function drawnLayout(device) {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  return device.createBindGroupLayout({
    label: 'Arising plants',
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: { type: 'read-only-storage' } },
      ...[1, 2].map((binding) => ({ binding, visibility: FRAGMENT, texture: { viewDimension: '2d-array' } })),
      ...[3, 4].map((binding) => ({ binding, visibility: FRAGMENT, sampler: {} })),
      { binding: 5, visibility: VERTEX, buffer: {} },
      { binding: 6, visibility: VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 7, visibility: VERTEX | FRAGMENT, buffer: { type: 'read-only-storage' } },
      { binding: 8, visibility: FRAGMENT, buffer: {} },
    ],
  });
}

/** Paints the bark's pictures. @param {GPUDevice} device @param {GPUTexture} bark */
async function skin(device, bark) {
  const facing = { code: BARK_FACING, entry: 'facing_fs' };
  await paint(device, 'Arising bark', bark, { code: BARK, entry: 'surface_fs' }, facing);
  await shrink(device, bark);
}
/** The leaves' pictures, on the graphics card. @param {GPUDevice} device @param {ReturnType<typeof allocator>} gpu @param {ImageBitmap[]} shoots */
async function foliageOf(device, gpu, shoots) {
  const side = shoots[0].width;
  const leaves = pictures(gpu, 'Arising foliage', side, shoots.length);
  for (const [layer, source] of shoots.entries()) {
    device.queue.copyExternalImageToTexture(
      { source },
      { texture: leaves, origin: [0, 0, layer], premultipliedAlpha: true },
      [side, side],
    );
    source.close();
  }
  await shrink(device, leaves);
  return leaves;
}

/** The leaves' outlines, on the card. @param {GPUDevice} device @param {ReturnType<typeof allocator>} gpu @param {any} corners */
function outlineOf(device, gpu, corners) {
  const usage = GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST;
  const outline = gpu.buffer({ label: "Arising leaves' outlines", size: corners.byteLength, usage });
  device.queue.writeBuffer(outline, 0, corners);
  return outline;
}

/** What draws the plants' shade, once it is built. @param {import('./light.js').LayerContext} context */
async function buildShade({ device, shade }) {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const label = "Arising plants' shade";
  const shadeLayout = device.createBindGroupLayout({
    label,
    entries: [{ binding: 0, visibility: VERTEX | FRAGMENT, buffer: { type: 'read-only-storage' } }],
  });
  const module = await compileWGSL(device, label, shade.code + SHADE_WGSL);
  const shading = await device.createRenderPipelineAsync({
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [shade.layout, shadeLayout] }),
    vertex: { module, entryPoint: 'vs' },
    fragment: { module, entryPoint: 'fs', targets: [shade.veil.target] },
    primitive: { topology: 'triangle-strip' },
    depthStencil: shade.veil.depthStencil,
  });
  return { shadeLayout, shading };
}
const linear = /** @type {const} */ ({ minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear' });
/** what a program is given, in the order of its bindings */
const boundTo = (device, layout, given) =>
  device.createBindGroup({ layout, entries: given.map((resource, binding) => ({ binding, resource })) });

/**
 * @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene
 * @returns {Promise<import('./light.js').Layer & {stats: any, ceiling: number, leafAlong: (way: number[]) => number}>}
 */
export async function createPlants(context, { things, land, river }) {
  const { device, group } = context;
  const gpu = allocator(device, context.stats);
  const [start, own] = [performance.now(), drawnLayout(device)];
  const { shade } = context;
  const known = /** @type {const} */ ([mattersOf(things.looks).length + MORE_MATTERS, programsOf(things.looks)]);
  const bark = pictures(gpu, 'Arising bark', BARK_SIDE, BARKS);
  const [[laid, laidAt], [[drawnBy, forSway, lights, { shadeLayout, shading }], builtAt]] = await Promise.all([
    timed(layPlants({ plants: things.plants, looks: things.looks, ...land, water: river.levels })),
    timed(
      Promise.all([
        createPipelines(context, own, ...known),
        buildSway(context),
        buildLit(context, ...known),
        buildShade(context),
      ]),
    ),
    skin(device, bark),
  ]);
  const { all } = laid;
  const outline = outlineOf(device, gpu, laid.outlines);
  const stats = {
    layMs: laid.ms,
    /** when the leaves and branches were laid out, and the programs built, ms from the page's start */
    ...{ laidAt, builtAt },
    plants: laid.behind.length,
    hidden: laid.hidden,
    pieces: all.first.at(-1),
    drawn: 0,
  };
  let [pipelines, forLit] = [drawnBy, lights];
  const drawn = (table, lists, held, matters) => {
    const sway = createSway(context, forSway, {
      ...{ table, limbs: held.limbs, owners: lists.owners, plants: lists.behind.length },
    });
    const light = createLit(context, forLit, { table, sway, matters, ...held });
    return { sway, light, shadeGroup: boundTo(device, shadeLayout, [{ buffer: table }]) };
  };
  const stand = createStand({ context, gpu, laid, things, land, river }, drawn, async (programs) => {
    const [drawing, light, use] = await Promise.all([
      createPipelines(context, own, stand.room, programs),
      buildLit(context, stand.room, programs),
      mirrored?.learn(programs),
    ]);
    [pipelines, forLit] = [drawing, light];
    use?.();
  });
  const leaves = await foliageOf(device, gpu, laid.leaves);
  const samplers = [{}, { addressModeU: 'repeat', addressModeV: 'repeat' }].map((over) =>
    device.createSampler({ ...linear, ...over }),
  );
  const bind = () =>
    boundTo(device, own, [
      { buffer: stand.now.light.lit },
      leaves.createView({ dimension: '2d-array' }),
      bark.createView({ dimension: '2d-array' }),
      ...samplers,
      { buffer: outline },
      { buffer: stand.now.light.places },
      { buffer: stand.now.table },
      { buffer: stand.matters },
    ]);
  let bindings = bind();
  stats.readyMs = performance.now() - start;

  let [woodSeen, shown] = [0, /** @type {number[][]} */ ([])]; // (shown: the runs of plants in view, as lit)
  let hiders = []; // the pieces, first and count, of the plants near enough that their leaves hide others
  /** the pieces in view, the farthest first, and the wood among them */
  function listed() {
    const values = context.pictureValues();
    const { plants, first, firstWood, widest } = stand.now;
    const { now } = stand;
    const inView = visible(values, plants, now.reach, first, now.behind);
    const runs = now.more ? inOrder(inView, now.count, now.before) : inView;
    shown = runs;
    const list = [];
    hiders = [];
    const pixel = Math.sqrt(values[4] ** 2 + values[5] ** 2 + values[6] ** 2);
    const woodRuns = [];
    let total = 0;
    woodSeen = 0;
    for (const [a, b] of runs) {
      const ofWood = firstWood[b] - firstWood[a];
      list.push([total, first[a]]);
      if (ofWood > 0) woodRuns.push([woodSeen, firstWood[a], (first[a] - total) >>> 0, 0]);
      for (let i = a; i < b; i++) {
        const count = first[i + 1] - first[i];
        const [x, y, z] = [plants[i * PLANT], plants[i * PLANT + 1], plants[i * PLANT + 2]];
        if (count === 0 || widest[i] < LEAF_HIDES * pixel * Math.sqrt(x * x + y * y + z * z)) continue;
        const at = total + first[i] - first[a];
        const last = hiders.at(-1);
        if (last && last[0] + last[1] === at) last[1] += count;
        else hiders.push([at, count]);
      }
      total += first[b] - first[a];
      woodSeen += ofWood;
    }
    stats.drawn = total;
    return { list, total, woodRuns, wood: woodSeen };
  }
  function draw(pass, pipeline, count, first, corners = 4) {
    if (count === 0) return;
    pass.setPipeline(pipeline);
    for (const [i, bound] of [group, bindings].entries()) pass.setBindGroup(i, bound);
    pass.draw(corners, count, 0, first);
  }
  /** the pieces that may show in a picture's rows (all of them, with no rows) @param {number[] | undefined} rows */
  const found = (rows) =>
    rows
      ? inBand(shown, rows, stand.now, inRows(context.pictureValues()))
      : { lit: [[0, stats.drawn]], wood: [[0, woodSeen]] };
  const put = (pass, format) => (way, count, first, c) => draw(pass, pipelines[way].get(format), count, first, c);
  const pictured = (/** @type {number[]} */ trees) =>
    createMirroredTrees(context, {
      ...{ laid: stand.now, trees, pieces: stand.held.pieces, table: stand.now.table, leaves },
      ...{ matters: stand.matters, count: stand.room, programs: stand.programs() },
    });
  /** as grown and as leafy as the scene has them now (light.wgsl, seasonNow and grownNow) */
  const grow = (values = context.pictureValues()) => stand.grow(values[33], values[37]);
  let mirrored = /** @type {Awaited<ReturnType<typeof createMirroredTrees>>|null} */ (null);
  let gone = false;
  return {
    ...{ name: 'plants', sways: true, stats },
    get ceiling() {
      return stand.now.ceiling;
    },
    /** Stands these beside the file's own, in place of those added before. Whether the water may show others than it does: it
     * is to be told by `mirror`. @param {any[]} added each with its look (drawn.ts, plantDrawn) */
    async add(added) {
      const shows = await stand.add(added);
      if (gone) return false;
      bindings = bind();
      mirrored?.moved(stand.held.pieces, stand.now.table, stand.now);
      Object.assign(stats, { plants: stand.now.behind.length, pieces: stand.now.first.at(-1) });
      shade.renew();
      return shows;
    },
    ...{ table: () => stand.now.table, leave: stand.leave, broad: stand.broad, leafAlong: stand.leafAlong },
    /** what moves the limbs (CARRY), others whenever plants are added */
    moves: () => [stand.held.limbs, stand.now.sway.winds, stand.now.sway.swings],
    grow,
    prepare(encoder) {
      grow();
      stand.now.sway.prepare(encoder);
      mirrored?.prepare(encoder);
      if (stand.now.light.encode(encoder, listed())) bindings = bind();
    },
    solid(pass, format, rows) {
      solidOf(found(rows), hiders, put(pass, format));
    },
    blended(pass, format, rows) {
      blendedOf(found(rows), hiders, put(pass, format));
    },
    shade(pass) {
      pass.setPipeline(shading);
      pass.setBindGroup(1, stand.now.shadeGroup);
      drawBoxes(pass, stand.now.behind.length);
    },
    /** What stands there now; the plants as they were asked for, with how they look; what they are of, and the pictures
     * of their bark (painting.js). */
    standing: () => stand.now,
    asked: () => ({ plants: stand.asked(), looks: stand.known() }),
    matters: () => mattersOf(stand.known()),
    bark: () => bark,
    /** Pictures the trees that the water can turn back to the Eye, and gives them: null when there is none. */
    async mirror() {
      const trees = mirroredTrees(stand.now, land, river.levels);
      stats.mirrored = trees.length;
      if (trees.length === 0) return null;
      const made = await pictured(trees);
      if (gone) {
        made.destroy();
        return null;
      }
      // (others may have come while it was built)
      made.moved(stand.held.pieces, stand.now.table, stand.now);
      mirrored?.destroy();
      mirrored = made;
      return made;
    },
    destroy() {
      gone = true;
      mirrored?.destroy();
      stand.destroy();
      for (const one of [outline, leaves, bark]) gpu.free(one);
    },
  };
}
