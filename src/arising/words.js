import { allocator, compileWGSL } from './gpu.js';
import { ROCK_LIT } from './rocks.js';
import { drawBoxes } from './shadow.js';

// Words that stand in the scene, as a rock does: letters cut out of something solid, turned to face the Eye, in the scene's
// light, air and depth, with their shadow on the ground. Their shape is the browser's own letters, read once into how far
// each place of a picture is from their edge; a pixel follows its ray through the box they fill until it meets them.

/** pixels to a line's height, where their shape is read */
const LINE = 128;
/** pixels of nothing around the letters: as far from them as a distance is kept */
const MARGIN = 16;
/** how deep the letters are, and how far their edges are worn, in their line's height */
const DEEP = 0.16;
const WORN = 0.012;
const FONT = '600 100px "Avenir Next", Avenir, "Segoe UI", system-ui, sans-serif';

/** The square of the distance from each pixel of a row to the nearest pixel whose own number is smallest (Felzenszwalb and
 * Huttenlocher's lower envelope of parabolas). @param {Float64Array} f */
function nearest(f) {
  const n = f.length;
  const [out, at, from] = [new Float64Array(n), new Int32Array(n), new Float64Array(n + 1)];
  let k = 0;
  from[0] = -Infinity;
  from[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let meet = 0;
    do {
      const r = at[k];
      meet = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r);
    } while (meet <= from[k] && --k >= 0);
    k++;
    at[k] = q;
    from[k] = meet;
    from[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (from[k + 1] < q) k++;
    out[q] = (q - at[k]) ** 2 + f[at[k]];
  }
  return out;
}
/** How far each pixel is from the letters, `share` how much of a pixel they cover: one they cover in part lies as far from
 * their edge as that says, or the edge would be steps. @param {(i: number) => number} share */
function distances(share, width, height) {
  const all = Float64Array.from({ length: width * height }, (_, i) => {
    const covered = share(i);
    return covered >= 1 ? 0 : covered <= 0 ? 1e9 : Math.max(0, 0.5 - covered) ** 2;
  });
  const column = new Float64Array(height);
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) column[y] = all[y * width + x];
    const far = nearest(column);
    for (let y = 0; y < height; y++) all[y * width + x] = far[y];
  }
  for (let y = 0; y < height; y++) all.set(nearest(all.slice(y * width, (y + 1) * width)), y * width);
  return all.map(Math.sqrt);
}
/** a number from -1 to 1 as a half float */
function half(v) {
  const size = Math.abs(v);
  if (size < 2 ** -14) return v < 0 ? 0x8000 : 0;
  const power = Math.floor(Math.log2(size));
  const rest = Math.min(1023, Math.round((size / 2 ** power - 1) * 1024));
  return (v < 0 ? 0x8000 : 0) | ((power + 15) << 10) | rest;
}

/** The letters' shape: how far each place is from their edge, in MARGINs, under 0 inside. @param {string} text */
export function lettersOf(text) {
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (!pen) throw new Error('Words: this browser gave no 2D canvas to shape the letters on.');
  const lines = text.split('\n').map((line) => line.trim());
  pen.font = FONT;
  const sizes = lines.map((line) => pen.measureText(line));
  // (from the tallest letter's top to the lowest one's foot: what is written as the height is what one sees)
  const top = sizes[0].actualBoundingBoxAscent;
  const foot = sizes[sizes.length - 1].actualBoundingBoxDescent;
  const wide = Math.max(...sizes.map((one) => one.actualBoundingBoxRight + one.actualBoundingBoxLeft));
  const scale = LINE / 100;
  const tall = (top + foot + 125 * (lines.length - 1)) * scale;
  canvas.width = Math.ceil(wide * scale) + 2 * MARGIN;
  canvas.height = Math.ceil(tall) + 2 * MARGIN;
  if (canvas.width > 4096 || canvas.height > 4096)
    throw new Error(`“${text.slice(0, 40)}…” is too long to stand in the scene. Write fewer words.`);
  pen.font = FONT;
  pen.setTransform(scale, 0, 0, scale, canvas.width / 2, MARGIN);
  for (const [i, line] of lines.entries()) {
    const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right } = sizes[i];
    pen.fillText(line, (left - right) / 2, top + 125 * i);
  }
  const { width, height } = canvas;
  const { data } = pen.getImageData(0, 0, width, height);
  const share = (i) => data[4 * i + 3] / 255;
  if (!data.some((v, i) => i % 4 === 3 && v > 127)) throw new Error(`“${text}” has no letters to show.`);
  const out = distances(share, width, height);
  const deep = distances((i) => 1 - share(i), width, height);
  const field = Uint16Array.from(out, (far, i) => half(Math.max(-1, Math.min(1, (far - deep[i]) / MARGIN))));
  return { field, width, height, tall };
}

