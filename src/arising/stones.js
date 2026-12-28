import { frustum, inRows } from './blades.js';
import { allocator, compileWGSL } from './gpu.js';
import { NOISE } from './noise.js';
import { ROCK_LIT, ROCK_SKIN } from './rocks.js';
import { estuary } from './shape.js';

// The small stones that lie on bare ground, and under the grass at one's feet, Landfall's (src/landfall/stones.ts): a ball
// cut by planes, turned, laid on the ground's slope and given the rocks' skin. ground-cover.ts places and shapes them.

/** Landfall's own proportions (src/landfall/stones.ts TALL, STANDS): the height over the half width, and the share of it
 * its middle stands above the ground */
const TALL = 0.62;
const STANDS = 0.2;

/** a colour of the scene's as the land's shader has it (land.rs) @param {number[]} colour */
const linear = (colour) => `vec3f(${colour.map((x) => (x ** 2.2).toFixed(6)).join(', ')})`;
const DRAW = /* wgsl */ `
@group(1) @binding(0) var<uniform> seed: vec4u;
const SOIL = ${linear(estuary.materials.soil)};
const STONE = ${linear(estuary.materials.pebbles)};
struct Corner {
  @builtin(position) clip: vec4f,
  @location(0) at: vec3f,
  @location(1) facing: vec3f,
  @location(2) over: f32,
  @location(3) skin: vec3f,
  @location(6) past: f32,
  @location(4) @interpolate(flat) slow: f32,
  @location(5) @interpolate(flat) colour: vec3f,
}
fn north(p: vec3f) -> vec3f { return vec3f(p.x, p.y, -p.z); }
// stone: its middle on the ground from the Eye, its half width; lies: the ground's slope there, its turn, its tone
@vertex fn stone_vs(@location(0) corner: vec3f, @location(1) face: vec3f, @location(2) stone: vec4f, @location(3) lies: vec4f) -> Corner {
  let c = cos(lies.z);
  let s = sin(lies.z);
  let r = stone.w;
  let size = vec3f(r, ${TALL} * r, r);
  var at = corner * size;
  var n = face / size;
  at = vec3f(c * at.x - s * at.z, at.y + ${TALL * STANDS} * r, s * at.x + c * at.z);
  n = vec3f(c * n.x - s * n.z, n.y, s * n.x + c * n.z);
  var out: Corner;
  out.over = at.y / (${TALL} * r);
  at.y += dot(lies.xy, at.xz);
  n = vec3f(n.x - lies.x * n.y, n.y, n.z - lies.y * n.y);
  let p = stone.xyz + at;
  out.at = north(p);
  out.facing = normalize(n);
  out.past = groundPast(out.at, max(at.y, 0.0));
  out.skin = p + vec3f(0.0, grid[0] + terrainClearance, 0.0);
  out.slow = fract(lies.w * 7.3);
  // clods of the soil itself among the stones
  out.colour = select(mix(0.72 * STONE, vec3f(0.135, 0.128, 0.115), fract(lies.w * 3.7)), SOIL * 0.85, lies.w < 0.35);
  // a corner the lens cannot show, or shows past the seam of a view all round, falls on the stone's middle
  let middle = clipOf(north(stone.xyz));
  out.clip = clipOf(out.at);
  if (out.clip.z > 1.0 || abs(out.clip.x - middle.x) * view[3].x * pixelSize() > 3.14159) { out.clip = middle; }
  return out;
}
@fragment fn stone_fs(p: Corner) -> @location(0) vec4f {
  let v = normalize(-p.at);
  let low = smoothstep(-0.05, 0.35, p.over);
  let skin = rockSkin(p.colour, normalize(p.facing), p.skin, p.slow, 1.0, low, pixelSize() * length(p.at), seed.x);
  var n = north(skin.facing);
  if (dot(n, v) < 0.02) { n = normalize(n + v * (0.02 - dot(n, v))); }
  let variance = 0.4 * (1.0 - exp(-0.6 / 0.4));
  return vec4f(shown(weathered(shadeRough(snowedOn(skin.colour, normalize(p.facing).y, 0.8), n, v, variance, mix(-0.6, 0.6, low), p.past, p.at), p.at)), 1.0);
}
`;

