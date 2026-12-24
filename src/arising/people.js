import { frustum } from './blades.js';
import { allocator, compileWGSL } from './gpu.js';
import { ground } from './ground.js';
import { clearance, columns, rings } from './radial.js';
import { ROCK_SHADE } from './rocks.js';
import { drawBoxes } from './shadow.js';

// The other people: the Human Form's body as a finished surface (scripts/arising-people.ts), standing or sitting on the
// land in the light everything else is in. They keep still. Each corner knows which ways of the sky the rest of its body
// leaves free, so an arm shades a side and a chin a throat wherever the sun is, with no ray followed here.

/** bytes a corner (scripts/arising-people.ts CORNER), and a person's constants */
const CORNER = 24;
const CONSTANTS = 64;

/** @param {number} ways how many ways of the sky a corner knows, 64 at most (two numbers of 32) */
const drawing = (ways) => /* wgsl */ `
struct Person {
  foot: vec4f,      // where they are, from the Eye (east, up, north), and how far they reach from it
  skin: vec4f,      // w: how much of them has turned to glass (within.js), from the ground up
  clothes: vec4f,   // w: how tall they are
  left: vec4f,      // x: how much of them has left as drops (becoming.js)
}
@group(1) @binding(0) var<uniform> person: Person;
struct Corner {
  @builtin(position) clip: vec4f,
  @location(0) at: vec3f,
  @location(1) facing: vec3f,
  @location(2) free: f32,       // the share of the direct light the rest of the body lets by
  @location(3) open: f32,       // the share of the sky it leaves
  @location(4) @interpolate(flat) cloth: f32,
}
const WAYS = ${ways};
fn way(i: i32) -> vec3f {
  let up = (f32(i) + 0.5) / f32(WAYS);
  let turn = f32(i) * 2.399963229728653;
  return vec3f(sqrt(1.0 - up * up) * vec2f(cos(turn), sin(turn)), up).xzy;
}
@vertex fn person_vs(@location(0) place: vec3f, @location(1) face: vec4f, @location(2) sky: vec2u) -> Corner {
  var out: Corner;
  out.at = person.foot.xyz + place;
  out.facing = face.xyz;
  out.open = abs(face.w);
  out.cloth = select(0.0, 1.0, face.w < 0.0);
  let l = normalize(vec3f(lightWay().x, max(lightWay().y, 0.0), lightWay().z));
  var seen = 0.0;
  var all = 0.0;
  for (var i = 0; i < WAYS; i++) {
    let near = exp((dot(way(i), l) - 1.0) / 0.03);
    all += near;
    if ((sky[i >> 5u] >> u32(i & 31)) & 1u) == 1u { seen += near; }
  }
  // (a corner that faces away from a way counts it hidden, which its own angle to the light says already)
  out.free = clamp(1.6 * seen / max(all, 1e-6), 0.0, 1.0);
  out.clip = clipOf(out.at);
  return out;
}
@fragment fn person_fs(p: Corner) -> @location(0) vec4f {
  if person.left.x > 0.0 {
    let cell = floor((p.at - person.foot.xyz) * 70.0);
    if fract(sin(dot(cell, vec3f(12.9898, 78.233, 37.719))) * 43758.5453) < person.left.x { discard; return vec4f(0.0); }
  }
  let v = normalize(-p.at);
  var n = normalize(p.facing);
  if dot(n, v) < 0.02 { n = normalize(n + v * (0.02 - dot(n, v))); }
  let l = lightWay();
  // the sun that reaches the place just clear of them on its own side, as their own shade is known apart
  let to = l.xz / max(length(l.xz), 1e-3);
  let clear = p.at.xz + to * (person.foot.w + 0.2 - dot(p.at.xz - person.foot.xz, to));
  let past = groundPast(vec3f(clear.x, p.at.y, clear.y), max(p.at.y - person.foot.y, 0.0));
  // light goes a little way into skin and round its curve, the red the furthest; cloth is rough
  let turn = dot(n, l);
  let round = mix(vec3f(0.24, 0.09, 0.05), vec3f(0.08), p.cloth);
  let lit = max((turn + round) / (1.0 + round), vec3f(0.0)) * p.free * past;
  let open = 0.25 + 0.75 * p.open;
  let colour = pow(mix(person.skin.rgb, person.clothes.rgb, p.cloth), vec3f(2.2));
  let light = direct_evaluate(vec3f(0.0)) * lit + fill_evaluate(n) * open;
  let seen = shown(weathered(colour * light, p.at));
  if person.skin.w <= 0.0 { return vec4f(seen, 1.0); }
  // clear dark glass: its rim catches the light, and it is dark enough for what shines within
  let rim = pow(1.0 - max(dot(n, v), 0.0), 2.5);
  let glass = 0.10 * seen + vec3f(0.012, 0.022, 0.045) + (0.10 * seen + vec3f(0.10, 0.20, 0.32)) * rim;
  let up = (p.at.y - person.foot.y) / person.clothes.w;
  return vec4f(mix(seen, glass, clamp((person.skin.w * 1.15 - up) / 0.15, 0.0, 1.0)), 1.0);
}
`;

