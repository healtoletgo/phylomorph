// The plants of the estuary: trees, ferns and shrubs, as Landfall makes and draws them.
import { BARK, BARK_SIDE, BARKS } from './bark-wgsl.js';
import { allocator, compileWGSL } from './gpu.js';
import { clockIn } from './light.js';
import { paint, pictures, shrink } from './pictures.js';
import { looksIn } from './plant-looks.js';
import { layPlants } from './plants-laid.js';
import { createMirroredTrees, mirroredTrees } from './plants-mirrored.js';
import { LEAF_HIDES, LIT_WGSL, PLANTS_WGSL, SHADE_WGSL, SWAY_WGSL, WOOD_PLACES_WGSL } from './plants-wgsl.js';
import { drawBoxes } from './shadow.js';

const PLANT = 12; // numbers a plant in the table: its foot, height, crown, stem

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

/** @param {import('./light.js').LayerContext} context @param {number} looks how many ways the plants look */
async function buildLit({ device, code, layout, stats }, looks) {
  const [module, places] = await Promise.all([
    compileWGSL(device, "Arising plants' light", code + LIT_WGSL(looks)),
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
function createLit(context, { own, pipeline, places: finding }, { table, limbs, sway, pieces, wood, looks }) {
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
        { buffer: looks },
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

const PIECE = 16; // numbers a piece (plants-wgsl.js, Piece)
const NEAR = 60; // metres to the farthest plant whose leaves are looked through one at a time
/** How far along a way (east, up, north) it first meets a leaf that is out, metres; Infinity: none.
 * @param {{plants: Float32Array, reach: Float32Array}} laid @param {{data: Float32Array, first: Uint32Array}} pieces
 * @param {number[]} way */
export function meetsLeaf({ plants, reach }, { data, first }, [east, up, north]) {
  const words = new Uint32Array(data.buffer, data.byteOffset, data.length);
  const way = [east, up, -north];
  /** how far along it is, and how far off, of a place (Landfall's way about) */
  const by = (x, y, z) => {
    const along = x * way[0] + y * way[1] + z * way[2];
    return [along, Math.hypot(x - along * way[0], y - along * way[1], z - along * way[2])];
  };
  let nearest = Infinity;
  for (let i = 0; i + 1 < first.length; i++) {
    if (first[i + 1] === first[i]) continue;
    const [x, y, z] = plants.subarray(i * PLANT, i * PLANT + 3);
    const [out, tall] = reach.subarray(2 * i, 2 * i + 2);
    const ball = Math.hypot(out, tall / 2) + 0.3;
    const [from, off] = by(x, y + tall / 2, z);
    if (off > ball || from < -ball || from - ball > Math.min(nearest, NEAR)) continue;
    // (while a plant grows, or its leaves come and fall, they are not where they were laid)
    if (plants[i * PLANT + 10] < 0.5 || plants[i * PLANT + 11] < 1) continue;
    for (let at = PIECE * first[i]; at < PIECE * first[i + 1]; at += PIECE) {
      if ((words[at + 8] & 31) < 2) continue;
      const [a, b, c, p, q, r, wide] = data.subarray(at, at + 7);
      const [far, aside] = by(a + p / 2, b + q / 2, c + r / 2);
      if (far > 0 && far < nearest && aside < 0.6 * wide) nearest = far;
    }
  }
  return nearest;
}

/** Half the width of each plant's widest leaf, metres. */
function widestLeaves({ data, first }) {
  const each = data.length / Math.max(first.at(-1), 1);
  const words = new Uint32Array(data.buffer, data.byteOffset, data.length);
  return Float32Array.from({ length: first.length - 1 }, (_, i) => {
    let widest = 0;
    // (a leaf's word holds its picture + 2, from 2 up: plants-wgsl.js, Piece)
    for (let at = each * first[i]; at < each * first[i + 1]; at += each)
      if ((words[at + 8] & 31) >= 2) widest = Math.max(widest, data[at + 6]);
    return widest;
  });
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

/** The ways a piece is drawn, for each target format: solid wood, the depth of whole leaves, and the rest,
 * blended, the leaves of near plants in their outlines. */
async function createPipelines({ device, code, layout, formats, depth, stats }, own) {
  const over = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' };
  const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout, own] });
  const ways = {
    solid: { corners: 'wood_vs', pixels: 'solid', target: {} },
    hiding: { corners: 'hiding_vs', pixels: 'hiding', target: { writeMask: 0 } },
    blended: { corners: 'vs', pixels: 'blended', target: { blend: { color: over, alpha: over } } },
    outlined: { corners: 'leaf_vs', pixels: 'blended', target: { blend: { color: over, alpha: over } } },
  };
  const pipelines = { solid: new Map(), hiding: new Map(), blended: new Map(), outlined: new Map() };
  const module = await compileWGSL(device, 'Arising plants', code + PLANTS_WGSL);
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

/** Keeps the year and the growth in the table of plants; `changed` is called when it holds something new.
 * @param {{plants: Float32Array, starts: Float32Array, late: number, sizes: Float32Array}} laid
 * @param {import('./plant-looks.js').Look[]} looks @param {() => void} changed @returns {(out: number, grown: number) => void} */
function growthOf({ plants, starts, late, sizes }, looks, changed) {
  const count = plants.length / PLANT;
  // What the year and the growth make of each plant, which its light and its shade read too: the share of its leaves that
  // are out, and how tall it stands of what it will be
  let [leafOut, grown] = [1, 1];
  const steps = sizes.length - 1;
  return (out, now) => {
    if (out === leafOut && now === grown) return;
    [leafOut, grown] = [out, now];
    for (let i = 0; i < count; i++) {
      plants[i * PLANT + 10] = 1 - looks[plants[i * PLANT + 7]].leafFall * (1 - out);
      plants[i * PLANT + 11] = sizes[Math.round(steps * Math.min(1, Math.max(0, now * (1 + late) - starts[i])))];
    }
    changed();
  };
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
    ],
  });
}

