// The scene as sheets of cut paper under its own sky (meta/design/paper.md). It takes the place of the land, the grass, the
// water, the plants, the rocks and the people, none of which is drawn while it is on: that is why it costs so little.

import { formChance } from '../language/hash.ts';
import { LAID as BLEND, FORMAT } from './depth.js';
import { allocator, compileWGSL } from './gpu.js';
import { message } from './messages.js';
import { programAt, withMore } from './painted.ts';
import { cutLand, ENDS, FACE_HIGH, FACE_ROUND, facings, isTree, ROUND, SHEETS } from './paper-cut.js';
import { CARD_NUMBERS, CARD_WGSL, LAND_WGSL, STEPS, TREE_CORNERS, TREE_NUMBERS, TREE_WGSL } from './paper-wgsl.js';
import { LAID as BODY, BUFFERS } from './people.js';
import { pictures, shrinking } from './pictures.js';
import { PLANT } from './plant-looks.ts';
import { estuary } from './shape.js';

/** sheets of their own at most: a tree and a rock less high than this, a metre out, are left to the land's */
const [TREES, ROCKS, HIGH, HUGE] = [100, 60, 0.035, 0.02];
/** the farthest of the land's sheets that a form's shadow falls on */
const NEAR_LAND = 4;
const [SIDE, PERSON] = [128, 512];
const CLEAR = [0, 0, 0, 0];

/** What cuts a form out: its shape as the Eye sees it, laid flat where it stands. `at`: its corners, in the Eye's frame;
 * `mark`: what its picture keeps of each, and under 0 last where the ground hides it */
const CUT = (
  /** @type {string} */ before,
  /** @type {string} */ given,
  /** @type {string} */ at,
  /** @type {string} */ mark,
) => /* wgsl */ `${before}
struct Cut { foot: vec4f, size: vec4f }
@group(0) @binding(0) var<uniform> cut: Cut;
struct Corner { @builtin(position) clip: vec4f, @location(0) mark: vec4f }
@vertex fn cut_vs(${given}) -> Corner {
  let p = ${at};
  let far = length(cut.foot.xz);
  let away = cut.foot.xz / far;
  let ahead = max(dot(p.xz, away), 0.05);
  let flat_ = vec2f(dot(p.xz, vec2f(away.y, -away.x)), p.y) * far / ahead;
  let on = vec2f(flat_.x / cut.size.x, 2.0 * (flat_.y - cut.foot.y) / cut.size.y - 1.0);
  return Corner(vec4f(on, clamp(ahead / (2.0 * far), 0.0, 1.0), 1.0), ${mark});
}
@fragment fn cut_fs(c: Corner) -> @location(0) vec4f {
  if c.mark.w < 0.0 { discard; }
  return vec4f(c.mark.rgb, 1.0);
}`;

/** How a sheet, its shadow and the land are laid. While it is paper the picture's alpha says where a form lies: 0 on the land
 * and the sky. A shadow multiplies what is there; where it gives its own strength as its alpha and there is no form, the rest
 * is added back, and nothing is changed. @type {Record<string, GPUBlendState>} */
const LAY = {
  land: { color: BLEND.over.color, alpha: { srcFactor: 'zero', dstFactor: 'zero' } },
  form: { color: BLEND.over.color, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } },
  shadow: {
    color: { srcFactor: 'dst', dstFactor: 'src-alpha-saturated' },
    alpha: { srcFactor: 'zero', dstFactor: 'one' },
  },
};

