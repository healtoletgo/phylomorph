// The scene as sheets of cut paper under its own sky (meta/design/painting.md). It takes the place of the land, the grass, the
// water, the plants, the rocks and the people, none of which is drawn while it is on: that is why it costs so little.

import { formChance } from '../language/hash.ts';
import { LAID as BLEND, FORMAT } from './depth.js';
import { allocator, compileWGSL } from './gpu.js';
import { message } from './messages.js';
import { programAt, withMore } from './painted.ts';
import { cutLand, ENDS, FACE_HIGH, FACE_ROUND, facings, HILLS, isTree, ROUND, SHEETS } from './painting-cut.js';
import { coveredTo, linesBefore } from './painting-ground.js';
import { crownLine, FACET, rockPieces } from './painting-pieces.js';
import { chances, TOOTH } from './painting-tooth.js';
import {
  CARD_NUMBERS,
  CARD_WGSL,
  CROWN_CORNERS,
  CROWN_NUMBERS,
  FORM_WGSL,
  LAND_WGSL,
  ROCK_NUMBERS,
  STEPS,
  UNDER_NUMBERS,
  WOOD_CORNERS,
  WOOD_NUMBERS,
} from './painting-wgsl.js';
import { LAID as BODY, BUFFERS } from './people.js';
import { pictures, shrinking } from './pictures.js';
import { PLACES, PLANT, WAYS } from './plant-looks.ts';
import { estuary } from './shape.js';
import { ask } from './worker.js';

/** sheets of their own at most: a tree and a rock less high than this, a metre out, are left to the land's */
const [TREES, ROCKS, HIGH, HUGE] = [100, 60, 0.035, 0.02];
/** metres off that tufts of grass still show */
const TUFTED = 30;
const [SIDE, PERSON] = [128, 512];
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

/** what a person's picture keeps: whether it is skin, and how far it faces to the right of who looks, and up */
const MARKED = /* wgsl */ `
fn marked(c: Laid, foot: vec2f) -> vec4f {
  let away = normalize(foot);
  let faces = normalize(turnedBy(carrier(c.joints, c.shares), c.facing.xyz));
  let on = vec2f(dot(faces.xz, vec2f(away.y, -away.x)), faces.y);
  return vec4f(select(0.0, 1.0, c.facing.w > 0.0), 0.5 + 0.5 * on, 1.0);
}`;

/** How the land and a form are laid. While it is paper the picture's alpha says where a form lies: 0 on the land and the sky.
 * @type {Record<string, GPUBlendState>} */
const LAY = {
  land: { color: BLEND.over.color, alpha: { srcFactor: 'zero', dstFactor: 'zero' } },
  form: { color: BLEND.over.color, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } },
};

