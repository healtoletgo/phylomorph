import { allocator, compileWGSL } from './gpu.js';
import { darkness } from './light.js';
import { LOOKS } from './looks.js';
import { NOISE } from './noise.js';
// biome-ignore lint/correctness/useImportExtensions: the page loads the built file (scripts/arising.ts)
import { palettes } from './papers.js';

// The whole picture drawn another way: the finished picture is read once more and laid down as ink on paper, as its edges
// alone, or as light on the dark. The papers and inks are the ink core's (Gilded glow). The brush's unevenness is fixed to the
// directions one looks in, so it turns with the land and does not slide over it.
const { day, night } = palettes.gilded;
const vec = (/** @type {readonly number[]} */ c) => `vec3f(${c.map((x) => (x / 255).toFixed(4)).join(', ')})`;

const LOOK = /* wgsl */ `
${LOOKS.map((one, i) => `const ${one.toUpperCase()} = ${i}.0;`).join('\n')}
@group(1) @binding(0) var picture: texture_2d<f32>;
@group(1) @binding(1) var ground: texture_2d<f32>;
@group(1) @binding(2) var<uniform> look: vec4f;   // which one, and how much it is night
@vertex fn look_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0.0, 1.0);
}
fn seen(p: vec2f) -> vec3f {
  let last = vec2f(textureDimensions(picture)) - 1.0;
  return textureLoad(picture, vec2i(clamp(p, vec2f(0.0), last)), 0).rgb;
}
fn lightOf(c: vec3f) -> f32 { return dot(c, vec3f(0.299, 0.587, 0.114)); }
/** how far off, as a share of what can be: near is told from far finely, far from farther coarsely */
fn deep(p: vec2f) -> f32 {
  let last = vec2f(textureDimensions(ground)) - 1.0;
  let d = abs(textureLoad(ground, vec2i(clamp(p, vec2f(0.0), last)), 0).x);
  return select(log(1.0 + d) / 10.0, 1.15, d == 0.0);
}
/** a brush line is here, 0 to 1: where a place is darker than what lies round it, and along the land's edges, but only
 * where the picture shows them (a tree may stand before one) */
fn edge(p: vec2f, w: f32) -> f32 {
  var near = 2.0 * lightOf(seen(p));
  var wide = 0.0;
  for (var i = 0; i < 8; i++) {
    let to = vec2f(cos(0.7854 * f32(i)), sin(0.7854 * f32(i)));
    near += 0.5 * lightOf(seen(p + to * w));
    let l = lightOf(seen(p + to * 2.6 * w));
    wide += l / 8.0;
  }
  near /= 6.0;
  let b = vec4f(deep(p + vec2f(w, 0.0)), deep(p - vec2f(w, 0.0)), deep(p + vec2f(0.0, w)), deep(p - vec2f(0.0, w)));
  let across = vec2f(b.x - b.y, b.z - b.w);
  var land = smoothstep(0.03, 0.12, length(across));
  if land > 0.0 {
    let to = normalize(across) * 2.5 * w;
    let by = vec2f(to.y, -to.x);
    var sides = vec2f(0.0);
    for (var i = -1; i < 2; i++) {
      sides += vec2f(lightOf(seen(p + to + by * f32(i))), lightOf(seen(p - to + by * f32(i)))) / 3.0;
    }
    land *= smoothstep(0.05, 0.18, abs(sides.x - sides.y) / (0.06 + max(sides.x, sides.y)));
  }
  return max(smoothstep(0.05, 0.30, (wide - near) / (0.10 + wide)), land);
}
/** how sharply the light changes here, 0 to 1: what shines in the glow */
fn change(p: vec2f, w: f32) -> f32 {
  let a = vec4f(lightOf(seen(p + vec2f(w, 0.0))), lightOf(seen(p - vec2f(w, 0.0))), lightOf(seen(p + vec2f(0.0, w))), lightOf(seen(p - vec2f(0.0, w))));
  return smoothstep(0.28, 0.9, length(vec2f(a.x - a.y, a.z - a.w)) / (0.12 + 0.25 * (a.x + a.y + a.z + a.w)));
}
/** as a broad brush would lay it: the evenest of the four corners round a place, so that shapes keep their edges */
fn wash(p: vec2f, w: f32) -> vec3f {
  var best = vec3f(0.0);
  var calm = 1e9;
  for (var c = 0; c < 4; c++) {
    let to = vec2f(f32(c & 1), f32(c >> 1)) * 2.0 - 1.0;
    var sum = vec3f(0.0);
    var square = 0.0;
    for (var i = 0; i < 9; i++) {
      let one = seen(p + to * vec2f(f32(i % 3), f32(i / 3)) * w);
      sum += one / 9.0;
      square += dot(one, one) / 9.0;
    }
    let varied = square - dot(sum, sum);
    if varied < calm { calm = varied; best = sum; }
  }
  return best;
}
@fragment fn look_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let p = pixel.xy;
  let size = vec2f(textureDimensions(picture));
  let unit = size.y / 700.0;   // the brush, in pixels
  let way = rayOf(p);
  let on = vec2f(atan2(way.x, way.z), asin(clamp(way.y, -1.0, 1.0)));
  let grain = vnoise(on * 420.0, 7001u) - 0.5;
  let sway = vnoise(on * 46.0, 7002u) - 0.5;
  let broad = vnoise(on * 11.0, 7003u) - 0.5;
  let paper = mix(${vec(day.ground)}, ${vec(night.ground)}, look.y);
  let ink = mix(${vec(day.ink)}, ${vec(night.ink)}, look.y);
  let q = p + vec2f(sway, broad) * 5.0 * unit;
  if look.x == GLOW {
    // glow: what is bright shines, and the edges carry the light, on the dark
    let base = seen(p);
    var light = vec3f(0.0);
    for (var i = 0; i < 12; i++) {
      let a = f32(i) * 2.399963;
      let r = (1.0 + 1.15 * f32(i)) * unit;
      light += seen(p + vec2f(cos(a), sin(a)) * r) * change(p + vec2f(cos(a), sin(a)) * r, unit) * exp(-0.17 * f32(i));
    }
    let line = max(change(p, 0.8 * unit), edge(p, 0.8 * unit));
    let own = base / max(max(base.r, max(base.g, base.b)), 0.08);
    let bright = smoothstep(0.62, 1.0, lightOf(base));
    let colour = ${vec(night.ground)} * (0.45 + 0.1 * broad) + base * base * 0.2
      + mix(own, ${vec(night.gold)}, 0.45) * (0.85 * line + 0.30 * bright) + light * 0.24 * (0.8 + look.y);
    return vec4f(min(colour, vec3f(1.0)), 1.0);
  }
  let line = edge(q, (select(0.75, 1.35, look.x == OUTLINE) + 0.6 * sway) * unit);
  if look.x == OUTLINE {
    // outline: the edges, a brush that runs dry here and there
    let full = clamp(line * (1.25 + 0.9 * broad + 0.5 * grain), 0.0, 1.0);
    return vec4f(mix(paper + 0.012 * grain, ink, full), 1.0);
  }
  // ink: washes laid one over another, each a little darker at its rim, and the edges over them. By night the paper is dark
  // and the ink is light.
  let c = wash(q, 2.2 * unit);
  let l = lightOf(c);
  let tone = mix(1.0 - smoothstep(0.03, 0.88, l), smoothstep(0.03, 0.75, l), look.y);
  // each wash dries a little darker at its rim
  let laid = tone * 5.0 + 0.35 * sway;
  let step_ = floor(laid);
  let within = laid - step_;
  let even = clamp((step_ + smoothstep(0.0, 0.35, within)) / 5.0, 0.0, 1.0);
  let rim = smoothstep(0.0, 0.05, within) * (1.0 - smoothstep(0.05, 0.22, within)) * step(0.5, step_);
  let amount = clamp(mix(tone, even, 0.7) + 0.07 * rim + 0.10 * broad * tone, 0.0, 1.0);
  // a breath of the colour that is there
  let hue = clamp(c / max(l, 0.05), vec3f(0.0), vec3f(2.2));
  let stain = mix(ink, clamp(hue * mix(0.36, 0.72, look.y), vec3f(0.0), vec3f(1.0)), mix(0.55, 0.4, look.y) * (1.0 - 0.6 * amount));
  var colour = mix(paper, stain, amount * (0.96 + 0.16 * grain));
  colour = mix(colour, ink, 0.8 * clamp(line * (0.75 + broad), 0.0, 1.0));
  return vec4f(colour + 0.012 * grain, 1.0);
}`;

