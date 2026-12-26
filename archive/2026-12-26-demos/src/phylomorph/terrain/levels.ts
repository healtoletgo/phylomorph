// The levels: the land baked round the eye, one pass per level into an R32F texture, each level wider than the last (metres, centred on the eye).

import { BED_VERTS } from './course.ts';
import { FULLSCREEN, floatLinear, locations, made, program } from './gl.ts';
import { type Compiled, compile, type Scale } from './land.ts';
import type { Land } from './language.ts';
import { TOUCH } from './math.ts';
import { complete, note, problem } from './problems.ts';
import { COPY_W } from './scatter.ts';

/** the stack, finest first: each level `ext` metres wide (centred on the eye) at `res` texels a side. The first FINE are the near ground: the level above plus the octaves it could not show (texels 0.49 to 0.06 m); the rest bake the whole land.
 * On a touch device the levels 2-8 km wide are 512 (their texels are 4-16 m): memory. */
const NEAR = [
  { ext: 250, res: 512 },
  { ext: 125, res: 512 },
  { ext: 62.5, res: 512 },
  { ext: 31.25, res: 512 },
];
export const FINE = NEAR.length;
/** the size a wide level is baked at for a preview */
const PREVIEW_RES = 256;
const WIDE = [
  { ext: 1000, res: 1024 },
  { ext: 2000, res: TOUCH ? 512 : 1024 },
  { ext: 4000, res: TOUCH ? 512 : 1024 },
  { ext: 8000, res: TOUCH ? 512 : 1024 },
  { ext: 16000, res: 512 },
  { ext: 32000, res: 512 },
  { ext: 64000, res: 512 },
  { ext: 128000, res: 256 },
  { ext: 256000, res: 256 },
  { ext: 600000, res: 256 },
];
export const LEVELS = [...NEAR.reverse(), ...WIDE];
/** the material: one RGBA8 texture array, a layer a level, MAT squared each (128: half the smallest level; a texel averages its relief as variance) with mips (R: relief, the slope variance over 4 as a fourth root, so 8 bits reach both a smooth and a rough ground; G rock, B snow, A grass: coverage, soil the rest, each a mean over its texels; the baked texture holds snow and grass packed in one float, 12 bits each). One size for every layer so that one texture unit holds them all */
export const MAT = 128;

export type Levels = ReturnType<typeof createLevels>;
const memo = new Map<string, Compiled>();
/** Terrain's way into `levels`: a config's land, compiled for the levels' finest texel (the last few lands compiled are kept, so the same land twice is the same `Compiled`) */
export function compileLand(land: Land): Compiled {
  const key = JSON.stringify(land);
  const known = memo.get(key);
  if (known) return known;
  const fine = LEVELS[FINE] as { ext: number; res: number };
  const compiled = compile(land, fine.ext / fine.res);
  if (memo.size >= 8) memo.delete(memo.keys().next().value as string);
  memo.set(key, compiled);
  return compiled;
}

