import { formChance } from '../language/hash.ts';
import { smooth } from './curves.js';
import { allocator, compileWGSL } from './gpu.js';
import { clockIn } from './light.js';
import { NOISE } from './noise.js';
import { estuary } from './shape.js';

// What the year lets fall: the turned leaves of the trees that shed them, while they are shedding, and snow, in the cold
// under thick cloud. Both are worked out for each moment from the clock, so nothing is simulated.
const LEAVES = 120; // in the air about a tree, at the height of its fall
const REACH = 90; // metres to the farthest tree whose leaves can be seen falling
const BOXES = [7, 22, 70]; // metres across the cubes of flakes about the Eye, one within another
const FLAKES = 2600; // in each
const TREE = 16; // numbers a tree that sheds (Tree, below)
const SINKS = 1.05; // metres a second a flake comes down

/** the share of the most that falls, of leaves, for the season's row (light.wgsl, Season): little until they have turned,
 * the most when half are down, and none after the last */
const shedding = (leaf, turned) => turned * Math.min(1, 0.22 * leaf + 4 * leaf * (1 - leaf));

const FALLING = /* wgsl */ `
struct Falls { gone: vec3f, snow: f32, leaves: f32, seed: u32, drift: vec2f }
struct Tree { foot: vec3f, height: f32, wide: f32, base: f32, falls: f32, number: u32, autumn: array<vec4f, 2> }
@group(1) @binding(0) var<uniform> falls: Falls;
@group(1) @binding(1) var<storage, read> trees: array<Tree>;
struct Fallen {
  @builtin(position) clip: vec4f,
  @location(0) at: vec2f,
  @location(1) @interpolate(flat) colour: vec4f,
}
const NOWHERE = vec4f(2.0, 2.0, 2.0, 1.0);
fn cornerOf(vertex: u32) -> vec2f { return vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0; }
/** the sky's light and the sun's, on a thing too small to have a side (airborne.js) */
fn about() -> vec3f {
  let toward = normalize(lightWay().xz + vec2f(1e-5, 0.0));
  return min(fill_evaluate(vec3f(toward.x, 1.0, toward.y)), fill_evaluate(vec3f(-toward.x, 1.0, -toward.y)));
}

@vertex fn leaf_vs(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> Fallen {
  var out: Fallen;
  out.clip = NOWHERE;
  let tree = trees[index / ${LEAVES}u];
  let which = i32(index % ${LEAVES}u);
  let salt = streamSalt(falls.seed ^ tree.number, 71u);
  let own = rand4(salt, vec3i(which, 0, 0));
  if own.x > falls.leaves * tree.falls { return out; }
  // it lets go somewhere in the crown, the more of them from its edge, and comes down at its own pace
  let sinks = mix(0.65, 1.15, own.y);
  let lasts = tree.height / sinks;
  let turns = clock() / lasts + own.z;
  let life = fract(turns);
  let r = rand4(salt, vec3i(which, 1 + i32(floor(turns)) % 4096, 1));
  let seconds = life * lasts;
  let high = mix(tree.base, tree.height * 0.94, r.x);
  let out_ = sqrt(r.y) * 0.5 * tree.wide * (1.0 - 0.6 * smoothstep(0.4, 1.0, r.x));
  let round = 6.2831853 * r.z;
  // from side to side as it falls, slowing at the end of each swing
  let beat = seconds * mix(1.5, 2.4, r.w) + 6.28 * own.w;
  let swing = vec3f(cos(round * 3.0), 0.0, sin(round * 3.0)) * 0.30 * sin(beat);
  var p = tree.foot + vec3f(out_ * cos(round), high - sinks * seconds + 0.08 * cos(2.0 * beat), out_ * sin(round));
  // (the mean wind carries it, and a gust only stirs it: a gust times its age would throw it about)
  let blown = windAt(p, 0.5);
  p += swing + vec3f(falls.drift.x, 0.0, falls.drift.y) * seconds + vec3f(blown.x, 0.0, blown.z) * 0.07;
  if p.y < tree.foot.y - 1.0 { return out; }
  let far = length(p);
  let small = mix(0.036, 0.056, own.w);
  let half_ = max(small, 0.8 * pixelSize() * far);
  // it tilts with its swing, and turns
  let tilt = 0.9 * cos(beat) + 0.25;
  let spin = beat * 0.6 + round;
  let along = vec3f(cos(spin) * cos(tilt), sin(tilt), sin(spin) * cos(tilt));
  let across = normalize(cross(along, vec3f(0.12, 1.0, 0.07)));
  let corner = cornerOf(vertex);
  let to = p + (along * corner.x + across * corner.y * 0.62) * half_;
  out.clip = clipOf(to);
  out.at = corner;
  let n = normalize(cross(along, across));
  // (where in its kind's autumn this tree is and this leaf of it, as the leaves on it: prelude.form)
  let turned_ = mix(tree.autumn[0].rgb, tree.autumn[1].rgb, fract(1.7 * tree.autumn[0].w + 0.45 * own.z)) * (0.7 + 0.5 * own.w);
  let facing = abs(dot(n, lightWay()));
  let light = about() + direct_evaluate(vec3f(0.0)) * (0.25 + 0.5 * facing);
  let there = smoothstep(0.0, 0.02, life) * min(1.0, small * small / (half_ * half_) * 1.6);
  out.colour = vec4f(shown(weathered(turned_ * light, p)), there);
  return out;
}
@fragment fn leaf_fs(in: Fallen) -> @location(0) vec4f {
  // pointed at both ends, and darker along its rib
  let wide = 1.0 - in.at.x * in.at.x;
  let edge = fwidth(in.at.y) + 0.02;
  let there = in.colour.a * (1.0 - smoothstep(wide - edge, wide + edge, abs(in.at.y)));
  let rib = 1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.16, abs(in.at.y)));
  return vec4f(in.colour.rgb * rib * there, there);
}

@vertex fn flake_vs(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> Fallen {
  var out: Fallen;
  out.clip = NOWHERE;
  let box = array(${BOXES.map((b) => `${b}.0`).join(', ')})[index / ${FLAKES}u];
  let own = rand4(streamSalt(falls.seed, 72u), vec3i(i32(index), 0, 0));
  if own.w > falls.snow { return out; }
  let more = rand4(streamSalt(falls.seed, 73u), vec3i(i32(index), 0, 0));
  // (each a little faster or slower than the rest would tear the cube at its edge, so only its flutter is its own)
  var p = (fract(own.xyz + falls.gone / box) - 0.5) * box;
  let beat = clock() * mix(0.7, 1.7, more.x) + 6.28 * more.y;
  p += vec3f(sin(beat), 0.3 * cos(1.3 * beat), cos(0.8 * beat)) * 0.16;
  let far = length(p);
  // the cube's edge is never seen: its flakes go out toward it
  let edge = 1.0 - smoothstep(0.36, 0.49, max(max(abs(p.x), abs(p.y)), abs(p.z)) / box);
  let small = mix(0.0035, 0.0075, more.z);
  let least = 0.75 * pixelSize() * far;
  let half_ = max(small, least);
  let there = edge * smoothstep(0.5, 1.2, far) * min(1.0, 2.2 * small / half_);
  if there < 0.01 { return out; }
  let middle = clipOf(p);
  let corner = cornerOf(vertex);
  // (its size on the screen, whatever the lens)
  let across = 2.0 * half_ / (far * pixelSize());
  out.clip = vec4f(middle.xy + corner * across / view[3].xy, middle.zw);
  out.at = corner;
  let light = about() * 1.15 + direct_evaluate(vec3f(0.0)) * 0.3;
  out.colour = vec4f(shown(weathered(vec3f(0.92, 0.95, 1.0) * light, p)), 0.9 * there);
  return out;
}
@fragment fn flake_fs(in: Fallen) -> @location(0) vec4f {
  let there = in.colour.a * (1.0 - smoothstep(0.35, 1.0, length(in.at)));
  return vec4f(in.colour.rgb * there, there);
}`;

