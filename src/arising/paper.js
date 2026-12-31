// The scene as sheets of cut paper under its own sky (meta/design/paper.md). It takes the place of the land, the grass, the
// water, the plants, the rocks and the people, none of which is drawn while it is on: that is why it costs so little.

import { formChance } from '../language/hash.ts';
import { LAID as BLEND, FORMAT } from './depth.js';
import { allocator, compileWGSL } from './gpu.js';
import { message } from './messages.js';
import { programAt, withMore } from './painted.ts';
import { cutLand, ENDS, FACE_HIGH, FACE_ROUND, facings, ROUND, SHEETS } from './paper-cut.js';
import { BEDS, CARD_NUMBERS, CARD_WGSL, LAND_WGSL, STEPS } from './paper-wgsl.js';
import { LAID as BODY, BUFFERS } from './people.js';
import { pictures, shrinking } from './pictures.js';
import { PLANT } from './plant-looks.ts';
import { estuary } from './shape.js';

/** sheets of their own at most: a plant and a rock less high than this, a metre out, are left to the land's */
const [TREES, ROCKS, HIGH, HUGE] = [240, 120, 0.022, 0.012];
/** the farthest of the land's sheets that a form's shadow falls on */
const NEAR_LAND = 8;
const [SIDE, PERSON] = [128, 512];
/** metres: what is lower has no trunk to see, and is cut as one clump */
const CLUMP = 2.8;
/** the nearest trees, and how finely those and the rest are pictured */
const [NEAR, FINE, COARSE] = [24, 512, 128];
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
      { binding: 1, visibility: FRAGMENT, texture: { viewDimension: '2d-array' } },
      { binding: 2, visibility: FRAGMENT, sampler: {} },
      { binding: 3, visibility: FRAGMENT, texture: unfiltered },
    ],
  });
  const one = device.createBindGroupLayout({
    label: 'Arising paper cut',
    entries: [{ binding: 0, visibility: both, buffer: {} }],
  });
  const { NOISE } = await import('./noise.js');
  const [landed, carded, rocked, bodied] = await Promise.all([
    compileWGSL(device, 'Arising paper land', code + NOISE + LAND_WGSL(estuary.materials)),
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
      make('card', format, [layout, card], carded, ['card_vs', 'card_fs'], { blend: LAY.form }, over, strip),
      make('shadow', format, [layout, card], carded, ['card_vs', 'shadow_fs'], { blend: LAY.shadow }, over, strip),
      make('depth', format, [layout, card], carded, ['card_vs', 'depth_fs'], { writeMask: 0 }, nearest, strip),
    ]),
    make('rock', 'rgba8unorm', [one], rocked, ['cut_vs', 'cut_fs'], {}, nearest, corners),
    make('person', 'rgba8unorm', [one, bodies.layout], bodied, ['cut_vs', 'cut_fs'], {}, nearest, { buffers: BUFFERS }),
  ]);
  const get = (/** @type {string} */ name, format = 'rgba8unorm') => {
    const found = made.get(name + format);
    if (!found) throw new Error(`Paper: nothing draws "${name}" in ${format}. The formats are ${formats.join(', ')}.`);
    return found;
  };
  return { get, land, card, one };
}

/** The meadow's beds: each one's middle and how far it goes, and its flowers' colour. One that is not a round is left out.
 * @param {any[]} beds */
function bedsOf(beds) {
  const round = beds.filter(({ where }) => where?.kind === 'within').slice(0, BEDS);
  if (round.length < beds.length)
    message(`Paper shows ${round.length} of the meadow's ${beds.length} beds: up to ${BEDS} that are round.`);
  return round.flatMap(({ where, flower, grass }) => {
    const [reach, x, z] = where.k;
    return [...[x, -z, reach, 0], ...(flower ? flower.petals.color[0] : grass.color), 0];
  });
}

/** The sheets' edges, and one row more: how high the near land stands at each bearing, on which shadows fall. */
function withGround(/** @type {Float32Array} */ edges) {
  const all = new Float32Array(edges.length + 4 * ROUND).fill(-1e9, edges.length);
  all.set(edges);
  for (let k = 0; k <= NEAR_LAND; k++)
    for (let c = 0; c < ROUND; c++) {
      const at = edges.length + 4 * c;
      all[at] = Math.max(all[at], edges[4 * (k * ROUND + c)]);
    }
  return all;
}

/** The plants that are sheets of their own, by their numbers: the largest to the Eye that it can see. */
function largest({ plants, behind }) {
  const all = [];
  for (let i = 0; i < behind.length; i++) {
    const [x, y, z, height] = plants.subarray(i * PLANT, i * PLANT + 4);
    if (behind[i] || plants[i * PLANT + 9] === 0) continue;
    const high = (height * plants[i * PLANT + 11]) / Math.max(1, Math.hypot(x, y, z));
    if (high >= HIGH) all.push({ i, high });
  }
  return all
    .sort((a, b) => b.high - a.high)
    .slice(0, TREES)
    .map(({ i }) => i);
}

