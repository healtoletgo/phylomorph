import { gpuHold } from './gpumem.ts';
// WebGL plumbing for the spine: every call that can fail is checked,
// and failures go up as errors with their words (the page's
// boundary puts them in the messages log). One uniform block per frame (the frame block),
// a texture registry (no hand-numbered units).

export interface Prog {
  readonly gl: WebGL2RenderingContext;
  readonly program: WebGLProgram;
  readonly label: string;
  readonly samplers: readonly { loc: WebGLUniformLocation; name: string; target: number }[];
}

/** ms spent waiting for programs to compile and link since the page opened (a browser that has kept them is quick) */
export let compileMs = 0;

/** a program whose compile and link have begun: the browser works on several at once, if none is asked for yet */
export interface Started {
  readonly gl: WebGL2RenderingContext;
  readonly program: WebGLProgram;
  readonly label: string;
  readonly stages: readonly { shader: WebGLShader; kind: 'vertex' | 'fragment'; text: string }[];
}
export function startProgram(gl: WebGL2RenderingContext, label: string, vs: string, fs: string): Started {
  const p = gl.createProgram();
  if (!p) throw new Error(`${label}: gl.createProgram returned null (context lost?)`);
  const stages = (
    [
      ['vertex', gl.VERTEX_SHADER, vs],
      ['fragment', gl.FRAGMENT_SHADER, fs],
    ] as const
  ).map(([kind, type, text]) => {
    const s = gl.createShader(type);
    if (!s) throw new Error(`${label}: gl.createShader returned null (context lost?)`);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    gl.attachShader(p, s);
    return { shader: s, kind, text };
  });
  gl.linkProgram(p);
  return { gl, program: p, label, stages };
}
/** whether it can be finished without waiting (a browser that cannot say so says yes: finishing it then waits) */
export function programDone(s: Started): boolean {
  const ask = s.gl.getExtension('KHR_parallel_shader_compile');
  return !ask || s.gl.isContextLost() || Boolean(s.gl.getProgramParameter(s.program, ask.COMPLETION_STATUS_KHR));
}
/** the program, waited for if it must be; one that failed is an error with the compiler's words and the line */
export function finishProgram(started: Started): Prog {
  const { gl, program: p, label, stages } = started;
  const t0 = performance.now();
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    for (const { shader, kind, text } of stages) {
      if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) continue;
      const log = gl.getShaderInfoLog(shader) ?? '(no info log)';
      // the first failing line, with its text, so the report says where
      const at = /ERROR: \d+:(\d+)/.exec(log)?.[1];
      const line = at ? `\n  line ${at}: ${text.split('\n')[Number(at) - 1]?.trim()}` : '';
      throw new Error(`${label}: the ${kind} shader did not compile:\n${log}${line}`);
    }
    throw new Error(`${label}: the program did not link:\n${gl.getProgramInfoLog(p) ?? '(no info log)'}`);
  }
  for (const { shader } of stages) gl.deleteShader(shader);
  compileMs += performance.now() - t0;
  (p as unknown as { label: string }).label = label; // the cost harness names its draws by this
  const block = gl.getUniformBlockIndex(p, 'Frame');
  // a program that does not read the frame block has none
  if (block !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, block, 0);
  const samplers: { loc: WebGLUniformLocation; name: string; target: number }[] = [];
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < n; i++) {
    const u = gl.getActiveUniform(p, i);
    const target =
      u?.type === gl.SAMPLER_2D
        ? gl.TEXTURE_2D
        : u?.type === gl.SAMPLER_CUBE
          ? gl.TEXTURE_CUBE_MAP
          : u?.type === gl.SAMPLER_2D_ARRAY
            ? gl.TEXTURE_2D_ARRAY
            : 0;
    if (u && target) {
      const loc = gl.getUniformLocation(p, u.name);
      if (!loc) throw new Error(`${label}: sampler ${u.name} has no location`);
      samplers.push({ loc, name: u.name, target });
    }
  }
  return { gl, program: p, label, samplers };
}
export const program = (gl: WebGL2RenderingContext, label: string, vs: string, fs: string): Prog =>
  finishProgram(startProgram(gl, label, vs, fs));

