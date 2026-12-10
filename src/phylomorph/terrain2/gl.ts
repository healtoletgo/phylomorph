// The one shader builder and the uniform-location cache.

import { note, problem } from './problems.ts';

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
  if (!linked(gl, b, true)) throw new Error(`${name}: ${b.error}`);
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
    const s = gl.createShader(type) as WebGLShader;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram() as WebGLProgram;
  names.set(prog, name);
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
  if (feedback) gl.transformFeedbackVaryings(b.prog, feedback, gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(b.prog);
  return b;
}

/** true once linked, false once failed (the problem is recorded, once), null while the compiler works (never, with `wait`) */
export function linked(gl: WebGL2RenderingContext, b: Building, wait = false): boolean | null {
  if (b.state !== 'building') return b.state === 'linked';
  const par = gl.getExtension('KHR_parallel_shader_compile');
  if (!wait && par && !gl.getProgramParameter(b.prog, par.COMPLETION_STATUS_KHR)) return null;
  const line = (log: string | null) => (log ?? '').split('\n')[0];
  if (gl.getProgramParameter(b.prog, gl.LINK_STATUS)) {
    b.state = 'linked';
  } else {
    b.state = 'failed';
    const bad = !gl.getShaderParameter(b.vs, gl.COMPILE_STATUS)
      ? `shader: ${line(gl.getShaderInfoLog(b.vs))}`
      : !gl.getShaderParameter(b.fs, gl.COMPILE_STATUS)
        ? `shader: ${line(gl.getShaderInfoLog(b.fs))}`
        : `program: ${line(gl.getProgramInfoLog(b.prog))}`;
    b.error = `${b.name} ${bad}`;
    problem(b.error);
  }
  gl.deleteShader(b.vs);
  gl.deleteShader(b.fs);
  return b.state === 'linked';
}

/** a program's uniform locations, each asked of the driver once; a name the program lacks is noted once (the compiler removes a uniform nothing reads, so a note, not an error) */
export function locations(gl: WebGL2RenderingContext, p: WebGLProgram) {
  const m = new Map<string, WebGLUniformLocation | null>();
  return (n: string) => {
    if (!m.has(n)) {
      const at = gl.getUniformLocation(p, n);
      m.set(n, at);
      if (!at) note(`program ${names.get(p) ?? '?'}: no uniform ${n} (removed by the compiler, or misspelt)`);
    }
    return m.get(n) ?? null;
  };
}
