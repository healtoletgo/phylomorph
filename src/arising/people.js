import { frustum } from './blades.js';
import { allocator, compileWGSL } from './gpu.js';
import { programAt, programsIn, SOLID_PAINTED_WGSL } from './painted.ts';

// The other people: the Human Form's body as a finished surface (scripts/arising-people.ts), in the light everything else
// is in, laid over its bones in every picture (bodies.js). The light sees them first, in a small picture of its own: how
// far it goes to each of them (shadow.js keeps it). An arm shades a side by it, and they shade the ground and what grows there.

const CONSTANTS = 64;

/** how lightsPlace places them: the shadows' own (shadow.wgsl, in every layer's code), for the pass that draws the picture it reads */
const lightsPlaceOf = (/** @type {string} */ code) => {
  const [found] = code.match(/fn lightsPlace\([\s\S]*?\n}\n/) ?? [];
  if (!found) throw new Error("People: the shadows' code has no lightsPlace (crates/arising/src/shadow.wgsl).");
  return found;
};
const LAID = /* wgsl */ `
struct Laid {
  @location(0) place: vec3f,
  @location(1) facing: vec4f,     // w: 1 skin, a half an eye, under 0 clothes
  @location(2) joints: vec4u,
  @location(3) shares: vec4f,
  @location(4) breath: vec4f,     // what a whole breath, the pose they leave and the one they go to add to a place
                                  // (the first's w: how much of a lip the corner is, or under 0 of a brow)
  @location(5) leaves: vec4f,     // (the last two's w: how much of the sky the corner lies open to there)
  @location(6) goes: vec4f,
}
fn shaped(c: Laid) -> vec3f {
  return c.place + 0.32767 * (body.foot.w * c.breath.xyz + mix(c.leaves.xyz, c.goes.xyz, body.shapes.x));
}
`;
const LIGHT_SEES = /* wgsl */ `
@group(0) @binding(0) var<uniform> sun: vec4f;
@vertex fn vs(c: Laid) -> @builtin(position) vec4f {
  let at = carried(carrier(c.joints, c.shares), shaped(c));
  let on = lightsPlace(at, body.middle, sun.xyz);
  return vec4f(2.0 * on.xy - 1.0, on.z, 1.0);
}`;
/** What a person is at a pixel, for whoever draws them: this file, and Painted (painting-wgsl.js). */
const PERSON = /* wgsl */ `
struct Person {
  skin: vec4f,      // w: how much of them has turned to glass (within.js), from the ground up
  clothes: vec4f,   // w: how tall they ever are
  left: vec4f,      // x: how much of them has left as drops (becoming.js); y: which of the people they are; z, w: what paints their
                    // skin and their clothes (painted.ts)
  own: vec4f,       // x: their own chance
}
@group(2) @binding(0) var<uniform> person: Person;
struct Corner {
  @builtin(position) clip: vec4f,
  @location(0) at: vec3f,
  @location(1) facing: vec3f,
  @location(2) open: f32,       // the share of the sky the rest of the body leaves
  @location(3) @interpolate(flat) what: f32,    // as Laid's facing.w
  @location(4) rest: vec4f,     // the way it faces at rest; w: a lip or a brow, as Laid's breath.w
  @location(5) on: vec3f,       // where it is at rest, from their feet, metres: the same flesh has the same, however they move
}
@vertex fn person_vs(c: Laid) -> Corner {
  var out: Corner;
  let by = carrier(c.joints, c.shares);
  out.at = carried(by, shaped(c));
  out.facing = turnedBy(by, c.facing.xyz);
  out.open = mix(c.leaves.w, c.goes.w, body.shapes.x);
  out.what = c.facing.w;
  out.rest = vec4f(c.facing.xyz, c.breath.w);
  out.on = c.place;
  out.clip = clipOf(out.at);
  return out;
}
/** the share of the direct light the rest of the body lets by to a place of it */
fn freeOf(at: vec3f, n: vec3f, l: vec3f) -> f32 {
  let own = i32(person.left.y);
  let on = lightsPlace(at + n * 0.012 + l * 0.006, textureLoad(lit_people, vec2i(0, own), 0), l);
  let step = 1.4 / f32(textureDimensions(people_light).x);
  var free = 0.0;
  for (var i = -1; i <= 1; i++) {
    for (var j = -1; j <= 1; j++) {
      let uv = vec2f(on.x, 1.0 - on.y) + vec2f(f32(i), f32(j)) * step;
      free += textureSampleCompareLevel(people_light, light_nearer, uv, own, on.z);
    }
  }
  return free / 9.0;
}
/** what they are coloured there: clothes, or skin with its lips and brows, or an eye, its iris and pupil by the angle from
 *  the way it looks (the Human Form explorer's angles) */
fn colouredAt(p: Corner) -> Painted {
  let cloth = p.what < 0.0;
  let own = pow(select(person.skin.rgb, person.clothes.rgb, cloth), vec3f(2.2));
  let finest = pixelSize() * length(p.at);
  let skin = solidAt(select(person.left.z, person.left.w, cloth), own, 0.0, p.on, normalize(p.facing).y, person.own.x, finest);
  if cloth { return skin; }
  if p.what > 0.75 {
    let lips = mix(skin.tint, skin.tint * vec3f(0.72, 0.42, 0.42), max(p.rest.w, 0.0));
    return Painted(mix(lips, skin.tint * 0.22, 0.75 * max(-p.rest.w, 0.0)), skin.lets, skin.glow);
  }
  let off = acos(clamp(normalize(p.rest.xyz).z, -1.0, 1.0));
  let iris = mix(vec3f(0.36, 0.32, 0.29), vec3f(0.055, 0.03, 0.018), 1.0 - smoothstep(0.40, 0.47, off));
  return Painted(mix(iris, vec3f(0.006), 1.0 - smoothstep(0.12, 0.17, off)), vec3f(0.0), vec3f(0.0));
}`;
const DRAWING = /* wgsl */ `
@fragment fn person_fs(p: Corner) -> @location(0) vec4f {
  if person.left.x > 0.0 {
    let cell = floor((p.at - body.foot.xyz) * 70.0);
    if fract(sin(dot(cell, vec3f(12.9898, 78.233, 37.719))) * 43758.5453) < person.left.x { discard; return vec4f(0.0); }
  }
  let v = normalize(-p.at);
  let faces = normalize(p.facing);
  var n = faces;
  if dot(n, v) < 0.02 { n = normalize(n + v * (0.02 - dot(n, v))); }
  let l = lightWay();
  // the sun that reaches the place just clear of them on its own side, as their own shade is known apart
  let to = l.xz / max(length(l.xz), 1e-3);
  let clear = p.at.xz + to * (body.middle.w + 0.2 - dot(p.at.xz - body.middle.xz, to));
  let past = groundPast(vec3f(clear.x, p.at.y, clear.y), max(p.at.y - body.foot.y, 0.0));
  // light goes a little way into skin and round its curve, the red the furthest; cloth is rough
  let cloth = select(0.0, 1.0, p.what < 0.0);
  let turn = dot(n, l);
  let round = mix(vec3f(0.12, 0.07, 0.05), vec3f(0.08), cloth);
  let lit = max((turn + round) / (1.0 + round), vec3f(0.0)) * freeOf(p.at, faces, l) * past;
  let colour = colouredAt(p);
  // what hides a place from the sky is their own body, which gives back some of its own colour
  let open = mix(0.6 * colour.tint, vec3f(1.0), p.open);
  let light = direct_evaluate(vec3f(0.0)) * lit + (fill_evaluate(n) + returned(n) * past) * open;
  let seen = glowing(weathered(colour.tint * light, p.at), colour.glow).rgb;
  if person.skin.w <= 0.0 { return vec4f(seen, 1.0); }
  // clear dark glass: its rim catches the light, and it is dark enough for what shines within
  let rim = pow(1.0 - max(dot(n, v), 0.0), 2.5);
  let glass = 0.10 * seen + vec3f(0.012, 0.022, 0.045) + (0.10 * seen + vec3f(0.10, 0.20, 0.32)) * rim;
  let up = (p.at.y - body.foot.y) / person.clothes.w;
  return vec4f(mix(seen, glass, clamp((person.skin.w * 1.15 - up) / 0.15, 0.0, 1.0)), 1.0);
}
`;
const run = (
  /** @type {number} */ arrayStride,
  /** @type {number} */ shaderLocation,
  /** @type {GPUVertexFormat} */ format,
) => ({
  arrayStride,
  attributes: [{ shaderLocation, offset: 0, format }],
});
export const BUFFERS = [
  run(12, 0, 'float32x3'),
  run(4, 1, 'snorm8x4'),
  run(4, 2, 'uint8x4'),
  run(4, 3, 'unorm8x4'),
  ...[4, 5, 6].map((at) => run(8, at, 'snorm16x4')),
];

