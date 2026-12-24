import { body } from './clock.js';
import { smooth } from './curves.js';
import { allocator, compileWGSL } from './gpu.js';
import { moonUp, sunUp } from './light.js';
// biome-ignore lint/correctness/useImportExtensions: the page loads the built file (scripts/arising.ts)
import { amountsOf } from './sky-amounts.js';

// The moon as Landfall draws it (src/landfall/sky/moon.ts, and its glow: sky/pass/moon.glsl). Its face is NASA's CGI Moon
// Kit's (moon.ts says from where), lit from where the sun is by Lommel-Seeliger, with the earth's light on its night side
// and the earth's shadow over it in an eclipse. Until the face has come it is a plain disc. Both it and the others lie
// behind the clouds.
const [WIDE, HIGH] = [512, 256];
const LEVELS = 9;
/** radians from its edge to where its glow is less than the screen can show */
const GLOWS = 0.34;

const FACE = /* wgsl */ `
@group(1) @binding(0) var hits: texture_2d<f32>;
@group(1) @binding(1) var face: texture_2d<f32>;
@group(1) @binding(2) var smoothly: sampler;
@group(1) @binding(3) var<uniform> air: vec4f;   // the share of the moon the air lets by; how much night it is
fn plain(c: vec3f) -> vec3f { return select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045)); }
@vertex fn face_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
@fragment fn face_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let way = rayOf(pixel.xy);
  let moon = moonWay();
  let R = moonRadius();
  let night = air.y;
  // (a discard alone does not end the work)
  if (dot(way, moon) < cos(R * 1.1 + select(0.0, ${GLOWS}, night > 0.0))
    || textureLoad(hits, vec2i(pixel.xy), 0).x != 0.0) { discard; return vec4f(0.0); }
  let sun = sunWay();
  let north = normalize(moonPole() - moon * dot(moonPole(), moon));
  let right = normalize(cross(north, moon));
  let up = cross(moon, right);
  let muv = vec2f(dot(way, right), dot(way, up)) / R;
  let r = length(muv);
  let step_ = pixelSize() / R;
  let cover = clamp((1.0 - r) / step_ + 0.5, 0.0, 1.0);
  let phase = (1.0 - dot(sun, moon)) * 0.5;
  let eclipse = clamp(moonEclipse(), 0.0, 1.0);
  let lit = phase * (1.0 - 0.9 * eclipse);

  // a little scatter round the lit edge, warm as what causes it, and a whisper of haze all round
  let sky = skyAt(way);
  let out = max(acos(clamp(dot(way, moon), -1.0, 1.0)) - R, 0.0);
  let toLit = normalize(vec2f(dot(sun, right), dot(sun, up)) + vec2f(1e-5, 0.0));
  let side = 0.12 + 0.88 * (0.5 + 0.5 * dot(muv, toLit) / max(r, 1e-3));
  let rim = exp(-out * 55.0) * (0.1 + 0.9 * lit) * (1.0 - 0.85 * eclipse);
  // (it goes with the moon when that becomes something else: becoming.js)
  let risen = smoothstep(-0.03, 0.03, moon.y) * air.x * night * smoothstep(0.0, 0.03, R);
  let glow = (plain(vec3f(1.0, 0.95, 0.87)) * rim * side * 0.10
    + plain(vec3f(0.45, 0.55, 0.75)) * exp(-out * 11.0) * 0.025 * lit) * risen;
  let around = display(expose_evaluate(sky + glow));
  // (what the air takes of it the sky's own light fills, and no star shows through it)
  let there = cover;
  let soft = max(around - display(expose_evaluate(sky)), vec3f(0.0)) * (1.0 - there);
  if (there <= 0.0) { return vec4f(soft, 0.0); }

  let rc = min(r, 1.0);
  let mu = sqrt(max(1.0 - rc * rc, 0.0));
  let m = muv * (rc / max(r, 1e-4));
  let mu0 = dot(right * m.x + up * m.y - moon * mu, sun);
  // the place on it under this pixel, and the size of the map that a pixel is a dot of
  let at = vec2f(0.5 + atan2(m.x, mu) / 6.2831853, 0.5 - asin(clamp(m.y, -1.0, 1.0)) / 3.14159265);
  let level = log2(max(${WIDE}.0 / 6.2831853 * step_ / max(mu, 0.2), 1.0));
  let albedo = pow(textureSampleLevel(face, smoothly, at, level).r / 0.62, 1.6);
  let ls = max(mu0, 0.0) * 2.0 / max(mu0 + mu, 1e-3) * (1.0 + 0.5 * smoothstep(0.7, 1.0, phase));
  // the earth's shadow: a circle near three times the moon's width, from the edge the moon moves toward
  var umbra = 0.0;
  var deep = 0.0;
  var dim = 0.0;
  if (eclipse > 0.0) {
    let toShadow = normalize(-vec2f(dot(sun, right), dot(sun, up)) + vec2f(1e-7, 0.0));
    let k = pow(max(1.0 - eclipse, 1e-6), 0.6667) - pow(max(eclipse, 1e-6), 0.6667);
    let edge = -0.0633 + 0.9666 * k + 0.0601 * k * k - 0.35 * smoothstep(0.96, 1.0, eclipse);
    let far = length(m - toShadow * (2.7 + edge));
    umbra = 1.0 - smoothstep(2.5, 2.9, far);
    deep = clamp((2.7 - far) / 1.8, 0.0, 1.0);
    dim = (1.0 - smoothstep(2.7, 4.5, far)) * smoothstep(0.0, 0.05, eclipse);
  }
  let shine = plain(vec3f(0.62, 0.68, 0.78)) * albedo * 0.012 * (1.4 - phase) * 2.6 * (1.0 - umbra) * night;
  let copper = mix(vec3f(0.70, 0.17, 0.04) * 1.3, vec3f(0.50, 0.07, 0.02) * 0.6, deep)
    * 0.16 * mix(0.3, 1.0, smoothstep(0.9, 1.0, eclipse));
  let bright = mix(plain(vec3f(1.0, 0.97, 0.90)) * ls * (1.0 - 0.4 * dim), copper, umbra)
    * albedo * 2.6 * 0.34 * mix(0.55, 1.0, night);
  // By night it hides what is behind it, and the air before its dark side has the sky's own colour. By day it only adds its
  // light to what is there, which near the sun is brighter than skyAt: a dark side is the sky, whatever that is.
  let shown_ = mix(around, display(expose_evaluate(sky + glow + shine + bright)), air.x);
  let hides = there * night;
  return vec4f(max(shown_ * there - around * (there - hides), vec3f(0.0)) + soft, hides);
}`;

