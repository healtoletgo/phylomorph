// The Eye's shadows: Landfall's shadow map (src/landfall/shadow.ts), one texel to a point of the terrain's grid, made
// whole each time the sun or the land changes. What it holds, and how it is read: crates/arising/src/shadow.wgsl.
import { allocator, compileWGSL } from './gpu.js';
import { columns, du, r0, rings, sea } from './radial.js';

const SHADOW = 'rgba16float';
const HEIGHT = 'r16float';
const ORDER = 'depth32float';
/** below it no sunlight reaches the land (mountains.rs: the day's share is 0) */
const DARK = -0.04;

/**
 * What a layer's shade on the ground is drawn with. `code` goes before its WGSL and `layout` is bind group 0: the ground
 * at a texel of the map, and `boxOf`, the box of the map a thing's shade can reach. A thing is either `solid` (how far
 * over the ground it hides the sun, `Caster`: the highest one wins, so its own top stays lit) or a `veil` (the share of
 * the light it leaves the ground, times what the others leave). `over` is for what moves (the clouds): the map as it is,
 * whose last channel a layer writes in a pass of its own each picture, the map having been made before; `group` is bind
 * group 0 for it. `people` is the light's picture of each person, which people.js draws.
 * @typedef {{code: string, layout: GPUBindGroupLayout, group: GPUBindGroup, solid: Casting, veil: Casting,
 *   heights: GPUBindingResource[],
 *   over: {view: GPUTextureView, target: GPUColorTargetState}, people: PeopleLight, renew: () => void}} ShadeContext
 * @typedef {{target: GPUColorTargetState, depthStencil: GPUDepthStencilState}} Casting
 */

// (functions: the grid is known only once the kernel has loaded)
/** how high the surface is over the ground at the Eye: given its map, `heights`, and a smooth sampler, `between` */
export const HEIGHT_AT = () => /* wgsl */ `
fn heightAt(p: vec2f) -> f32 {
  let row = min(log(1.0 + length(p) / ${r0}.0) / ${du}, ${rings}.0);
  let column = atan2(-p.y, p.x) / ${du};
  return textureSampleLevel(heights, between, vec2f((row + 0.5) / ${rings + 1}.0, (column + 0.5) / ${columns}.0), 0.0).x;
}
`;
const code = () => /* wgsl */ `
const RINGS = ${rings}.0;
const COLUMNS = ${columns}.0;
const DU = ${du};
const R0 = ${r0}.0;
@group(0) @binding(0) var<uniform> sun: vec4f;
@group(0) @binding(1) var heights: texture_2d<f32>;   // the surface's (the land's or the sea's), over the ground at the Eye
@group(0) @binding(2) var between: sampler;
@group(0) @binding(4) var<uniform> eyeHeight: vec4f;  // x: metres the Eye is over the ground it stands on
fn groundOf(texel: vec2f) -> vec3f {
  let r = R0 * (exp(texel.x * DU) - 1.0);
  let a = texel.y * DU;
  return vec3f(r * cos(a), textureLoad(heights, vec2i(texel), 0).x - eyeHeight.x, -r * sin(a));
}
fn texelAt(texel: vec2f) -> f32 { return R0 * exp(texel.x * DU) * DU; }
fn onMap(texel: vec2f) -> vec4f {
  let at = 2.0 * texel / vec2f(RINGS + 1.0, COLUMNS) - 1.0;
  return vec4f(at.x, -at.y, 0.0, 1.0);
}
${HEIGHT_AT()}// the sun's ray over the ground: the way it goes toward the sun, and how far it climbs a metre
struct Ray { way: vec2f, rise: f32 }
fn sunRay() -> Ray {
  let level = max(length(sun.xz), 1e-3);
  return Ray(sun.xz / level, max(sun.y, 0.0) / level);
}
// how fast a shadow's edge widens with the way behind what casts it: seven times the sun's own angular radius, as under a thin
// haze, for no shadow is to have a hard edge (shadow.wgsl, SOFTENS, is the same for people, in shares of a picture of them)
const DISC = 0.035;
// a thing that hides the sun from the ground: how far over the ground one must stand to see it, and half the soft edge
struct Caster { @location(0) held: vec4f, @builtin(frag_depth) order: f32 }
fn caster(over: f32, soft: f32) -> Caster {
  // (flat ground under a sun overhead has no edge at all, and an edge of 0 is no number to divide by)
  return Caster(vec4f(over, max(soft, 1e-3), 1.0, 1.0), 0.5 + 0.5 * over / (abs(over) + 10.0));
}
/** the box of the map that the shade of a thing wide to either side and tall can reach (Landfall's shadeBoxes): a
 * strip of four corners, 0 to 3, and another, 4 to 7, for what of the box crosses the map's seam (drawBoxes) */
fn boxOf(foot: vec2f, wide: f32, tall: f32, id: u32) -> vec4f {
  if sun.y <= 0.01 { return vec4f(2.0, 2.0, 2.0, 1.0); }
  let ray = sunRay();
  let away = -ray.way;
  let long = min(tall / ray.rise, 40.0 * tall) * 1.25 + wide;   // (more, for ground that falls)
  // the strip of ground it can shade, sampled; where the Eye is in it, the box is every bearing
  let along = -dot(foot, away);
  let aside = abs(foot.x * away.y - foot.y * away.x);
  let middle = foot + away * 0.5 * long;
  let c0 = atan2(-middle.y, middle.x);
  var u = vec2f(1e9, 0.0);
  var a = vec2f(1e9, -1e9);
  for (var i = 0; i <= 24; i++) {
    for (var s = -1; s <= 1; s++) {
      let p = foot + away * (-wide + (long + wide) * f32(i) / 24.0) + vec2f(-away.y, away.x) * wide * f32(s);
      let ring = log(1.0 + length(p) / R0);
      var turn = atan2(-p.y, p.x) - c0;
      turn -= 6.283185307 * round(turn / 6.283185307);
      u = vec2f(min(u.x, ring), max(u.y, ring));
      a = vec2f(min(a.x, turn), max(a.y, turn));
    }
  }
  if aside < wide + 1.0 && along > -wide - 1.0 && along < long + 1.0 {
    u.x = 0.0;
    a = vec2f(-3.141592654, 3.141592654);
  } else if along > 0.0 && along < long {
    // (the nearest the strip comes may fall between samples)
    u.x = min(u.x, log(1.0 + max(0.0, aside - wide) / R0));
  }
  let near = max(0.0, floor(u.x / DU) - 2.0);
  let far = min(RINGS + 1.0, ceil(u.y / DU) + 3.0);
  let n = min(COLUMNS, ceil((a.y - a.x) / DU) + 5.0);
  var first = floor((c0 + a.x) / DU) - 2.0;
  first -= COLUMNS * floor(first / COLUMNS);
  var t = vec2f(first, min(COLUMNS, first + n));
  if id > 3u { t = vec2f(0.0, max(0.0, first + n - COLUMNS)); }
  return onMap(vec2f(select(near, far, (id & 1u) == 1u), select(t.x, t.y, (id & 2u) == 2u)));
}`;