/** the stones of a chunk: a kept picture's part draws only the chunks that may show in its rows */
const CHUNK = 128;
/** Each draw's stones, the nearest first (in `stones`, which is sorted so), cut into chunks with each its own box, as
 * ground-cover.ts has a draw's. @param {Float32Array} stones eight numbers each
 * @param {{draw: number[], box: number[]}[]} draws ground-cover.ts, Stones */
function chunked(stones, draws) {
  const far = (s) => Math.hypot(s[0], s[2]);
  return draws.map(({ draw, box }) => {
    const [indices, count, index, corner, first] = draw;
    const own = Array.from({ length: count }, (_, i) => stones.slice(8 * (first + i), 8 * (first + i + 1)));
    own.sort((a, b) => far(a) - far(b));
    for (const [i, one] of own.entries()) stones.set(one, 8 * (first + i));
    const chunks = [];
    for (let at = 0; at < count; at += CHUNK) {
      const some = own.slice(at, at + CHUNK);
      const held = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
      for (const [x, y, z, half] of some)
        for (const [axis, middle] of [x, y, -z].entries()) {
          held[2 * axis] = Math.min(held[2 * axis], middle - 2 * half);
          held[2 * axis + 1] = Math.max(held[2 * axis + 1], middle + 2 * half);
        }
      const own_range = /** @type {const} */ ([indices, some.length, index, corner, first + at]);
      chunks.push({ draw: own_range, box: held });
    }
    return { draw, box, chunks };
  });
}

/** The small stones as a layer of the picture, as ground-cover.ts lays them. @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene
 * @returns {Promise<import('./light.js').Layer>} */
export async function createStones({ device, code, layout, group, formats, depth, stats, pictureValues }, { things }) {
  const { seed } = estuary.meadow;
  const { stones } = things.cover;
  const gpu = allocator(device, stats);
  const module = await compileWGSL(device, 'Arising small stones', code + NOISE + ROCK_SKIN + ROCK_LIT + DRAW);
  const made = (label, data, usage) => {
    const buffer = gpu.buffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const own = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: {} }],
  });
  const number = made('Arising stone seed', Uint32Array.of(seed, 0, 0, 0), GPUBufferUsage.UNIFORM);
  const numbered = device.createBindGroup({ layout: own, entries: [{ binding: 0, resource: { buffer: number } }] });
  const corners = made('Arising stone forms', stones.corners, GPUBufferUsage.VERTEX);
  const indices = made('Arising stone indices', stones.indices, GPUBufferUsage.INDEX);
  const sorted = stones.stones.slice();
  const draws = chunked(sorted, stones.draws);
  const each = made('Arising stones', sorted, GPUBufferUsage.VERTEX);
  const pipelines = new Map();
  for (const format of formats) {
    pipelines.set(
      format,
      await device.createRenderPipelineAsync({
        label: `Arising small stones ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
        vertex: {
          module,
          entryPoint: 'stone_vs',
          buffers: [
            {
              arrayStride: 24,
              attributes: [
                { shaderLocation: 0, offset: 0, format: 'float32x3' },
                { shaderLocation: 1, offset: 12, format: 'float32x3' },
              ],
            },
            {
              arrayStride: 32,
              stepMode: 'instance',
              attributes: [
                { shaderLocation: 2, offset: 0, format: 'float32x4' },
                { shaderLocation: 3, offset: 16, format: 'float32x4' },
              ],
            },
          ],
        },
        fragment: { module, entryPoint: 'stone_fs', targets: [{ format }] },
        primitive: { cullMode: 'none' },
        depthStencil: depth.solid,
      }),
    );
    stats.pipelineBuilds++;
  }
  return {
    name: 'stones',
    solid(pass, format, rows) {
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, numbered);
      pass.setVertexBuffer(0, corners);
      pass.setVertexBuffer(1, each);
      pass.setIndexBuffer(indices, 'uint16');
      const camera = pictureValues();
      const outside = camera[14] < 0.5 ? frustum(camera, 1) : () => false; // the test is a perspective view's
      const shows = inRows(camera);
      for (const { draw, box, chunks } of draws) {
        if (outside(...box)) continue;
        if (!rows) pass.drawIndexed(...draw);
        else for (const chunk of chunks) if (shows(rows, ...chunk.box)) pass.drawIndexed(...chunk.draw);
      }
    },
    destroy() {
      for (const buffer of [number, corners, indices, each]) gpu.free(buffer);
    },
  };
}