/** How far along a way from the Eye it first meets a person's skin or clothes, metres; Infinity when it goes by them.
 * @param {ArrayBuffer} bin the corners, then the triangles @param {number} corners bytes of the corners
 * @param {{corners: number[], indices: number[], height: number, width: number}} person @param {number[]} foot from the
 *   Eye @param {number[]} way */
export function meets(bin, corners, person, foot, way) {
  // (by them altogether, most often)
  const middle = [foot[0], foot[1] + person.height / 2, foot[2]];
  const along = way.reduce((sum, w, i) => sum + w * middle[i], 0);
  if (Math.hypot(...way.map((w, i) => w * along - middle[i])) > Math.hypot(person.height, person.width))
    return Infinity;
  const view = new DataView(bin);
  const triangles = new Uint16Array(bin, corners + 2 * person.indices[0], person.indices[1]);
  const at = (i) => {
    const from = (person.corners[0] + i) * CORNER;
    return [0, 1, 2].map((n) => foot[n] + view.getFloat32(from + 4 * n, true));
  };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let nearest = Infinity;
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [at(triangles[t]), at(triangles[t + 1]), at(triangles[t + 2])];
    // the way passes inside when it has all three edges on one side
    const sides = [dot(way, cross(a, b)), dot(way, cross(b, c)), dot(way, cross(c, a))];
    if (!(sides.every((s) => s >= 0) || sides.every((s) => s <= 0))) continue;
    const face = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
    const far = dot(face, a) / dot(face, way);
    if (far > 0 && far < nearest) nearest = far;
  }
  return nearest;
}

/**
 * The people as a layer of the picture. `people` are things.json's, in Landfall's coordinates (metres east and south);
 * `ways` and `bin` are scripts/arising-people.ts's: people.bin, their corners and then their triangles.
 */