/** the face at half its size and half again, each the mean of four, down to a dot @param {Uint8Array} face */
function sizesOf(face) {
  const sizes = [face];
  for (let k = 1; k < LEVELS; k++) {
    const [w, h] = [WIDE >> k, HIGH >> k];
    const from = sizes[k - 1];
    const at = (x, y) => from[y * 2 * w + x];
    sizes.push(
      Uint8Array.from({ length: w * h }, (_, i) => {
        const [x, y] = [2 * (i % w), 2 * Math.floor(i / w)];
        return Math.round((at(x, y) + at(x + 1, y) + at(x, y + 1) + at(x + 1, y + 1)) / 4);
      }),
    );
  }
  return sizes;
}

// The night's other moons. Each goes the moon's own way across the sky some hours before it or after it, and the same sun
// lights them all, so each has its own phase. They light nothing on the land. How one looks is Arising's own moon (day.rs, lunar),
// with some dark ground on it.
const APART = 1.8; // hours between two of them
const RADIUS = 0.045; // radians: the moon's, as it is drawn
const ROW = 8; // numbers a moon: the way to it and its radius; its colour

const MOONS = /* wgsl */ `
struct Moon { @builtin(position) clip: vec4f, @location(0) p: vec2f, @location(1) @interpolate(flat) way: vec4f, @location(2) @interpolate(flat) tint: vec4f }
fn rightOf(way: vec3f) -> vec3f { return normalize(vec3f(way.z, 0.0, -way.x) + vec3f(1e-6, 0.0, 0.0)); }
@vertex fn moon_vs(@builtin(vertex_index) i: u32, @location(0) way: vec4f, @location(1) tint: vec4f) -> Moon {
  let corner = (vec2f(f32(i & 1u), f32(i >> 1u)) * 2.0 - 1.0) * 1.2;
  let right = rightOf(way.xyz);
  let up = cross(way.xyz, right);
  let at = (way.xyz + (right * corner.x + up * corner.y) * way.w) * 1e6;
  return Moon(clipOf(at), corner, way, tint);
}
fn mottled(p: vec2f) -> f32 {
  return 0.55 * sin(3.1 * p.x + 1.7 * sin(2.3 * p.y)) * sin(2.7 * p.y + 1.1) + 0.3 * sin(7.3 * p.x - 4.1 * p.y) * sin(5.9 * p.y + 2.0 * p.x);
}
@fragment fn moon_fs(m: Moon) -> @location(0) vec4f {
  if (textureLoad(hits, vec2i(m.clip.xy), 0).x != 0.0) { discard; return vec4f(0.0); }
  let r = length(m.p);
  let pixel = pixelSize() / m.way.w;
  let there = clamp((1.0 - r) / pixel + 0.5, 0.0, 1.0);
  let right = rightOf(m.way.xyz);
  let up = cross(m.way.xyz, right);
  let mu = sqrt(max(1.0 - r * r, 0.0));
  let n = (right * m.p.x + up * m.p.y) / max(r, 1.0) - m.way.xyz * mu;
  let mu0 = dot(n, sunWay());
  let phase = (1.0 - dot(sunWay(), m.way.xyz)) * 0.5;
  let lit = 2.0 * max(mu0, 0.0) / max(mu0 + mu, 1e-3) * (1.0 + 0.5 * smoothstep(0.7, 1.0, phase));
  let dark = 1.0 - smoothstep(-0.12, 0.1, sunWay().y);
  let face = vec3f(1.0, 0.93, 0.79) * 0.88 * lit * (0.55 + 0.45 * dark) * (0.9 + 0.13 * mottled(m.p * 1.6 + m.tint.w));
  let shine = vec3f(0.34, 0.42, 0.57) * 0.031 * (1.4 - phase) * dark;
  let way = normalize(m.way.xyz + (right * m.p.x + up * m.p.y) * m.way.w);
  // (it covers the stars behind it, and goes under the horizon as the land's edge does)
  let up_ = smoothstep(-0.01, 0.03, way.y);
  return vec4f(display(expose_evaluate(skyAt(way)) + m.tint.rgb * (face + shine)) * there * up_, there * up_);
}`;

