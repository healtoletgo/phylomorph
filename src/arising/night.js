import { smooth } from './curves.js';
import { allocator, compileWGSL } from './gpu.js';
import { clockIn, sunUp } from './light.js';
import { NOISE } from './noise.js';
// biome-ignore lint/correctness/useImportExtensions: the page loads the built file (scripts/arising.ts)
import { amountsOf } from './sky-amounts.js';

// The lights of the upper air on a dark night, from Landfall's sky (src/landfall/sky/sky/aurora.glsl, its sheets made
// thinner and its rays sharper; meteors.glsl): the aurora's curtains in the north, and meteors. The aurora is all softness, so it is worked out at
// every fourth pixel each way; a meteor is found here, by the clock, and only the pixels are the shader's.
const EVERY = 4;
/** @type {GPUTextureFormat} */
const SOFT = 'rgba16float';
const METEORS = 4; // the most in the air at once
const PER_HOUR = 700; // over the whole sky
const STREAMS = 4;
const SLOT = 1.6; // seconds
const ROW = 12; // numbers a meteor

const NIGHT = /* wgsl */ `
struct Meteor { origin: vec4f, along: vec4f, colour: vec4f }  // w: its span on the sky, how far along it is, its light
struct Night { aurora: f32, dark: f32, meteors: u32, spare: f32, meteor: array<Meteor, ${METEORS}> }
@group(1) @binding(0) var<uniform> night: Night;
@group(2) @binding(0) var hits: texture_2d<f32>;
@vertex fn night_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
fn wave(p: vec2f) -> f32 { return vnoise(p, 9176u); }
fn wave2(p: vec2f) -> f32 { return wave(p) * 0.667 + wave(p * 2.03 + vec2f(17.3, 9.1)) * 0.333; }
const STEPS = 28;
/** Curtains of light standing in the upper air toward the north. A curtain is a sheet between two heights, so a ray crosses
 * it along some length of the sheet, which is what makes the folds: a bright rib seen edge on, a faint veil face on. */
fn curtains(rd: vec3f, amount: f32, pixel: vec2f) -> vec3f {
  let stand = mix(3.2, 0.3, amount);
  let t = clock();
  // each pixel starts its march at its own share of a step, or the sheet would be drawn as a stack of bands
  let jitter = fract(52.9829189 * fract(0.06711056 * pixel.x + 0.00583715 * pixel.y));
  let wide = ${EVERY}.0 * pixelSize() / (rd.y * rd.y);
  let stepX = abs(rd.x) / rd.y * 1.8 / f32(STEPS);
  let stepY = abs(rd.z) / rd.y * 1.8 / f32(STEPS);
  var sum = vec3f(0.0);
  for (var i = 0; i < STEPS; i++) {
    let k = (f32(i) + jitter) / f32(STEPS);
    let a = mix(1.0, 2.8, k);                 // from the lower edge, some 100 km up, to where the red has faded
    let p = vec2f(rd.x, rd.z) / rd.y * a;
    let fp = wide * a;
    let near = fp * fp * 0.25 + stepY * stepY * 0.3;
    let spread = 1.0 + 1.6 * k;
    var band = 0.0;
    // Past the most a sheet wanders from where it stands (1.35, and the second 1) and 2.7 of its widest it gives no light:
    // asked before its noise is read, as most of the march is there.
    let from1 = p.y - stand;
    let far1 = 2.7 * sqrt(0.155 * 0.155 * spread * spread + near);
    if abs(from1) < 1.35 + far1 {
      let wander = (wave2(vec2f(p.x * 0.22 + t * 0.012, 3.1)) - 0.5) * 2.2
        + (wave2(vec2f(p.x * 0.9 - t * 0.02, 7.7)) - 0.5) * 0.5;
      let d = from1 - wander;
      if abs(d) < far1 {
        let w = (0.035 + 0.12 * pow(wave2(vec2f(p.x * 0.5 + 11.0, t * 0.01)), 2.0)) * spread;
        let we = sqrt(w * w + near);
        band = (w / we) * exp(-d * d / (we * we));
      }
    }
    // a second, fainter, further north
    let from2 = from1 - 1.4;
    let w2 = 0.12 * spread;
    let we2 = sqrt(w2 * w2 + near);
    if abs(from2) < 1.0 + 2.7 * we2 {
      let d2 = from2 - (wave2(vec2f(p.x * 0.3 - t * 0.009, 19.0)) - 0.5) * 2.0;
      band += 0.5 * (w2 / we2) * exp(-d2 * d2 / (we2 * we2));
    }
    if band < 0.002 { continue; }
    // rays stand along it, each octave its mean where it is finer than can be shown
    let fine = max(fp, stepX);
    var ray = mix(0.5, wave(vec2f(p.x * 7.0 + t * 0.35, 1.3)), resolved(1.0 / 7.0, fine)) * 0.6
      + mix(0.5, wave(vec2f(p.x * 19.0 - t * 0.6, 5.1)), resolved(1.0 / 19.0, fine)) * 0.4;
    ray = mix(pow(ray, 3.0) * 4.2 + 0.08, 0.75, k * 0.45);
    // green at the foot, red above, and in a storm a purple fringe under the green
    var colour = mix(vec3f(0.20, 1.00, 0.45), vec3f(0.95, 0.25, 0.40), smoothstep(0.25, 1.0, k));
    colour = mix(colour, vec3f(0.70, 0.35, 1.00), (1.0 - smoothstep(0.0, 0.2, k)) * amount * 0.6);
    sum += colour * band * ray * exp(-k * 2.2);
  }
  return 2.1 * sum / f32(STEPS) * amount * (0.35 + 0.65 * amount) * min(1.0 / max(rd.y, 0.15), 3.0);
}
@fragment fn curtains_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let way = rayOf(pixel.xy * ${EVERY}.0);
  if way.y < 0.02 { return vec4f(0.0); }
  // where land is before every pixel that will read it, nothing
  let middle = vec2i(pixel.xy * ${EVERY}.0);
  let last = vec2i(textureDimensions(hits)) - 1;
  var sky = false;
  for (var i = 0; i < 36 && !sky; i++) {
    let to = vec2i(i % 6, i / 6) * 4 - 10;
    sky = textureLoad(hits, clamp(middle + to, vec2i(0), last), 0).x == 0.0;
  }
  if !sky { return vec4f(0.0); }
  // (they thin out in the thick air low down)
  return vec4f(curtains(way, night.aurora, pixel.xy) * smoothstep(0.02, 0.12, way.y), 1.0);
}

@group(2) @binding(1) var soft: texture_2d<f32>;
@group(2) @binding(2) var smoothly: sampler;
/** one meteor: its head moves on along a great circle, and the trail marks where it has been */
fn streak(m: Meteor, rd: vec3f) -> vec3f {
  let along = dot(rd, m.along.xyz);
  let front = dot(rd, m.origin.xyz);
  let span = m.origin.w;
  if front < cos(span * 1.7 + 0.05) { return vec3f(0.0); }
  let back = m.along.w * span - along;
  let trail = min(span * 0.88, m.along.w * span);
  if back < 0.0 || back > trail { return vec3f(0.0); }
  let across = length(rd - m.along.xyz * along - m.origin.xyz * front);
  let w = clamp(back / max(trail, 1e-4), 0.0, 1.0);
  let width = max(mix(0.0019, 0.0016, w), 0.8 * pixelSize());
  let core = exp(-(across * across) / (width * width));
  let shape = smoothstep(0.0, 0.07, w) * (1.0 - smoothstep(0.30, 1.0, w)) * exp(-3.2 * back / span);
  return mix(m.colour.rgb, vec3f(1.0), (1.0 - smoothstep(0.0, 0.3, w)) * 0.7) * core * shape * m.colour.w;
}
@fragment fn night_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let way = rayOf(pixel.xy);
  // (a discard alone does not end the work)
  if (textureLoad(hits, vec2i(pixel.xy), 0).x != 0.0 || way.y <= 0.02) { discard; return vec4f(0.0); }
  // (four samples round the pixel take out the grain of the march)
  let texel = 1.0 / vec2f(textureDimensions(soft));
  let uv = pixel.xy / ${EVERY}.0 * texel;
  var light = vec3f(0.0);
  for (var i = 0; i < 4; i++) {
    let to = vec2f(f32(i & 1), f32(i >> 1)) * 2.0 - 1.0;
    light += 0.25 * textureSampleLevel(soft, smoothly, uv + (to + 0.35 * vec2f(-to.y, to.x)) * texel, 0.0).rgb;
  }
  for (var i = 0u; i < night.meteors; i++) { light += streak(night.meteor[i], way); }
  return vec4f(display(light * night.dark), 0.0);
}`;