/** @param {import('./light.js').LayerContext} context @param {any} bodies */
async function pipelinesOf({ device, code, layout, formats, stats }, bodies, programs) {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const both = VERTEX | FRAGMENT;
  /** @type {(label: string, entries: Omit<GPUBindGroupLayoutEntry, 'binding'>[]) => GPUBindGroupLayout} */
  const layoutOf = (label, entries) =>
    device.createBindGroupLayout({
      label,
      // (and the paper itself: painting-tooth.js)
      entries: [
        ...entries.map((entry, binding) => ({ ...entry, binding })),
        // (and the ring of light that runs out from a touch: ring.js)
        { binding: 7, visibility: FRAGMENT, buffer: {} },
        { binding: 8, visibility: FRAGMENT, texture: {} },
        { binding: 9, visibility: FRAGMENT, sampler: {} },
      ],
    });
  const map = { visibility: FRAGMENT, texture: { sampleType: /** @type {const} */ ('unfilterable-float') } };
  const list = { visibility: both, buffer: { type: /** @type {const} */ ('read-only-storage') } };
  const numbers = { visibility: both, buffer: {} };
  const land = layoutOf('Arising painting land', [map, map, numbers, map]);
  const form = layoutOf('Arising painting', [list, list, list, list, list]);
  const card = layoutOf('Arising painting people', [
    list,
    map,
    { visibility: FRAGMENT, texture: { viewDimension: '2d-array' } },
    { visibility: FRAGMENT, sampler: {} },
  ]);
  const one = device.createBindGroupLayout({
    label: 'Arising painting cut',
    entries: [{ binding: 0, visibility: both, buffer: {} }],
  });
  const { NOISE } = await import('./noise.js');
  const [landed, formed, carded, rocked, bodied] = await Promise.all([
    compileWGSL(device, 'Arising painting land', code + NOISE + LAND_WGSL(estuary.materials)),
    compileWGSL(device, 'Arising painting', code + NOISE + FORM_WGSL(estuary.materials, programs)),
    compileWGSL(device, 'Arising painting people', code + NOISE + CARD_WGSL(estuary.materials, programs)),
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
      CUT(
        bodies.code + BODY + MARKED,
        'c: Laid',
        'carried(carrier(c.joints, c.shares), shaped(c))',
        'marked(c, cut.foot.xz)',
      ),
    ),
  ]);
  const always = { depthWriteEnabled: true, depthCompare: /** @type {const} */ ('always') };
  const nearest = { depthWriteEnabled: true, depthCompare: /** @type {const} */ ('less') };
  // (a crown lies on its own trunk, at one depth with it)
  const onto = { depthWriteEnabled: true, depthCompare: /** @type {const} */ ('less-equal') };
  // (what lies under a form hides nothing)
  const over = { ...onto, depthWriteEnabled: false };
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
  const corners = {
    buffers: [
      { arrayStride: 32, attributes: [0, 1].map((n) => ({ shaderLocation: n, offset: 16 * n, format: 'float32x4' })) },
    ],
  };
  await Promise.all([
    ...formats.flatMap((format) => [
      make('mask', format, [layout, land], landed, ['whole', 'mask_fs'], { writeMask: 0 }, always),
      make('land', format, [layout, land], landed, ['whole', 'land_fs'], { blend: LAY.land }, always),
      make('crown', format, [layout, form], formed, ['crown_vs', 'crown_fs'], { blend: LAY.form }, onto, strip),
      make('under', format, [layout, form], formed, ['under_vs', 'under_fs'], { blend: LAY.form }, over, strip),
      make('stone', format, [layout, form], formed, ['rock_vs', 'rock_fs'], { blend: LAY.form }, onto),
      make('wood', format, [layout, form], formed, ['wood_vs', 'wood_fs'], { blend: LAY.form }, onto, strip),
      make('card', format, [layout, card], carded, ['card_vs', 'card_fs'], { blend: LAY.form }, nearest, strip),
    ]),
    make('rock', 'rgba8unorm', [one], rocked, ['cut_vs', 'cut_fs'], {}, nearest, corners),
    make('person', 'rgba8unorm', [one, bodies.layout], bodied, ['cut_vs', 'cut_fs'], {}, nearest, { buffers: BUFFERS }),
  ]);
  const get = (/** @type {string} */ name, format = 'rgba8unorm') => {
    const found = made.get(name + format);
    if (!found)
      throw new Error(`Painting: nothing draws "${name}" in ${format}. The formats are ${formats.join(', ')}.`);
    return found;
  };
  return { get, land, form, card, one };
}

/** The sheets' edges, and two rows more: how high the near land stands at each bearing, behind which are the mountains,
 * and how high all of it does. */
function withGround(/** @type {Float32Array} */ edges) {
  const all = new Float32Array(edges.length + 8 * ROUND).fill(-1e9, edges.length);
  all.set(edges);
  for (let k = 0; k < SHEETS; k++)
    for (let c = 0; c < ROUND; c++) {
      const [near, any] = [edges.length + 4 * c, edges.length + 4 * (ROUND + c)];
      const top = edges[4 * (k * ROUND + c)];
      if (k < HILLS) all[near] = Math.max(all[near], top);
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
/** A line across a crown from side to side is never far inside the tips over and under it: a little of what is missing is filled in.
 * @param {number[]} side how far it comes at each height */
function filled(side) {
  const out = side.slice();
  for (let i = 0; i < side.length; i++)
    for (let a = 0; a < i; a++)
      for (let b = i + 1; b < side.length; b++)
        out[i] = Math.max(out[i], side[a] + ((side[b] - side[a]) * (i - a)) / (b - a));
  return out.map((x, i) => side[i] + 0.25 * (x - side[i]));
}
/** no kink in a crown's outline @param {number[]} side */
const evenly = (side) => side.map((x, i) => (2 * x + (side[i - 1] ?? x) + (side[i + 1] ?? x)) / 4);
/** How far a crown comes to the left and to the right at a share of its depth: one curve past all its heights, closed at both ends.
 * @param {number[][]} own at each height @returns {(up: number) => number[]} */
function sidesOf(own) {
  const at = (/** @type {number} */ i) => own[Math.min(own.length - 1, Math.max(0, i))];
  return (up) => {
    const i = Math.floor(up * own.length);
    const t = up * own.length - i;
    const shares = [0.5 * (1 - t) ** 2, 0.75 - (t - 0.5) ** 2, 0.5 * t * t];
    const two = [0, 1].map((side) => shares.reduce((sum, share, n) => sum + share * at(i - 1 + n)[side], 0));
    const [under, over] = [up / 0.2, (1 - up) / 0.09].map((end) =>
      Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, end)) ** 2)),
    );
    const middle = (two[0] + two[1]) / 2;
    return two.map((side) => middle + under * over * (side - middle));
  };
}
/** A tree as its papers are cut, in the order of the program's Crown and Wood. @param {Float32Array} row its own of the plants'
 * table (plant-pieces.ts, layPlants) @param {import('./plant-rough.ts').Rough} rough @param {any[]} matters */