const land = () => /* wgsl */ `
@group(0) @binding(3) var<storage, read> grid: array<f32>;
const TAPS = 48;
const HIGHEST = 3200.0;  // metres: nothing stands higher over the lowest ground, so no ray is followed past it
@vertex fn full(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
@fragment fn surface(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let at = vec2u(p.xy);
  return vec4f(max(grid[at.x * ${columns}u + at.y], ${sea}) - grid[0], 0, 0, 1);
}
@fragment fn land(@builtin(position) at: vec4f) -> Caster {
  let texel = floor(at.xy);
  let p = groundOf(texel).xz;
  let h = textureLoad(heights, vec2i(texel), 0).x;
  let ray = sunRay();
  let rise = ray.rise;
  let size = texelAt(texel);
  // the edge is never sharper than the grid's texel, nor than the height's own half-float step
  let edge = 0.5 * size * rise + abs(h) / 1024.0;
  let first = 1.5 * size;
  let last = clamp(HIGHEST / max(rise, 0.02), 4.0 * first, 60000.0);
  let grow = pow(last / first, 1.0 / f32(TAPS - 1));
  var most = vec2f(-1e4, 1.0);
  var s = first;
  for (var k = 0; k < TAPS; k++) {
    let over = heightAt(p + ray.way * s) - s * rise - h;
    if over > most.x { most = vec2f(over, s * DISC + edge); }
    s *= grow;
  }
  return caster(most.x, most.y);
}`;

/** Draw the boxes of `count` things, an instance each, whose vertex stage calls `boxOf`. */
export function drawBoxes(pass, count) {
  pass.draw(4, count);
  pass.draw(4, count, 4);
}