/**
 * The texture registry: a texture has a name; a program's samplers are the names it reads;
 * units are assigned here, never by hand.
 */
export class Textures {
  private readonly textures = new Map<string, WebGLTexture>();
  private readonly max: number;
  private readonly gl: WebGL2RenderingContext;
  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    // a program's two stages together (at least 32); each stage's own limit (at least 16) is the linker's to refuse
    this.max = gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) as number;
  }
  set(name: string, t: WebGLTexture): void {
    this.textures.set(name, t);
  }
  get(name: string): WebGLTexture {
    const t = this.textures.get(name);
    if (!t) throw new Error(`no texture is registered as "${name}"`);
    return t;
  }
  /** whether a texture is registered under some name (the frame may read it) */
  holds(t: WebGLTexture): boolean {
    for (const v of this.textures.values()) if (v === t) return true;
    return false;
  }
  /**
   * Bind every texture the program reads and point its samplers at them:
   * a program's samplers take the units in turn, so the world may hold many more textures than there are units
   * (a world with several passes ran out at 17 when units were the world's) while each program reads few. */
  use(p: Prog): void {
    const gl = this.gl;
    gl.useProgram(p.program);
    if (p.samplers.length > this.max)
      throw new Error(`${p.label}: reads ${p.samplers.length} textures, and there are ${this.max} texture units`);
    for (const [unit, { loc, name, target }] of p.samplers.entries()) {
      const t = this.textures.get(name);
      if (!t) throw new Error(`${p.label}: reads texture "${name}", which nothing registered`);
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(target, t);
      gl.uniform1i(loc, unit);
    }
  }
}

/**
 * The frame block: everything that is one value for the whole drawn frame.
 * One definition makes both the GLSL and the layout.
 */
export const FRAME_FIELDS = [
  ['mat4', 'viewProj'],
  ['vec4', 'eye'], // xyz camera position
  ['vec4', 'origin'], // xz: the grid's centre (the eye's place on the ground); y: ground height there; w: time (s)
  ['vec4', 'sun'], // xyz: direction to the one light (sun and moon summed); w: exposure
  ['vec4', 'grid'], // r0, du, NU, NT
  ['vec4', 'view'], // x: radians per pixel, at the density detail is chosen at
  ['vec4', 'camF'], // the view's forward
  ['vec4', 'matter'], // x: the index of the ground's matter in the constants texture; y: the river's, or -1
  ['vec4', 'sea'], // x: the sea's level (eye datum); yzw: the ocean's colour (display-encoded)
  // the sea's roughness and transmission, a river's transmission, the ripples' lives so far (a second each, wrapped)
  ['vec4', 'seaFeel'],
  // rgb: the one light's radiance (linear, cloud-dimmed, 0 with no body up); w: the air's extinction a metre
  ['vec4', 'light'],
  // the sun and the moon as the sky draws them, for the water's mirror: the way to each (unit), its disc's falloff
  // (exp(-angle^2 w)), and its disc's light (linear, what the clouds let through, none once it has set)
  ['vec4', 'river'], // a river's water: its colour (display-encoded) and roughness
  // the swell (waters.ts): xy the way it goes, zw its two trains' phases (wrapped)
  ['vec4', 'swell'],
  // the opening's fog: x whether there is any, y how much of its texture shows, z its age (s), w how far its clearing
  // has come (s, shaders.ts clearingAt)
  ['vec4', 'fog'],
  // the loading screen's colour (sRGB, as the page has it), which the fog's own comes in from; w: 0, there was none
  ['vec4', 'fogFrom'],
  ['vec4', 'sunAt'],
  ['vec4', 'sunSeen'],
  ['vec4', 'moonAt'],
  ['vec4', 'moonSeen'],
  // x: the cloud cover; y: the eye's height above the sea (haze's uEyeY); z: the wind, 0 to 1; w: the rain
  ['vec4', 'weather'],
  // the one wind (wind.ts): x the mean speed (m/s); yz the direction it blows toward; w the gust amount
  ['vec4', 'wind'],
  // the whole cells and the fraction the gusts' octaves (x, y, z) and the veer's drift (w) have been carried: exact
  // in double precision on the CPU (wind.ts, gustRows)
  ['vec4', 'gustInt'],
  ['vec4', 'gustFrac'],
  // x: the world's number: the wind's and the water's noise are streams of it (hash.ts)
  ['vec4', 'world'],
  // the rocks in the constants texture: x the index of the first, y how many (twelve constants each); z, w:
  // the meadow's blade height, lowest and highest
  ['vec4', 'stand'],
  ['vec4', 'whitewater'], // x: first stroke constant; y: number of strokes
  // x: the meadow's number; y: 1 when its volume is switched off (the benchmark's stages, Spine.off);
  // z: 1 when its undergrowth is pictures (strips.ts); w: how far it is grown, 0 to 1 (populations.ts meadowGrown)
  ['vec4', 'meadow'],
  // the clouds' shadow map: its centre (x, z), how much it counts (0: none), and the mean share of the light these
  // clouds let through
  ['vec4', 'clouds'],
  ['vec4', 'glow'], // rgb: the night's own light from overhead, added to the sky's (linear; 0 by day);
  // w: how far the eye sees by night, 0 to 1
  ['vec4', 'flowers'], // x: how far the wildflowers are grown, 0 to 1 (populations.ts)
] as const;
export type FrameField = (typeof FRAME_FIELDS)[number][1];
export const FRAME_GLSL = `layout(std140) uniform Frame {\n${FRAME_FIELDS.map(([t, n]) => `  ${t} fr_${n};`).join(
  '\n',
)}\n};\n`;
const FRAME_OFFSET = (() => {
  let at = 0;
  const m = new Map<FrameField, number>();
  for (const [t, n] of FRAME_FIELDS) {
    m.set(n, at);
    at += t === 'mat4' ? 16 : 4;
  }
  return { at, m };
})();