function treeOf(row, { crown, wood, matters: first }, matters) {
  const [x, y, z, height] = row;
  const [grown, chance] = [row[11], row[12]];
  const far = Math.hypot(x, z);
  // (to the right of who looks at it)
  const [right, south] = [-z / far, x / far];
  /** a place as the Eye sees it, laid flat where the tree stands @param {number[]} p */
  const flat = ([a, b, c]) => {
    const ahead = Math.max(0.3, 1 + (grown * (a * x + c * z)) / (far * far));
    return [(grown * (a * right + c * south)) / ahead, (y + grown * b) / ahead - y];
  };
  const reaches = crown.reach.map((reach, h) =>
    [-1, 1].map((side) => {
      const [mx, mz] = crown.middles[h];
      const by = (/** @type {number} */ w) => side * (Math.cos(w) * right + Math.sin(w) * south);
      const most = reach.reduce((m, r, w) => Math.max(m, r * by((2 * Math.PI * w) / WAYS)), 0);
      return side * (mx * right + mz * south) + most;
    }),
  );
  const [left, rest] = [0, 1].map((k) => evenly(filled(reaches.map((both) => both[k]))));
  const [leaves, bark] = [matters[first], matters[first + 1]];
  /** a colour between its two ends, and some of what shines through */
  const between = (/** @type {any} */ { color, transmission }, share = 0.5) =>
    [0, 1, 2].map((k) => {
      const at = (/** @type {number[][]} */ [a, b]) => a[k] + share * (b[k] - a[k]);
      return at(color) + 0.24 * at(transmission);
    });
  const [leaf, autumn] = leaves.paints.map((/** @type {any} */ one) => between(one));
  // each trunk is a paper of its own: the nearest is the lightest, and those behind it darker
  const trunks = [...new Set(wood.map(({ trunk }) => trunk))];
  const nearer = (/** @type {number} */ trunk) => {
    const [a, , c] = wood.findLast((one) => one.trunk === trunk).line[3];
    return a * x + c * z;
  };
  trunks.sort((a, b) => nearer(b) - nearer(a));
  const colourOf = (/** @type {number} */ trunk) => {
    const place = trunks.length > 1 ? trunks.indexOf(trunk) / (trunks.length - 1) : (chance * 7) % 1;
    return between(bark.paints[0], place).map(
      (c, k) => c * (0.72 + 0.4 * place) * [1.06, 1, 0.92][k] ** (2 * place - 1),
    );
  };
  const foot = [x, y, -z];
  const sides = sidesOf(left.map((l, h) => [-l * grown, rest[h] * grown]));
  return {
    wide: 7 * Math.max(...wood.map(({ line }) => line[0][3])) * grown,
    crown: (/** @type {number} */ depth) => [
      ...[...foot, depth, ...leaf, 0, ...(leaves.turns ? autumn : leaf), 0],
      ...[height * grown, chance, 0, 0],
      ...crownLine({ low: crown.low * grown, high: crown.high * grown, sides }),
    ],
    wood: trunks.flatMap((trunk) =>
      wood
        .filter((one) => one.trunk === trunk)
        .map(({ line }) => (/** @type {number} */ depth) => [
          ...[...foot, depth, ...colourOf(trunk), 0, height * grown, chance, 0, 0],
          ...line.flatMap(([a, b, c, half]) => [...flat([a, Math.max(b, -0.05), c]), half * grown, 0]),
        ]),
    ),
  };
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
/** What lies close under a form, in the order of the program's Under: where its ground is, how that leans, and how wide the form is.
 * @param {any} card @param {import('./ground.js').Ground} ground */
function underOf({ from, foot: [x, , north], depth, half, wide }, ground) {
  const at = (/** @type {number} */ e, /** @type {number} */ n) => ground.height(x + e, north + n) - ground.eye;
  const leans = [at(0.5, 0) - at(-0.5, 0), at(0, 0.5) - at(0, -0.5)];
  // (ground that is seen from its side shows none of it)
  const up = (leans[0] * x + leans[1] * north - at(0, 0)) / Math.hypot(x, at(0, 0), north) / Math.hypot(...leans, 1);
  // (nor does any that a hill is before)
  const far = Math.hypot(x, north);
  const hidden = coveredTo(ground, [x, at(0, 0), north], 0, 0.97 * far) > 0.01 * far;
  const seen = hidden ? 0 : Math.min(1, Math.max(0, (up - 0.05) / 0.1));
  const reach = { trees: wide, rocks: 0.8 * half, people: 0.6 * half }[from];
  return [x, at(0, 0), north, depth, ...leans, reach, (from === 'trees' ? 0.35 : 0.5) * seen];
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
    return (/** @type {number} */ depth) => [...foot, depth, ...colour, 0, tall, chance, 0, 0, ...line];
  });
  return [{ from: 'tufts', foot, wood }];
}
/** How far off what shows really is, metres from the Eye over level ground, of the distance that the picture's depth has for it (depthOf,
 * the other way about), and whether it is a form and not the land. @param {Float32Array} edges @param {number[]} way @param {number} metres */
