// Vendored from Terrain's gl.ts (Terrain's sky, ported unchanged so Landfall owns its sky;
// since 2026-12-15 the only copy: Terrain's pages import it).
// The one shader builder and the uniform-location cache.

import { limit, problem } from './problems.ts';

/** a GL object, or an error naming what could not be made (the `create` calls give null when the context is lost) */
export function made<T>(x: T | null, what: string): T {
  if (x === null) throw new Error(`could not make a ${what}: the graphics context may be lost`);
  return x;
}

/** the vertex shader of a full-screen triangle (no buffers: draw 3 vertices) */
export const FULLSCREEN = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

/**
 * the filter a float texture is read with (a baked step wants to blend texels):
 * linear where the device can, else nearest, said once
 */
export function floatLinear(gl: WebGL2RenderingContext): number {
  if (gl.getExtension('OES_texture_float_linear')) return gl.LINEAR;
  limit('no OES_texture_float_linear: float textures are read nearest (levels, shade)');
  return gl.NEAREST;
}

/** each program's name, for the notes about it */
const names = new WeakMap<WebGLProgram, string>();

/** compiles and links a program; `feedback` names the varyings a transform feedback captures (interleaved) */
export function program(
  gl: WebGL2RenderingContext,
  vs: string,
  fs: string,
  name: string,
  feedback?: string[],
): WebGLProgram {
  const b = build(gl, vs, fs, name, feedback);
  if (!waitLinked(gl, b)) throw new Error(`${name}: ${b.error}`);
  return b.prog;
}

/** a program being built: the compiler may still be at work (see `linked`) */
export type Building = {
  prog: WebGLProgram;
  vs: WebGLShader;
  fs: WebGLShader;
  name: string;
  error: string;
  state: 'building' | 'linked' | 'failed';
};

/** starts a program's compile and link and returns at once; ask `linked` until it says */
export function build(gl: WebGL2RenderingContext, vs: string, fs: string, name: string, feedback?: string[]): Building {
  const sh = (type: number, src: string) => {
    const s = made(gl.createShader(type), 'shader');
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = made(gl.createProgram(), 'program');
  names.set(prog, name);
  (prog as WebGLProgram & { label?: string }).label = name; // (scripts/frame-cost.ts groups the GPU's time by it)
  const b: Building = {
    prog,
    vs: sh(gl.VERTEX_SHADER, vs),
    fs: sh(gl.FRAGMENT_SHADER, fs),
    name,
    error: '',
    state: 'building',
  };
  gl.attachShader(b.prog, b.vs);
  gl.attachShader(b.prog, b.fs);
  if (feedback)
    gl.transformFeedbackVaryings(b.prog, feedback, feedback.length > 1 ? gl.SEPARATE_ATTRIBS : gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(b.prog);
  return b;
}

/** true once linked, false once failed (the problem is recorded, once), null while the compiler works */
export function linked(gl: WebGL2RenderingContext, b: Building): boolean | null {
  if (b.state !== 'building') return b.state === 'linked';
  const par = gl.getExtension('KHR_parallel_shader_compile');
  if (par && !gl.getProgramParameter(b.prog, par.COMPLETION_STATUS_KHR)) return null;
  return finish(gl, b);
}

/** whether a program has come, not waiting for it; one that failed is an error, as `program` makes it */
export function arrived(gl: WebGL2RenderingContext, b: Building): boolean {
  const is = linked(gl, b);
  if (is === false) throw new Error(`${b.name}: ${b.error}`);
  return is === true;
}

/** `linked`, waiting for the compiler: true or false, never null */
export function waitLinked(gl: WebGL2RenderingContext, b: Building): boolean {
  return b.state === 'building' ? finish(gl, b) : b.state === 'linked';
}

/** the compiler is done: the program's state, and the problem recorded if it failed */
function finish(gl: WebGL2RenderingContext, b: Building): boolean {
  // the compiler's first message, and the source line it names (an error at 0:751 is no help without the text)
  const line = (log: string | null, sh?: WebGLShader) => {
    const first = (log ?? '').split('\n')[0] ?? '';
    const at = /^ERROR: \d+:(\d+)/.exec(first);
    const src = sh && at ? gl.getShaderSource(sh)?.split('\n')[Number(at[1]) - 1] : undefined;
    return src === undefined ? first : `${first} [${src.trim()}]`;
  };
  if (gl.getProgramParameter(b.prog, gl.LINK_STATUS)) {
    b.state = 'linked';
  } else {
    b.state = 'failed';
    const bad = !gl.getShaderParameter(b.vs, gl.COMPILE_STATUS)
      ? `shader: ${line(gl.getShaderInfoLog(b.vs), b.vs)}`
      : !gl.getShaderParameter(b.fs, gl.COMPILE_STATUS)
        ? `shader: ${line(gl.getShaderInfoLog(b.fs), b.fs)}`
        : `program: ${line(gl.getProgramInfoLog(b.prog))}`;
    b.error = `${b.name} ${bad}`;
    problem(b.error);
  }
  gl.deleteShader(b.vs);
  gl.deleteShader(b.fs);
  return b.state === 'linked';
}

/**
 * a program's uniform locations, each asked of the driver once. `n` or else any of `or` (a uniform a variant may
 * rename, as the sky's
 * tiers). None there is no fault when the source mentions one of the names (the compiler removed it as unused,
 * or a variant made it a
 * constant); when the source mentions none, the name is misspelt and sets nothing: an error. */
export function locations(gl: WebGL2RenderingContext, p: WebGLProgram) {
  const m = new Map<string, WebGLUniformLocation | null>();
  let src: string | null = null; // the program's source, read once, on the first name it lacks
  const mentions = (n: string) => {
    src ??= (gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderSource(s) ?? '').join('\n');
    return new RegExp(`\\b${n.replace(/\[.*$/, '').replace(/[.$]/g, '\\$&')}\\b`).test(src);
  };
  return (n: string, ...or: string[]) => {
    const key = or.length ? [n, ...or].join('|') : n;
    if (!m.has(key)) {
      let at: WebGLUniformLocation | null = null;
      for (const x of [n, ...or]) at ??= gl.getUniformLocation(p, x);
      m.set(key, at);
      if (!at && ![n, ...or].some(mentions))
        problem(`program ${names.get(p) ?? '?'}: no uniform ${n} in its source (a misspelt name: it sets nothing)`);
    }
    return m.get(key) ?? null;
  };
}