/** @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene */
export async function createFalling(context, { things: { plants, looks }, state, still }) {
  const { seed } = estuary.meadow;
  const { device, code, layout, group, formats, depth, stats, pictureValues } = context;
  const gpu = allocator(device, stats);
  const module = await compileWGSL(device, 'Arising falling', code + NOISE + FALLING);
  // (Landfall's z is to the south)
  const shed = plants.filter(
    ({ trunkWidth, look, x, z }) => trunkWidth > 0 && looks[look].leafFall > 0 && Math.hypot(x, z) < REACH,
  );
  const rows = new Float32Array(TREE * Math.max(1, shed.length));
  const numbers = new Uint32Array(rows.buffer);
  const { UNIFORM, STORAGE, COPY_DST } = GPUBufferUsage;
  const trees = gpu.buffer({ label: 'Arising trees that shed', size: rows.byteLength, usage: STORAGE | COPY_DST });
  const values = new Float32Array(8);
  const uniform = gpu.buffer({ label: 'Arising falling', size: values.byteLength, usage: UNIFORM | COPY_DST });
  const own = device.createBindGroupLayout({
    label: 'Arising falling',
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: {} },
      { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    ],
  });
  const bound = device.createBindGroup({
    layout: own,
    entries: [uniform, trees].map((buffer, binding) => ({ binding, resource: { buffer } })),
  });
  const over = /** @type {const} */ ({ srcFactor: 'one', dstFactor: 'one-minus-src-alpha' });
  const pipelines = { leaf: new Map(), flake: new Map() };
  const building = formats.flatMap((format) =>
    /** @type {const} */ (['leaf', 'flake']).map(async (kind) => {
      const pipeline = await device.createRenderPipelineAsync({
        label: `Arising falling ${kind} ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
        vertex: { module, entryPoint: `${kind}_vs` },
        fragment: {
          ...{ module, entryPoint: `${kind}_fs` },
          targets: [{ format, blend: { color: over, alpha: over } }],
        },
        primitive: { topology: 'triangle-strip' },
        depthStencil: depth.blended,
      });
      pipelines[kind].set(format, pipeline);
      stats.pipelineBuilds++;
    }),
  );
  await Promise.all(building);

  /** how far the falling snow has gone, east, up and north (m), added up so that a change of wind moves it on */
  const gone = [0, 0, 0];
  let time = 0;
  let [snow, leaves] = [0, 0];
  return {
    name: 'falling',
    /** whether anything falls now */
    moving: () => !still() && (snow > 0 || leaves > 0),
    prepare() {
      const now = pictureValues();
      const [lies, out, turned] = now.subarray(32, 35); // (light.wgsl, Season)
      const { cumulus, windSpeed, windFrom } = state();
      snow = lies * smooth(0.45, 0.8, cumulus);
      leaves = shed.length ? shedding(out, turned) : 0;
      const passed = clockIn(now) - time;
      time = clockIn(now);
      if (snow <= 0 && leaves <= 0) return;
      const toward = ((windFrom + 180) * Math.PI) / 180;
      const [east, north] = [Math.sin(toward), Math.cos(toward)];
      const speeds = [0.5 * windSpeed * east, -SINKS, 0.5 * windSpeed * north];
      // (a leaf slips the wind, the more the harder it blows)
      const carried = (0.24 * windSpeed) / (1 + 0.2 * windSpeed);
      // (every cube goes evenly into this many metres, so the count starts again unseen)
      const again = BOXES.reduce((a, b) => a * b);
      for (let i = 0; i < 3; i++) gone[i] = (gone[i] + speeds[i] * passed) % again;
      values.set([...gone, snow, leaves, 0, carried * east, carried * north]);
      new Uint32Array(values.buffer)[5] = seed;
      device.queue.writeBuffer(uniform, 0, values);
      stats.uploadedBytes += values.byteLength;
    },
    setLand(land) {
      for (const [i, { x, z, height, width, crownBase, look, number }] of shed.entries()) {
        const up = land.height(x, -z) - land.eye;
        const { leafFall, autumn, foliage } = looks[look];
        const [from, to] = (autumn ?? foliage).color;
        rows.set([x, up, -z, height, width, crownBase, leafFall, 0, ...from, formChance(number), ...to], TREE * i);
        numbers[TREE * i + 7] = number;
      }
      device.queue.writeBuffer(trees, 0, rows);
    },
    blended(pass, format) {
      if (snow <= 0 && leaves <= 0) return;
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bound);
      if (leaves > 0) {
        pass.setPipeline(pipelines.leaf.get(format));
        pass.draw(4, LEAVES * shed.length);
      }
      if (snow > 0) {
        pass.setPipeline(pipelines.flake.get(format));
        pass.draw(4, FLAKES * BOXES.length);
      }
    },
    destroy() {
      for (const held of [trees, uniform]) gpu.free(held);
    },
  };
}