/** the program of a person, without what lights them: their body is group 1, and who they are group 2 @param {Bodies} bodies
 * @param {readonly string[]} programs what paints them */
export const personOf = (bodies, programs) => bodies.code + SOLID_PAINTED_WGSL(programs) + LAID + PERSON;
/** the pipelines, and the groups' layout @param {import('./light.js').LayerContext} context @param {Bodies} bodies
 * @param {string[]} programs what paints them */
async function pipelinesOf({ device, code, layout, formats, depth, shade, stats }, bodies, programs) {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} }],
  });
  const [drawing, seeing] = await Promise.all([
    compileWGSL(device, 'Arising people', code + personOf(bodies, programs) + DRAWING),
    compileWGSL(device, "Arising people's light", bodies.code + lightsPlaceOf(code) + LAID + LIGHT_SEES),
  ]);
  const sees = await device.createRenderPipelineAsync({
    label: "Arising people's light",
    layout: device.createPipelineLayout({ bindGroupLayouts: [shade.layout, bodies.layout] }),
    vertex: { module: seeing, entryPoint: 'vs', buffers: BUFFERS },
    depthStencil: { format: shade.people.format, depthWriteEnabled: true, depthCompare: 'less' },
  });
  const drawn = new Map(
    await Promise.all(
      formats.map(async (format) => {
        const pipeline = await device.createRenderPipelineAsync({
          label: `Arising people ${format}`,
          layout: device.createPipelineLayout({ bindGroupLayouts: [layout, bodies.layout, own] }),
          vertex: { module: drawing, entryPoint: 'person_vs', buffers: BUFFERS },
          fragment: { module: drawing, entryPoint: 'person_fs', targets: [{ format }] },
          primitive: { cullMode: 'none' },
          depthStencil: depth.solid,
        });
        return /** @type {const} */ ([format, pipeline]);
      }),
    ),
  );
  stats.pipelineBuilds += 1 + drawn.size;
  return { own, sees, drawn };
}