/** @param {import('./light.js').LayerContext} context @param {any} bodies */
async function pipelinesOf({ device, code, layout, formats, stats }, bodies, programs) {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const both = VERTEX | FRAGMENT;
  const unfiltered = /** @type {const} */ ({ sampleType: 'unfilterable-float' });
  const land = device.createBindGroupLayout({
    label: 'Arising paper land',
    entries: [
      { binding: 0, visibility: FRAGMENT, texture: unfiltered },
      { binding: 1, visibility: FRAGMENT, texture: unfiltered },
      { binding: 2, visibility: FRAGMENT, buffer: {} },
      { binding: 3, visibility: FRAGMENT, texture: unfiltered },
    ],
  });
  const card = device.createBindGroupLayout({
    label: 'Arising paper',
    entries: [
      { binding: 0, visibility: both, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: FRAGMENT, texture: unfiltered },
      { binding: 2, visibility: FRAGMENT, texture: { viewDimension: '2d-array' } },
      { binding: 3, visibility: FRAGMENT, sampler: {} },
    ],
  });
  const tree = device.createBindGroupLayout({
    label: 'Arising paper trees',
    entries: [
      { binding: 0, visibility: both, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: FRAGMENT, texture: unfiltered },
    ],
  });
  const one = device.createBindGroupLayout({
    label: 'Arising paper cut',
    entries: [{ binding: 0, visibility: both, buffer: {} }],
  });
  const { NOISE } = await import('./noise.js');
  const [landed, treed, carded, rocked, bodied] = await Promise.all([
    compileWGSL(device, 'Arising paper land', code + NOISE + LAND_WGSL(estuary.materials)),
    compileWGSL(device, 'Arising paper trees', code + NOISE + TREE_WGSL(estuary.materials)),
    compileWGSL(device, 'Arising paper', code + NOISE + CARD_WGSL(estuary.materials, programs)),
    compileWGSL(
      device,
      'Arising paper rocks',
      CUT(
        '',
        '@location(0) place: vec4f, @location(1) face: vec4f',
        'vec3f(place.xy, -place.z)',
        'vec4f(vec3f(face.xy, -face.z) * 0.5 + 0.5, floor(place.w))',
      ),
    ),
    compileWGSL(
      device,
      'Arising paper people',
      CUT(
        bodies.code + BODY,
        'c: Laid',
        'carried(carrier(c.joints, c.shares), shaped(c))',
        'vec4f(select(0.0, 1.0, c.facing.w > 0.0), 0.0, 0.0, 1.0)',
      ),
    ),
  ]);
  const over = { depthWriteEnabled: false, depthCompare: /** @type {const} */ ('less') };
  const always = { depthWriteEnabled: true, depthCompare: /** @type {const} */ ('always') };
  const nearest = { depthWriteEnabled: true, depthCompare: /** @type {const} */ ('less') };
  // (a crown lies on its own trunk, at one depth with it)
  const onto = { depthWriteEnabled: true, depthCompare: /** @type {const} */ ('less-equal') };
  /** @type {Map<string, GPURenderPipeline>} */
  const made = new Map();
  const make = async (name, format, layouts, module, [vs, fs], target, depthStencil, more = {}) => {
    const { buffers = [], ...rest } = more;
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising paper ${name} ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: layouts }),
      vertex: { module, entryPoint: vs, buffers },
      fragment: { module, entryPoint: fs, targets: [{ format, ...target }] },
      depthStencil: { format: FORMAT, ...depthStencil },
      ...rest,
    });
    stats.pipelineBuilds++;
    made.set(name + format, pipeline);
  };
  const strip = { primitive: { topology: 'triangle-strip' } };
  const corners = {
    buffers: [
      { arrayStride: 32, attributes: [0, 1].map((n) => ({ shaderLocation: n, offset: 16 * n, format: 'float32x4' })) },
    ],
  };
  await Promise.all([
    ...formats.flatMap((format) => [
      make('mask', format, [layout, land], landed, ['whole', 'mask_fs'], { writeMask: 0 }, always),
      make('land', format, [layout, land], landed, ['whole', 'land_fs'], { blend: LAY.land }, always),
      make('tree', format, [layout, tree], treed, ['tree_vs', 'tree_fs'], { blend: LAY.form }, onto, strip),
      make('treeShade', format, [layout, tree], treed, ['shade_vs', 'shade_fs'], { blend: LAY.shadow }, over, strip),
      make('card', format, [layout, card], carded, ['card_vs', 'card_fs'], { blend: LAY.form }, nearest, strip),
      make('cardShade', format, [layout, card], carded, ['card_vs', 'shadow_fs'], { blend: LAY.shadow }, over, strip),
    ]),
    make('rock', 'rgba8unorm', [one], rocked, ['cut_vs', 'cut_fs'], {}, nearest, corners),
    make('person', 'rgba8unorm', [one, bodies.layout], bodied, ['cut_vs', 'cut_fs'], {}, nearest, { buffers: BUFFERS }),
  ]);
  const get = (/** @type {string} */ name, format = 'rgba8unorm') => {
    const found = made.get(name + format);
    if (!found) throw new Error(`Paper: nothing draws "${name}" in ${format}. The formats are ${formats.join(', ')}.`);
    return found;
  };
  return { get, land, tree, card, one };
}

/** The sheets' edges, and two rows more: how high the near land stands at each bearing, on which shadows fall, and how high
 * all of it does. */