/** the light's pictures of the people: one each, this many points each way, and as many people as a scene may have
 * (shadow.wgsl peoplePast looks at each) */
const PEOPLE = { side: 512, most: 4, format: /** @type {const} */ ('depth16unorm') };
/** @typedef {ReturnType<typeof createPeopleLight>} PeopleLight */
/** How far the light goes to each person, for whatever it falls on (shadow.wgsl personPast reads it). */
function createPeopleLight(device, gpu) {
  const { side, most, format } = PEOPLE;
  const { TEXTURE_BINDING, RENDER_ATTACHMENT } = GPUTextureUsage;
  const pictures = gpu.texture({
    ...{ label: "Arising people's light", format, size: [side, side, most] },
    usage: RENDER_ATTACHMENT | TEXTURE_BINDING,
  });
  const nearer = device.createSampler({ compare: 'less-equal', minFilter: 'linear', magFilter: 'linear' });
  // a person's two texels: the ball round them when their picture was drawn, and the way to the light with how much of
  // them shades. (A texture, as the meadow's shaders already read as many buffers as a phone allows)
  const numbers = new Float32Array(8 * most);
  const facts = gpu.texture({
    ...{ label: 'Arising lit people', format: 'rgba32float', size: [2, most] },
    usage: TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  let on = true;
  const write = () => {
    // (one whose picture is not drawn yet has no ball round them, and shades nothing)
    const now = numbers.map((x, i) => (i % 8 === 7 && !(on && numbers[i - 4] > 0) ? 0 : x));
    device.queue.writeTexture({ texture: facts }, now, { bytesPerRow: 32 }, [2, most]);
  };
  write();
  return {
    format,
    /** (20 and up are theirs in every group that has the shadow map: mountains.rs, shadow_code) the entries of a layout, for the stages that read them, and what they are */
    layout: (visibility) => [
      { binding: 20, visibility, texture: { sampleType: 'depth', viewDimension: '2d-array' } },
      { binding: 21, visibility, sampler: { type: 'comparison' } },
      { binding: 22, visibility, texture: { sampleType: 'unfilterable-float' } },
    ],
    entries: [
      { binding: 20, resource: pictures.createView({ dimension: '2d-array' }) },
      { binding: 21, resource: nearer },
      { binding: 22, resource: facts.createView() },
    ],
    /** where person `person` is drawn */
    view(person) {
      if (person >= most) throw new Error(`Shadows: a scene can have ${most} people, and this one has more.`);
      return pictures.createView({ dimension: '2d', baseArrayLayer: person, arrayLayerCount: 1 });
    },
    /** Their picture is drawn: the ball round them [x, y, z, radius], and the way to the light. */
    drawn(person, ball, light) {
      numbers.set([...ball, ...light], 8 * person);
      write();
    },
    /** How much of them there is to shade anything, 0 to 1. */
    shades(person, value) {
      if (numbers[8 * person + 7] === value) return;
      numbers[8 * person + 7] = value;
      write();
    },
    /** Bench only: nobody shades anything. */
    show(shown) {
      on = shown;
      write();
    },
    destroy() {
      gpu.free(pictures);
      gpu.free(facts);
    },
  };
}

/** @returns the map: `view` and `filter` for whoever reads it, `encode` to make it when it is not of this sun and land */
export async function createShadow(device, stats) {
  const gpu = allocator(device, stats);
  const { TEXTURE_BINDING, RENDER_ATTACHMENT } = GPUTextureUsage;
  const texture = (label, format) =>
    gpu.texture({ label, format, size: [rings + 1, columns], usage: TEXTURE_BINDING | RENDER_ATTACHMENT });
  const map = texture('Arising shadows', SHADOW);
  const order = texture('Arising shadow casters', ORDER);
  const height = texture('Arising shadow heights', HEIGHT);
  const [sunBuffer, eyeBuffer] = [0, 1].map(() =>
    gpu.buffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
  );
  const filter = device.createSampler({ minFilter: 'linear', magFilter: 'linear', addressModeV: 'repeat' });
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const layout = device.createBindGroupLayout({
    label: 'Arising shade',
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} },
      { binding: 1, visibility: VERTEX | FRAGMENT, texture: {} },
      { binding: 2, visibility: FRAGMENT, sampler: {} },
      { binding: 4, visibility: VERTEX | FRAGMENT, buffer: {} },
    ],
  });
  const group = device.createBindGroup({
    layout,
    entries: [
      { binding: 0, resource: { buffer: sunBuffer } },
      { binding: 1, resource: height.createView() },
      { binding: 2, resource: filter },
      { binding: 4, resource: { buffer: eyeBuffer } },
    ],
  });
  const highest = { format: ORDER, depthWriteEnabled: true, depthCompare: 'greater' };
  const module = await compileWGSL(device, 'Arising shadows', code() + land());
  const pipeline = (entryPoint, format, from, depthStencil) =>
    device.createRenderPipelineAsync({
      label: `Arising shadows, ${entryPoint}`,
      layout: from,
      vertex: { module, entryPoint: 'full' },
      fragment: { module, entryPoint, targets: [{ format }] },
      depthStencil,
    });
  const [surface, caster] = await Promise.all([
    pipeline('surface', HEIGHT, 'auto'),
    pipeline('land', SHADOW, device.createPipelineLayout({ bindGroupLayouts: [layout] }), highest),
  ]);
  const view = map.createView();
  const people = createPeopleLight(device, gpu);
  const sun = new Float32Array(4);
  let on = true;
  let made = false;
  /** the terrain's buffer, while its heights are not yet in the texture */
  let fresh = null;

  function setSun([x, y, z]) {
    if (x === sun[0] && y === sun[1] && z === sun[2]) return;
    // a sun that has set lights nothing: its shadows are not seen
    if (!(y < DARK && sun[1] < DARK)) made = false;
    sun.set([x, y, z]); // (the fourth: whether whole shapes are enough)
  }
  /** @param {GPUCommandEncoder} encoder @param {any[]} layers @param {boolean} [plain] whether whole shapes are all that is asked
   * for, with no gaps between leaves (paper) */
  function encode(encoder, layers, plain = false) {
    if (Number(plain) !== sun[3]) {
      sun[3] = Number(plain);
      made = false;
    }
    if (made) return;
    made = true;
    if (fresh) {
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: height.createView(), loadOp: 'clear', storeOp: 'store' }],
      });
      pass.setPipeline(surface);
      const entries = [{ binding: 3, resource: { buffer: fresh } }];
      pass.setBindGroup(0, device.createBindGroup({ layout: surface.getBindGroupLayout(0), entries }));
      pass.draw(3);
      pass.end();
      fresh = null;
    }
    device.queue.writeBuffer(sunBuffer, 0, sun);
    // cleared, the map says every place is lit
    const clearValue = [-1e4, 1, 1, 1];
    const pass = encoder.beginRenderPass({
      label: 'Arising shadows',
      colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue }],
      depthStencilAttachment: {
        view: order.createView(),
        depthClearValue: 0,
        depthLoadOp: 'clear',
        depthStoreOp: 'discard',
      },
    });
    if (on) {
      pass.setPipeline(caster);
      pass.setBindGroup(0, group);
      pass.draw(3);
      for (const layer of layers) layer.shade?.(pass);
    }
    pass.end();
    stats.shadowMaps = (stats.shadowMaps ?? 0) + 1;
  }
  const by = { srcFactor: 'zero', dstFactor: 'src' };
  const over = { view, target: { format: SHADOW, writeMask: GPUColorWrite.ALPHA } };
  return {
    view,
    filter,
    people,
    setSun,
    encode,
    /** @type {ShadeContext} */
    context: {
      renew() {
        made = false;
      },
      code: code(),
      heights: [height.createView(), filter],
      layout,
      group,
      over,
      people,
      solid: { target: { format: SHADOW, writeMask: GPUColorWrite.RED | GPUColorWrite.GREEN }, depthStencil: highest },
      veil: {
        target: { format: SHADOW, blend: { color: by, alpha: by }, writeMask: GPUColorWrite.BLUE },
        depthStencil: { format: ORDER, depthWriteEnabled: false, depthCompare: 'always' },
      },
    },
    /** the land's heights changed: `grid` is the terrain's buffer @param {GPUBuffer} grid @param {number} eyeHeight */
    setTerrain(grid, eyeHeight) {
      device.queue.writeBuffer(eyeBuffer, 0, Float32Array.of(eyeHeight, 0, 0, 0));
      fresh = grid;
      made = false;
    },
    /** what casts shadows changed */
    renew() {
      made = false;
    },
    /** Bench only: light everything, as the CPU's colours are. */
    show(shown) {
      on = shown;
      made = false;
      people.show(shown);
    },
    destroy() {
      people.destroy();
      for (const held of [map, order, height, sunBuffer]) gpu.free(held);
    },
  };
}