export function createLevels(gl: WebGL2RenderingContext, mark: (name: string) => void) {
  if (!gl.getExtension('EXT_color_buffer_float')) {
    problem('this device cannot draw to float textures (EXT_color_buffer_float): the land cannot be baked');
    throw new Error('float render targets are not available');
  }
  gl.getExtension('EXT_color_buffer_half_float');
  const linear = floatLinear(gl);
  if ((gl.getParameter(gl.MAX_DRAW_BUFFERS) as number) < 2) {
    problem(
      "this device draws to one target at a time (MAX_DRAW_BUFFERS < 2): the land's relief cannot be baked beside its heights",
    );
    throw new Error('multiple render targets are not available');
  }
  // relief and coverage, a level's own: the land's bake writes them as its second output, here (RGBA8: R the relief's fourth root, G rock, B snow; the level's size, shared by the levels of a size: each is read before the next is baked)
  const roughnesses = new Map<number, WebGLTexture>();
  const roughnessOf = (r: number): WebGLTexture => {
    let t = roughnesses.get(r);
    if (!t) {
      t = made(gl.createTexture(), 'texture');
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, r, r);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      roughnesses.set(r, t);
    }
    return t;
  };
  const mat = made(gl.createTexture(), 'texture');
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, mat);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(MAT) + 1, gl.RGBA8, MAT, MAT, LEVELS.length);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const matFbs: WebGLFramebuffer[] = [];
  const texs: WebGLTexture[] = [];
  const fbs: WebGLFramebuffer[] = [];
  let org: [number, number] = [0, 0];
  const vao = gl.createVertexArray();
  LEVELS.forEach(({ res: r }) => {
    const t = made(gl.createTexture(), 'texture');
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, r, r); // R the height, G the water's level above the sea (`water`: 0 over the sea, the river's level in its bed), BA its velocity (`flow`, m/s, x and z)
    // read with texelFetch by the bake, and by the shade with clamped edges and, where the card allows, bilinear (`linear`)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = made(gl.createFramebuffer(), 'framebuffer');
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, roughnessOf(r), 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    complete(gl, 'levels');
    texs.push(t);
    fbs.push(fb);
    // the material's layer for this level, drawn into by the downsample below
    const mf = made(gl.createFramebuffer(), 'framebuffer');
    gl.bindFramebuffer(gl.FRAMEBUFFER, mf);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, mat, 0, matFbs.length);
    complete(gl, 'material layer');
    matFbs.push(mf);
  });
  const down = program(
    gl,
    FULLSCREEN,
    `#version 300 es
precision highp float; precision highp int; uniform sampler2D uSrc; uniform int uN; out vec4 o;
void main() { ivec2 b = ivec2(gl_FragCoord.xy) * uN; float s = 0.0;
  vec3 c = vec3(0.0);
  for (int j = 0; j < 8; j++) { if (j >= uN) break; for (int i = 0; i < 8; i++) { if (i >= uN) break; vec4 t = texelFetch(uSrc, b + ivec2(i, j), 0); float q = t.x * t.x; s += q * q; c += t.yzw; } }
  float n = float(uN * uN);
  o = vec4(sqrt(sqrt(s / n)), c / n); }`,
    'material',
  );
  const downLoc = locations(gl, down);
  /** the level's relief, at its own size, averaged down to the material's layer */
  const toMaterial = (k: number) => {
    const r = (LEVELS[k] as { res: number }).res;
    gl.useProgram(down);
    gl.bindFramebuffer(gl.FRAMEBUFFER, matFbs[k] as WebGLFramebuffer);
    gl.viewport(0, 0, MAT, MAT);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, roughnessOf(r));
    gl.uniform1i(downLoc('uSrc'), 0);
    gl.uniform1i(downLoc('uN'), Math.max(1, r / MAT));
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const build = (glsl: string, named: boolean, final: boolean): WebGLProgram =>
    program(
      gl,
      FULLSCREEN,
      `#version 300 es\nprecision highp float; precision highp int;\nuniform vec2 uOrg; uniform float uExt, uRes; layout(location = 0) out vec4 o; layout(location = 1) out vec4 o1;\n${glsl}\nvoid main() { vec2 xz = (gl_FragCoord.xy / uRes - 0.5) * uExt + uOrg; gXZ = xz; gRoughness = 0.0;${named ? ' gMP = xz; gMat = vec3(0.0);' : ''} float h = land(xz);${named ? ' vec3 m = clamp(gMat, 0.0, 1.0);' : ' vec3 m = vec3(0.0);'} o = ${final ? 'vec4(h, gWater, gFlow)' : 'vec4(h, gRoughness, m.x, floor(m.y * 4095.0 + 0.5) * 4096.0 + floor(m.z * 4095.0 + 0.5))'}; o1 = vec4(sqrt(sqrt(clamp(gRoughness, 0.0, 4.0) / 4.0)), m); }`, // the last pass writes the water's level and velocity beside the height; the passes before it keep the relief there (and, with a material, its rock and snow)
      'land',
    );
  /** a fine level's program: the level above read by a bicubic (Catmull-Rom: no crease where its texels meet), plus the land's tail, the octaves this level can show and the one above could not */
  const buildFine = (glsl: string): WebGLProgram =>
    program(
      gl,
      FULLSCREEN,
      `#version 300 es
precision highp float; precision highp int;
uniform vec2 uOrg; uniform float uExt, uRes; uniform sampler2D uPrev; uniform float uPExt, uPRes; layout(location = 0) out vec4 o; layout(location = 1) out vec4 o1;
uniform highp sampler2DArray uMat; uniform float uAbove;
${glsl}
float prevAt(vec2 xz) {
  vec2 t = (xz - uOrg) / uPExt * uPRes + 0.5 * uPRes - 0.5;
  vec2 b = floor(t), f = t - b;
  vec4 wx = crWeights(f.x), wy = crWeights(f.y);
  ivec2 i0 = ivec2(b) - 1; int m = int(uPRes) - 1; float sum = 0.0;
  for (int j = 0; j < 4; j++) { float row = 0.0;
    for (int k = 0; k < 4; k++) row += wx[k] * texelFetch(uPrev, clamp(i0 + ivec2(k, j), 0, m), 0).x;
    sum += wy[j] * row; }
  return sum;
}
void main() {
  vec2 xz = (gl_FragCoord.xy / uRes - 0.5) * uExt + uOrg; gXZ = xz; gRoughness = 0.0; gUp = vec4(uOrg, uPExt, uPRes);
  float h = prevAt(xz) + land(xz);
  vec4 a = textureLod(uMat, vec3((xz - uOrg) / uPExt + 0.5, uAbove), 0.0); // the level above's relief (its fourth root), less what the tail's octaves added here made shape; and its coverage, which is this level's (the tail's rock is placed by a test that is smooth over metres)
  float s = a.x;
  float v = max(4.0 * s * s * s * s + gRoughness, 0.0);
  vec3 w = textureLod(uPrev, (xz - uOrg) / uPExt + 0.5, 0.0).yzw; // the water's level and velocity: the level above's (the tail has no water of its own)
  o = vec4(h, w); o1 = vec4(sqrt(sqrt(clamp(v, 0.0, 4.0) / 4.0)), a.yzw);
}`,
      'land fine',
    );
  const px = new Float32Array(4);
  const SURVEY = 256;
  const stext = made(gl.createTexture(), 'texture');
  gl.bindTexture(gl.TEXTURE_2D, stext);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, SURVEY, SURVEY);
  const sfb = made(gl.createFramebuffer(), 'framebuffer');
  gl.bindFramebuffer(gl.FRAMEBUFFER, sfb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, stext, 0);
  complete(gl, 'levels');
  // a trench with no written level takes the ground's (land.ts, BedTexture.ground): the land before the trench is baked once over a fixed frame that covers its course (not the eye's frames: the course's far end is outside the near
  // levels, and the level must not change with the eye), then one pass writes, for each vertex i, the lowest the land stands at any vertex up to i into the bed texture's row 1, `.x` (the level; colorMask keeps the rest)
  const LRES = TOUCH ? 1024 : 2048;
  const ltex = made(gl.createTexture(), 'texture');
  gl.bindTexture(gl.TEXTURE_2D, ltex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, LRES, LRES);
  const lfb = made(gl.createFramebuffer(), 'framebuffer');
  gl.bindFramebuffer(gl.FRAMEBUFFER, lfb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ltex, 0);
  complete(gl, "levels (a trench's ground)");
  const minProg = program(
    gl,
    FULLSCREEN,
    `#version 300 es
precision highp float; precision highp int;
uniform highp sampler2D uBed, uLand; uniform vec3 uFrame; uniform float uRes; uniform int uN; out vec4 o;
float landAt(vec2 xz) { // the lowest of the 3 by 3 baked texels round the place: the bake is a few metres a texel, and a bank or a coast that steps down inside one must not leave the level above the land that is there
  ivec2 c = ivec2(floor((xz - uFrame.xy) / uFrame.z * uRes + 0.5 * uRes)), m = ivec2(int(uRes) - 1); float low = 1e30;
  for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) low = min(low, texelFetch(uLand, clamp(c + ivec2(k, j), ivec2(0), m), 0).x);
  return low; }
vec3 vert(int j) { return texelFetch(uBed, ivec2(j, 0), 0).xyz; }
void main() { int i = int(gl_FragCoord.x); float low = 1e30;
  for (int j = 0; j < ${BED_VERTS}; j++) { if (j > i) break; // the ground at a vertex is the lowest of the centre and of both banks (the bed's half width, row 0 .z, along the normal as the ribbon takes it): the level must not stand over a bank that is lower than it, or the water is open to what lies beside
    vec3 v = vert(j); vec2 t = vert(min(j + 1, uN - 1)).xy - vert(max(j - 1, 0)).xy; t = normalize(t + 1e-6); vec2 n = vec2(-t.y, t.x) * v.z;
    low = min(low, min(landAt(v.xy), min(landAt(v.xy + n), landAt(v.xy - n)))); }
  // the river meets the sea without a step: a level is also at most the level of a vertex downstream plus a fall of 5% over the distance to it, so a coast that drops 6 m inside 20 m is cut through by a bed that falls at a river's slope, over about 120 m
  vec2 me = vert(i).xy;
  for (int j = 0; j < ${BED_VERTS}; j++) { if (j <= i) continue; if (j >= uN) break; vec3 v = vert(j); vec2 t = vert(min(j + 1, uN - 1)).xy - vert(max(j - 1, 0)).xy; t = normalize(t + 1e-6); vec2 n = vec2(-t.y, t.x) * v.z;
    float g = min(landAt(v.xy), min(landAt(v.xy + n), landAt(v.xy - n))); low = min(low, max(g, 0.0) + 0.05 * length(v.xy - me)); }
  o = vec4(max(low, 0.0), 0.0, 0.0, 0.0); }`, // never below the sea's datum: a bank that lies out in the sea says nothing about the river's own level, and a level below the sea is the sea's
    'trench levels',
  );
  const minLoc = locations(gl, minProg);
  type GroundBed = {
    n: number;
    count: number;
    tex: WebGLTexture;
    row0: Float32Array;
    levels: Float32Array;
  };
  let grounded: GroundBed[] = [];
  type Run = {
    level: boolean;
    prog: WebGLProgram;
    reads: number[];
    uniforms: number;
    scatters: number[];
    beds: number[];
    final: boolean;
    loc: (n: string) => WebGLUniformLocation | null;
  };
  let texts: string[] = [];
  let runs: Run[] = [];
  let fine: {
    prog: WebGLProgram;
    text: string;
    names: string[];
    loc: (n: string) => WebGLUniformLocation | null;
  } | null = null;
  let reach = 0;
  let scTex = new Map<number, WebGLTexture[]>(); // a scatter's textures: its copies, its bins
  let bedTex = new Map<number, WebGLTexture>(); // a path of beds' polylines (course.ts), by the step's number
  let key: Compiled | null = null; // the compiled land in use (the same one twice is set up once)
  let material = false; // the land names a material: its temporary textures carry the coverage too
  let scales: Scale[] = [];
  let lastUse: { notes: string[]; recompiled: boolean } = { notes: [], recompiled: false };
  const cut = new Set<number>(); // the levels whose margin was cut, for this land
  /** the compiled land as programs, one per pass (recompiled only when a pass's text changed; the same land twice is compiled once); uniform values are set here */
  const use = (c: Compiled): { notes: string[]; recompiled: boolean } => {
    if (c === key) return { notes: lastUse.notes, recompiled: false };
    scales = c.scales;
    cut.clear();
    const next = c.passes.map((p) => p.glsl);
    if (c.material !== material) {
      // the temporary textures are another format: free them, the next pass makes new ones
      for (const es of pool.values())
        for (const e of es) {
          gl.deleteTexture(e.t);
          gl.deleteFramebuffer(e.fb);
        }
      pool.clear();
    }
    material = c.material;
    const recompiled = next.join('\u0000') !== texts.join('\u0000');
    if (recompiled) {
      for (const r of runs) gl.deleteProgram(r.prog); // the replaced programs go
      const units = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) as number;
      runs = c.passes.map((p) => {
        const wanted = p.reads.length + 2 * p.scatters.length + (p.beds ?? []).length;
        if (wanted > units) {
          const text = `the land is too deep for this device: a pass reads ${p.reads.length} earlier passes, ${p.scatters.length} scatters and ${(p.beds ?? []).length} paths of beds (${wanted} textures; the device has ${units} units)`;
          problem(text);
          throw new Error(text);
        }
        const prog = build(p.glsl, c.material, p.final);
        return {
          level: p.level === true,
          prog,
          reads: p.reads,
          scatters: p.scatters,
          beds: p.beds ?? [],
          final: p.final,
          uniforms: p.uniforms,
          loc: locations(gl, prog),
        };
      });
      texts = next;
    }
    if (!fine || fine.text !== c.fine.glsl) {
      if (fine) gl.deleteProgram(fine.prog);
      const prog = buildFine(c.fine.glsl);
      fine = { prog, text: c.fine.glsl, names: c.fine.names, loc: locations(gl, prog) };
    }
    const fp = fine;
    fp.names = c.fine.names;
    for (const ts of scTex.values()) for (const t of ts) gl.deleteTexture(t);
    scTex = new Map();
    for (const t of bedTex.values()) gl.deleteTexture(t);
    bedTex = new Map();
    const upload = (w: number, h: number, data: Float32Array, fmt: number, base: number) => {
      const t = made(gl.createTexture(), 'texture');
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, base, gl.FLOAT, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return t;
    };
    for (const x of c.scatters)
      scTex.set(x.n, [upload(COPY_W, 1, x.copies, gl.RGBA32F, gl.RGBA), upload(x.gx, x.gz, x.bins, gl.RG32F, gl.RG)]);
    const maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    for (const x of c.beds) {
      if (x.w > maxSize || x.h > maxSize) {
        const text = `the beds' texture is ${x.w} x ${x.h} texels, and this device's textures are at most ${maxSize} a side`;
        problem(text);
        throw new Error(text);
      }
      gl.getError(); // clear what came before, so what follows is the upload's
      const t = upload(x.w, x.h, x.data, gl.RGBA32F, gl.RGBA);
      const err = gl.getError();
      if (err !== gl.NO_ERROR) {
        const text = `the beds' texture (${x.w} x ${x.h}, RGBA32F) could not be made: WebGL error ${err}`;
        problem(text);
        throw new Error(text);
      }
      bedTex.set(x.n, t);
    }
    gl.useProgram(fp.prog);
    for (const [n, v] of c.uniforms) if (fp.names.includes(n)) gl.uniform1fv(fp.loc(n), v);
    runs.forEach((r) => {
      gl.useProgram(r.prog);
      for (const [n, v] of c.uniforms.slice(0, r.uniforms)) gl.uniform1fv(r.loc(n), v); // only those it declares
      r.beds.forEach((id, i) => {
        gl.uniform1i(r.loc(`bd_${id}`), r.reads.length + 2 * r.scatters.length + i);
      });
      r.scatters.forEach((id, i) => {
        const x = c.scatters.find((y) => y.n === id);
        if (!x) throw new Error(`levels: a pass reads scatter ${id}, which the compiler did not make`);
        gl.uniform1i(r.loc(`sct_${id}`), r.reads.length + 2 * i); // after the textures of the earlier passes it reads
        gl.uniform1i(r.loc(`scb_${id}`), r.reads.length + 1 + 2 * i);
        gl.uniform4f(r.loc(`uSc_${id}`), ...x.geom);
        gl.uniform2f(r.loc(`uScG_${id}`), x.gx, x.gz);
      });
    });
    reach = c.reach;
    gl.bindVertexArray(vao);
    grounded = [];
    for (const g of new Set(c.beds.flatMap((x) => (x.ground ? [x.ground.pass] : [])))) findLevels(c, g);
    key = c;
    lastUse = { notes: c.notes, recompiled };
    return lastUse;
  };
  // temporary textures for the passes that are not the last, by size, reused
  const pool = new Map<number, { t: WebGLTexture; fb: WebGLFramebuffer }[]>(); // by size; cleared when the land starts or stops naming a material
  const grab = (r: number, used: { t: WebGLTexture; fb: WebGLFramebuffer }[]) => {
    const free = pool.get(r) ?? [];
    pool.set(r, free);
    let e = free.pop();
    if (!e) {
      const t = made(gl.createTexture(), 'texture');
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, material ? gl.RGBA32F : gl.RG32F, r, r); // R the height, G its relief (the slope variance); with a material, B rock and A snow
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear);
      const fb = made(gl.createFramebuffer(), 'framebuffer');
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      complete(gl, 'levels');
      e = { t, fb };
    }
    used.push(e);
    return e;
  };
  /** the whole land over `ext` metres at `r` squared centred on `at`, into `fb`: the passes in order, each over the frame widened by what the filters look aside (a margin of real land) */
  const previews = new Map<number, WebGLFramebuffer>();
  const pass = (fb: WebGLFramebuffer, r: number, ext: number, at: [number, number], upTo = -1) => {
    const texel = ext / r;
    const want = Math.ceil(reach / texel) + (reach > 0 ? 6 : 0);
    const m = Math.min(want, r >> 2);
    if (m < want) cut.add(ext);
    const rp = r + 2 * m;
    const extp = texel * rp;
    const used: { t: WebGLTexture; fb: WebGLFramebuffer }[] = [];
    const outs: (WebGLTexture | null)[] = []; // each run's output (the last goes to `fb`, to nobody's read)
    runs.forEach((run, i) => {
      if (upTo >= 0 ? i > upTo || (i < upTo && run.level) : run.level) return; // the passes that find a trench's levels run only for them (`upTo`), over their own frame
      const last = upTo >= 0 ? i === upTo : run.final;
      gl.useProgram(run.prog);
      const size = last ? r : rp;
      const e = last ? null : grab(rp, used);
      outs[i] = e ? e.t : null;
      gl.bindFramebuffer(gl.FRAMEBUFFER, e ? e.fb : fb);
      gl.viewport(0, 0, size, size);
      run.reads.forEach((rd, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, outs[rd] ?? null);
        gl.uniform1i(run.loc(`t_${rd}`), unit);
      });
      run.scatters.forEach((id, k) => {
        const [tc, tb] = scTex.get(id) as WebGLTexture[];
        gl.activeTexture(gl.TEXTURE0 + run.reads.length + 2 * k);
        gl.bindTexture(gl.TEXTURE_2D, tc as WebGLTexture);
        gl.activeTexture(gl.TEXTURE0 + run.reads.length + 1 + 2 * k);
        gl.bindTexture(gl.TEXTURE_2D, tb as WebGLTexture);
      });
      run.beds.forEach((id, k) => {
        gl.activeTexture(gl.TEXTURE0 + run.reads.length + 2 * run.scatters.length + k);
        gl.bindTexture(gl.TEXTURE_2D, bedTex.get(id) as WebGLTexture);
      });
      gl.uniform2f(run.loc('uOrg'), at[0], at[1]);
      gl.uniform1f(run.loc('uExt'), last ? ext : extp);
      gl.uniform1f(run.loc('uRes'), size);
      gl.uniform1f(run.loc('footprint'), texel);
      gl.uniform3f(run.loc('uTF'), at[0], at[1], extp);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    for (const e of used) pool.get(rp)?.push(e);
  };
  /** the levels of the trenches that take the ground's, found by pass `p` (see `minProg`): bake the land before them over a frame that covers the course, then one running minimum into each bed's texture; read back once (a few hundred texels) for what stands on the CPU (the notes, the near water) */
  const findLevels = (c: Compiled, p: number) => {
    const beds = c.beds.filter((x) => x.ground?.pass === p);
    const first = beds[0] as Compiled['beds'][number];
    const count = (first.ground as { verts: number }).verts;
    let [x0, z0, x1, z1] = [1e30, 1e30, -1e30, -1e30];
    for (let i = 0; i < count; i++) {
      const x = first.data[4 * i] as number;
      const z = first.data[4 * i + 1] as number;
      [x0, z0, x1, z1] = [Math.min(x0, x), Math.min(z0, z), Math.max(x1, x), Math.max(z1, z)];
    }
    const at: [number, number] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const ext = Math.max(x1 - x0, z1 - z0) * 1.2 + 400; // the whole course, with room round it
    pass(lfb, LRES, ext, at, p);
    for (const bed of beds) {
      const posTex = made(gl.createTexture(), 'texture'); // the course's places, a copy to read while the bed's own texture is written
      gl.bindTexture(gl.TEXTURE_2D, posTex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, bed.w, bed.h);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, bed.w, bed.h, gl.RGBA, gl.FLOAT, bed.data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      const tex = bedTex.get(bed.n) as WebGLTexture;
      const fb = made(gl.createFramebuffer(), 'framebuffer');
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      complete(gl, "levels (a trench's levels)");
      gl.useProgram(minProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, posTex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, ltex);
      gl.uniform1i(minLoc('uBed'), 0);
      gl.uniform1i(minLoc('uLand'), 1);
      gl.uniform3f(minLoc('uFrame'), at[0], at[1], ext);
      gl.uniform1f(minLoc('uRes'), LRES);
      gl.uniform1i(minLoc('uN'), count);
      gl.viewport(0, 1, count, 1); // row 1 of the bed's texture
      gl.colorMask(true, false, false, false); // only `.x`, the level: the radius beside it stays
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.colorMask(true, true, true, true);
      const back = new Float32Array(4 * count);
      gl.readPixels(0, 1, count, 1, gl.RGBA, gl.FLOAT, back);
      const err = gl.getError();
      if (err !== gl.NO_ERROR) {
        const text = `a trench's ground levels could not be made or read: WebGL error ${err}`;
        problem(text);
        throw new Error(text);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fb);
      gl.deleteTexture(posTex);
      grounded.push({
        n: bed.n,
        count,
        tex,
        row0: bed.data.slice(0, 4 * count),
        levels: Float32Array.from({ length: count }, (_, i) => back[4 * i] as number),
      });
    }
  };
  /** a preview of a wide level (opts.preview of bake): the land baked at PREVIEW_RES squared and copied up to the level's own size, nearest, so everything that reads the level reads it as before, coarser; a later bake without the option makes it exact */
  const previewPass = (k: number, at: [number, number]) => {
    const { ext, res } = LEVELS[k] as (typeof LEVELS)[number];
    let p = previews.get(PREVIEW_RES);
    if (!p) {
      p = made(gl.createFramebuffer(), 'framebuffer');
      gl.bindFramebuffer(gl.FRAMEBUFFER, p);
      const t = made(gl.createTexture(), 'texture');
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, PREVIEW_RES, PREVIEW_RES);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, roughnessOf(PREVIEW_RES), 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      complete(gl, 'levels (preview)');
      previews.set(PREVIEW_RES, p);
    }
    pass(p, PREVIEW_RES, ext, at);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, p);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fbs[k] as WebGLFramebuffer);
    for (const a of [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]) {
      gl.readBuffer(a);
      gl.drawBuffers([0, 1].map((i) => (gl.COLOR_ATTACHMENT0 + i === a ? a : gl.NONE)));
      gl.blitFramebuffer(0, 0, PREVIEW_RES, PREVIEW_RES, 0, 0, res, res, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };
  /** a fine level (index < FINE): the level above, read at this level's texels, plus the tail's octaves that this footprint shows and the one above did not; the level above is baked already */
  const finePass = (k: number, at: [number, number]) => {
    const { ext, res } = LEVELS[k] as (typeof LEVELS)[number];
    const up = LEVELS[k + 1] as (typeof LEVELS)[number];
    if (!fine) throw new Error('levels: a fine level is baked before the land is compiled');
    gl.useProgram(fine.prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbs[k] as WebGLFramebuffer);
    gl.viewport(0, 0, res, res);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texs[k + 1] as WebGLTexture);
    gl.uniform1i(fine.loc('uPrev'), 0);
    gl.uniform2f(fine.loc('uOrg'), at[0], at[1]);
    gl.uniform1f(fine.loc('uExt'), ext);
    gl.uniform1f(fine.loc('uRes'), res);
    gl.uniform1f(fine.loc('uPExt'), up.ext);
    gl.uniform1f(fine.loc('uPRes'), up.res);
    gl.uniform1f(fine.loc('footprint'), ext / res);
    gl.uniform1f(fine.loc('footprintAbove'), up.ext / up.res);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, mat);
    gl.uniform1i(fine.loc('uMat'), 1);
    gl.uniform1f(fine.loc('uAbove'), k + 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  /** what the levels did to this land that its steps did not say: a margin cut short, a blur or ball narrower than a level's texel */
  const levelNotes = (): string[] => {
    const out: string[] = [];
    if (cut.size) {
      const ops = [...new Set(scales.map((s) => s.op))].join(', ');
      out.push(
        `levels: the margin for the neighbourhood steps (${ops}) is cut to a quarter of the level at ${[...cut].map((e) => `${e / 1000} km`).join(', ')}: their edges there are not exact`,
      );
    }
    return out;
  };
  return {
    /** the compiled land baked at 256 squared over `ext` metres centred on the origin, read back: heights, row by row */
    survey(land: Compiled, ext: number): { notes: string[]; h: Float32Array; res: number; ext: number } {
      const u = use(land);
      const h = new Float32Array(SURVEY * SURVEY);
      if (runs.length) {
        pass(sfb, SURVEY, ext, [0, 0]);
        gl.bindFramebuffer(gl.FRAMEBUFFER, sfb);
        // only the red is the height: read it alone (a quarter of the bytes) where the device offers RED/FLOAT for this target, else all four
        if (
          gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_FORMAT) === gl.RED &&
          gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE) === gl.FLOAT
        )
          gl.readPixels(0, 0, SURVEY, SURVEY, gl.RED, gl.FLOAT, h);
        else {
          const a = new Float32Array(SURVEY * SURVEY * 4);
          gl.readPixels(0, 0, SURVEY, SURVEY, gl.RGBA, gl.FLOAT, a);
          for (let i = 0; i < h.length; i++) h[i] = a[i * 4] as number;
        }
      }
      mark('survey');
      return { notes: [...u.notes, ...levelNotes()], h, res: SURVEY, ext };
    },
    /** bakes every level for this land round `at` (the eye); recompiles only when the land's structure changed. One wait at the end, so the mark is the whole stack's true time. */
    bake(land: Compiled, at: [number, number], opts?: { preview?: boolean }): { notes: string[]; recompiled: boolean } {
      const u = use(land);
      if (!runs.length) return u;
      org = at;
      for (let k = LEVELS.length - 1; k >= 0; k--) {
        const { ext, res } = LEVELS[k] as (typeof LEVELS)[number];
        if (k < FINE)
          finePass(k, at); // coarse to fine: each fine level reads the one above it
        else if (opts?.preview && res > PREVIEW_RES) previewPass(k, at);
        else pass(fbs[k] as WebGLFramebuffer, res, ext, at);
        toMaterial(k); // each level's relief goes to the material before the next finer reads it
      }
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, mat);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbs[0] as WebGLFramebuffer); // the wait: a read of the last level's heights
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, px);
      mark('levels');
      return { notes: [...u.notes, ...levelNotes()], recompiled: u.recompiled };
    },
    /** the finest level covering each point, bilinear on texel centres, of one channel (0 the height, 1 the water's level, 2 and 3 the flow's x and z); reads back only the texels asked for (one rectangle per level when the points are close, else 2 by 2 each) */
    sample(points: [number, number][], channel = 0): number[] {
      type Q = { n: number; i: number; j: number; fu: number; fv: number };
      const by: Q[][] = LEVELS.map(() => []);
      const out = points.map(() => 0);
      each: for (const [n, [x, z]] of points.entries()) {
        for (let k = 0; k < LEVELS.length; k++) {
          const { ext, res: r } = LEVELS[k] as (typeof LEVELS)[number];
          const u = ((x - org[0]) / ext + 0.5) * r - 0.5;
          const v = ((z - org[1]) / ext + 0.5) * r - 0.5;
          if (u < 0 || v < 0 || u > r - 1 || v > r - 1) continue;
          const i = Math.floor(u);
          const j = Math.floor(v);
          by[k]?.push({ n, i, j, fu: u - i, fv: v - j });
          continue each;
        }
      }
      const outside = points.length - by.reduce((s, qs) => s + qs.length, 0);
      if (outside > 0) note(`${outside} of ${points.length} points lie outside every level: their height is read as 0`);
      by.forEach((qs, k) => {
        if (!qs.length) return;
        const r = (LEVELS[k] as (typeof LEVELS)[number]).res;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbs[k] as WebGLFramebuffer);
        const read = (x0: number, y0: number, nw: number, nh: number) => {
          const a = new Float32Array(nw * nh * 4);
          gl.readPixels(x0, y0, nw, nh, gl.RGBA, gl.FLOAT, a);
          return (i: number, j: number) =>
            a[(Math.min(j, y0 + nh - 1) - y0) * nw * 4 + (Math.min(i, x0 + nw - 1) - x0) * 4 + channel] as number;
        };
        const i0 = Math.min(...qs.map((q) => q.i));
        const j0 = Math.min(...qs.map((q) => q.j));
        const w = Math.min(r - i0, Math.max(...qs.map((q) => q.i)) - i0 + 2);
        const h = Math.min(r - j0, Math.max(...qs.map((q) => q.j)) - j0 + 2);
        const whole = w * h <= 65536 ? read(i0, j0, w, h) : null;
        for (const q of qs) {
          const at = whole ?? read(q.i, q.j, Math.min(2, r - q.i), Math.min(2, r - q.j));
          out[q.n] =
            (at(q.i, q.j) * (1 - q.fu) + at(q.i + 1, q.j) * q.fu) * (1 - q.fv) +
            (at(q.i, q.j + 1) * (1 - q.fu) + at(q.i + 1, q.j + 1) * q.fu) * q.fv;
        }
      });
      return out;
    },
    textures: texs,
    /** the trenches that took the ground's level, as found for the land last set: their texture (row 0 x, z, width, depth; row 1 level, radius), vertices, and the levels read back */
    groundBeds: (): GroundBed[] => grounded,
    material: mat,
    bytes: () => LEVELS.reduce((s, l) => s + l.res * l.res * 16, 0),
    /** the material array's bytes (layers with mips), and the shared relief targets */
    materialBytes: () =>
      MAT * MAT * 4 * (4 / 3) * LEVELS.length + [...roughnesses.keys()].reduce((s, r) => s + r * r * 4, 0),
  };
}
