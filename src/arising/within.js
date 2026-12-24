import { frustum } from './blades.js';
import { BODY_LAYERS } from './body-layers.js';
import { allocator, compileWGSL } from './gpu.js';
import { ground } from './ground.js';
import { clearance, columns, rings } from './radial.js';

// What is within the people: their bones, the meridians with light running along them, the chakras, and roots of light
// that go out over the ground from their place in the scene (scripts/arising-within.ts laid the first three out). Each comes by
// its own shape: the bones from the ground up, a line along its length, a chakra from the lowest, a root outward.

const BONE = 20; // bytes a corner, and numbers a length of a line (scripts/arising-within.ts)
const LENGTH = 14;
const COMES = 2.6; // seconds
const REACH = 2.6; // metres the roots go
const ROOT = 5; // its colour's number; the first five are the elements'

const WITHIN = /* wgsl */ `
// their place in the scene, and how much of the lines is out; how tall they ever are; how much of the bones and the roots is out
struct Inside { foot: vec4f, height: f32, bones: f32, roots: f32, time: f32 }
@group(2) @binding(0) var<uniform> inside: Inside;
/** where a place is on the screen, with the depth of one \`pull\` metres nearer: what is within shows through the skin */
fn through(p: vec3f, pull: f32) -> vec4f {
  let far = length(p);
  let at = clipOf(p);
  let near = clipOf(p * max(1.0 - pull / far, 0.02));
  return vec4f(at.xy, near.z / near.w * at.w, at.w);
}
struct Bone { @builtin(position) clip: vec4f, @location(0) at: vec3f, @location(1) facing: vec3f }
@vertex fn bone_vs(@location(0) place: vec3f, @location(1) face: vec4f, @location(2) joint: u32) -> Bone {
  let by = body.bones[joint];
  let at = carried(by, place);
  return Bone(through(at, 0.42), at, turnedBy(by, face.xyz));
}
@fragment fn bone_fs(b: Bone) -> @location(0) vec4f {
  let up = b.at.y - body.foot.y;
  let edge = inside.bones * (inside.height + 0.12) - up;
  if edge < 0.0 { discard; return vec4f(0.0); }
  let v = normalize(-b.at);
  var n = normalize(b.facing);
  if dot(n, v) < 0.0 { n = -n; }
  let round = max(dot(n, v), 0.0);
  let above = 0.5 + 0.5 * n.y;
  // ivory, lit from within the glass, bright where it is just coming
  let own = vec3f(1.0, 0.90, 0.70) * (0.16 + 0.62 * round * round) * (0.65 + 0.35 * above) + vec3f(0.25, 0.4, 0.6) * pow(1.0 - round, 3.0) * 0.5;
  return vec4f(own + vec3f(1.0, 0.75, 0.35) * exp(-edge / 0.03) * step(inside.bones, 0.999), 1.0);
}

const TINT = array(vec3f(0.35, 1.0, 0.45), vec3f(1.0, 0.36, 0.22), vec3f(1.0, 0.78, 0.25), vec3f(0.92, 0.95, 1.0),
  vec3f(0.30, 0.62, 1.0), vec3f(1.0, 0.74, 0.34), vec3f(1.0, 0.9, 0.75));
struct Line {
  @builtin(position) clip: vec4f,
  @location(0) on: vec2f,              // metres along it; across, -1 to 1
  @location(1) @interpolate(flat) line: vec4f,   // how long it is, its colour, its core's share of its width; its light
}
@vertex fn line_vs(@builtin(vertex_index) vertex: u32, @location(0) a: vec4f, @location(1) b: vec4f, @location(2) of_: vec2f,
  @location(3) joints_a: vec4u, @location(4) shares_a: vec4f, @location(5) joints_b: vec4u, @location(6) shares_b: vec4f) -> Line {
  var out: Line;
  let end = f32(vertex & 1u);
  let side = f32(vertex >> 1u) * 2.0 - 1.0;
  let root = of_.x > 4.5;
  let pull = select(0.45, 0.22, root);
  // (the roots lie on the ground; the lines go with the body)
  var ends = array(inside.foot.xyz + a.xyz, inside.foot.xyz + b.xyz);
  if !root { ends = array(carried(carrier(joints_a, shares_a), a.xyz), carried(carrier(joints_b, shares_b), b.xyz)); }
  let at = ends[vertex & 1u];
  let from_ = clipOf(ends[0]);
  let to = clipOf(ends[1]);
  let clip = through(at, pull);
  // across it, as the screen shows it
  let half_ = view[3].xy;
  let way = normalize((to.xy / to.w - from_.xy / from_.w) * half_ + vec2f(1e-6, 0.0));
  let along = mix(a.w, b.w, end);
  let thick = select(0.0032, 0.010 * pow(1.0 - along / of_.y, 1.2) + 0.0012, root);
  let pixel = pixelSize() * length(at);
  let core = max(thick, 0.7 * pixel);
  let wide = 6.0 * core;
  out.clip = vec4f(clip.xy + vec2f(-way.y, way.x) * side * (wide / pixel) / half_ * clip.w, clip.zw);
  out.on = vec2f(along, side);
  // (the lines of their far side are seen through them)
  let behind = length(at) - length(body.middle.xyz);
  let light = select(mix(1.0, 0.3, smoothstep(-0.10, 0.12, behind)), 1.0, root);
  out.line = vec4f(of_.y, select(6.0, of_.x, of_.x >= 0.0), core / wide, light);
  return out;
}
@fragment fn line_fs(l: Line) -> @location(0) vec4f {
  let root = l.line.y == 5.0;
  let reached = select(inside.foot.w, inside.roots, root) * (l.line.x + 0.05) - l.on.x;
  if reached < 0.0 { discard; return vec4f(0.0); }
  let across = abs(l.on.y);
  let core = 1.0 - smoothstep(0.7 * l.line.z, 1.4 * l.line.z, across);
  let halo = exp(-across * across * 7.0) * (1.0 - smoothstep(0.8, 1.0, across));
  // light runs along it, a hand's breadth at a time
  let gap = select(0.42, 1.3, root);
  let run = fract((l.on.x - inside.time * select(0.16, 0.42, root)) / gap);
  let beat = exp(-pow((run - 0.5) * 7.0, 2.0));
  let head = exp(-reached / 0.04) * step(select(inside.foot.w, inside.roots, root), 0.999);
  let tint = TINT[u32(l.line.y)];
  let there = core * 0.92 * l.line.w;
  let bright = 0.62 + 0.55 * beat + head;
  return vec4f(mix(tint, vec3f(1.0), 0.45 * beat + 0.4 * head) * bright * there + tint * halo * l.line.w * (0.16 + 0.42 * beat + 0.5 * head), there);
}

const WHEEL = array(vec3f(1.0, 0.16, 0.12), vec3f(1.0, 0.48, 0.10), vec3f(1.0, 0.85, 0.18), vec3f(0.25, 0.92, 0.36),
  vec3f(0.22, 0.62, 1.0), vec3f(0.36, 0.34, 1.0), vec3f(0.74, 0.38, 1.0));
struct Wheel { @builtin(position) clip: vec4f, @location(0) p: vec2f, @location(1) @interpolate(flat) of_: vec4f }
@vertex fn wheel_vs(@builtin(vertex_index) vertex: u32, @location(0) place: vec4f, @location(1) of_: vec4f) -> Wheel {
  var out: Wheel;
  let corner = vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0;
  let at = place.xyz;
  let wide = 3.0 * place.w * of_.z / (pixelSize() * length(at));
  let clip = through(at, 0.5);
  out.clip = vec4f(clip.xy + corner * wide / view[3].xy * clip.w, clip.zw);
  out.p = corner * 3.0;
  out.of_ = of_;
  return out;
}
@fragment fn wheel_fs(w: Wheel) -> @location(0) vec4f {
  let r = length(w.p);
  let tint = WHEEL[u32(w.of_.x)];
  let turn = atan2(w.p.y, w.p.x) + inside.time * (0.25 + 0.05 * w.of_.x);
  let breath = 0.85 + 0.15 * sin(inside.time * 1.1 + w.of_.x);
  // a lotus: as many petals as the tradition gives it (the thousand drawn as many fine ones)
  let petals = min(w.of_.y, 32.0);
  let edge = 0.62 + 0.38 * pow(abs(cos(0.5 * petals * turn)), 0.7);
  let soft = fwidth(r) + 0.02;
  let flower = 1.0 - smoothstep(edge - soft, edge + soft, r);
  let vein = 0.72 + 0.28 * smoothstep(0.0, 0.5, abs(cos(0.5 * petals * turn)));
  let heart = exp(-r * r * 14.0);
  let ring = exp(-pow((r - 0.36) * 14.0, 2.0));
  let halo = exp(-r * 1.9) * (1.0 - smoothstep(2.2, 3.0, r));
  let there = flower * 0.85;
  let own = mix(tint * vein * (0.45 + 0.5 * r), vec3f(1.0, 0.98, 0.92), clamp(heart + 0.5 * ring, 0.0, 1.0));
  return vec4f(own * there * breath + tint * halo * 0.55 * breath * w.of_.z, there);
}`;

