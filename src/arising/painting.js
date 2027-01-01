// The scene as sheets of cut paper under its own sky (meta/design/painting.md). It takes the place of the land, the grass, the
// water, the plants, the rocks and the people, none of which is drawn while it is on: that is why it costs so little.

import { formChance } from '../language/hash.ts';
import { LAID as BLEND, FORMAT } from './depth.js';
import { allocator, compileWGSL } from './gpu.js';
import { message } from './messages.js';
import { programAt } from './painted.ts';
import { cutLand, FACE_HIGH, FACE_ROUND, facings, isTree, ROUND, SHEETS } from './painting-cut.js';
import { coveredTo, linesBefore } from './painting-ground.js';
import { MIRROR_HIGH, MIRROR_ROUND, mirrored, rockMirrored, treeMirrored } from './painting-mirrored.js';
import { FACET, rockPieces } from './painting-pieces.js';
import { chances, TOOTH } from './painting-tooth.js';
import {
  CROWN_CORNERS,
  CROWN_NUMBERS,
  FORM_WGSL,
  LAND_WGSL,
  PERSON_WGSL,
  ROCK_NUMBERS,
  UNDER_NUMBERS,
  WOOD_CORNERS,
  WOOD_NUMBERS,
} from './painting-wgsl.js';
import { BUFFERS, personOf } from './people.js';
import { PLACES, PLANT, SEEN } from './plant-looks.ts';
import { sea } from './radial.js';
import { ask } from './worker.js';

/** sheets of their own at most: a tree and a rock less high than this, a metre out, are left to the land's */
const [TREES, ROCKS, HIGH, HUGE] = [100, 60, 0.035, 0.02];
/** metres off that tufts of grass still show */
const TUFTED = 30;
const SIDE = 128;
const CLEAR = [0, 0, 0, 0];

/** What cuts a form out: its shape as the Eye sees it, laid flat where it stands. `at`: its corners, in the Eye's frame;
 * `mark`: what its picture keeps of each, and under 0 last where the ground hides it; `there`: what it keeps last where the form is */