/** what each is tinted, and how large it is beside the moon: they go round again after the last */
const KINDS = [
  { tint: [1, 0.86, 0.74], size: 0.62 },
  { tint: [0.8, 0.92, 1], size: 0.44 },
  { tint: [0.98, 0.9, 1], size: 0.8 },
  { tint: [0.86, 1, 0.92], size: 0.34 },
];

/** @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene */
export async function createMoons(context, { state, load, fail }) {
  const { device, code, layout, group, formats, depth, stats, pictureValues, hits } = context;
  const gpu = allocator(device, stats);
  const module = await compileWGSL(device, 'Arising moons', code + FACE + MOONS);
  const over = /** @type {const} */ ({ srcFactor: 'one', dstFactor: 'one-minus-src-alpha' });
  const rows = {
    ...{ arrayStride: 4 * ROW, stepMode: /** @type {const} */ ('instance') },
    attributes: [0, 1].map((i) => ({
      ...{ shaderLocation: i, offset: 16 * i },
      format: /** @type {const} */ ('float32x4'),
    })),
  };
  const { FRAGMENT } = GPUShaderStage;
  const own = device.createBindGroupLayout({
    label: 'Arising moon',
    entries: [
      { binding: 0, visibility: FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
      { binding: 1, visibility: FRAGMENT, texture: {} },
      { binding: 2, visibility: FRAGMENT, sampler: {} },
      { binding: 3, visibility: FRAGMENT, buffer: {} },
    ],
  });
  const pipelines = new Map();
  const faces = new Map();
  /** @param {Map<string, GPURenderPipeline>} into */
  const pipeline = async (into, format, vs, fs, buffers) => {
    const made = await device.createRenderPipelineAsync({
      label: `Arising ${fs} ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
      vertex: { module, entryPoint: vs, buffers },
      fragment: { module, entryPoint: fs, targets: [{ format, blend: { color: over, alpha: over } }] },
      primitive: { topology: 'triangle-strip' },
      depthStencil: depth.behind,
    });
    into.set(format, made);
    stats.pipelineBuilds++;
  };
  await Promise.all(
    formats.flatMap((format) => [
      pipeline(pipelines, format, 'moon_vs', 'moon_fs', [rows]),
      pipeline(faces, format, 'face_vs', 'face_fs', []),
    ]),
  );
  const { TEXTURE_BINDING, COPY_DST } = GPUTextureUsage;
  const picture = (sizes, wide, high) => {
    const made = gpu.texture({
      ...{ label: "Arising moon's face", format: 'r8unorm', usage: TEXTURE_BINDING | COPY_DST },
      ...{ size: [wide, high], mipLevelCount: sizes.length },
    });
    for (const [mipLevel, bytes] of sizes.entries()) {
      const size = [wide >> mipLevel, high >> mipLevel];
      device.queue.writeTexture({ texture: made, mipLevel }, bytes, { bytesPerRow: size[0] }, size);
    }
    return made;
  };
  // (0.62 is the bright ground's own: with it the disc is plain)
  let face = picture([Uint8Array.of(Math.round(0.62 * 255))], 1, 1);
  let asked = false;
  /** whether the face has yet to come, or to be shown */
  let waits = false;
  let faced = false;
  let gone = false;
  let shows = false;
  let seen, bound;
  const filter = device.createSampler({ minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear' });
  const airValues = new Float32Array(4);
  const air = gpu.buffer({
    ...{ label: 'Arising moon', size: airValues.byteLength },
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  /** the bindings, made again when what each pixel's way meets is, or the face comes; whether there are any */
  function fit() {
    const now = hits();
    if (now && now !== seen) {
      seen = now;
      const resources = [now, face.createView(), filter, { buffer: air }];
      bound = device.createBindGroup({
        layout: own,
        entries: resources.map((resource, binding) => ({ binding, resource })),
      });
    }
    return Boolean(now);
  }
  async function askFace() {
    asked = true;
    waits = true;
    const bytes = new Uint8Array(await load('moon.bin'));
    if (bytes.length !== WIDE * HIGH) throw new Error(`moon.bin has ${bytes.length} bytes, not ${WIDE * HIGH}`);
    if (gone) return;
    gpu.free(face);
    face = picture(sizesOf(bytes), WIDE, HIGH);
    seen = null;
    waits = false;
  }
  let held = /** @type {GPUBuffer|null} */ (null);
  let many = 0;
  let known = '';
  return {
    name: 'moons',
    /** pictures are wanted until its face is shown */
    moving: () => shows && (waits || !faced),
    prepare() {
      const { moons, date, hour, latitude } = state();
      const now = pictureValues();
      shows = moons > 0 && moonUp(now) > -0.05;
      if (shows) {
        if (!asked)
          askFace().catch((error) => {
            waits = false;
            fail(error, "Loading the moon's face, which stays a plain disc");
          });
        const { cover, wind } = amountsOf(state());
        airValues[0] = Math.min(1, Math.max(0, 1 - 0.9 * cover - 0.7 * wind));
        airValues[1] = 1 - smooth(-0.17, 0.14, sunUp(now));
        device.queue.writeBuffer(air, 0, airValues);
      }
      const key = [moons, date, hour, latitude].join();
      if (key === known) return;
      known = key;
      many = Math.max(0, moons - 1);
      if (!many) return;
      const values = Array.from({ length: many }, (_, i) => {
        // one before it, one after it, two before it, ...
        const by = APART * (Math.floor(i / 2) + 1) * (i % 2 ? 1 : -1);
        const [pan, tilt] = body({ date, hour: hour + by, latitude }, 1).map((x) => (x * Math.PI) / 180);
        const { tint, size } = KINDS[i % KINDS.length];
        const way = [Math.sin(pan) * Math.cos(tilt), Math.sin(tilt), Math.cos(pan) * Math.cos(tilt)];
        return [...way, RADIUS * size, ...tint, 7 * i + 3];
      }).flat();
      if (!held || held.size < 4 * values.length) {
        if (held) gpu.free(held);
        const usage = GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST;
        held = gpu.buffer({ label: 'Arising moons', size: 4 * values.length, usage });
      }
      device.queue.writeBuffer(held, 0, Float32Array.from(values));
    },
    surface(pass, format) {
      if (!(shows || many) || !fit()) return;
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bound);
      if (shows) {
        pass.setPipeline(faces.get(format));
        pass.draw(3);
        faced = !waits;
      }
      if (!many || !held) return;
      pass.setPipeline(pipelines.get(format));
      pass.setVertexBuffer(0, held);
      pass.draw(4, many);
    },
    destroy() {
      gone = true;
      gpu.free(face);
      gpu.free(air);
      if (held) gpu.free(held);
    },
  };
}