const float4 = (shaderLocation, offset) => ({ shaderLocation, offset, format: /** @type {const} */ ('float32x4') });
/** what each kind of drawing reads for a corner, or for a thing */
const KINDS = {
  bone: {
    arrayStride: BONE,
    attributes: [
      { shaderLocation: 0, offset: 0, format: /** @type {const} */ ('float32x3') },
      { shaderLocation: 1, offset: 12, format: /** @type {const} */ ('snorm8x4') },
      { shaderLocation: 2, offset: 16, format: /** @type {const} */ ('uint32') },
    ],
  },
  line: {
    ...{ arrayStride: 4 * LENGTH, stepMode: /** @type {const} */ ('instance') },
    attributes: [
      float4(0, 0),
      float4(1, 16),
      { shaderLocation: 2, offset: 32, format: /** @type {const} */ ('float32x2') },
      { shaderLocation: 3, offset: 40, format: /** @type {const} */ ('uint8x4') },
      { shaderLocation: 4, offset: 44, format: /** @type {const} */ ('unorm8x4') },
      { shaderLocation: 5, offset: 48, format: /** @type {const} */ ('uint8x4') },
      { shaderLocation: 6, offset: 52, format: /** @type {const} */ ('unorm8x4') },
    ],
  },
  wheel: {
    ...{ arrayStride: 32, stepMode: /** @type {const} */ ('instance') },
    attributes: [float4(0, 0), float4(1, 16)],
  },
};

