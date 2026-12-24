import { frustum } from './blades.js';
import { allocator, compileWGSL } from './gpu.js';
import { ground } from './ground.js';
import { clearance, columns, rings } from './radial.js';
import { drawBoxes } from './shadow.js';

// The other people: the Human Form's body as a finished surface (scripts/arising-people.ts), in the light everything else
// is in, laid over its bones in every picture (bodies.js). The light sees them first, in a small picture of its own: how
// far it goes to each of them. An arm shades a side by it, and they shade the ground.

const LIT = 'depth32float';
const SIDE = 512; // points of the light's picture each way
const CONSTANTS = 48;

/** where a place is in the light's picture of them: across and up it, 0 to 1, and how far along the light */
const LIGHTS = /* wgsl */ `
fn lightsPlace(at: vec3f, middle: vec4f, l: vec3f) -> vec3f {
  let across = normalize(vec3f(l.z, 0.0, -l.x) + vec3f(1e-6, 0.0, 0.0));
  let p = (at - middle.xyz) / middle.w;
  return vec3f(dot(p, across), dot(p, cross(l, across)), -dot(p, l)) * 0.5 + 0.5;
}
`;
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
const DRAWING = /* wgsl */ `
struct Person {
  skin: vec4f,      // w: how much of them has turned to glass (within.js), from the ground up
  clothes: vec4f,   // w: how tall they ever are
  left: vec4f,      // x: how much of them has left as drops (becoming.js); then their place, east and north, and how wide
                    // the ground they ever go over is
}
@group(2) @binding(0) var<uniform> person: Person;
@group(2) @binding(1) var lights: texture_depth_2d;
@group(2) @binding(2) var nearer: sampler_comparison;
struct Corner {
  @builtin(position) clip: vec4f,
  @location(0) at: vec3f,
  @location(1) facing: vec3f,
  @location(2) open: f32,       // the share of the sky the rest of the body leaves
  @location(3) @interpolate(flat) what: f32,    // as Laid's facing.w
  @location(4) rest: vec4f,     // the way it faces at rest; w: a lip or a brow, as Laid's breath.w
}
@vertex fn person_vs(c: Laid) -> Corner {
  var out: Corner;
  let by = carrier(c.joints, c.shares);
  out.at = carried(by, shaped(c));
  out.facing = turnedBy(by, c.facing.xyz);
  out.open = mix(c.leaves.w, c.goes.w, body.shapes.x);
  out.what = c.facing.w;
  out.rest = vec4f(c.facing.xyz, c.breath.w);
  out.clip = clipOf(out.at);
  return out;
}
/** the share of the direct light the rest of the body lets by to a place of it */
fn freeOf(at: vec3f, n: vec3f, l: vec3f) -> f32 {
  let on = lightsPlace(at + n * 0.012 + l * 0.006, body.middle, l);
  var free = 0.0;
  for (var i = -1; i <= 1; i++) {
    for (var j = -1; j <= 1; j++) {
      free += textureSampleCompareLevel(lights, nearer, vec2f(on.x, 1.0 - on.y) + vec2f(f32(i), f32(j)) * 1.4 / ${SIDE}.0, on.z);
    }
  }
  return free / 9.0;
}
/** what they are coloured there: clothes, or skin with its lips and brows, or an eye, its iris and pupil by the angle from
 *  the way it looks (the Human Form explorer's angles) */
fn colouredAt(p: Corner) -> vec3f {
  if p.what < 0.0 { return pow(person.clothes.rgb, vec3f(2.2)); }
  let skin = pow(person.skin.rgb, vec3f(2.2));
  if p.what > 0.75 {
    let lips = mix(skin, skin * vec3f(0.72, 0.42, 0.42), max(p.rest.w, 0.0));
    return mix(lips, skin * 0.22, 0.75 * max(-p.rest.w, 0.0));
  }
  let off = acos(clamp(normalize(p.rest.xyz).z, -1.0, 1.0));
  let iris = mix(vec3f(0.36, 0.32, 0.29), vec3f(0.055, 0.03, 0.018), 1.0 - smoothstep(0.40, 0.47, off));
  return mix(iris, vec3f(0.006), 1.0 - smoothstep(0.12, 0.17, off));
}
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
  let open = 0.25 + 0.75 * p.open;
  let colour = colouredAt(p);
  let light = direct_evaluate(vec3f(0.0)) * lit + fill_evaluate(n) * open;
  let seen = shown(weathered(colour * light, p.at));
  if person.skin.w <= 0.0 { return vec4f(seen, 1.0); }
  // clear dark glass: its rim catches the light, and it is dark enough for what shines within
  let rim = pow(1.0 - max(dot(n, v), 0.0), 2.5);
  let glass = 0.10 * seen + vec3f(0.012, 0.022, 0.045) + (0.10 * seen + vec3f(0.10, 0.20, 0.32)) * rim;
  let up = (p.at.y - body.foot.y) / person.clothes.w;
  return vec4f(mix(seen, glass, clamp((person.skin.w * 1.15 - up) / 0.15, 0.0, 1.0)), 1.0);
}
`;
/** Their shade on the ground: the share of a texel of the shadow map (shadow.js) the light's picture shows them over. */
const shadeWGSL = () => /* wgsl */ `
const EYE = ${clearance};   // metres the Eye is over the ground its heights are from
@group(2) @binding(0) var<uniform> person: array<vec4f, 3>;
@group(2) @binding(1) var lights: texture_depth_2d;
struct Fall { @builtin(position) at: vec4f }
@vertex fn vs(@builtin(vertex_index) id: u32) -> Fall {
  return Fall(boxOf(body.middle.xz, body.middle.w, 2.0 * body.middle.w, id));
}
/** (the whole of what their shade can reach, wherever they go: it depends on the sun alone) */
@vertex fn all_vs(@builtin(vertex_index) id: u32) -> Fall {
  let wide = person[2].w;
  let ball = 0.5 * length(vec3f(wide, wide, person[1].w));   // round them at their widest
  return Fall(boxOf(person[2].yz, 0.5 * wide + ball, 2.0 * ball, id));
}
@fragment fn none_fs() -> @location(0) vec4f { return vec4f(1.0); }
@fragment fn fall_fs(v: Fall) -> @location(0) vec4f {
  let texel = floor(v.at.xy);
  let l = sun.xyz;
  var over = 0.0;
  for (var i = 0; i < 5; i++) {
    for (var j = 0; j < 5; j++) {
      let part = texel + (vec2f(f32(i), f32(j)) - 2.0) * 0.3;
      let r = R0 * (exp(part.x * DU) - 1.0);
      let a = part.y * DU;
      let xz = vec2f(r * cos(a), -r * sin(a));
      let on = lightsPlace(vec3f(xz.x, heightAt(xz) - EYE, xz.y), body.middle, l);
      if any(on.xy < vec2f(0.0)) || any(on.xy > vec2f(1.0)) { continue; }
      let size = vec2f(textureDimensions(lights));
      let held = textureLoad(lights, vec2i(vec2f(on.x, 1.0 - on.y) * (size - 1.0)), 0);
      over += select(0.0, 1.0, held < min(on.z, 0.9999));
    }
  }
  return vec4f(1.0 - over / 25.0 * (1.0 - person[2].x));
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
const BUFFERS = [
  run(12, 0, 'float32x3'),
  run(4, 1, 'snorm8x4'),
  run(4, 2, 'uint8x4'),
  run(4, 3, 'unorm8x4'),
  ...[4, 5, 6].map((at) => run(8, at, 'snorm16x4')),
];

/** the pipelines, and the groups' layout @param {import('./light.js').LayerContext} context @param {Bodies} bodies */
async function pipelinesOf({ device, code, layout, formats, depth, shade, stats }, bodies) {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} },
      { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'depth' } },
      { binding: 2, visibility: FRAGMENT, sampler: { type: 'comparison' } },
    ],
  });
  const [drawing, seeing, falling] = await Promise.all([
    compileWGSL(device, 'Arising people', code + bodies.code + LIGHTS + LAID + DRAWING),
    compileWGSL(device, "Arising people's light", bodies.code + LIGHTS + LAID + LIGHT_SEES),
    compileWGSL(device, "Arising people's shadows", shade.code + bodies.code + LIGHTS + shadeWGSL()),
  ]);
  const over = (
    /** @type {string} */ vertex,
    /** @type {string} */ fragment,
    /** @type {GPUBlendState|undefined} */ blend,
  ) =>
    device.createRenderPipelineAsync({
      label: `Arising people's shadows, ${fragment}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [shade.layout, bodies.layout, own] }),
      vertex: { module: falling, entryPoint: vertex },
      fragment: { module: falling, entryPoint: fragment, targets: [{ ...shade.over.target, ...(blend && { blend }) }] },
      primitive: { topology: 'triangle-strip' },
    });
  const by = /** @type {const} */ ({ srcFactor: 'zero', dstFactor: 'src-alpha' });
  const [sees, clears, falls] = await Promise.all([
    device.createRenderPipelineAsync({
      label: "Arising people's light",
      layout: device.createPipelineLayout({ bindGroupLayouts: [shade.layout, bodies.layout] }),
      vertex: { module: seeing, entryPoint: 'vs', buffers: BUFFERS },
      depthStencil: { format: LIT, depthWriteEnabled: true, depthCompare: 'less' },
    }),
    over('all_vs', 'none_fs', undefined),
    over('vs', 'fall_fs', { color: by, alpha: by }),
  ]);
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
  stats.pipelineBuilds += 3 + drawn.size;
  return { own, sees, clears, falls, drawn };
}