function farOf(edges, [x, , north], metres) {
  const c = Math.round(((Math.atan2(x, north) / (2 * Math.PI) + 1) % 1) * ROUND) % ROUND;
  const end = (/** @type {number} */ of) => (of < 0 ? 0 : edges[4 * (of * ROUND + c) + 1]);
  const at = ENDS.findIndex((one) => metres <= 1.001 * one);
  const k = at < 0 ? SHEETS - 1 : at;
  const from = k > 0 ? ENDS[k - 1] : 0.5;
  const share = Math.min(1, Math.max(0, (metres - from) / (ENDS[k] - from)));
  return { far: end(k - 1) + share * (end(k) - end(k - 1)), form: share < 0.985 };
}
const linear = (/** @type {number[]} */ colour) => [...colour.map((x) => x ** 2.2), 1];

/** @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene */
// biome-ignore lint/complexity/noExcessiveLinesPerFunction: the sheets, what cuts them and what lays them are one layer
export function createPainting(context, { things, bodies, state, layer, fail }) {
  const { device, stats } = context;
  const gpu = allocator(device, stats);
  const { UNIFORM, STORAGE, COPY_DST } = GPUBufferUsage;
  const { TEXTURE_BINDING, RENDER_ATTACHMENT } = GPUTextureUsage;
  const wanted = () => state().look === 'painted';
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
    return ask('plant-rough', 'Asking the trees for their rough shapes', { plants: trees, looks, feet });
  }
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
    tile ??= await paperItself();
    if (stale()) return;
    const kinds = plants.matters();
    const places = trees.map((i) => standing.plants.subarray(i * PLANT, (i + 1) * PLANT));
    const shapes = await roughs(plants.asked(), places);
    if (stale()) return;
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
      cards.push({ ...card, chance, pieces, covers: covers[k], clothes: painted(rocks[k].r), from: 'rocks' });
    }
    const people = pictures(gpu, 'Arising painting people', PERSON, Math.max(1, things.people.length));
    const persons = things.people.map((/** @type {any} */ person, /** @type {number} */ i) => {
      const card = personAt(i);
      cards.push({ ...card, layer: i, person: 1, from: 'people', i });
      return { person, uniform: uniformOf(card) };
    });
    cards.push(...cards.flatMap((card) => tuftsBy(card, ground)));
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
      const buffer = gpu.buffer({ label: 'Arising painting', size, usage: STORAGE | COPY_DST });
      device.queue.writeBuffer(buffer, 0, Float32Array.from(of.flatMap(numbers)));
      return buffer;
    };
    const those = (/** @type {string} */ kind) => cards.filter((card) => card.from === kind);
    const grounded = cards.filter((card) => card.from !== 'tufts');
    const unders = listed(grounded, UNDER_NUMBERS, (card) => underOf(card, ground));
    for (const card of grounded) card.under = card.at;
    const crowns = listed(those('trees'), CROWN_NUMBERS, (card) => card.crown(card.depth));
    const stoneRows = listed(
      those('rocks'),
      ROCK_NUMBERS,
      ({ foot, depth: at, clothes, tall, chance, half, covers: line }) => [
        ...[...foot, at, ...clothes, tall, chance, 2 * half, 0, ...line],
      ],
    );
    // (each tree's trunks and limbs, one tree after another)
    const strips = cards
      .filter((card) => card.wood)
      .flatMap((card) => card.wood.map((/** @type {any} */ row) => ({ card, row })));
    const woods = listed(strips, WOOD_NUMBERS, ({ card, row }) => row(card.depth));
    for (const { card, at } of strips) card.firstWood ??= at;
    const rows = listed(those('people'), CARD_NUMBERS, numbersOf);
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
      table('Arising painting edges', 'rgba32float', 4, withGround(lines.edges), [ROUND, SHEETS + 2]),
      table('Arising painting water', 'rg32float', 2, lines.water),
      table('Arising painting facings', 'rgba32float', 4, faces, [FACE_ROUND, FACE_HIGH]),
    ];
    const itself = [
      { binding: 7, resource: { buffer: context.ring } },
      { binding: 8, resource: tile.createView() },
      { binding: 9, resource: tiled },
    ];
    const bound = (/** @type {GPUBindGroupLayout} */ layout, /** @type {any[]} */ resources) =>
      device.createBindGroup({
        layout,
        entries: [...resources.map((resource, binding) => ({ binding, resource })), ...itself],
      });
    const high = sheets[0].createView();
    const ofForms = bound(
      drawn.form,
      [crowns, facets.buffer, woods, stoneRows, unders].map((buffer) => ({ buffer })),
    );
    const groups = {
      trees: ofForms,
      tufts: ofForms,
      rocks: ofForms,
      people: bound(drawn.card, [{ buffer: rows }, high, people.createView({ dimension: '2d-array' }), smoothly]),
    };
    const held_ = [unders, crowns, woods, rows, stoneRows, facets.buffer, ...sheets, people];
    const old = laid;
    laid = {
      ...{ from, edges: lines.edges, cards, rows, groups, people, persons, depth: deep(PERSON), held: held_ },
      land: bound(drawn.land, [high, sheets[1].createView(), { buffer: paper }, sheets[2].createView()]),
    };
    bundles.clear();
    if (old) device.queue.onSubmittedWorkDone().finally(() => freed(old));
  }
  function freed(/** @type {any} */ old) {
    for (const one of [...old.held, old.depth]) gpu.free(one);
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
        fail(error, 'Painting the scene, which goes on being shown as it was');
      })
      .finally(() => {
        if (cutting === from) cutting = '';
      });
  }
  /** What draws every sheet that stands by itself, the farthest first, worked out once, and kept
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
    const label = 'Arising painting sheets';
    const pass = device.createRenderBundleEncoder({ label, colorFormats: [format], depthStencilFormat: FORMAT });
    pass.setBindGroup(0, context.group);
    for (const { from, i, at, wood, firstWood, under, drawn: own } of laid.cards) {
      if (from === 'people' && seen[i]) continue;
      pass.setBindGroup(1, laid.groups.trees);
      if (from !== 'tufts') {
        pass.setPipeline(drawn.get('under', format));
        pass.draw(4, 1, 0, under);
      }
      if (wood?.length > 0) {
        pass.setPipeline(drawn.get('wood', format));
        pass.draw(WOOD_CORNERS, wood.length, 0, firstWood);
      }
      if (from === 'tufts') continue;
      pass.setBindGroup(1, laid.groups[from]);
      pass.setPipeline(drawn.get({ trees: 'crown', rocks: 'stone', people: 'card' }[from], format));
      if (from === 'people') pass.draw(2 * (STEPS + 1), 1, 0, at);
      else if (from === 'trees') pass.draw(CROWN_CORNERS, 1, 0, at);
      else pass.draw(own.count, 1, own.first, at);
    }
    const made = pass.finish({ label });
    bundles.set(key, made);
    return made;
  }
  let told = false;
  return {
    name: 'painting',
    /** Whether the picture is to be drawn as paper now, and there is some to draw. */
    instead() {
      if (!wanted()) return false;
      keepUp();
      if (!laid && !told) message('The scene is being painted. Mist and moving water are not in it yet.');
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
    /** How far along a way the form is that was pressed there, metres; null: it is the land or the sky. `metres`: what the picture's depth says,
     * which is only the order of the sheets; `land`: how far the land is that way, 0 for none @param {number[]} way */
    reached(way, metres, land_) {
      if (!laid || metres === 0) return null;
      const { far, form } = farOf(laid.edges, way, metres);
      if (!form) return null;
      // (a form is laid flat where its middle is, and its near side is before the ground that it stands on)
      const along = far / Math.max(0.05, Math.hypot(way[0], way[2]));
      return land_ > 0 ? Math.min(along, 0.95 * land_) : along;
    },
    /** @param {GPURenderPassEncoder} pass @param {GPUTextureFormat} format @param {'mask' | 'land'} step */
    ground(pass, format, step) {
      pass.setBindGroup(0, context.group);
      pass.setPipeline(drawn.get(step, format));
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
      if (tile) gpu.free(tile);
      gpu.free(paper);
    },
  };
}