const part = (x) => x - Math.floor(x);
const hash = (n) => part(Math.sin(n * 127.1 + 311.7) * 43758.5453123);
const mix = (a, b, t) => a + (b - a) * t;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => a.map((x) => x / Math.hypot(...a));
const toward = (up, round) => [Math.cos(up) * Math.sin(round), Math.sin(up), Math.cos(up) * Math.cos(round)];

/** The meteor one stream has in the air at a time (meteors.glsl, meteorOne), as the shader's numbers, or null: from a
 * radiant of its own, along a great circle away from it, 5 to 30 degrees, in 0.15 to 0.7 s; one in sixteen a fireball. */
export function meteorAt(time, stream) {
  const slot = Math.floor(time / SLOT) + stream * 131.7;
  const h = (n) => hash(slot * n);
  if (h(1.37) > (PER_HOUR / STREAMS / 3600) * SLOT) return null;
  const fireball = Number(h(23.7) > 0.94);
  const e = Math.asin(mix(0.08, 1, h(5.77)));
  const origin = toward(e, h(3.11) * 2 * Math.PI);
  const radiant = toward(Math.asin(Math.sqrt(h(7.3))), h(9.13) * 2 * Math.PI);
  const cosine = Math.min(0.999, Math.max(-0.999, dot(origin, radiant)));
  const sine = Math.sqrt(1 - cosine * cosine);
  let along = unit(origin.map((x, i) => x * cosine - radiant[i]));
  const off = dot(along, origin);
  along = unit(along.map((x, i) => x - origin[i] * off));
  const near = mix(0.35, 1, Math.sin(e));
  const span = ((6 + 26 * h(11.7) ** 2) * Math.PI * (0.3 + 0.7 * sine) * near * (1 + 0.6 * fireball)) / 180;
  const out = 1.2 + 0.6 * fireball;
  const lasts = Math.min((0.15 + 0.45 * h(19.1)) * (1 + 0.5 * fireball), (SLOT * 0.98) / out);
  const travel = (part(time / SLOT) * SLOT) / lasts;
  if (travel > out) return null;
  // it brightens as it goes deeper, then burns out while it still moves
  const life = (1 - smooth(0.72, out, travel)) ** 2 * smooth(0, 0.12, travel) * mix(0.6, 1, smooth(0, 0.7, travel));
  const hue = h(17.3);
  let colour = [1, 0.72, 0.45];
  if (hue < 0.55) colour = [1, 0.97, 0.88];
  else if (hue < 0.8) colour = [1, 0.88, 0.55];
  else if (hue < 0.93) colour = [0.66, 1, 0.72];
  return [...origin, span, ...along, travel, ...colour, (0.7 + 0.5 * h(13.9)) * near * (1 + 5 * fireball) * life];
}