/** a card's numbers, in the order of the program's Card @param {any} of */
const numbersOf = ({
  foot,
  half,
  tall,
  crown = 0,
  bends = 0,
  layer,
  kind,
  chance = 0,
  trunk = 0,
  depth,
  skin = CLEAR,
  clothes = CLEAR,
}) => [...[...foot, half, tall, crown, bends, layer, kind, chance, trunk, depth], ...skin, ...clothes];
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
  const paper = gpu.buffer({ label: 'Arising paper', size: 32 + 32 * BEDS, usage: UNIFORM | COPY_DST });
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
    // (a few large pictures for the near ones, and small ones for the rest)
    const wantedSets = [
      { name: 'near', of: trees.slice(0, NEAR), side: FINE },
      { name: 'trees', of: trees.slice(NEAR), side: COARSE },
    ].filter(({ of }) => of.length > 0);
    const sets = await Promise.all(
      wantedSets.map(async (one) => ({ ...one, pictured: await plants.pictured(one.of, one.side) })),
    );
    if (stale()) {
      for (const { pictured } of sets) pictured.destroy();
      return;
    }
    const cards = sets.flatMap(({ name, of, pictured }) =>
      of.map((i, k) => {
        const [x, y, z] = standing.plants.subarray(i * PLANT, i * PLANT + 3);
        const [half, tall] = pictured.sized(k);
        const { crownBase = 0, trunkWidth = 0 } = things.plants[i] ?? {};
        const crown = Math.min(0.9, crownBase / tall);
        const trunk = tall < CLUMP ? 0 : trunkWidth / (4 * half);
        const chance = (i * 0.618) % 1;
        return /** @type {any} */ ({
          foot: [x, y, -z],
          half,
          tall,
          crown,
          bends: 1,
          layer: k,
          kind: 0,
          chance,
          trunk,
          from: name,
        });
      }),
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
      cards.push({ ...card, layer: k, kind: 1, chance: formChance(r.number), clothes, from: 'rocks' });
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
      cards.push({ ...card, crown: 0, bends: 0, layer: i, kind: 2, chance: 0, from: 'people', i });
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
    const rows = gpu.buffer({
      label: 'Arising paper',
      size: 4 * CARD_NUMBERS * Math.max(1, cards.length),
      usage: STORAGE | COPY_DST,
    });
    device.queue.writeBuffer(rows, 0, Float32Array.from(cards.flatMap(numbersOf)));
    const textures = {
      ...Object.fromEntries(sets.map((one) => [one.name, one.pictured.texture])),
      rocks: stones,
      people,
    };
    const sheets = [
      table('Arising paper edges', 'rgba32float', 4, withGround(lines.edges), [ROUND, SHEETS + 1]),
      table('Arising paper water', 'rg32float', 2, lines.water),
      table('Arising paper facings', 'rgba32float', 4, faces, [FACE_ROUND, FACE_HIGH]),
    ];
    const groups = Object.fromEntries(
      Object.entries(textures)
        .filter(([, texture]) => texture)
        .map(([name, texture]) => [
          name,
          device.createBindGroup({
            layout: drawn.card,
            entries: [
              { buffer: rows },
              texture.createView({ dimension: '2d-array' }),
              smoothly,
              sheets[0].createView(),
            ].map((resource, binding) => ({
              ...{ binding, resource },
            })),
          }),
        ]),
    );
    const old = laid;
    laid = {
      beds: bedsOf(estuary.meadow.beds),
      ...{ from, cards, rows, groups, sets, people, persons, depth: deep(PERSON), sheets, stones },
      land: device.createBindGroup({
        layout: drawn.land,
        entries: [sheets[0].createView(), sheets[1].createView(), { buffer: paper }, sheets[2].createView()].map(
          (resource, binding) => ({
            ...{ binding, resource },
          }),
        ),
      }),
    };
    if (old) device.queue.onSubmittedWorkDone().finally(() => freed(old));
  }
  function freed(/** @type {any} */ old) {
    for (const { pictured } of old.sets) pictured.destroy();
    for (const one of [old.rows, old.people, old.depth, old.stones, ...old.sheets]) gpu.free(one);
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
  /** Draws every sheet that stands by itself, the farthest first. @param {GPURenderPipeline[]} pipelines one after another */
  function all(pass, pipelines) {
    pass.setBindGroup(0, context.group);
    laid.cards.forEach(({ from, i }, k) => {
      if (from === 'people' && bodies.hidden(i)) return;
      pass.setBindGroup(1, laid.groups[from]);
      for (const pipeline of pipelines) {
        pass.setPipeline(pipeline);
        pass.draw(2 * (STEPS + 1), 1, 0, k);
      }
    });
  }
  let told = false;
  return {
    name: 'paper',
    /** Whether the picture is to be drawn as paper now, and there is some to draw. */
    instead() {
      if (!wanted()) return false;
      keepUp();
      if (!laid && !told)
        message('The scene is being cut out of paper. Pebbles, mist and moving water are not in it yet.');
      told = true;
      return laid !== null;
    },
    moving: () => wanted() && (cutting !== '' || !laid),
    /** @param {GPUCommandEncoder} encoder */
    cut(encoder) {
      const { snowLine, snow } = state();
      const eye = /** @type {any} */ (land).eye - estuary.sea;
      const [r, g, b] = things.water.river.colour;
      device.queue.writeBuffer(
        paper,
        0,
        Float32Array.of(snowLine, Number(snow), eye, laid.beds.length / 8, r, g, b, 0, ...laid.beds),
      );
      for (const { pictured } of laid.sets) pictured.prepare(encoder);
      laid.persons.forEach(({ uniform }, i) => {
        if (bodies.hidden(i)) return;
        const card = personAt(i);
        uniform.write(card);
        const at = laid.cards.findIndex((one) => one.i === i && one.from === 'people');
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
      all(pass, [drawn.get('shadow', format), drawn.get('card', format)]);
      all(pass, [drawn.get('depth', format)]);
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