/** a standing word's numbers, `Words` in WGSL @param {ReturnType<typeof lettersOf>} letters
 * @param {{x: number, z: number, height: number, colour: number[], roughness: number}} one @param {any} land */
export function standingAt({ width, height, tall }, one, land) {
  const [x, z] = [one.x, -one.z];
  const away = Math.max(Math.hypot(x, z), 1e-3);
  const pixel = one.height / tall;
  const wide = (width / 2) * pixel;
  const [rx, rz] = [(z / away) * wide, (-x / away) * wide];
  const [left, right] = [land.height(x - rx, z - rz), land.height(x + rx, z + rz)];
  const line = LINE * pixel;
  return [
    ...[x, land.height(x, z) - land.eye, z, (right - left) / (2 * wide)],
    ...[wide, height * pixel, (DEEP / 2) * line, MARGIN * pixel],
    ...[...one.colour, one.roughness, WORN * line, 0, 0, 0],
  ];
}
/** The letters' picture on the card. @param {GPUDevice} device @param {ReturnType<typeof lettersOf>} letters */
export function lettersOn(device, { field, width, height }) {
  const texture = device.createTexture({
    ...{ label: 'Arising letters', size: [width, height], format: 'r16float' },
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture({ texture }, field, { bytesPerRow: 2 * width }, [width, height]);
  return texture;
}

export const WORDS = /* wgsl */ `
// foot: the middle of their foot from the Eye (north is z), and how much the ground climbs to their right;
// size: half their width and their height with the margin, half their depth, and a margin, in metres
// worn: how far their edges are worn; how much thinner than themselves their shadow is
struct Words { foot: vec4f, size: vec4f, colour: vec4f, worn: vec4f }
@group(1) @binding(0) var<uniform> words: Words;
@group(1) @binding(1) var letters: texture_2d<f32>;
@group(1) @binding(2) var smooth_: sampler;
fn toEye() -> vec3f { return normalize(vec3f(-words.foot.x, 0.0, -words.foot.z)); }
fn toRight() -> vec3f { let f = toEye(); return vec3f(-f.z, 0.0, f.x); }
// how far a place across and up the letters is from their edge, metres
fn edge(p: vec2f) -> f32 {
  let uv = vec2f(0.5 + 0.5 * p.x / words.size.x, 1.0 - (p.y + words.size.w) / words.size.y);
  return textureSampleLevel(letters, smooth_, uv, 0.0).x * words.size.w;
}
`;

const DRAW = /* wgsl */ `
fn north(p: vec3f) -> vec3f { return vec3f(p.x, p.y, -p.z); }
struct Side { @builtin(position) clip: vec4f, @location(0) at: vec3f }
@vertex fn vs(@builtin(vertex_index) id: u32) -> Side {
  // the box they fill, its far sides, so that it shows from inside too
  const CORNERS = array<u32, 36>(0,2,1, 1,2,3, 4,5,6, 5,7,6, 0,1,4, 1,5,4, 2,6,3, 3,6,7, 0,4,2, 2,4,6, 1,3,5, 3,7,5);
  let c = CORNERS[id];
  let s = vec3f(f32(c & 1u), f32((c >> 1u) & 1u), f32(c >> 2u));
  let p = vec3f((2.0 * s.x - 1.0) * words.size.x, s.y * words.size.y - words.size.w, (2.0 * s.z - 1.0) * words.size.z);
  let at = words.foot.xyz + toRight() * p.x + vec3f(0.0, p.y + words.foot.w * p.x, 0.0) + toEye() * p.z;
  return Side(clipOf(at), at);
}
fn solid(p: vec3f) -> f32 {
  let d = vec2f(edge(p.xy), abs(p.z) - words.size.z) + words.worn.x;
  return length(max(d, vec2f(0.0))) + min(max(d.x, d.y), 0.0) - words.worn.x;
}
// a place from the Eye, among the letters: across, up from the ground under it, and toward the Eye
fn among(q: vec3f) -> vec3f {
  let x = dot(q, toRight());
  return vec3f(x, q.y - words.foot.w * x, dot(q, toEye()));
}
struct Seen { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }
@fragment fn fs(side: Side) -> Seen {
  let way = normalize(side.at);
  let from_ = among(-words.foot.xyz);
  let along = among(way);
  let low = vec3f(-words.size.x, -words.size.w, -words.size.z);
  let high = vec3f(words.size.x, words.size.y - words.size.w, words.size.z);
  let a = (low - from_) / along;
  let b = (high - from_) / along;
  let near = min(a, b);
  let far = max(a, b);
  var t = max(max(near.x, near.y), max(near.z, 0.0));
  let end = min(far.x, min(far.y, far.z));
  let fine = 0.35 * pixelSize() * max(t, 0.1);
  var met = false;
  for (var i = 0; i < 64 && t < end; i++) {
    let d = solid(from_ + along * t);
    if (d < fine) { met = true; break; }
    t += max(0.9 * d, fine);
  }
  if (!met) { discard; }
  let p = from_ + along * t;
  let at = way * t;
  let e = max(0.5 * words.size.w / ${MARGIN}.0, fine);
  let k = vec2f(1.0, -1.0);
  let g = normalize(k.xyy * solid(p + k.xyy * e) + k.yyx * solid(p + k.yyx * e) + k.yxy * solid(p + k.yxy * e) + k.xxx * solid(p + k.xxx * e));
  var n = normalize(toRight() * g.x + vec3f(0.0, g.y, 0.0) + toEye() * g.z);
  if (dot(n, -way) < 0.02) { n = normalize(n - way * (0.02 + dot(n, way))); }
  let past = groundPast(at, max(p.y, 0.0));
  // (the ground takes some of the sky from their foot)
  let open = mix(0.55, 1.0, smoothstep(0.0, 0.5 * words.size.y, p.y));
  let variance = 0.4 * (1.0 - exp(-words.colour.w * words.colour.w / 0.4));   // (rocks.js)
  let colour = snowedOn(pow(words.colour.rgb, vec3f(2.2)), n.y, 0.5);
  let lit = colour * lightOn(n, past * litRough(n, lightWay(), -way, variance), open, at);
  return Seen(vec4f(shown(weathered(lit, at)), 1.0), t / (t + 50.0));
}
`;

// Their shadow: the ray from a place on the ground toward the sun, where it crosses the plane they stand in.
export const WORDS_SHADE = /* wgsl */ `
fn inked(p: vec2f) -> bool { return edge(p) + words.worn.y < 0.0; }
@vertex fn vs(@builtin(vertex_index) id: u32) -> @builtin(position) vec4f {
  let tall = words.size.y + abs(words.foot.w) * words.size.x;
  return boxOf(words.foot.xz, words.size.x, tall, id);
}
@fragment fn fs(@builtin(position) at: vec4f) -> Caster {
  let texel = floor(at.xy);
  let ground = groundOf(texel);
  let ray = sunRay();
  let f = toEye();
  let across = dot(ray.way, f.xz);
  let to = words.foot.xz - ground.xz;
  // (a sun in their own plane shows them edge on, and they are as deep as they are)
  let along = dot(to, f.xz) / select(min(across, -0.05), max(across, 0.05), across > 0.0);
  let size = texelAt(texel);
  if (along < -size) { discard; return Caster(); }
  let x = dot(ground.xz + ray.way * along - words.foot.xz, toRight().xz);
  if (abs(x) >= words.size.x) { discard; return Caster(); }
  let base = heightAt(words.foot.xz) + words.foot.w * x;
  let y = heightAt(ground.xz) + along * ray.rise - base;
  let step_ = words.size.w / 4.0;
  if (y > words.size.y || !inked(vec2f(x, max(y, 0.0)))) { discard; return Caster(); }
  // up through the letter, to where the sun shows over it
  var over = max(-y, 0.0) + step_;
  for (var i = 0; i < 96 && inked(vec2f(x, y + over)); i++) { over += step_; }
  return caster(over, max(along, 0.0) * DISC + 0.5 * size * ray.rise + 0.01);
}
`;

/** Words that stand in the scene: metres, x east and z south of the Eye.
 * @typedef {{text: string, x: number, z: number, height: number, colour: number[], roughness: number}} Said */

/** The standing words as a layer of the picture. @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene */
export async function createWords({ device, code, layout, group, formats, depth, shade, stats }, { things }) {
  const gpu = allocator(device, stats);
  const own = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
    ],
  });
  const filter = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const stand = (/** @type {Said} */ one) => {
    const letters = lettersOf(one.text);
    const texture = lettersOn(device, letters);
    stats.uploadedBytes += letters.field.byteLength;
    const buffer = gpu.buffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const shape = device.createBindGroup({
      layout: own,
      entries: [
        { binding: 0, resource: { buffer } },
        { binding: 1, resource: texture.createView() },
        { binding: 2, resource: filter },
      ],
    });
    return { one, letters, texture, buffer, shape };
  };
  const pipelines = new Map();
  /** The programs, asked for when the first words stand: many scenes have none. */
  async function build() {
    const [module, shading] = await Promise.all([
      compileWGSL(device, 'Arising words', code + ROCK_LIT + WORDS + DRAW),
      compileWGSL(device, "Arising words' shadows", shade.code + WORDS + WORDS_SHADE),
    ]);
    const building = formats.map(async (format) => {
      const pipeline = await device.createRenderPipelineAsync({
        label: `Arising words ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
        vertex: { module, entryPoint: 'vs' },
        fragment: { module, entryPoint: 'fs', targets: [{ format }] },
        primitive: { cullMode: 'front' },
        depthStencil: depth.solid,
      });
      pipelines.set(format, pipeline);
    });
    const shadows = device.createRenderPipelineAsync({
      label: "Arising words' shadows",
      layout: device.createPipelineLayout({ bindGroupLayouts: [shade.layout, own] }),
      vertex: { module: shading, entryPoint: 'vs' },
      fragment: { module: shading, entryPoint: 'fs', targets: [shade.solid.target] },
      primitive: { topology: 'triangle-strip' },
      depthStencil: shade.solid.depthStencil,
    });
    pipelines.set('shade', await shadows);
    await Promise.all(building);
    stats.pipelineBuilds += formats.length + 1;
  }
  /** @type {Promise<void> | null} */
  let built = null;
  const standing = /** @type {Said[]} */ (things.words).map(stand);
  if (standing.length > 0) {
    built = build();
    await built;
  }
  /** @type {import('./ground.js').Ground | null} */
  let ground = null;
  const settle = (/** @type {ReturnType<typeof stand>} */ { one, letters, buffer }) => {
    if (ground) device.queue.writeBuffer(buffer, 0, Float32Array.from(standingAt(letters, one, ground)));
  };
  /** What nearer hides words of so many metres across from the Eye: the land, or leaves over a third of them or more.
   * @param {{x: number, z: number, height: number}} one @param {number} wide @param {(way: number[]) => number} leafAlong
   * @returns {'land' | 'leaves' | null} */
  const hiddenBy = ({ x, z, height }, wide, leafAlong) => {
    if (!ground) return null;
    const [foot, away] = [ground.height(x, -z) - ground.eye, Math.hypot(x, z)];
    if (ground.hides(x, -z, 0.5, foot + height)) return 'land';
    const [rx, rz] = [(-z / away) * wide, (x / away) * wide];
    const covered = [-0.45, -0.25, 0, 0.25, 0.45].flatMap((across) =>
      [0.3, 0.8].map((up) => {
        const way = [x + rx * across, foot + height * up, -(z + rz * across)];
        const far = Math.hypot(...way);
        return leafAlong(way.map((v) => v / far)) < far;
      }),
    );
    return covered.filter(Boolean).length * 3 >= covered.length ? 'leaves' : null;
  };
  /** how wide words are, in their height @param {ReturnType<typeof lettersOf>} letters */
  const widthOf = ({ width, tall }) => (width - 2 * MARGIN) / tall;
  const far = (/** @type {{x: number, z: number}} */ { x, z }) => Math.hypot(x, z);
  /** the ways from the Eye to their middle, their left and their right, metres
   * @param {{x: number, z: number, height: number}} one @param {number} wide */
  const ends = ({ x, z, height }, wide) => {
    const up = ground ? ground.height(x, -z) - ground.eye + height / 2 : 0;
    const [rx, rz] = [-z / far({ x, z }), x / far({ x, z })];
    return [0, -wide / 2, wide / 2].map((across) => [x + rx * across, up, -(z + rz * across)]);
  };
  /** Whether words would be seen across others that stand already.
   * @param {{x: number, z: number, height: number}} one @param {number} wide @param {ReturnType<typeof stand>} other */
  const meets = (one, wide, { one: old, letters }) => {
    const [a, b] = [ends(one, wide)[0], ends(old, widthOf(letters) * old.height)[0]];
    const [m, n] = [far(one), far(old)];
    const across = Math.acos(Math.min(1, (a[0] * b[0] + a[2] * b[2]) / (m * n)));
    const up = Math.abs(a[1] / m - b[1] / n);
    const apart = (wide / m + (widthOf(letters) * old.height) / n) / 2;
    return across < apart && up < (one.height / m + old.height / n) / 2;
  };
  const wet = (/** @type {{x: number, z: number}} */ { x, z }) =>
    ground !== null && ground.water(x, -z) > ground.height(x, -z);
  return {
    name: 'words',
    /** Stands them on the terrain now in the grid, their feet along its slope. */
    setLand(land) {
      ground = land;
      standing.forEach(settle);
    },
    /** Where words may stand before someone who looks along a bearing (degrees), and how high: all in the picture, on dry
     * land, with nothing in front; 15 m away and straight ahead, or as near to that as may be. They look as high wherever that
     * is, and lower only if they are too many to fit.
     * @param {{text: string, height: number | null}} words @param {number} pan @param {(way: number[]) => number} leafAlong
     * @param {(way: number[]) => boolean} within well within the picture */
    room({ text, height }, pan, leafAlong, within) {
      const wide = widthOf(lettersOf(text));
      const at = (/** @type {number} */ away, /** @type {number} */ aside, /** @type {number} */ share) => {
        const way = ((pan + aside) * Math.PI) / 180;
        return { x: Math.sin(way) * away, z: -Math.cos(way) * away, height: height ?? (share * away) / 15 };
      };
      const shares = height === null ? [1, 0.7, 0.5, 0.35, 0.25] : [1];
      for (const share of shares)
        for (const away of [15, 12, 20, 9, 27, 36, 50, 75, 110])
          for (const aside of [0, 6, -6, 12, -12]) {
            const one = at(away, aside, share);
            const across = wide * one.height;
            if (wet(one) || !ends(one, across).every(within)) continue;
            if (!standing.some((other) => meets(one, across, other)) && !hiddenBy(one, across, leafAlong)) return one;
          }
      return at(15, 0, 1);
    },
    /** Stands words there from now on. @param {Said} one @param {(way: number[]) => number} leafAlong */
    async place(one, leafAlong) {
      built ??= build().catch((error) => {
        built = null; // (asked for again by the next)
        throw error;
      });
      await built;
      const made = stand(one);
      const across = widthOf(made.letters) * one.height;
      const nearer = standing.some((other) => meets(one, across, other) && far(other.one) <= far(one));
      const hidden = nearer ? 'words' : hiddenBy(one, across, leafAlong);
      settle(made);
      standing.push(made);
      shade.renew();
      return { wet: wet(one), hidden, ways: ends(one, across) };
    },
    solid(pass, format) {
      if (standing.length === 0) return;
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      for (const one of standing) {
        pass.setBindGroup(1, one.shape);
        pass.draw(36);
      }
    },
    shade(pass) {
      if (standing.length === 0) return;
      pass.setPipeline(pipelines.get('shade'));
      for (const one of standing) {
        pass.setBindGroup(1, one.shape);
        drawBoxes(pass, 1);
      }
    },
    destroy() {
      for (const { texture, buffer } of standing) {
        texture.destroy();
        gpu.free(buffer);
      }
    },
  };
}