/** @typedef {ReturnType<typeof import('./bodies.js').createBodies>} Bodies */

/**
 * The people as a layer of the picture. `people` are things.json's, in Landfall's coordinates (metres east and south), and
 * `bin` people.bin, which their runs are of (scripts/arising-people.ts); `bodies` is told at each picture to go on.
 * @param {import('./light.js').LayerContext} context @param {{people: any[], bin: ArrayBuffer, bodies: Bodies}} given
 */
export async function createPeople(context, { people, bin, bodies }) {
  const { device, group, shade, stats, view } = context;
  const gpu = allocator(device, stats);
  const { VERTEX, INDEX, UNIFORM, COPY_DST } = GPUBufferUsage;
  const { own, sees, clears, falls, drawn } = await pipelinesOf(context, bodies);
  const all = gpu.buffer({ label: 'Arising people', size: bin.byteLength, usage: VERTEX | INDEX | COPY_DST });
  device.queue.writeBuffer(all, 0, bin);
  const nearer = device.createSampler({ compare: 'less-equal', minFilter: 'linear', magFilter: 'linear' });
  const shown = people.map((person) => {
    const constants = gpu.buffer({ label: 'Arising person', size: CONSTANTS, usage: UNIFORM | COPY_DST });
    device.queue.writeBuffer(
      constants,
      0,
      Float32Array.of(...person.skin, 0, ...person.clothes, person.height, 0, person.x, -person.z, person.width),
    );
    const lights = gpu.texture({
      ...{ label: "Arising people's light", format: LIT, size: [SIDE, SIDE] },
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    const lightsView = lights.createView();
    const bound = device.createBindGroup({
      layout: own,
      entries: [{ buffer: constants }, lightsView, nearer].map((resource, binding) => ({ binding, resource })),
    });
    return { person, constants, lights, lightsView, bound, key: '', by: /** @type {Float32Array|null} */ (null) };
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
  /** which way the light is, east, up and north */
  let light = new Float32Array(3);
  /** the box they were last in @param {number} i @returns {[number, number, number, number, number, number]} */
  const boxOf = (i) => {
    const { middle, reach } = bodies.last(i);
    return /** @type {any} */ (middle.flatMap((x) => [x - reach, x + reach]));
  };
  /** and the box of that and of their shade on the ground @param {number} i */
  const withShade = (i) => {
    const [w, e, low, top, s, n] = boxOf(i);
    const [x, y, z] = view().subarray(24, 27);
    const long = Math.min((top - low) / Math.max(y, 0.01), 40 * (top - low));
    const [east, north] = [-x * long, -z * long];
    return /** @type {[number, number, number, number, number, number]} */ ([
      ...[w + Math.min(east, 0), e + Math.max(east, 0), low - 1, top],
      ...[s + Math.min(north, 0), n + Math.max(north, 0)],
    ]);
  };
  const outsideOf = () => {
    const camera = view();
    return camera[14] < 0.5 ? frustum(camera, 1) : () => false; // the test is a perspective view's
  };
  return {
    name: 'people',
    /** @param {GPUCommandEncoder} encoder */
    prepare(encoder) {
      const outside = outsideOf();
      // (one just out of the picture may shade what is in it)
      const seen = (/** @type {number} */ i) => !bodies.hidden(i) && !outside(...withShade(i));
      bodies.step(seen);
      light = view().slice(24, 27);
      if (light[1] <= 0) return;
      shown.forEach((one, i) => {
        // (a breath is under a point of it)
        const key = [bodies.now(i).turns, ...light].join();
        if (one.key === key || !seen(i)) return;
        one.by = light;
        one.key = key;
        const pass = encoder.beginRenderPass({
          label: "Arising people's light",
          colorAttachments: [],
          depthStencilAttachment: {
            ...{ view: one.lightsView, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
          },
        });
        pass.setPipeline(sees);
        pass.setBindGroup(0, shade.group);
        lay(pass, i);
        pass.end();
        stats.peopleShades = (stats.peopleShades ?? 0) + 1;
      });
    },
    /** @param {GPURenderPassEncoder} pass @param {boolean} clean */
    movingShade(pass, clean) {
      const draw = (/** @type {GPURenderPipeline} */ pipeline) => {
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, shade.group);
        shown.forEach(({ bound, by }, i) => {
          // (none is laid by a picture the light no longer sees, or has not seen yet)
          if (!by || by.some((x, k) => x !== light[k])) return;
          pass.setBindGroup(1, bodies.bound(i));
          pass.setBindGroup(2, bound);
          drawBoxes(pass, 1);
        });
      };
      if (!clean) draw(clears);
      draw(falls);
    },
    /** @param {GPURenderPassEncoder} pass @param {GPUTextureFormat} format */
    solid(pass, format) {
      const outside = outsideOf();
      const pipeline = drawn.get(format);
      if (!pipeline) throw new Error(`People: nothing draws them in ${format}. Name it in the formats.`);
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      shown.forEach(({ bound }, i) => {
        if (bodies.hidden(i) || outside(...boxOf(i))) return;
        pass.setBindGroup(2, bound);
        lay(pass, i);
      });
    },
    /** @param {Float32Array} packed */
    setTerrain(packed) {
      bodies.setLand(ground(packed.subarray(0, columns * (rings + 1)), packed[0] + clearance));
    },
    /** How much of them is glass, 0 to 1: what is within shows (within.js). @param {number} share */
    glass(share) {
      for (const { constants } of shown) device.queue.writeBuffer(constants, 12, Float32Array.of(share));
    },
    /** How much of one of them has left as drops, 0 to 1 (becoming.js). @param {number} person @param {number} share */
    leave(person, share) {
      device.queue.writeBuffer(shown[person].constants, 32, Float32Array.of(share));
    },
    destroy() {
      bodies.destroy();
      for (const { constants, lights } of shown) for (const one of [constants, lights]) gpu.free(one);
      gpu.free(all);
    },
  };
}