const ease = (t) => t * t * (3 - 2 * t);
/** a run of chance of its own, the same every time */
function chance(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Roots from a place, as lengths of line: they wander, fork, and lie on the ground, whose height `up(east, north)` is.
 * Every fork goes on being counted from the place itself, so the light goes out along them all together. */
function rootsOf(up, reach) {
  const next = chance(20260);
  const lengths = [];
  const step = 0.07;
  const grow = (east, north, way, from, longest) => {
    const line = [];
    let [x, z, along] = [east, north, from];
    let turn = 0;
    while (along < longest) {
      turn = 0.88 * turn + 0.62 * (next() - 0.5);
      const heading = way + turn;
      const to = [x + step * Math.sin(heading), z + step * Math.cos(heading)];
      line.push([x, up(x, z), z, along, to[0], up(to[0], to[1]), to[1], along + step, ROOT, 0]);
      [x, z] = to;
      along += step;
      if (next() < 0.09 && longest - along > 0.35)
        grow(
          x,
          z,
          heading + (next() < 0.5 ? -1 : 1) * (0.35 + 0.5 * next()),
          along,
          along + (longest - along) * (0.45 + 0.5 * next()),
        );
    }
    for (const one of line) lengths.push(...one.slice(0, 9), longest, 0, 0, 0, 0);
  };
  for (let i = 0; i < 11; i++)
    grow(0, 0, ((i + 0.6 * next()) / 11) * 2 * Math.PI, 0.02, reach * (0.55 + 0.45 * next()));
  return Float32Array.from(lengths);
}

/** the ways each kind is drawn, for each target format @param {import('./light.js').LayerContext} context
 * @param {import('./people.js').Bodies} bodies */
async function pipelinesOf({ device, code, layout, formats, depth, stats }, bodies) {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} }] });
  const module = await compileWGSL(device, 'Arising within', code + bodies.code + WITHIN);
  const over = /** @type {const} */ ({ srcFactor: 'one', dstFactor: 'one-minus-src-alpha' });
  const pipelines = { bone: new Map(), line: new Map(), wheel: new Map() };
  const building = formats.flatMap((format) =>
    Object.entries(KINDS).map(async ([kind, buffer]) => {
      const solid = kind === 'bone';
      const pipeline = await device.createRenderPipelineAsync({
        label: `Arising within ${kind} ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, bodies.layout, own] }),
        vertex: { module, entryPoint: `${kind}_vs`, buffers: [buffer] },
        fragment: {
          ...{ module, entryPoint: `${kind}_fs` },
          targets: [solid ? { format } : { format, blend: { color: over, alpha: over } }],
        },
        primitive: { topology: solid ? 'triangle-list' : 'triangle-strip' },
        depthStencil: solid ? depth.solid : depth.blended,
      });
      pipelines[kind].set(format, pipeline);
      stats.pipelineBuilds++;
    }),
  );
  await Promise.all(building);
  return { own, pipelines };
}

/**
 * @param {import('./light.js').LayerContext} context
 * @param {{people: any[], bodies: import('./people.js').Bodies, load: () => Promise<ArrayBuffer>, layers: () => string[], still: () => boolean,
 *   fail: (error: unknown, action: string) => void, glass: (share: number) => void,
 *   left: (person: number) => number}} given `people` are things.json's; `load` brings
 *   within.bin, asked for once, when something of it is first shown; `layers` names what shows now; `glass` is told how
 *   much the skin has cleared (0 to 1); `left` is how much of a person is elsewhere, as drops
 */
export async function createWithin(context, { people, bodies, load, layers, still, fail, glass, left }) {
  const { device, group, stats, view } = context;
  const gpu = allocator(device, stats);
  const { own, pipelines } = await pipelinesOf(context, bodies);
  const { UNIFORM, VERTEX: CORNERS, INDEX, COPY_DST } = GPUBufferUsage;
  const made = (label, data, usage) => {
    const buffer = gpu.buffer({ label, size: data.byteLength, usage: usage | COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const wheels = made('Arising chakras', new Float32Array(8 * Math.max(1, people.length) * 7), CORNERS);
  const shown = people.map((person, i) => {
    const constants = gpu.buffer({ label: 'Arising within', size: 32, usage: UNIFORM | COPY_DST });
    const bound = device.createBindGroup({ layout: own, entries: [{ binding: 0, resource: { buffer: constants } }] });
    return {
      ...{ person, who: i, constants, bound, first: 7 * i, foot: [0, 0, 0] },
      ...{ box: /** @type {number[]} */ ([]), roots: /** @type {GPUBuffer|null} */ (null), lengths: 0 },
    };
  });
  let held = /** @type {{bones: GPUBuffer, lines: GPUBuffer, indices: GPUBuffer}|null} */ (null);
  let asked = '';
  let loading = false;
  let gone = false;
  async function fetchIt() {
    loading = true;
    const bin = await load().finally(() => {
      loading = false;
    });
    if (gone) return;
    const total = (part) => people.reduce((sum, p) => sum + p.within[part][1], 0);
    const [corners, lines, triangles] = [total('corners') * BONE, total('lines') * 4 * LENGTH, total('indices') * 2];
    if (bin.byteLength !== corners + lines + triangles + (triangles % 4))
      throw new Error(
        `within.bin holds ${bin.byteLength} bytes; things.json's people need ${corners + lines + triangles}. Run npm run arising.`,
      );
    held = {
      bones: made('Arising bones', new Uint8Array(bin, 0, corners), CORNERS),
      lines: made('Arising meridians', new Uint8Array(bin, corners, lines), CORNERS),
      indices: made('Arising bones triangles', new Uint8Array(bin, corners + lines), INDEX),
    };
  }
  /** how far each layer has come, 0 to 1 */
  const come = Object.fromEntries(BODY_LAYERS.map((name) => [name, 0]));
  let then = performance.now();
  let cleared = 0;
  let time = 0;

  let land = /** @type {import('./ground.js').Ground|null} */ (null);
  /** the roots of each, laid on the ground when they are first shown there */
  function takeRoot() {
    for (const one of shown) {
      if (one.roots || !land) continue;
      const { eye, height } = land;
      const [x, up, north] = one.foot;
      const lengths = rootsOf((east, on) => height(x + east, north + on) - eye - up + 0.02, REACH);
      one.roots = made('Arising roots', lengths, CORNERS);
      one.lengths = lengths.length / LENGTH;
    }
  }
  const seen = () => BODY_LAYERS.some((name) => come[name] > 0);
  /** each person in view, with their group set */
  function each(pass, format, kind, draw) {
    const camera = view();
    const outside = camera[14] < 0.5 ? frustum(camera, 1) : () => false; // the test is a perspective view's
    pass.setPipeline(pipelines[kind].get(format));
    pass.setBindGroup(0, group);
    for (const one of shown) {
      if (
        bodies.hidden(one.who) ||
        outside(.../** @type {[number, number, number, number, number, number]} */ (one.box))
      )
        continue;
      pass.setBindGroup(1, bodies.bound(one.who));
      pass.setBindGroup(2, one.bound);
      draw(one);
    }
  }
  return {
    name: 'within',
    prepare() {
      const wanted = layers();
      const now = performance.now();
      const by = still() ? 1 : Math.min(0.1, (now - then) / 1000) / COMES;
      then = now;
      if (!held && BODY_LAYERS.some((name) => name !== 'roots' && wanted.includes(name))) {
        // (after a failure it is asked for again when something else is wanted, and not at every picture)
        const key = wanted.join();
        if (asked !== key && !loading) fetchIt().catch((error) => fail(error, 'Loading what is within the body'));
        asked = key;
      }
      for (const name of BODY_LAYERS) {
        const to = Number(wanted.includes(name) && (held !== null || name === 'roots'));
        come[name] = to > come[name] ? Math.min(to, come[name] + by) : Math.max(to, come[name] - by);
      }
      const clear = Math.max(come.bones, come.meridians, come.chakras);
      if (clear !== cleared) glass(ease(clear));
      cleared = clear;
      if (!seen()) return;
      // (with Still the light in them rests)
      if (!still()) time = view()[17];
      if (come.roots > 0) takeRoot();
      shown.forEach(({ constants, foot, person, first }, who) => {
        // (what is within them leaves with them: becoming.js)
        const here = 1 - left(who);
        const out = (/** @type {number} */ x) => ease(x) * here;
        device.queue.writeBuffer(
          constants,
          0,
          Float32Array.of(...foot, out(come.meridians), person.height, out(come.bones), out(come.roots), time),
        );
        const places = come.chakras > 0 ? bodies.chakras(who) : [];
        const rows = places.flatMap((at, i) => {
          const { colour, petals } = person.within.chakras[i];
          const open = out(Math.min(1, Math.max(0, come.chakras * 2.4 - i * 0.23)));
          return [...at, 0.028 + 0.012 * Math.min(1, petals / 16), colour, petals, open, 0];
        });
        device.queue.writeBuffer(wheels, 32 * first, Float32Array.from(rows));
      });
    },
    solid(pass, format) {
      if (!held || come.bones <= 0) return;
      const { bones, indices } = held;
      each(pass, format, 'bone', ({ person: { within } }) => {
        pass.setVertexBuffer(0, bones);
        pass.setIndexBuffer(indices, 'uint16');
        pass.drawIndexed(within.indices[1], 1, within.indices[0], within.corners[0]);
      });
    },
    blended(pass, format) {
      if (come.roots > 0)
        each(pass, format, 'line', ({ roots, lengths }) => {
          if (!roots) return;
          pass.setVertexBuffer(0, roots);
          pass.draw(4, lengths);
        });
      if (!held) return;
      const { lines } = held;
      if (come.meridians > 0)
        each(pass, format, 'line', ({ person: { within } }) => {
          pass.setVertexBuffer(0, lines);
          pass.draw(4, within.lines[1], 0, within.lines[0]);
        });
      if (come.chakras > 0)
        each(pass, format, 'wheel', ({ first, person: { within } }) => {
          pass.setVertexBuffer(0, wheels);
          pass.draw(4, within.chakras.length, 0, first);
        });
    },
    setTerrain(packed) {
      land = ground(packed.subarray(0, columns * (rings + 1)), packed[0] + clearance);
      for (const one of shown) {
        const { x, z, height } = one.person;
        const up = land.height(x, -z) - land.eye;
        const reach = REACH;
        one.foot = [x, up, -z];
        one.box = [x - reach, x + reach, up - 1.5, up + Math.max(height, 1.5), -z - reach, -z + reach];
        if (one.roots) gpu.free(one.roots);
        one.roots = null;
      }
    },
    destroy() {
      gone = true;
      for (const { constants, roots } of shown) for (const one of [constants, roots]) if (one) gpu.free(one);
      for (const one of [wheels, ...(held ? Object.values(held) : [])]) gpu.free(one);
    },
    /** The way to look at the nearest person, near enough to see what is within. */
    frame(w, h) {
      const [one] = [...shown].sort((a, b) => Math.hypot(...a.foot) - Math.hypot(...b.foot));
      if (!one) return null;
      const [east, up, north] = one.foot;
      const { height, width } = one.person;
      const far = Math.hypot(...one.foot);
      const reach = Math.min(w / width, h / height) * 0.62; // pixels a metre
      return {
        yaw: (Math.atan2(east, north) * 180) / Math.PI,
        pitch: (Math.atan2(up + 0.46 * height, Math.hypot(east, north)) * 180) / Math.PI,
        fov: (2 * Math.atan(Math.max(w, h) / 2 / (reach * far)) * 180) / Math.PI,
      };
    },
  };
}
