import { compileWGSL } from './gpu.js';
import { NOISE } from './noise.js';

// The seeds that drift over the ripe grass by day, and the fireflies at dusk: Landfall's (src/landfall/airborne.ts), with
// its numbers. A few to a cell of the ground round the Eye, each from its cell's own numbers, so a turn or a zoom moves none.
const CELL = 3; // metres
const SIDE = 17; // cells
const EACH = 3; // of each kind to a cell
const COUNT = 2 * EACH * SIDE * SIDE;

/** The share of each kind that is about with the sun there (its way: east, up), as the shader has it. */
const smooth = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const seedsAt = (up) => smooth(-0.09, 0.07, up);
const firefliesAt = (east, up) =>
  smooth(-0.27, -0.13, up) * (1 - smooth(-0.09, 0.01, up)) * (1 - smooth(-0.06, 0, east));

const DRAW = /* wgsl */ `
@group(1) @binding(0) var<uniform> seed: vec4u;
struct Speck {
  @builtin(position) clip: vec4f,
  @location(0) at: vec2f, // across its square, -1 to 1
  // x opacity, y firefly, zw a seed's turning axis, or a firefly's body in its glow and how gold it is
  @location(1) @interpolate(flat) ink: vec4f,
  @location(2) @interpolate(flat) light: vec3f, // what falls on a seed
}
@vertex fn speck_vs(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> Speck {
  var out: Speck;
  out.clip = vec4f(2.0, 2.0, 2.0, 1.0);
  let id = i32(index) / ${2 * EACH};
  let which = (i32(index) / 2) % ${EACH};
  let fly = (index & 1u) != 0u;
  let sun = sunWay();
  let dusk = smoothstep(-0.27, -0.13, sun.y) * (1.0 - smoothstep(-0.09, 0.01, sun.y)) * (1.0 - smoothstep(-0.06, 0.0, sun.x));
  // (fireflies are of the summer, and no seed drifts over snow)
  let year = seasonNow();
  let light = select(smoothstep(-0.09, 0.07, sun.y) * (1.0 - year.snow), dusk * year.leaf * (1.0 - year.turned) * (1.0 - year.young), fly);
  if (light <= 0.0) { return out; }

  // (places are Landfall's: metres east of the Eye and south)
  let cell = vec2i(id % ${SIDE}, id / ${SIDE}) - ${Math.floor(SIDE / 2)};
  let salt = streamSalt(seed.x, select(S_AIRBORNE_SEED, S_FIREFLY, fly));
  let traits = rand4(salt, vec3i(cell, which));
  let time = clock() / select(mix(5.0, 8.0, traits.x), mix(4.5, 7.0, traits.x), fly) + traits.y;
  let life = fract(time);
  // a firefly is lit quickly, and slow to go out
  let flicker = select(smoothstep(0.0, 0.18, life) * (1.0 - smoothstep(0.65, 1.0, life)),
    smoothstep(0.06, 0.18, life) * (1.0 - smoothstep(0.20, 0.66, life)), fly);
  if (flicker <= 0.0) { return out; }
  let r = rand4(salt, vec3i(cell, ${EACH} * (i32(floor(time)) + 1) + which));
  let root = (vec2f(cell) + r.xy) * ${CELL}.0;
  let ground = vec2f(root.x, -root.y);
  let opacity = light * flicker * smoothstep(0.07, 0.48, coverAt(ground).x);
  if (opacity <= 0.0) { return out; }

  var height = select(view[4].w * mix(0.85, 1.55, r.z), mix(0.65, 2.3, r.z), fly);
  let blown = windAt(vec3f(ground.x, 0.0, ground.y), 0.0);
  let air = vec2f(blown.x, -blown.z);
  // a bounded drift keeps each flight in range of its cell; a firefly makes its own turns against the air
  let turn = 6.2831853 * r.w + life * select(11.0, 6.0, fly);
  let axis = vec2f(cos(turn), sin(turn));
  let drift = air * life * select(0.72, 0.09, fly) / (1.0 + length(air) * 0.22) + axis * select(0.14, 0.55, fly);
  height += select(0.35 * sin(3.14159265 * life) - 0.32 * life, 0.18 * sin(2.0 * turn), fly);
  let reach = length(ground);
  let way = ground / max(reach, 1e-4);
  let level = terrainSurface(reach, way, terrainAzimuth(way)).x - grid[0] - terrainClearance;
  let p = root + drift;
  let to = vec3f(p.x, level + height, -p.y);
  let far = length(to);
  let shown_ = opacity * smoothstep(0.65, 1.5, far) * (1.0 - smoothstep(14.0, 23.0, far));
  let ahead = select(far, dot(to, normalize(view[0].xyz)), view[3].z < 0.5); // (only a perspective has a plane)
  if (shown_ <= 0.0 || ahead <= 0.3) { return out; }
  let scale = 1.0 / pixelSize();
  var across = select(0.05, 0.62, fly) * scale / ahead;
  if (across < 0.32) { return out; }
  // a faint seed under a pixel is kept, the nearest stay small; a firefly's glow is never too small to see
  across = select(clamp(across, 1.8, 16.0), clamp(across, 0.034 * scale, 0.16 * scale), fly);
  let middle = clipOf(to);
  if (middle.z > 1.0) { return out; }
  let corner = vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0;
  out.clip = vec4f(middle.xy + corner * 0.5 * across / view[3].xy, middle.zw);
  out.at = vec2f(corner.x, -corner.y);
  // a firefly's body: 2 cm across, or as small as can still be made out
  let body = max(0.02 / ahead, 0.0036) * scale / across;
  out.ink = vec4f(shown_ * min(1.0, across / 1.8), f32(fly), select(axis, vec2f(body, traits.z), fly));
  // the sky's light from above alone (a way that turns from the horizon's), and a third of the sun's: light.rs's own shares undone
  let toward = normalize(lightWay().xz + vec2f(1e-5, 0.0));
  let above = min(fill_evaluate(vec3f(toward.x, 1.0, toward.y)), fill_evaluate(vec3f(-toward.x, 1.0, -toward.y)));
  out.light = above / 0.9 + direct_evaluate(vec3f(0.0)) * (0.32 / 2.4);
  return out;
}
@fragment fn speck_fs(in: Speck) -> @location(0) vec4f {
  let p = in.at;
  let ink = in.ink;
  var radius = length(p);
  if (ink.y < 0.5) { radius = length(vec2f(dot(p, ink.zw), 2.1 * dot(p, vec2f(-ink.w, ink.z)))); }
  // a seed is its down, as wide as a thistle's; a firefly is a small bright body, the glow close round it, and a faint
  // wide one as an eye sees round a light: both add to what is behind them
  let edge = max(0.0, 1.0 - radius);
  let size = max(ink.z, 1e-3);
  let body = 1.0 - smoothstep(0.5, 1.15, radius / size);
  let near = exp(-pow(radius / (2.2 * size), 2.0));
  let halo = 0.5 * near + 0.17 * edge * edge * edge;
  let down = 1.0 - smoothstep(0.35, 1.0, radius);
  let opacity = ink.x * mix(down, max(body, halo), ink.y);
  // green to gold, each its own, and nearly white where it is brightest
  let glow = mix(mix(vec3f(0.80, 1.30, 0.12), vec3f(1.40, 1.00, 0.14), ink.w), vec3f(1.9, 1.9, 1.0), body);
  let colour = shown(mix(vec3f(0.92, 0.87, 0.76) * in.light, glow, ink.y));
  return vec4f(colour * opacity, opacity * mix(1.0, body, ink.y));
}`;