export async function createPeople(
  { device, code, layout, group, formats, depth, shade, stats, view },
  { people, ways, bin },
) {
  if (!(ways > 0 && ways <= 64))
    throw new Error(`things.json says people know ${ways} ways of the sky; a corner holds 1 to 64.`);
  const gpu = allocator(device, stats);
  const total = (part) => people.reduce((sum, p) => sum + p[part][1], 0);
  const [corners, indices] = [total('corners') * CORNER, total('indices') * 2];
  if (bin.byteLength !== corners + indices + (indices % 4))
    throw new Error(
      `people.bin holds ${bin.byteLength} bytes; things.json's people need ${corners + indices}. Run npm run arising.`,
    );
  const made = (label, data, usage) => {
    const buffer = gpu.buffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const cornerBuffer = made('Arising people', new Uint8Array(bin, 0, corners), GPUBufferUsage.VERTEX);
  const indexBuffer = made('Arising people triangles', new Uint8Array(bin, corners), GPUBufferUsage.INDEX);
  const casters = made(
    'Arising people shadows',
    Float32Array.from(people.flatMap((p) => [p.x, p.z, p.height, p.width])),
    GPUBufferUsage.VERTEX,
  );
  const own = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} }],
  });
  const module = await compileWGSL(device, 'Arising people', code + drawing(ways));
  const pipelines = new Map();
  for (const format of formats) {
    pipelines.set(
      format,
      await device.createRenderPipelineAsync({
        label: `Arising people ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
        vertex: {
          module,
          entryPoint: 'person_vs',
          buffers: [
            {
              arrayStride: CORNER,
              attributes: [
                { shaderLocation: 0, offset: 0, format: 'float32x3' },
                { shaderLocation: 1, offset: 12, format: 'snorm8x4' },
                { shaderLocation: 2, offset: 16, format: 'uint32x2' },
              ],
            },
          ],
        },
        fragment: { module, entryPoint: 'person_fs', targets: [{ format }] },
        primitive: { cullMode: 'none' },
        depthStencil: depth.solid,
      }),
    );
    stats.pipelineBuilds++;
  }
  const shadeModule = await compileWGSL(device, "Arising people's shadows", shade.code + ROCK_SHADE);
  const shading = await device.createRenderPipelineAsync({
    label: "Arising people's shadows",
    layout: device.createPipelineLayout({ bindGroupLayouts: [shade.layout] }),
    vertex: {
      module: shadeModule,
      entryPoint: 'vs',
      buffers: [
        { arrayStride: 16, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] },
      ],
    },
    fragment: { module: shadeModule, entryPoint: 'fs', targets: [shade.solid.target] },
    primitive: { topology: 'triangle-strip' },
    depthStencil: shade.solid.depthStencil,
  });
  stats.pipelineBuilds++;
  const shown = people.map((person) => {
    const constants = gpu.buffer({
      label: 'Arising person',
      size: CONSTANTS,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const bound = device.createBindGroup({ layout: own, entries: [{ binding: 0, resource: { buffer: constants } }] });
    return {
      person,
      constants,
      bound,
      foot: /** @type {number[]|null} */ (null),
      box: /** @type {number[]|null} */ (null),
      hidden: false,
    };
  });

  let clear = 0;
  /** how much of each has left as drops */
  const left = people.map(() => 0);
  function setTerrain(packed) {
    const land = ground(packed.subarray(0, columns * (rings + 1)), packed[0] + clearance);
    for (const one of shown) {
      const { x, z, height, width, skin, clothes } = one.person;
      const up = land.height(x, -z) - land.eye;
      device.queue.writeBuffer(
        one.constants,
        0,
        Float32Array.of(x, up, -z, 0.5 * width, ...skin, clear, ...clothes, height),
      );
      one.foot = [x, up, -z];
      one.box = [x - width / 2, x + width / 2, up - 0.3, up + height, -z - width / 2, -z + width / 2];
      one.hidden = land.hides(x, -z, width / 2, up + height);
    }
  }
  return {
    name: 'people',
    solid(pass, format) {
      const camera = view();
      const outside = camera[14] < 0.5 ? frustum(camera, 1) : () => false; // the test is a perspective view's
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setVertexBuffer(0, cornerBuffer);
      pass.setIndexBuffer(indexBuffer, 'uint16');
      for (const { person, bound, box, hidden } of shown) {
        if (!box) throw new Error('People: set the terrain (setTerrain) before drawing them.');
        if (hidden || outside(...box)) continue;
        pass.setBindGroup(1, bound);
        pass.drawIndexed(person.indices[1], 1, person.indices[0], person.corners[0]);
      }
    },
    shade(pass) {
      pass.setPipeline(shading);
      pass.setVertexBuffer(0, casters);
      drawBoxes(pass, people.length);
    },
    setTerrain,
    /** How far along a way (east, up, north) it meets one of them, metres; null: it meets no one. */
    meet(way) {
      let nearest = Infinity;
      for (const [i, { person, foot, hidden }] of shown.entries())
        if (foot && !hidden && left[i] < 0.5) nearest = Math.min(nearest, meets(bin, corners, person, foot, way));
      return nearest === Infinity ? null : nearest;
    },
    /** How much of them is glass, 0 to 1: what is within shows (within.js). */
    glass(share) {
      clear = share;
      for (const { constants } of shown) device.queue.writeBuffer(constants, 28, Float32Array.of(share));
    },
    /** How much of one of them has left as drops, 0 to 1 (becoming.js). */
    leave(person, share) {
      left[person] = share;
      device.queue.writeBuffer(shown[person].constants, 48, Float32Array.of(share));
    },
    destroy() {
      for (const buffer of [cornerBuffer, indexBuffer, casters, ...shown.map((one) => one.constants)]) gpu.free(buffer);
    },
  };
}
