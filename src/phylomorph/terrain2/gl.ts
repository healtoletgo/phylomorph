// The one shader builder and the uniform-location cache.

import { problem } from './problems.ts';

/** compiles and links a program; `feedback` names the varyings a transform feedback captures (interleaved) */
export function program(
  gl: WebGL2RenderingContext,
  vs: string,
  fs: string,
  name: string,
  feedback?: string[],
): WebGLProgram {
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type) as WebGLShader;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const m = `${name} shader: ${(gl.getShaderInfoLog(s) ?? '').split('\n')[0]}`;
      problem(m);
      throw new Error(m);
    }
    return s;
  };
  const p = gl.createProgram() as WebGLProgram;
  gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
  if (feedback) gl.transformFeedbackVaryings(p, feedback, gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const m = `${name} program: ${(gl.getProgramInfoLog(p) ?? '').split('\n')[0]}`;
    problem(m);
    throw new Error(m);
  }
  return p;
}

/** a program's uniform locations, each asked of the driver once */
export function locations(gl: WebGL2RenderingContext, p: WebGLProgram) {
  const m = new Map<string, WebGLUniformLocation | null>();
  return (n: string) => {
    if (!m.has(n)) m.set(n, gl.getUniformLocation(p, n));
    return m.get(n) ?? null;
  };
}