/** What drifts over the meadow, as a layer of the picture. `seed` is the world's number.
 * @param {import('./light.js').LayerContext} context @returns {Promise<import('./light.js').Layer>} */
export async function createAirborne({ device, code, layout, group, formats, depth, stats, view }, { seed }) {
  const module = await compileWGSL(device, 'Arising seeds and fireflies', code + NOISE + DRAW);
  const own = device.createBindGroupLayout({
    label: 'Arising seeds and fireflies',
    entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: {} }],
  });
  const over = /** @type {const} */ ({ srcFactor: 'one', dstFactor: 'one-minus-src-alpha' });
  const pipelines = new Map();
  for (const format of formats) {
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising seeds and fireflies ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
      vertex: { module, entryPoint: 'speck_vs' },
      fragment: { module, entryPoint: 'speck_fs', targets: [{ format, blend: { color: over, alpha: over } }] },
      primitive: { topology: 'triangle-strip' },
      depthStencil: depth.blended,
    });
    pipelines.set(format, pipeline);
    stats.pipelineBuilds++;
  }
  const number = device.createBuffer({
    label: 'Arising airborne seed',
    size: 16,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(number, 0, Uint32Array.of(seed, 0, 0, 0));
  const numbered = device.createBindGroup({ layout: own, entries: [{ binding: 0, resource: { buffer: number } }] });
  return {
    name: 'airborne',
    blended(pass, format) {
      const [east, up] = view().subarray(20, 22); // the sun's way (light.wgsl sunWay)
      if (seedsAt(up) <= 0 && firefliesAt(east, up) <= 0) return;
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, numbered);
      pass.draw(4, COUNT);
    },
    destroy: () => number.destroy(),
  };
}