export class FrameBlock {
  readonly data = new Float32Array(FRAME_OFFSET.at);
  private readonly buffer: WebGLBuffer;
  private readonly gl: WebGL2RenderingContext;
  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    const b = gl.createBuffer();
    if (!b) throw new Error('frame block: gl.createBuffer returned null (context lost?)');
    this.buffer = b;
    gpuHold('other', b, this.data.byteLength);
    gl.bindBuffer(gl.UNIFORM_BUFFER, b);
    gl.bufferData(gl.UNIFORM_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, b);
  }
  set(name: FrameField, v: ArrayLike<number>): void {
    const at = FRAME_OFFSET.m.get(name);
    if (at === undefined) throw new Error(`frame block has no field ${name}`);
    this.data.set(v, at);
  }
  /** Once per drawn frame. */
  upload(): void {
    this.gl.bindBuffer(this.gl.UNIFORM_BUFFER, this.buffer);
    this.gl.bufferSubData(this.gl.UNIFORM_BUFFER, 0, this.data);
  }
}

export function checkFramebuffer(gl: WebGL2RenderingContext, what: string): void {
  const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (s !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`${what}: framebuffer incomplete (status 0x${s.toString(16)})`);
}
export function checkError(gl: WebGL2RenderingContext, what: string): void {
  const e = gl.getError();
  if (e !== gl.NO_ERROR) throw new Error(`${what}: WebGL error 0x${e.toString(16)}`);
}

// ---- small matrices (column-major) ----
export function perspective(fovy: number, aspect: number, near: number, far: number): number[] {
  const f = 1 / Math.tan(fovy / 2);
  const nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
export function lookAlong(eye: number[], fwd: number[], right: number[], up: number[]): number[] {
  const d = (a: number[], b: number[]) =>
    (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0);
  const [rx = 0, ry = 0, rz = 0] = right;
  const [ux = 0, uy = 0, uz = 0] = up;
  const [fx = 0, fy = 0, fz = 0] = fwd;
  return [rx, ux, -fx, 0, ry, uy, -fy, 0, rz, uz, -fz, 0, -d(right, eye), -d(up, eye), d(fwd, eye), 1];
}
export function mul(a: number[], b: number[]): number[] {
  const o: number[] = new Array(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += (a[k * 4 + r] ?? 0) * (b[c * 4 + k] ?? 0);
      o[c * 4 + r] = s;
    }
  return o;
}