function withGround(/** @type {Float32Array} */ edges) {
  const all = new Float32Array(edges.length + 8 * ROUND).fill(-1e9, edges.length);
  all.set(edges);
  for (let k = 0; k < SHEETS; k++)
    for (let c = 0; c < ROUND; c++) {
      const [near, any] = [edges.length + 4 * c, edges.length + 4 * (ROUND + c)];
      const top = edges[4 * (k * ROUND + c)];
      if (k <= NEAR_LAND) all[near] = Math.max(all[near], top);
      all[any] = Math.max(all[any], top);
    }
  return all;
}

/** The trees that are sheets of their own, by their numbers: the largest to the Eye that it can see. */
function largest({ plants, behind }) {
  const all = [];
  for (let i = 0; i < behind.length; i++) {
    const [x, y, z, height] = plants.subarray(i * PLANT, i * PLANT + 4);
    if (behind[i] || plants[i * PLANT + 9] === 0 || !isTree(plants, i)) continue;
    const high = (height * plants[i * PLANT + 11]) / Math.max(1, Math.hypot(x, y, z));
    if (high >= HIGH) all.push({ i, high });
  }
  return all
    .sort((a, b) => b.high - a.high)
    .slice(0, TREES)
    .map(({ i }) => i);
}

/** a card's numbers, in the order of the program's Card @param {any} of */
const numbersOf = ({ foot, half, tall, layer, person = 0, chance = 0, depth, skin = CLEAR, clothes = CLEAR }) => [
  ...[...foot, half, tall, layer, person, chance, depth, 0, 0, 0],
  ...skin,
  ...clothes,
];
/** A tree as its paper is cut, in the order of the program's Tree: its own row of the plants' table (plant-pieces.ts,
 * layPlants), and what it is of. @param {Float32Array} row @param {any[]} matters */
function treeOf(row, matters) {
  const [x, y, z, height, middle, wide, deep, first, trunk] = row;
  const [grown, chance] = [row[11], row[12]];
  // (what crownOf, in plant-shapes.ts, made its middle and its width of)
  const narrows = Math.min(1, Math.max(0, (height - deep - middle) / (0.2 * deep)));
  const half = (0.5 * wide) / (0.5 - 0.1 * narrows);
  const [leaves, bark] = [matters[first], matters[first + 1]];
  /** the mean of the two ends of a colour, and some of what shines through */
  const mean = (/** @type {any} */ { color, transmission }) =>
    [0, 1, 2].map((k) => (color[0][k] + color[1][k]) / 2 + 0.12 * (transmission[0][k] + transmission[1][k]));
  const crown = [height - deep, deep, half].map((n) => n * grown);
  const [leaf, autumn] = leaves.paints.map(mean);
  return (/** @type {number} */ depth) => [
    ...[x, y, -z, depth, ...crown, narrows, trunk * grown, height * grown, chance, 0],
    ...[...leaf, 0, ...(leaves.turns ? autumn : leaf), 0, ...mean(bark.paints[0]), 0],
  ];
}
/** Where a form stands among the land's sheets, metres as the picture's depth has them: before the whole of the sheet it is
 * on, and behind the whole of the one before that. @param {Float32Array} edges @param {number[]} foot */
function depthOf(edges, [x, , north]) {
  const far = Math.hypot(x, north);
  const c = Math.round(((Math.atan2(x, north) / (2 * Math.PI) + 1) % 1) * ROUND) % ROUND;
  const end = (/** @type {number} */ of) => (of < 0 ? 0 : edges[4 * (of * ROUND + c) + 1]);
  let k = 0;
  while (k < SHEETS - 1 && end(k) < far) k++;
  const share = Math.min(0.97, Math.max(0.03, (far - end(k - 1)) / (end(k) - end(k - 1))));
  const from = k > 0 ? ENDS[k - 1] : 0.5;
  return from + share * (ENDS[k] - from);
}
const linear = (/** @type {number[]} */ colour) => [...colour.map((x) => x ** 2.2), 1];