const CUT = (
  /** @type {string} */ before,
  /** @type {string} */ given,
  /** @type {string} */ at,
  /** @type {string} */ mark,
  there = '1.0',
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
  return vec4f(c.mark.rgb, ${there});
}`;

/** How the land and a form are laid. While it is paper the picture's alpha says where a form lies: 0 on the land and the sky.
 * @type {Record<string, GPUBlendState>} */
const LAY = {
  land: { color: BLEND.over.color, alpha: { srcFactor: 'zero', dstFactor: 'zero' } },
  form: { color: BLEND.over.color, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } },
};

/** @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene @param {{programs: readonly string[], people: any}} what what paints the rocks, and the layer of people */
async function pipelinesOf({ device, code, layout, formats, stats }, { bodies, materials }, { programs, people }) {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const both = VERTEX | FRAGMENT;
  /** @type {(label: string, entries: Omit<GPUBindGroupLayoutEntry, 'binding'>[]) => GPUBindGroupLayout} */
  const layoutOf = (label, entries) =>
    device.createBindGroupLayout({
      label,
      // (and the paper itself: painting-tooth.js)
      entries: [
        ...entries.map((entry, binding) => ({ ...entry, binding })),
        { binding: 8, visibility: FRAGMENT, texture: {} },
        { binding: 9, visibility: FRAGMENT, sampler: {} },
      ],
    });
  const map = { visibility: FRAGMENT, texture: { sampleType: /** @type {const} */ ('unfilterable-float') } };
  const list = { visibility: both, buffer: { type: /** @type {const} */ ('read-only-storage') } };
  const numbers = { visibility: both, buffer: {} };
  const land = layoutOf('Arising painting land', [
    ...[map, map, numbers, map],
    ...[1, 2].map(() => ({ visibility: FRAGMENT, texture: {} })),
  ]);
  const form = layoutOf('Arising painting', [
    ...[list, list, list, list, list, map],
    ...[1, 2].map(() => ({ visibility: FRAGMENT, texture: { viewDimension: /** @type {const} */ ('2d-array') } })),
  ]);
  const person = layoutOf('Arising painting people', [numbers, map]);
  const one = device.createBindGroupLayout({
    label: 'Arising painting cut',
    entries: [{ binding: 0, visibility: both, buffer: {} }],
  });
  const { NOISE } = await import('./noise.js');
  const [landed, formed, rocked, bodied] = await Promise.all([
    compileWGSL(device, 'Arising painting land', code + NOISE + LAND_WGSL(materials)),
    compileWGSL(device, 'Arising painting', code + NOISE + FORM_WGSL(materials, programs)),
    compileWGSL(
      device,
      'Arising painting rocks',
      CUT(
        '',
        '@location(0) place: vec4f, @location(1) face: vec4f',
        'vec3f(place.xy, -place.z)',
        'vec4f(vec3f(face.xy, -face.z) * 0.5 + 0.5, floor(place.w))',
        // (how far off it is there, from its nearest to its farthest: painting-ground.js)
        '(130.0 + 125.0 * clamp((2.0 * c.clip.z - 1.0) * length(cut.foot.xz) / (2.0 * cut.size.x) + 0.5, 0.0, 1.0)) / 255.0',
      ),
    ),
    compileWGSL(
      device,
      'Arising painting people',
      code + NOISE + personOf(bodies, people.programs) + PERSON_WGSL(materials),
    ),
  ]);
  const always = { depthWriteEnabled: true, depthCompare: /** @type {const} */ ('always') };
  const nearest = { depthWriteEnabled: true, depthCompare: /** @type {const} */ ('less') };
  // (what lies under a form hides nothing)
  const lying = { ...always, depthWriteEnabled: false };
  /** @type {Map<string, GPURenderPipeline>} */
  const made = new Map();
  const make = async (name, format, layouts, module, [vs, fs], target, depthStencil, more = {}) => {
    const { buffers = [], ...rest } = more;
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising painting ${name} ${format}`,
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
  const worn = { buffers: BUFFERS };
  const persons = [layout, bodies.layout, people.own, person];
  const corners = {
    buffers: [
      { arrayStride: 32, attributes: [0, 1].map((n) => ({ shaderLocation: n, offset: 16 * n, format: 'float32x4' })) },
    ],
  };
  await Promise.all([
    ...formats.flatMap((format) => [
      make('mask', format, [layout, land], landed, ['whole', 'mask_fs'], { writeMask: 0 }, always),
      make('land', format, [layout, land], landed, ['whole', 'land_fs'], { blend: LAY.land }, always),
      make('crown', format, [layout, form], formed, ['crown_vs', 'crown_fs'], { blend: LAY.form }, always, strip),
      make('under', format, [layout, form], formed, ['under_vs', 'under_fs'], { blend: LAY.form }, lying, strip),
      make('stone', format, [layout, form], formed, ['rock_vs', 'rock_fs'], { blend: LAY.form }, always),
      make('wood', format, [layout, form], formed, ['wood_vs', 'wood_fs'], { blend: LAY.form }, always, strip),
      make('clear', format, persons, bodied, ['person_vs', 'clear_fs'], { writeMask: 0 }, always, worn),
      make('person', format, persons, bodied, ['person_vs', 'painted_fs'], {}, nearest, worn),
    ]),
    make('rock', 'rgba8unorm', [one], rocked, ['cut_vs', 'cut_fs'], {}, nearest, corners),
  ]);
  const get = (/** @type {string} */ name, format = 'rgba8unorm') => {
    const found = made.get(name + format);
    if (!found)
      throw new Error(`Painting: nothing draws "${name}" in ${format}. The formats are ${formats.join(', ')}.`);
    return found;
  };
  return { get, land, form, person, one };
}

/** The sheets' edges, and as many lines more: at each bearing the highest of a sheet and all before it, over which what stands behind them
 * shows (painting-wgsl.js, EDGES). */