/** @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene */
export async function createLook(context, { state }) {
  /** one of LOOKS */
  const current = () => (state().look === 'paper' ? 'none' : state().look); // (paper.js draws that one, and no picture under it)
  const { device, code, layout, group, formats, stats, pictureValues, hits } = context;
  const gpu = allocator(device, stats);
  const { FRAGMENT } = GPUShaderStage;
  const own = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
      { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
      { binding: 2, visibility: FRAGMENT, buffer: {} },
    ],
  });
  const module = await compileWGSL(device, 'Arising look', code + NOISE + LOOK);
  const pipelines = new Map();
  for (const format of formats) {
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising look ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
      vertex: { module, entryPoint: 'look_vs' },
      fragment: { module, entryPoint: 'look_fs', targets: [{ format }] },
    });
    pipelines.set(format, pipeline);
    stats.pipelineBuilds++;
  }
  const { UNIFORM, COPY_DST } = GPUBufferUsage;
  const uniform = gpu.buffer({ label: 'Arising look', size: 16, usage: UNIFORM | COPY_DST });
  let whole = /** @type {GPUTexture|null} */ (null);
  return {
    name: 'look',
    /** whether the whole picture is drawn another way now */
    wanted: () => current() !== 'none',
    /** Where the picture is drawn while it is to be drawn another way; null: straight to the page.
     * @param {number} width @param {number} height @param {GPUTextureFormat} format */
    under(width, height, format) {
      if (current() === 'none') {
        if (whole) gpu.free(whole);
        whole = null;
        return null;
      }
      if (whole?.width !== width || whole.height !== height || whole.format !== format) {
        if (whole) gpu.free(whole);
        const { RENDER_ATTACHMENT, TEXTURE_BINDING } = GPUTextureUsage;
        const usage = RENDER_ATTACHMENT | TEXTURE_BINDING;
        whole = gpu.texture({ label: 'Arising look', format, size: [width, height], usage });
      }
      return whole.createView();
    },
    /** Draw it so, onto `to`. @param {GPUCommandEncoder} encoder @param {GPUTextureView} to @param {GPUTextureFormat} format
     * @param {GPURenderPassTimestampWrites | undefined} timestampWrites */
    over(encoder, to, format, timestampWrites) {
      const far = hits();
      if (!whole || !far) throw new Error('Look: there is no picture to draw from. Call under before over.');
      const dark = darkness(pictureValues());
      device.queue.writeBuffer(uniform, 0, Float32Array.of(LOOKS.indexOf(/** @type {any} */ (current())), dark, 0, 0));
      const bound = device.createBindGroup({
        layout: own,
        entries: [
          { binding: 0, resource: whole.createView() },
          { binding: 1, resource: far },
          { binding: 2, resource: { buffer: uniform } },
        ],
      });
      const pass = encoder.beginRenderPass({
        colorAttachments: [{ view: to, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
        timestampWrites,
      });
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bound);
      pass.draw(3);
      pass.end();
    },
    destroy() {
      if (whole) gpu.free(whole);
      gpu.free(uniform);
    },
  };
}