/** @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene */
export async function createNight(
  { device, code, layout, group, formats, depth, stats, pictureValues, hits },
  { state, still },
) {
  const gpu = allocator(device, stats);
  const { FRAGMENT } = GPUShaderStage;
  const module = await compileWGSL(device, 'Arising night', code + NOISE + NIGHT);
  const own = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: FRAGMENT, buffer: {} }] });
  const seen = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
      { binding: 1, visibility: FRAGMENT, texture: {} },
      { binding: 2, visibility: FRAGMENT, sampler: {} },
    ],
  });
  const land = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: FRAGMENT, texture: { sampleType: 'unfilterable-float' } }],
  });
  const added = /** @type {const} */ ({ srcFactor: 'one', dstFactor: 'one' });
  const vertex = { module, entryPoint: 'night_vs' };
  const pipelines = new Map();
  const building = formats.map(async (format) =>
    pipelines.set(
      format,
      await device.createRenderPipelineAsync({
        label: `Arising night ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own, seen] }),
        vertex,
        fragment: { module, entryPoint: 'night_fs', targets: [{ format, blend: { color: added, alpha: added } }] },
        depthStencil: depth.behind,
      }),
    ),
  );
  const softening = device.createRenderPipelineAsync({
    label: 'Arising aurora',
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own, land] }),
    vertex,
    fragment: { module, entryPoint: 'curtains_fs', targets: [{ format: SOFT }] },
  });
  const [softly] = await Promise.all([softening, ...building]);
  stats.pipelineBuilds += pipelines.size + 1;
  const values = new Float32Array(4 + ROW * METEORS);
  const uniform = gpu.buffer({
    label: 'Arising night',
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const bound = device.createBindGroup({ layout: own, entries: [{ binding: 0, resource: { buffer: uniform } }] });
  const sampler = device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
  let soft = /** @type {GPUTexture|null} */ (null);
  let [seenGroup, landGroup] = Array.from({ length: 2 }, () => /** @type {GPUBindGroup|null} */ (null));
  let seenView = /** @type {any} */ (null);
  let lit = false;
  function fit() {
    // (half the canvas is in the view's numbers)
    const size = [pictureValues()[12], pictureValues()[13]].map((half) => Math.ceil((2 * half) / EVERY));
    if (soft?.width === size[0] && soft.height === size[1]) return soft;
    if (soft) gpu.free(soft);
    const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
    soft = gpu.texture({ label: 'Arising aurora', format: SOFT, size, usage });
    seenView = null;
    return soft;
  }
  /** The bindings of what each pixel's way meets, made again when that is or the aurora's picture. */
  function fitHits(picture) {
    if (hits() === seenView) return;
    seenView = hits();
    landGroup = device.createBindGroup({ layout: land, entries: [{ binding: 0, resource: seenView }] });
    seenGroup = device.createBindGroup({
      layout: seen,
      entries: [seenView, picture.createView(), sampler].map((resource, binding) => ({ binding, resource })),
    });
  }
  return {
    name: 'night',
    /** whether anything of it is lit, and so moves */
    moving: () => !still() && lit,
    prepare(encoder) {
      const now = pictureValues();
      const { aurora } = state();
      const { cover } = amountsOf(state());
      const dark = (1 - smooth(-0.26, -0.12, sunUp(now))) * Math.max(0, 1 - 1.2 * cover);
      // (with Still no meteor falls)
      const falling =
        dark > 0 && !still() ? Array.from({ length: STREAMS }, (_, i) => meteorAt(clockIn(now) + 0.31 * i, i)) : [];
      const meteors = falling.filter((one) => one !== null);
      lit = dark > 0 && (aurora > 0 || meteors.length > 0);
      if (!lit) return;
      values.fill(0);
      values.set([aurora, dark]);
      new Uint32Array(values.buffer)[2] = meteors.length;
      for (const [i, one] of meteors.entries()) values.set(one, 4 + ROW * i);
      device.queue.writeBuffer(uniform, 0, values);
      stats.uploadedBytes += values.byteLength;
      const picture = fit();
      fitHits(picture);
      const pass = encoder.beginRenderPass({
        label: 'Arising aurora',
        colorAttachments: [{ view: picture.createView(), loadOp: 'clear', storeOp: 'store' }],
      });
      if (aurora > 0) {
        pass.setPipeline(softly);
        pass.setBindGroup(0, group);
        pass.setBindGroup(1, bound);
        pass.setBindGroup(2, landGroup);
        pass.draw(3);
      }
      pass.end();
    },
    surface(pass, format) {
      if (!lit || !soft) return;
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bound);
      pass.setBindGroup(2, seenGroup);
      pass.draw(3);
    },
    destroy() {
      gpu.free(uniform);
      if (soft) gpu.free(soft);
    },
  };
}