/** @typedef {ReturnType<typeof import('./bodies.js').createBodies>} Bodies */

/** ms that the light's picture of a person lasts while they move. At every screen it is a third of what they cost a slow phone,
 * and in this time a limb goes no farther than `freeOf` allows for. */
const LASTS = 30;
/**
 * The people as a layer of the picture; the bodies are told at each picture to go on.
 * @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene
 */
export async function createPeople(context, { things: { people, bodies: bin }, bodies }) {
  const { device, shade, stats, pictureValues } = context;
  const gpu = allocator(device, stats);
  const { VERTEX, INDEX, UNIFORM, COPY_DST } = GPUBufferUsage;
  const programs = programsIn(people.flatMap(({ skin, clothes }) => [skin, clothes]));
  const { own, sees, drawn } = await pipelinesOf(context, bodies, programs);
  const all = gpu.buffer({ label: 'Arising people', size: bin.byteLength, usage: VERTEX | INDEX | COPY_DST });
  device.queue.writeBuffer(all, 0, bin);
  const shown = people.map((person, i) => {
    const constants = gpu.buffer({ label: 'Arising person', size: CONSTANTS, usage: UNIFORM | COPY_DST });
    device.queue.writeBuffer(
      constants,
      0,
      Float32Array.of(
        ...[...person.skin.color, 0, ...person.clothes.color, person.height, 0, i],
        ...[person.skin, person.clothes].map((one) => programAt(programs, one.program)),
        ...[person.chance, 0, 0, 0],
      ),
    );
    const bound = device.createBindGroup({
      layout: own,
      entries: [{ binding: 0, resource: { buffer: constants } }],
    });
    // (`left`: how much of them had left as drops when they were last drawn)
    return { person, constants, lightSees: shade.people.view(i), bound, key: '', light: '', at: 0, left: 0 };
  });
  /** @param {GPURenderPassEncoder} pass @param {number} i */
  function lay(pass, i) {
    const { person } = shown[i];
    const { runs, corners } = person;
    const { from, to } = bodies.now(i);
    const shape = (/** @type {number} */ which) => runs.shapes[0] + 8 * corners * which;
    const at = [runs.places, runs.facings, runs.joints, runs.shares, runs.breath].map(([from_]) => from_);
    [...at, shape(from), shape(to)].forEach((begins, slot) => {
      pass.setVertexBuffer(slot, all, begins);
    });
    const [start, count] = runs.triangles;
    pass.setIndexBuffer(all, 'uint16', start, 2 * count);
    pass.setBindGroup(1, bodies.bound(i));
    pass.drawIndexed(count);
  }
  /** the box they were last in @param {number} i @returns {[number, number, number, number, number, number]} */
  const boxOf = (i) => {
    const { middle, reach } = bodies.last(i);
    return /** @type {any} */ (middle.flatMap((x) => [x - reach, x + reach]));
  };
  /** and the box of that and of their shade on the ground @param {number} i */
  const withShade = (i) => {
    const [w, e, low, top, s, n] = boxOf(i);
    const [x, y, z] = pictureValues().subarray(24, 27);
    const long = Math.min((top - low) / Math.max(y, 0.01), 40 * (top - low));
    const [east, north] = [-x * long, -z * long];
    return /** @type {[number, number, number, number, number, number]} */ ([
      ...[w + Math.min(east, 0), e + Math.max(east, 0), low - 1, top],
      ...[s + Math.min(north, 0), n + Math.max(north, 0)],
    ]);
  };
  /** whether someone has moved since the light last saw them */
  let behind = false;
  const outsideOf = () => {
    const camera = pictureValues();
    return camera[14] < 0.5 ? frustum(camera, 1) : () => false; // the test is a perspective view's
  };
  return {
    name: 'people',
    live: true,
    /** @param {GPUCommandEncoder} encoder */
    prepare(encoder) {
      const outside = outsideOf();
      // (one just out of the picture may shade what is in it)
      const seen = (/** @type {number} */ i) => !bodies.hidden(i) && !outside(...withShade(i));
      bodies.step(seen);
      const light = pictureValues().subarray(24, 27);
      behind = false;
      shown.forEach((one, i) => {
        // (no light comes from under the land)
        shade.people.shades(i, light[1] > 0.01 ? 1 - bodies.left[i] : 0);
        if (light[1] <= 0.01) return;
        const from = [...light].join();
        const key = [bodies.now(i).turns, from].join();
        const now = performance.now();
        if (one.key === key || !seen(i)) return;
        if (one.light === from && now - one.at < LASTS) {
          behind = true;
          return;
        }
        Object.assign(one, { key, light: from, at: now });
        const pass = encoder.beginRenderPass({
          label: "Arising people's light",
          colorAttachments: [],
          depthStencilAttachment: {
            ...{ view: one.lightSees, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
          },
        });
        pass.setPipeline(sees);
        pass.setBindGroup(0, shade.group);
        lay(pass, i);
        pass.end();
        const { middle, reach } = bodies.last(i);
        shade.people.drawn(i, [...middle, reach], light);
        stats.peopleShades = (stats.peopleShades ?? 0) + 1;
      });
    },
    /** @param {GPURenderPassEncoder} pass @param {GPUTextureFormat} format */
    solid(pass, format) {
      // (every layer has prepared by now, so what becoming says is of this picture)
      shown.forEach((one, i) => {
        if (one.left === bodies.left[i]) return;
        one.left = bodies.left[i];
        device.queue.writeBuffer(one.constants, 32, Float32Array.of(one.left));
      });
      const outside = outsideOf();
      const pipeline = drawn.get(format);
      if (!pipeline) throw new Error(`People: nothing draws them in ${format}. Name it in the formats.`);
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, context.group);
      shown.forEach(({ bound }, i) => {
        if (bodies.hidden(i) || outside(...boxOf(i))) return;
        pass.setBindGroup(2, bound);
        lay(pass, i);
      });
    },
    setLand: (given) => bodies.setLand(given),
    // (the last picture of a move is not left with the light of the one before)
    moving: () => behind,
    /** for who draws them another way (painting.js): what paints them, the layout of who they are, and what lays one of them
     * down, whichever program is set */
    ...{ programs, own },
    lay(/** @type {GPURenderPassEncoder} */ pass, /** @type {number} */ i) {
      pass.setBindGroup(2, shown[i].bound);
      lay(pass, i);
    },
    /** How much of them is glass, 0 to 1: what is within shows (within.js). @param {number} share */
    glass(share) {
      for (const { constants } of shown) device.queue.writeBuffer(constants, 12, Float32Array.of(share));
    },
    destroy() {
      bodies.destroy();
      for (const { constants } of shown) gpu.free(constants);
      gpu.free(all);
    },
  };
}