/** @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene */
// biome-ignore lint/complexity/noExcessiveLinesPerFunction: the sheets, what cuts them and what lays them are one layer
export function createPaper(context, { things, bodies, state, layer, fail }) {
  const { device, stats } = context;
  const gpu = allocator(device, stats);
  const { UNIFORM, STORAGE, COPY_DST } = GPUBufferUsage;
  const { TEXTURE_BINDING, RENDER_ATTACHMENT } = GPUTextureUsage;
  const wanted = () => state().look === 'paper';
  /** @type {Awaited<ReturnType<typeof pipelinesOf>> | null} */
  let drawn = null;
  /** what paints rocks and people, as the programs above have it @type {readonly string[]} */
  let painters = [];
  /** @type {((encoder: GPUCommandEncoder, texture: GPUTexture) => void) | null} */
  let shrink = null;
  /** @type {import('./ground.js').Ground | null} */
  let land = null;
  let lands = 0;
  let gone = false;
  /** the sheets as they are laid now, what they were cut from, and what is being cut @type {any} */
  let laid = null;
  let cutting = '';
  let failed = '';
  /** the plants' own table is made anew when others stand @type {Map<any, number>} */
  const tables = new Map();
  const paper = gpu.buffer({ label: 'Arising paper', size: 32, usage: UNIFORM | COPY_DST });
  const smoothly = device.createSampler({ minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear' });
  /** what the outlines hang on: the land, what stands on it and how far that has grown */
  const cutFrom = () => {
    const known = (/** @type {any} */ one) => {
      if (!tables.has(one)) tables.set(one, tables.size);
      return tables.get(one);
    };
    const grown = Math.round(20 * context.pictureValues()[37]);
    return [lands, grown, known(layer('plants').table()), known(layer('rocks').forms())].join();
  };
  const table = (
    /** @type {string} */ label,
    /** @type {GPUTextureFormat} */ format,
    /** @type {number} */ each,
    /** @type {Float32Array<ArrayBuffer>} */ data,
    size = [ROUND, SHEETS],
  ) => {
    const texture = gpu.texture({ label, format, size, usage: TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    device.queue.writeTexture({ texture }, data, { bytesPerRow: 4 * each * size[0] }, size);
    return texture;
  };
  const deep = (/** @type {number} */ side) =>
    gpu.texture({ label: 'Arising paper depth', size: [side, side], format: FORMAT, usage: RENDER_ATTACHMENT });
  /** Lays one form flat in its own picture. @param {GPUCommandEncoder} encoder @param {GPUTexture} to @param {number} at which of them */
  function cutOne(encoder, to, at, depth, pipeline, uniform, paint) {
    const pass = encoder.beginRenderPass({
      label: 'Arising paper cut',
      colorAttachments: [
        {
          view: to.createView({ dimension: '2d', baseArrayLayer: at, arrayLayerCount: 1, mipLevelCount: 1 }),
          ...{ loadOp: 'clear', storeOp: 'store', clearValue: CLEAR },
        },
      ],
      depthStencilAttachment: {
        ...{ view: depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' },
      },
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, uniform);
    paint(pass);
    pass.end();
  }
  const uniformOf = (/** @type {any} */ card) => {
    const buffer = gpu.buffer({ label: 'Arising paper cut', size: 32, usage: UNIFORM | COPY_DST });
    const write = (/** @type {any} */ { foot, half, tall }) =>
      device.queue.writeBuffer(buffer, 0, Float32Array.of(...foot, 0, half, tall, 0, 0));
    write(card);
    const group = device.createBindGroup({
      layout: /** @type {any} */ (drawn).one,
      entries: [{ binding: 0, resource: { buffer } }],
    });
    return { buffer, group, write };
  };
  const personAt = (/** @type {number} */ i) => {
    const { middle, reach } = bodies.last(i);
    const [x, y, z] = /** @type {number[]} */ (middle);
    return { foot: [x, y - reach, z], half: reach, tall: 2 * reach };
  };
  /** a matter's colour, and which program paints it */
  const painted = (/** @type {any} */ { colour, program }) => [
    ...linear(colour).slice(0, 3),
    programAt(painters, program),
  ];
  /** Cuts all of it, a little at a time, and lays it in place of what lay there. @param {string} from */
  async function cut(from) {
    const stale = () => gone || cutting !== from;
    const matters = things.people.flatMap((/** @type {any} */ { skin, clothes }) => [skin, clothes]);
    const known = withMore(layer('rocks').programs(), matters);
    if (!drawn || known.some((one, i) => one !== painters[i])) {
      const next = await pipelinesOf(context, bodies, known);
      [drawn, painters] = [next, known];
    }
    shrink ??= await shrinking(device);
    const ground = /** @type {import('./ground.js').Ground} */ (land);
    const plants = layer('plants');
    const standing = plants.standing();
    const trees = largest(standing);
    const lines = await cutLand(ground, standing, new Set(trees), stale);
    const faces = lines && (await facings(ground, stale));
    if (!lines || !faces) return;
    const kinds = plants.matters();
    const cards = /** @type {any[]} */ (
      trees.map((i) => {
        const row = standing.plants.subarray(i * PLANT, (i + 1) * PLANT);
        return { from: 'trees', foot: [row[0], row[1], -row[2]], rowAt: treeOf(row, kinds) };
      })
    );
    const rocks = layer('rocks')
      .shapes()
      .filter(({ angle }) => angle > HUGE)
      .sort((a, b) => b.angle - a.angle)
      .slice(0, ROCKS);
    const stones = pictures(gpu, 'Arising paper rocks', SIDE, Math.max(1, rocks.length));
    const encoder = device.createCommandEncoder({ label: 'Arising paper rocks' });
    const depth = deep(SIDE);
    const held = rocks.map(({ r, box, lay }, k) => {
      const [w, e, low, high, s, n] = box;
      const card = { foot: [(w + e) / 2, low, (s + n) / 2], half: Math.hypot(e - w, n - s) / 2, tall: high - low };
      const clothes = painted(r);
      cards.push({ ...card, layer: k, chance: formChance(r.number), clothes, from: 'rocks' });
      const uniform = uniformOf(card);
      cutOne(encoder, stones, k, depth, drawn.get('rock'), uniform.group, lay);
      return uniform.buffer;
    });
    shrink(encoder, stones);
    device.queue.submit([encoder.finish()]);
    for (const one of [...held, depth]) gpu.free(one);
    const people = pictures(gpu, 'Arising paper people', PERSON, Math.max(1, things.people.length));
    const persons = things.people.map((/** @type {any} */ person, /** @type {number} */ i) => {
      const card = personAt(i);
      cards.push({ ...card, layer: i, person: 1, from: 'people', i });
      return { person, uniform: uniformOf(card) };
    });
    for (const card of cards) card.depth = depthOf(lines.edges, card.foot);
    cards.sort((a, b) => b.depth - a.depth);
    for (const card of cards)
      if (card.from === 'people') {
        const { person } = persons[card.i];
        Object.assign(card, {
          skin: painted({ ...person.skin, colour: person.skin.color }),
          clothes: painted({ ...person.clothes, colour: person.clothes.color }),
        });
      }
    /** the numbers of these, one after another, and each one's place among them @param {any[]} of @param {number} each
     * @param {(card: any) => number[]} numbers */
    const listed = (of, each, numbers) => {
      for (const [k, card] of of.entries()) card.at = k;
      const size = 4 * each * Math.max(1, of.length);
      const buffer = gpu.buffer({ label: 'Arising paper', size, usage: STORAGE | COPY_DST });
      device.queue.writeBuffer(buffer, 0, Float32Array.from(of.flatMap(numbers)));
      return buffer;
    };
    const isOne = (/** @type {any} */ card) => card.from === 'trees';
    const woods = listed(cards.filter(isOne), TREE_NUMBERS, (card) => card.rowAt(card.depth));
    const rows = listed(
      cards.filter((card) => !isOne(card)),
      CARD_NUMBERS,
      numbersOf,
    );
    const sheets = [
      table('Arising paper edges', 'rgba32float', 4, withGround(lines.edges), [ROUND, SHEETS + 2]),
      table('Arising paper water', 'rg32float', 2, lines.water),
      table('Arising paper facings', 'rgba32float', 4, faces, [FACE_ROUND, FACE_HIGH]),
    ];
    const bound = (/** @type {GPUBindGroupLayout} */ layout, /** @type {any[]} */ resources) =>
      device.createBindGroup({ layout, entries: resources.map((resource, binding) => ({ binding, resource })) });
    const high = sheets[0].createView();
    const cutFromOf = (/** @type {GPUTexture} */ texture) =>
      bound(drawn.card, [{ buffer: rows }, high, texture.createView({ dimension: '2d-array' }), smoothly]);
    const groups = {
      trees: bound(drawn.tree, [{ buffer: woods }, high]),
      rocks: cutFromOf(stones),
      people: cutFromOf(people),
    };
    const old = laid;
    laid = {
      ...{ from, cards, rows, woods, groups, people, persons, depth: deep(PERSON), sheets, stones },
      land: bound(drawn.land, [high, sheets[1].createView(), { buffer: paper }, sheets[2].createView()]),
    };
    bundles.clear();
    if (old) device.queue.onSubmittedWorkDone().finally(() => freed(old));
  }
  function freed(/** @type {any} */ old) {
    for (const one of [old.rows, old.woods, old.people, old.depth, old.stones, ...old.sheets]) gpu.free(one);
    for (const { uniform } of old.persons) gpu.free(uniform.buffer);
  }
  /** Cuts again whatever has changed since. */
  function keepUp() {
    if (!land) return;
    layer('plants').grow();
    const from = cutFrom();
    if (laid?.from === from || cutting === from || failed === from) return;
    cutting = from;
    cut(from)
      .catch((error) => {
        failed = from;
        fail(error, 'Cutting the scene out of paper, which goes on being drawn as it was');
      })
      .finally(() => {
        if (cutting === from) cutting = '';
      });
  }
  /** What draws every sheet that stands by itself, the farthest first, each after its shadow: worked out once, and kept
   * while the same ones show. @type {Map<string, GPURenderBundle>} */
  const bundles = new Map();
  /** the picture's values that they read @type {GPUBindGroup | null} */
  let values = null;
  function standingOnes(/** @type {GPUTextureFormat} */ format) {
    const seen = laid.persons.map((_, /** @type {number} */ i) => bodies.hidden(i));
    if (values !== context.group) bundles.clear();
    values = context.group;
    const key = [format, ...seen].join();
    const kept = bundles.get(key);
    if (kept) return kept;
    const label = 'Arising paper sheets';
    const pass = device.createRenderBundleEncoder({ label, colorFormats: [format], depthStencilFormat: FORMAT });
    pass.setBindGroup(0, context.group);
    for (const { from, i, at } of laid.cards) {
      if (from === 'people' && seen[i]) continue;
      const [name, corners] = from === 'trees' ? ['tree', TREE_CORNERS] : ['card', 2 * (STEPS + 1)];
      pass.setBindGroup(1, laid.groups[from]);
      for (const step of [`${name}Shade`, name]) {
        pass.setPipeline(drawn.get(step, format));
        pass.draw(corners, 1, 0, at);
      }
    }
    const made = pass.finish({ label });
    bundles.set(key, made);
    return made;
  }
  let told = false;
  return {
    name: 'paper',
    /** Whether the picture is to be drawn as paper now, and there is some to draw. */
    instead() {
      if (!wanted()) return false;
      keepUp();
      if (!laid && !told) message('The scene is being cut out of paper. Mist and moving water are not in it yet.');
      told = true;
      return laid !== null;
    },
    moving: () => wanted() && (cutting !== '' || !laid),
    /** @param {GPUCommandEncoder} encoder */
    cut(encoder) {
      const { snowLine, snow } = state();
      const eye = /** @type {any} */ (land).eye - estuary.sea;
      const [r, g, b] = things.water.river.colour;
      device.queue.writeBuffer(paper, 0, Float32Array.of(snowLine, Number(snow), eye, 0, r, g, b, 0));
      laid.persons.forEach(({ uniform }, i) => {
        if (bodies.hidden(i)) return;
        const card = personAt(i);
        uniform.write(card);
        const { at } = laid.cards.find((one) => one.i === i && one.from === 'people');
        device.queue.writeBuffer(laid.rows, 4 * CARD_NUMBERS * at, Float32Array.of(...card.foot, card.half, card.tall));
        const person = drawn.get('person');
        cutOne(encoder, laid.people, i, laid.depth, person, uniform.group, (pass) => layer('people').lay(pass, i));
      });
      shrink(encoder, laid.people);
    },
    /** @param {GPURenderPassEncoder} pass @param {GPUTextureFormat} format @param {'mask' | 'land'} step */
    ground(pass, format, step) {
      pass.setPipeline(drawn.get(step, format));
      pass.setBindGroup(0, context.group);
      pass.setBindGroup(1, laid.land);
      pass.draw(3);
    },
    /** @param {GPURenderPassEncoder} pass @param {GPUTextureFormat} format */
    cards(pass, format) {
      pass.executeBundles([standingOnes(format)]);
    },
    setLand(/** @type {import('./ground.js').Ground} */ given) {
      land = given;
      lands++;
    },
    destroy() {
      gone = true;
      if (laid) freed(laid);
      gpu.free(paper);
    },
  };
}