function withHighest(/** @type {Float32Array} */ edges) {
  const all = new Float32Array(2 * edges.length);
  all.set(edges);
  for (let at = 0; at < edges.length; at += 4)
    all[edges.length + at] = Math.max(edges[at], at < 4 * ROUND ? -Infinity : all[edges.length + at - 4 * ROUND]);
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

/** A tree as its papers are cut, in the order of the program's Crown and Wood. @param {Float32Array} row its own of the plants'
 * table (plant-pieces.ts, layPlants) @param {import('./plant-rough.ts').Rough} rough @param {any[]} matters */
function treeOf(row, { masses, droop, bark: skin, matters: first }, matters) {
  const [x, y, z, height] = row;
  const [grown, chance, ...begins] = row.subarray(11, 15);
  const far = Math.hypot(x, z);
  // (to the right of who looks at it)
  const [right, south] = [-z / far, x / far];
  /** a place as the Eye sees it, laid flat where the tree stands @param {number[]} p */
  const flat = ([a, b, c]) => {
    const ahead = Math.max(0.3, 1 + (grown * (a * x + c * z)) / (far * far));
    return [(grown * (a * right + c * south)) / ahead, (y + grown * b) / ahead - y];
  };
  const [leaves, bark] = [matters[first], matters[first + 1]];
  /** a colour between its two ends, and some of what shines through */
  const between = (/** @type {any} */ { color, transmission }, share = 0.5) =>
    [0, 1, 2].map((k) => {
      const at = (/** @type {number[][]} */ [a, b]) => a[k] + share * (b[k] - a[k]);
      return at(color) + 0.24 * at(transmission);
    });
  const [leaf, autumn] = leaves.paints.map((/** @type {any} */ one) => between(one));
  // each trunk is a paper of its own: the nearest is the lightest, and those behind it darker
  const colourOf = (/** @type {number | null} */ near) => {
    const place = near ?? (chance * 7) % 1;
    return between(bark.paints[0], place).map(
      (c, k) => c * (0.72 + 0.4 * place) * [1.06, 1, 0.92][k] ** (2 * place - 1),
    );
  };
  const foot = [x, y, -z];
  return {
    leaf,
    wide: 7 * Math.max(...masses.flatMap(({ wood }) => wood.map(({ line }) => line[0][3]))) * grown,
    // (and so is what each trunk bears)
    masses: masses.map(({ back, front, near, wood }) => ({
      // (the leaves behind its wood, and those before it)
      crowns: [back, front].map(({ picture, box }) => ({
        seen: picture,
        row: (/** @type {number} */ before, /** @type {number} */ at) => [
          ...[...foot, before, ...leaf, droop, ...(leaves.turns ? autumn : leaf), 0],
          ...[height * grown, chance, at, near === null ? 1 : 0.8 + 0.26 * near, ...box.map((n) => n * grown)],
        ],
      })),
      wood: wood.map(({ near: own, line }) => (/** @type {number} */ before) => [
        ...[...foot, before, ...colourOf(own), skin, height * grown, chance, ...begins],
        ...line.flatMap(([a, b, c, half, along]) => [
          ...flat([a, Math.max(b, -0.05), c]),
          ...[half * grown, along * grown],
        ]),
      ]),
    })),
  };
}
/** How many of the land's sheets are before a form: those that end nearer than it stands. @param {Float32Array} edges @param {number[]} foot */
function sheetsBefore(edges, [x, , north]) {
  const c = Math.round(((Math.atan2(x, north) / (2 * Math.PI) + 1) % 1) * ROUND) % ROUND;
  let k = 0;
  while (k < SHEETS - 1 && edges[4 * (k * ROUND + c) + 1] < Math.hypot(x, north)) k++;
  return k;
}
const inWater = (/** @type {import('./ground.js').Ground} */ ground, /** @type {number[]} */ [east, , north]) =>
  ground.water(east, north) > ground.height(east, north);
/** A rock in the order of the program's Rock. @param {any} card @param {import('./ground.js').Ground} ground */
const rockOf = ({ foot, before, clothes, tall, chance, half, covers }, ground) => [
  ...[...foot, before, ...clothes, tall, chance, 2 * half, Number(inWater(ground, foot)), ...covers],
];
/** What lies close under a form, in the order of the program's Under: where its ground is, how that leans, and how wide the form is.
 * @param {any} card @param {import('./ground.js').Ground} ground */
function underOf({ from, foot: [x, , north], before, half, wide }, ground) {
  const at = (/** @type {number} */ e, /** @type {number} */ n) => ground.height(x + e, north + n) - ground.eye;
  const leans = [at(0.5, 0) - at(-0.5, 0), at(0, 0.5) - at(0, -0.5)];
  // (ground that is seen from its side shows none of it)
  const up = (leans[0] * x + leans[1] * north - at(0, 0)) / Math.hypot(x, at(0, 0), north) / Math.hypot(...leans, 1);
  // (nor does any that a hill is before)
  const far = Math.hypot(x, north);
  const hidden = coveredTo(ground, [x, at(0, 0), north], 0, 0.97 * far) > 0.01 * far;
  // (and in water it has its own mirrored form under it)
  const seen = hidden || inWater(ground, [x, 0, north]) ? 0 : Math.min(1, Math.max(0, (up - 0.05) / 0.1));
  const reach = { trees: wide, rocks: 0.8 * half, people: 0.6 * half }[from];
  return [x, at(0, 0), north, before, ...leans, reach, (from === 'trees' ? 0.35 : 0.5) * seen];
}
/** A few blades of grass beside a rock that is near: one rock in two or so has some. They are paper's own, and nothing in the scene
 * says that they are there. @param {any} card @param {import('./ground.js').Ground} ground */
function tuftsBy({ from, foot: [x, , north], half, chance }, ground) {
  const far = Math.hypot(x, north);
  if (from !== 'rocks' || far > TUFTED) return [];
  const next = chances(Math.floor(chance * 4294967296) ^ 77);
  if (next() > 0.75) return [];
  const [east, ahead] = [north / far, -x / far];
  const side = (next() < 0.5 ? -1 : 1) * half * (0.75 + 0.3 * next());
  const nearer = 0.45 * half;
  const beside = [x + east * side - (x / far) * nearer, north + ahead * side - (north / far) * nearer];
  // (where a hill hides the spot, it grows on the hill, before the rock)
  const feet = Array.from({ length: 12 }, (_, i) => {
    const [fx, fn] = beside.map((n) => n * 0.96 ** i);
    return [fx, ground.height(fx, fn) - ground.eye, fn];
  });
  const foot = feet.find((at) => coveredTo(ground, at, 0, 0.97 * Math.hypot(at[0], at[2])) <= 0.01);
  if (!foot) return [];
  const tall = 0.3 + 0.022 * far;
  const wood = Array.from({ length: 4 + Math.floor(3 * next()) }, (_, i) => {
    const [starts, high, leans] = [
      0.12 * tall * (next() - 0.5),
      tall * (0.55 + 0.45 * next()),
      (i % 2 ? 1 : -1) * tall * (0.1 + 0.5 * next()),
    ];
    const line = Array.from({ length: PLACES }, (__, k) => {
      const up = k / (PLACES - 1);
      return [starts + leans * up ** 1.8, high * up - 0.02, 0.06 * tall * (1 - up) ** 0.7, 0];
    }).flat();
    const colour = [0.44, 0.42, 0.16].map((c) => c * (0.8 + 0.4 * next()));
    return (/** @type {number} */ before) => [...foot, before, ...colour, 0, tall, chance, 0, 0, ...line];
  });
  return [{ from: 'tufts', foot, wood }];
}
/** What a scene gives for its layers of plants and rocks where it has neither: none stand, and the painting asks as ever
 * (level.js). @type {{[name: string]: any}} */
export const NONE = {
  plants: {
    table: () => NONE,
    standing: () => ({ plants: new Float32Array(), behind: new Uint8Array() }),
    asked: () => ({ plants: [], looks: [] }),
    ...{ matters: () => [], bark: () => null },
    grow() {},
  },
  water: { landColours: () => null },
  rocks: { forms: () => NONE, programs: () => [], shapes: () => [] },
};
const linear = (/** @type {number[]} */ colour) => [...colour.map((x) => x ** 2.2), 1];

/** @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene
 * @param {Promise<any>} [others] when what stands on the land is made: it is painted from that */
// biome-ignore lint/complexity/noExcessiveLinesPerFunction: the sheets, what cuts them and what lays them are one layer
export function createPainting(context, scene, others = Promise.resolve()) {
  const { things, bodies, state, layer, fail } = scene;
  const { device, stats } = context;
  const gpu = allocator(device, stats);
  const { UNIFORM, STORAGE, COPY_DST } = GPUBufferUsage;
  const { TEXTURE_BINDING, RENDER_ATTACHMENT } = GPUTextureUsage;
  const wanted = () => state().look === 'painted';
  /** @type {Awaited<ReturnType<typeof pipelinesOf>> | null} */
  let drawn = null;
  /** what paints rocks and people, as the programs above have it @type {readonly string[]} */
  let painters = [];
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
  const paper = gpu.buffer({ label: 'Arising painting', size: 32, usage: UNIFORM | COPY_DST });
  // the paper itself, made when it is first asked for
  /** @type {GPUTexture | null} */
  let tile = null;
  const tiled = device.createSampler({
    ...{ minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear' },
    ...{ addressModeU: 'repeat', addressModeV: 'repeat' },
  });
  async function paperItself() {
    /** @type {Uint8Array<ArrayBuffer>[]} */
    const copies = await ask('painting-tile', 'Painting the brush’s strokes', null);
    const usage = TEXTURE_BINDING | GPUTextureUsage.COPY_DST;
    const made = gpu.texture({
      ...{ label: 'Arising painting itself', format: 'rgba8unorm', size: [TOOTH, TOOTH] },
      ...{ mipLevelCount: copies.length, usage },
    });
    for (const [mipLevel, data] of copies.entries()) {
      const side = TOOTH >> mipLevel;
      device.queue.writeTexture({ texture: made, mipLevel }, data, { bytesPerRow: 4 * side }, [side, side]);
    }
    return made;
  }
  /** What is in each pixel of these pictures. @param {GPUTexture} texture @param {number} count */
  async function readBack(texture, count) {
    const each = 4 * SIDE * SIDE;
    const buffer = gpu.buffer({
      ...{ label: 'Arising painting rocks', size: each * count },
      usage: GPUBufferUsage.MAP_READ | COPY_DST,
    });
    const encoder = device.createCommandEncoder({ label: 'Arising painting rocks' });
    encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow: 4 * SIDE, rowsPerImage: SIDE }, [
      SIDE,
      SIDE,
      count,
    ]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const all = new Uint8Array(buffer.getMappedRange()).slice();
    gpu.free(buffer);
    return Array.from({ length: count }, (_, i) => all.subarray(i * each, (i + 1) * each));
  }
  /** whether any tree or rock stands there, whose place hangs on how high the Eye is */
  const cardsStand = () => layer('plants').standing().plants.length > 0 || layer('rocks').shapes().length > 0;
  /** what the outlines hang on: the land, what stands on it and how far that has grown */
  const cutFrom = () => {
    const known = (/** @type {any} */ one) => {
      if (!tables.has(one)) tables.set(one, tables.size);
      return tables.get(one);
    };
    const grown = Math.round(20 * context.pictureValues()[37]);
    // (level land that nothing stands on is the same sheet from every height)
    const bare = /** @type {import('./ground.js').Ground} */ (land).isLevel() && !cardsStand();
    return [bare ? 'level' : lands, grown, known(layer('plants').table()), known(layer('rocks').forms())].join();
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
  /** in the place of the barks' pictures, where there is no tree */
  const bare = gpu.texture({
    ...{ label: 'Arising painting no bark', format: 'rgba8unorm', size: [1, 1, 1], usage: TEXTURE_BINDING },
  });
  /** and in the place of the land's colours, until those are made */
  const noColours = gpu
    .texture({ label: 'Arising painting no colours', format: 'rgba8unorm', size: [1, 1], usage: TEXTURE_BINDING })
    .createView();
  const deep = (/** @type {number} */ side) =>
    gpu.texture({ label: 'Arising painting depth', size: [side, side], format: FORMAT, usage: RENDER_ATTACHMENT });
  /** Lays one form flat in its own picture. @param {GPUCommandEncoder} encoder @param {GPUTexture} to @param {number} at which of them */
  function cutOne(encoder, to, at, depth, pipeline, uniform, paint) {
    const pass = encoder.beginRenderPass({
      label: 'Arising painting cut',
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
    const buffer = gpu.buffer({ label: 'Arising painting cut', size: 32, usage: UNIFORM | COPY_DST });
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
  /** The rough shapes of these trees, each asked of its own form (plant-rough.ts). @param {{plants: any[], looks: any[]}} asked
   * @param {Float32Array[]} rows theirs of the plants' table @returns {Promise<import('./plant-rough.ts').Rough[]>} */
  function roughs({ plants, looks }, rows) {
    const key = (/** @type {number[]} */ of) => of.map(Math.fround).join();
    const known = new Map(plants.map((one) => [key([one.x, one.z, one.height]), one]));
    const trees = rows.map((row) => {
      const found = known.get(key([row[0], row[2], row[3]]));
      if (!found) throw new Error(`Painting: no plant was asked for at ${row[0]}, ${row[2]}, and one stands there.`);
      return found;
    });
    const feet = rows.map((row) => [...row.subarray(0, 3)]);
    return ask('plant-rough', 'Asking the trees for their rough shapes', {
      plants: trees,
      looks,
      feet,
      grown: rows.map((row) => row[11]),
    });
  }
  /** The trees and rocks as the water shows them, in one picture (painting-mirrored.js). @param {any[]} cards @param {Float32Array} water */
  function upsideDown(cards, water) {
    const stand = cards.flatMap((card) => {
      if (card.from === 'trees') return treeMirrored(card);
      return card.from === 'rocks' ? [rockMirrored(card, card.seen, SIDE)] : [];
    });
    const size = [MIRROR_ROUND, MIRROR_HIGH];
    const texture = gpu.texture({
      ...{ label: 'Arising painting mirrored', format: 'rgba8unorm', size },
      usage: TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    device.queue.writeTexture({ texture }, mirrored(stand, water), { bytesPerRow: 4 * MIRROR_ROUND }, size);
    return texture;
  }
  /** Cuts all of it, a little at a time, and lays it in place of what lay there. @param {string} from */
  async function cut(from) {
    const stale = () => gone;
    const known = layer('rocks').programs();
    if (!drawn || known.some((one, i) => one !== painters[i])) {
      const next = await pipelinesOf(context, scene, { programs: known, people: layer('people') });
      [drawn, painters] = [next, known];
    }
    const ground = /** @type {import('./ground.js').Ground} */ (land);
    const plants = layer('plants');
    const standing = plants.standing();
    const trees = largest(standing);
    const kinds = plants.matters();
    const places = trees.map((i) => standing.plants.subarray(i * PLANT, (i + 1) * PLANT));
    // (none of these waits for another: the land is cut here, and the others are workers')
    const [lines, faces, shapes, itself_] = await Promise.all([
      cutLand(ground, standing, new Set(trees), stale),
      facings(ground, stale),
      roughs(plants.asked(), places),
      tile ?? paperItself(),
    ]);
    tile = itself_;
    if (!lines || !faces || stale()) return;
    const cards = /** @type {any[]} */ (
      places.map((row, k) => ({ from: 'trees', foot: [row[0], row[1], -row[2]], ...treeOf(row, shapes[k], kinds) }))
    );
    const rocks = layer('rocks')
      .shapes()
      .filter(({ angle }) => angle > HUGE)
      .sort((a, b) => b.angle - a.angle)
      .slice(0, ROCKS);
    const stones = gpu.texture({
      ...{ label: 'Arising painting rocks', format: 'rgba8unorm', size: [SIDE, SIDE, Math.max(1, rocks.length)] },
      usage: RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });
    const encoder = device.createCommandEncoder({ label: 'Arising painting rocks' });
    const depth = deep(SIDE);
    const held = rocks.map(({ box, lay }, k) => {
      const [w, e, low, high, s, n] = box;
      const card = { foot: [(w + e) / 2, low, (s + n) / 2], half: Math.hypot(e - w, n - s) / 2, tall: high - low };
      const uniform = uniformOf(card);
      cutOne(encoder, stones, k, depth, drawn.get('rock'), uniform.group, lay);
      return { card, uniform };
    });
    device.queue.submit([encoder.finish()]);
    const seen = await readBack(stones, Math.max(1, rocks.length));
    for (const one of [...held.map(({ uniform }) => uniform.buffer), depth, stones]) gpu.free(one);
    const stones_ = held.map(({ card }) => card);
    const covers = await linesBefore(ground, stones_, seen, SIDE, stale);
    if (!covers || stale()) return;
    for (const [k, { card }] of held.entries()) {
      const chance = formChance(rocks[k].r.number);
      const pieces = rockPieces({ ...card, chance }, seen[k], SIDE);
      cards.push({
        ...card,
        chance,
        pieces,
        covers: covers[k],
        clothes: painted(rocks[k].r),
        from: 'rocks',
        seen: seen[k],
      });
    }
    for (const i of things.people.keys()) cards.push({ ...personAt(i), from: 'people', i });
    cards.push(...cards.flatMap((card) => tuftsBy(card, ground)));
    for (const card of cards) card.before = sheetsBefore(lines.edges, card.foot);
    const far = (/** @type {any} */ { foot }) => Math.hypot(foot[0], foot[2]);
    cards.sort((a, b) => far(b) - far(a));
    /** the numbers of these, one after another, and each one's place among them @param {any[]} of @param {number} each
     * @param {(card: any) => number[]} numbers */
    const listed = (of, each, numbers) => {
      for (const [k, card] of of.entries()) card.at = k;
      const size = 4 * each * Math.max(1, of.length);
      const buffer = gpu.buffer({ label: 'Arising painting', size, usage: STORAGE | COPY_DST });
      device.queue.writeBuffer(buffer, 0, Float32Array.from(of.flatMap(numbers)));
      return buffer;
    };
    const those = (/** @type {string} */ kind) => cards.filter((card) => card.from === kind);
    const grounded = cards.filter((card) => card.from !== 'tufts');
    const unders = listed(grounded, UNDER_NUMBERS, (card) => underOf(card, ground));
    for (const card of grounded) card.under = card.at;
    /** the volumes of every crown, one tree after another, each with its wood */
    const masses = those('trees').flatMap((card) =>
      card.masses.map((/** @type {any} */ mass) => Object.assign(mass, { before: card.before })),
    );
    const halves = masses.flatMap((mass) =>
      mass.crowns.map((/** @type {any} */ half) => Object.assign(half, { before: mass.before })),
    );
    const crowns = listed(halves, CROWN_NUMBERS, (half) => half.row(half.before, half.at));
    const seenCrowns = gpu.texture({
      ...{ label: 'Arising painting crowns', format: 'rgba8unorm', size: [...SEEN, Math.max(1, halves.length)] },
      usage: TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    for (const { seen: picture, at } of halves)
      device.queue.writeTexture({ texture: seenCrowns, origin: [0, 0, at] }, picture, { bytesPerRow: 4 * SEEN[0] }, [
        ...SEEN,
      ]);
    const stoneRows = listed(those('rocks'), ROCK_NUMBERS, (card) => rockOf(card, ground));
    const strips = masses.flatMap((mass) => mass.wood.map((/** @type {any} */ row) => ({ mass, row })));
    const woods = listed(strips, WOOD_NUMBERS, ({ mass, row }) => row(mass.before));
    for (const { mass, at } of strips) mass.firstWood ??= at;
    /** the triangles of these, one form after another, and where each one's are @param {number[][]} lists */
    const triangles = (lists) => {
      const all = new Float32Array(
        Math.max(
          FACET,
          lists.reduce((sum, { length }) => sum + length, 0),
        ),
      );
      let first = 0;
      const places_ = lists.map((list) => {
        all.set(list, first);
        first += list.length;
        return { first: (3 * (first - list.length)) / FACET, count: (3 * list.length) / FACET };
      });
      const buffer = gpu.buffer({ label: 'Arising painting pieces', size: all.byteLength, usage: STORAGE | COPY_DST });
      device.queue.writeBuffer(buffer, 0, all);
      return { buffer, places: places_ };
    };
    const formed = cards.filter((card) => card.pieces);
    const facets = triangles(formed.map((card) => card.pieces));
    for (const [n, card] of formed.entries()) card.drawn = facets.places[n];
    const sheets = [
      table('Arising painting edges', 'rgba32float', 4, withHighest(lines.edges), [ROUND, 2 * SHEETS]),
      table('Arising painting water', 'rgba32float', 4, lines.water),
      table('Arising painting facings', 'rgba32float', 4, faces, [FACE_ROUND, FACE_HIGH]),
    ];
    const mirror = upsideDown(cards, lines.water);
    const itself = [
      { binding: 8, resource: tile.createView() },
      { binding: 9, resource: tiled },
    ];
    const bound = (/** @type {GPUBindGroupLayout} */ layout, /** @type {any[]} */ resources) =>
      device.createBindGroup({
        layout,
        entries: [...resources.map((resource, binding) => ({ binding, resource })), ...itself],
      });
    const high = sheets[0].createView();
    const ofForms = bound(drawn.form, [
      ...[crowns, facets.buffer, woods, stoneRows, unders].map((buffer) => ({ buffer })),
      high,
      ...[seenCrowns, plants.bark() ?? bare].map((pictures) => pictures.createView({ dimension: '2d-array' })),
    ]);
    /** where each of the people is, which goes on changing */
    const persons = things.people.map(() => {
      const buffer = gpu.buffer({ label: 'Arising painting person', size: 16, usage: UNIFORM | COPY_DST });
      return { buffer, group: bound(drawn.person, [{ buffer }, high]) };
    });
    const held_ = [mirror, unders, seenCrowns, crowns, woods, stoneRows, facets.buffer, ...sheets];
    held_.push(...persons.map(({ buffer }) => buffer));
    const old = laid;
    const ofLand = drawn.land;
    laid = {
      ...{ from, edges: lines.edges, cards, forms: ofForms, unders, persons, held: held_ },
      // (bound in cut, to the land's colours as they are then)
      colours: null,
      landBy: (/** @type {GPUTextureView} */ colours) =>
        bound(ofLand, [
          ...[high, sheets[1].createView(), { buffer: paper }, sheets[2].createView(), mirror.createView(), colours],
        ]),
    };
    bundles.clear();
    if (old) device.queue.onSubmittedWorkDone().finally(() => freed(old));
  }
  function freed(/** @type {any} */ old) {
    for (const one of old.held) gpu.free(one);
  }
  /** Cuts again whatever has changed since. */
  let stands = false;
  others.then(
    () => {
      stands = true;
    },
    () => {}, // (told of by who makes it: layers.js)
  );
  function keepUp() {
    if (!land || !stands) return;
    layer('plants').grow();
    const from = cutFrom();
    // (a cut that has begun is finished and laid, whatever changes meanwhile: where something changes at each picture none would ever be)
    if (laid?.from === from || cutting !== '' || failed === from) return;
    cutting = from;
    cut(from)
      .catch((error) => {
        failed = from;
        fail(error, 'Painting the scene, which goes on being shown as it was');
      })
      .finally(() => {
        cutting = '';
      });
  }
  /** What draws the sheets that stand by themselves, the farthest first: a run of them up to each person, worked out once.
   * @type {Map<string, GPURenderBundle[]>} */
  const bundles = new Map();
  /** the picture's values that they read @type {GPUBindGroup | null} */
  let values = null;
  function standingOnes(/** @type {GPUTextureFormat} */ format) {
    if (values !== context.group) bundles.clear();
    values = context.group;
    const kept = bundles.get(format);
    if (kept) return kept;
    const label = 'Arising painting sheets';
    const begun = () => {
      const pass = device.createRenderBundleEncoder({ label, colorFormats: [format], depthStencilFormat: FORMAT });
      pass.setBindGroup(0, context.group);
      pass.setBindGroup(1, laid.forms);
      return pass;
    };
    const made = [];
    let pass = begun();
    for (const { from, at, masses = [], under, drawn: own } of laid.cards) {
      if (from === 'people') {
        made.push(pass.finish({ label }));
        pass = begun();
        continue;
      }
      if (from !== 'tufts') {
        pass.setPipeline(drawn.get('under', format));
        pass.draw(4, 1, 0, under);
      }
      // (a trunk goes up through its own leaves, and before the trunks behind it)
      for (const { crowns, wood, firstWood } of masses) {
        const [back, front] = crowns;
        const leaves = (/** @type {number} */ which) => {
          pass.setPipeline(drawn.get('crown', format));
          pass.draw(CROWN_CORNERS, 1, 0, which);
        };
        leaves(back.at);
        if (wood.length > 0) {
          pass.setPipeline(drawn.get('wood', format));
          pass.draw(WOOD_CORNERS, wood.length, 0, firstWood);
        }
        leaves(front.at);
      }
      if (from === 'rocks') {
        pass.setPipeline(drawn.get('stone', format));
        pass.draw(own.count, 1, own.first, at);
      }
    }
    made.push(pass.finish({ label }));
    bundles.set(format, made);
    return made;
  }
  let told = false;
  /** whether the scene has been shown in another look */
  let other = false;
  return {
    name: 'painting',
    /** Whether the picture is to be drawn as paper now. Where no other look has shown yet, the sky shows alone until the ground is
     * painted; where one has, that goes on till then. */
    instead() {
      if (!wanted()) {
        other = true;
        return false;
      }
      keepUp();
      if (!laid && !told) message('The scene is being painted. Mist and moving water are not in it yet.');
      told = true;
      return laid !== null || (!other && failed === '');
    },
    moving: () => wanted() && (cutting !== '' || !laid),
    /** @param {GPUCommandEncoder} encoder */
    cut(encoder) {
      if (!laid) return;
      const colours = layer('water').landColours();
      colours?.prepare(encoder);
      const view = colours?.view ?? noColours;
      if (laid.colours !== view) [laid.colours, laid.land] = [view, laid.landBy(view)];
      const { snowLine, snow } = state();
      const ground = /** @type {import('./ground.js').Ground} */ (land);
      const eye = ground.eye - sea;
      const over = ground.isLevel() ? ground.eye - ground.height(0, 0) : 0;
      const [r, g, b] = things.water.river.colour;
      device.queue.writeBuffer(paper, 0, Float32Array.of(snowLine, Number(snow), eye, over, r, g, b, 0));
      laid.persons.forEach(({ buffer }, /** @type {number} */ i) => {
        const { foot, half } = personAt(i);
        const before = sheetsBefore(laid.edges, foot);
        device.queue.writeBuffer(buffer, 0, Float32Array.of(...foot, before));
        // (and what lies under them goes where they go)
        const { under } = laid.cards.find((/** @type {any} */ card) => card.from === 'people' && card.i === i);
        const now = Float32Array.from(underOf({ from: 'people', foot, before, half }, ground));
        device.queue.writeBuffer(laid.unders, 4 * UNDER_NUMBERS * under, now);
      });
    },
    /** @param {GPURenderPassEncoder} pass @param {GPUTextureFormat} format @param {'mask' | 'land'} step */
    ground(pass, format, step) {
      if (!laid) return;
      pass.setBindGroup(0, context.group);
      pass.setPipeline(drawn.get(step, format));
      pass.setBindGroup(1, laid.land);
      pass.draw(3);
    },
    /** @param {GPURenderPassEncoder} pass @param {GPUTextureFormat} format */
    cards(pass, format) {
      if (!laid) return;
      const people = laid.cards.filter((/** @type {any} */ { from }) => from === 'people');
      for (const [n, run] of standingOnes(format).entries()) {
        pass.executeBundles([run]);
        const card = people[n];
        if (!card || bodies.hidden(card.i)) continue;
        // (a run leaves nothing set)
        pass.setBindGroup(0, context.group);
        pass.setBindGroup(1, laid.forms);
        pass.setPipeline(drawn.get('under', format));
        pass.draw(4, 1, 0, card.under);
        pass.setBindGroup(3, laid.persons[card.i].group);
        for (const step of ['clear', 'person']) {
          pass.setPipeline(drawn.get(step, format));
          layer('people').lay(pass, card.i);
        }
      }
    },
    setLand(/** @type {import('./ground.js').Ground} */ given) {
      land = given;
      lands++;
    },
    destroy() {
      gone = true;
      if (laid) freed(laid);
      if (tile) gpu.free(tile);
      for (const one of [paper, bare]) gpu.free(one);
    },
  };
}
