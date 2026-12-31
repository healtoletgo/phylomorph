// The scene as sheets of cut paper under its own sky (meta/design/paper.md). It takes the place of the land, the grass, the
// water, the plants, the rocks and the people, none of which is drawn while it is on: that is why it costs so little.

import { formChance } from '../language/hash.ts';
import { LAID as BLEND, FORMAT } from './depth.js';
import { allocator, compileWGSL } from './gpu.js';
import { message } from './messages.js';
import { programAt, withMore } from './painted.ts';
import { cutLand, ROUND, SHEETS } from './paper-cut.js';
import { CARD_NUMBERS, CARD_WGSL, LAND_WGSL, STEPS } from './paper-wgsl.js';
import { LAID as BODY, BUFFERS } from './people.js';
import { pictures, shrinking } from './pictures.js';
import { PLANT } from './plant-looks.ts';
import { estuary } from './shape.js';

/** sheets of their own at most: a plant and a rock less high than this, a metre out, are left to the land's */
const [TREES, ROCKS, HIGH, HUGE] = [240, 120, 0.022, 0.012];
const [SIDE, PERSON] = [128, 512];
/** the nearest trees, and how finely those and the rest are pictured */
const [NEAR, FINE, COARSE] = [24, 512, 128];
const CLEAR = [0, 0, 0, 0];

/** What cuts a form out: its shape as the Eye sees it, laid flat where it stands. `of`: its corners, in the Eye's frame */
const CUT = (
  /** @type {string} */ before,
  /** @type {string} */ given,
  /** @type {string} */ at,
  /** @type {string} */ skin,
) => /* wgsl */ `${before}
struct Cut { foot: vec4f, size: vec4f, colour: vec4f }
@group(0) @binding(0) var<uniform> cut: Cut;
struct Corner { @builtin(position) clip: vec4f, @location(0) @interpolate(flat) skin: f32 }
@vertex fn cut_vs(${given}) -> Corner {
  let p = ${at};
  let far = length(cut.foot.xz);
  let away = cut.foot.xz / far;
  let ahead = max(dot(p.xz, away), 0.05);
  let flat_ = vec2f(dot(p.xz, vec2f(away.y, -away.x)), p.y) * far / ahead;
  return Corner(vec4f(flat_.x / cut.size.x, 2.0 * (flat_.y - cut.foot.y) / cut.size.y - 1.0, clamp(ahead / (2.0 * far), 0.0, 1.0), 1.0), ${skin});
}
@fragment fn cut_fs(c: Corner) -> @location(0) vec4f { return select(vec4f(sqrt(cut.colour.rgb), 1.0), vec4f(max(c.skin, 0.0), 0.0, 0.0, 1.0), c.skin > -2.0); }`;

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
    ],
  });
  const card = device.createBindGroupLayout({
    label: 'Arising paper',
    entries: [
      { binding: 0, visibility: both, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: FRAGMENT, texture: { viewDimension: '2d-array' } },
      { binding: 2, visibility: FRAGMENT, sampler: {} },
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
      CUT('', '@location(0) place: vec4f', 'vec3f(place.xy, -place.z)', '-9.0'),
    ),
    compileWGSL(
      device,
      'Arising paper people',
      CUT(
        bodies.code + BODY,
        'c: Laid',
        'carried(carrier(c.joints, c.shares), shaped(c))',
        'select(0.0, 1.0, c.facing.w > 0.0)',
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
    buffers: [{ arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }],
  };
  await Promise.all([
    ...formats.flatMap((format) => [
      make('mask', format, [layout, land], landed, ['whole', 'mask_fs'], { writeMask: 0 }, always),
      make('land', format, [layout, land], landed, ['whole', 'land_fs'], { blend: BLEND.over }, always),
      make('card', format, [layout, card], carded, ['card_vs', 'card_fs'], { blend: BLEND.over }, over, strip),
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
  skin = CLEAR,
  clothes = CLEAR,
}) => [...[...foot, half, tall, crown, bends, layer, kind, chance, 0, 0], ...skin, ...clothes];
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
  ) => {
    const size = [ROUND, SHEETS];
    const texture = gpu.texture({ label, format, size, usage: TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    device.queue.writeTexture({ texture }, data, { bytesPerRow: 4 * each * ROUND }, size);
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
  const uniformOf = (/** @type {any} */ card, colour = CLEAR) => {
    const buffer = gpu.buffer({ label: 'Arising paper cut', size: 48, usage: UNIFORM | COPY_DST });
    const write = (/** @type {any} */ { foot, half, tall }) =>
      device.queue.writeBuffer(buffer, 0, Float32Array.of(...foot, 0, half, tall, 0, 0, ...colour));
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
    if (!lines) return;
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
        const crown = Math.min(0.9, (things.plants[i]?.crownBase ?? 0) / tall);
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
      const uniform = uniformOf(card, linear(r.colour));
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
    const far = ({ foot: [x, y, z] }) => Math.hypot(x, y, z);
    cards.sort((a, b) => far(b) - far(a));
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
    const groups = Object.fromEntries(
      Object.entries(textures)
        .filter(([, texture]) => texture)
        .map(([name, texture]) => [
          name,
          device.createBindGroup({
            layout: drawn.card,
            entries: [{ buffer: rows }, texture.createView({ dimension: '2d-array' }), smoothly].map(
              (resource, binding) => ({
                ...{ binding, resource },
              }),
            ),
          }),
        ]),
    );
    const sheets = [
      table('Arising paper edges', 'rgba32float', 4, lines.edges),
      table('Arising paper water', 'rg32float', 2, lines.water),
    ];
    const old = laid;
    laid = {
      ...{ from, cards, rows, groups, sets, people, persons, depth: deep(PERSON), sheets, stones },
      land: device.createBindGroup({
        layout: drawn.land,
        entries: [...sheets.map((texture) => texture.createView()), { buffer: paper }].map((resource, binding) => ({
          ...{ binding, resource },
        })),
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
  /** Draws every sheet that stands by itself, the farthest first. */
  function all(pass, pipeline) {
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, context.group);
    laid.cards.forEach(({ from, i }, k) => {
      if (from === 'people' && bodies.hidden(i)) return;
      pass.setBindGroup(1, laid.groups[from]);
      pass.draw(2 * (STEPS + 1), 1, 0, k);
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
      device.queue.writeBuffer(paper, 0, Float32Array.of(snowLine, Number(snow), eye, 0, r, g, b, 0));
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
      all(pass, drawn.get('card', format));
      all(pass, drawn.get('depth', format));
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