/** Paints the bark's pictures. @param {GPUDevice} device @param {GPUTexture} bark */
async function skin(device, bark) {
  await paint(device, 'Arising bark', bark, BARK);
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

/**
 * @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene
 * @returns {Promise<import('./light.js').Layer & {stats: any, ceiling: number, leafAlong: (way: number[]) => number}>}
 */
export async function createPlants(context, { things, land, river }) {
  const { device, group } = context;
  const gpu = allocator(device, context.stats);
  const start = performance.now();
  const own = drawnLayout(device);
  const linear = { minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear' };
  const { shade } = context;
  const bark = pictures(gpu, 'Arising bark', BARK_SIDE, BARKS);
  const [[laid, laidAt], [[pipelines, forSway, forLit, { shadeLayout, shading }], builtAt]] = await Promise.all([
    timed(layPlants({ plants: things.plants, ...land, water: river.levels })),
    timed(
      Promise.all([
        createPipelines(context, own),
        buildSway(context),
        buildLit(context, things.looks.length),
        buildShade(context),
      ]),
    ),
    skin(device, bark),
  ]);
  const { all, wood, behind, ceiling, owners, outlines, leaves: shoots } = laid;
  const stats = {
    layMs: laid.ms,
    /** when the leaves and branches were laid out, and the programs built, ms from the page's start */
    ...{ laidAt, builtAt },
    plants: behind.length,
    hidden: laid.hidden,
    pieces: all.first.at(-1),
    drawn: 0,
  };
  const buffer = (label, data, usage) => {
    const made = gpu.buffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(made, 0, data);
    return made;
  };
  const pieces = buffer('Arising plant pieces', all.data, GPUBufferUsage.STORAGE);
  const woods = buffer('Arising wood', wood.numbers, GPUBufferUsage.STORAGE);
  const table = buffer('Arising plants', laid.plants, GPUBufferUsage.STORAGE);
  const looks = buffer("Arising plants' looks", looksIn(things.looks), GPUBufferUsage.UNIFORM);
  const outline = buffer("Arising leaves' outlines", outlines, GPUBufferUsage.UNIFORM);
  const limbs = buffer('Arising limbs', laid.limbs, GPUBufferUsage.STORAGE);
  const sway = createSway(context, forSway, { table, limbs, owners, plants: stats.plants });
  const light = createLit(context, forLit, { table, limbs, sway, pieces, wood: woods, looks });
  const leaves = await foliageOf(device, gpu, shoots);
  const samplers = [
    device.createSampler(linear),
    device.createSampler({ ...linear, addressModeU: 'repeat', addressModeV: 'repeat' }),
  ];
  const bind = () =>
    device.createBindGroup({
      layout: own,
      entries: [
        { buffer: light.lit },
        leaves.createView({ dimension: '2d-array' }),
        bark.createView({ dimension: '2d-array' }),
        ...samplers,
        { buffer: outline },
        { buffer: light.places },
      ].map((resource, binding) => ({ binding, resource })),
    });
  let bindings = bind();
  const shadeGroup = device.createBindGroup({
    layout: shadeLayout,
    entries: [{ binding: 0, resource: { buffer: table } }],
  });
  stats.readyMs = performance.now() - start;

  const widest = widestLeaves(all);
  let woodSeen = 0;
  let hiders = []; // the pieces, first and count, of the plants near enough that their leaves hide others
  /** the pieces in view, the farthest first, and the wood among them */
  function listed() {
    const values = context.pictureValues();
    const runs = visible(values, laid.plants, laid.reach, all.first, behind);
    const list = [];
    hiders = [];
    const pixel = Math.sqrt(values[4] ** 2 + values[5] ** 2 + values[6] ** 2);
    const woodRuns = [];
    let total = 0;
    woodSeen = 0;
    for (const [a, b] of runs) {
      const ofWood = wood.first[b] - wood.first[a];
      list.push([total, all.first[a]]);
      if (ofWood > 0) woodRuns.push([woodSeen, wood.first[a], (all.first[a] - total) >>> 0, 0]);
      for (let i = a; i < b; i++) {
        const count = all.first[i + 1] - all.first[i];
        const [x, y, z] = [laid.plants[i * PLANT], laid.plants[i * PLANT + 1], laid.plants[i * PLANT + 2]];
        if (count === 0 || widest[i] < LEAF_HIDES * pixel * Math.sqrt(x * x + y * y + z * z)) continue;
        const at = total + all.first[i] - all.first[a];
        const last = hiders.at(-1);
        if (last && last[0] + last[1] === at) last[1] += count;
        else hiders.push([at, count]);
      }
      total += all.first[b] - all.first[a];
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
  const setGrowth = growthOf(laid, things.looks, () => {
    device.queue.writeBuffer(table, 0, laid.plants);
    shade.renew();
  });
  /** the trees the water shows, once they are asked for */
  let mirrored = /** @type {Awaited<ReturnType<typeof createMirroredTrees>>|null} */ (null);
  let gone = false;
  return {
    name: 'plants',
    stats,
    ceiling,
    leafAlong: (way) => meetsLeaf(laid, all, way),
    prepare(encoder) {
      const values = context.pictureValues(); // (light.wgsl, seasonNow and grownNow)
      setGrowth(values[33], values[37]);
      sway.prepare(encoder);
      mirrored?.prepare(encoder);
      if (light.encode(encoder, listed())) bindings = bind();
    },
    solid(pass, format) {
      draw(pass, pipelines.solid.get(format), woodSeen, 0);
      for (const [first, count] of hiders) draw(pass, pipelines.hiding.get(format), count, first, 8);
    },
    blended(pass, format) {
      // (in the order they are listed, the farthest first)
      let at = 0;
      for (const [first, count] of [...hiders, [stats.drawn, 0]]) {
        draw(pass, pipelines.blended.get(format), first - at, at);
        draw(pass, pipelines.outlined.get(format), count, first, 8);
        at = first + count;
      }
    },
    shade(pass) {
      pass.setPipeline(shading);
      pass.setBindGroup(1, shadeGroup);
      drawBoxes(pass, stats.plants);
    },
    /** Pictures the trees that the water can turn back to the Eye, and gives them: null when there is none. */
    async mirror() {
      const trees = mirroredTrees(laid, things.looks, land, river.levels);
      stats.mirrored = trees.length;
      if (trees.length === 0) return null;
      const made = await createMirroredTrees(context, {
        laid,
        trees,
        pieces,
        table,
        leaves,
        looks,
        count: things.looks.length,
      });
      if (gone) {
        made.destroy();
        return null;
      }
      mirrored = made;
      return made;
    },
    destroy() {
      gone = true;
      mirrored?.destroy();
      sway.destroy();
      light.destroy();
      for (const held of [pieces, woods, table, limbs, looks, outline, leaves, bark]) gpu.free(held);
    },
  };
}
