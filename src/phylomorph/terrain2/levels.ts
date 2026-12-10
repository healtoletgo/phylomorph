// The levels: the land baked round the eye, one pass per level into an R32F texture, each level wider than the last (metres, centred on the eye).
import { compile } from './land.ts';

export const LEVELS = [1000, 2000, 4000, 8000, 16000, 32000, 64000, 128000, 256000, 600000];
export const RES = [1024, 1024, 1024, 1024, 512, 512, 512, 256, 256, 256];
const VS = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

export type Levels = ReturnType<typeof createLevels>;
export function createLevels(gl: WebGL2RenderingContext, mark: (name: string) => void) {
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('float render targets are not available');
  let text = '';
  let prog: WebGLProgram | null = null;
  const texs: WebGLTexture[] = [];
  const fbs: WebGLFramebuffer[] = [];
  let cpu: (Float32Array | null)[] = [];
  let org: [number, number] = [0, 0];
  const vao = gl.createVertexArray();
  LEVELS.forEach((_, k) => {
    const t = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, t);
    const r = RES[k] ?? 256;
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, r, r);
    const fb = gl.createFramebuffer() as WebGLFramebuffer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    texs.push(t);
    fbs.push(fb);
  });
  const build = (glsl: string): WebGLProgram => {
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type) as WebGLShader;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`land shader: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl.createProgram() as WebGLProgram;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(
      p,
      sh(
        gl.FRAGMENT_SHADER,
        `#version 300 es\nprecision highp float; precision highp int;\nuniform vec2 uOrg; uniform float uExt, uRes; out vec4 o;\n${glsl}\nvoid main() { vec2 xz = (gl_FragCoord.xy / uRes - 0.5) * uExt + uOrg; o = vec4(land(xz), 0.0, 0.0, 1.0); }`,
      ),
    );
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`land program: ${gl.getProgramInfoLog(p)}`);
    return p;
  };
  const px = new Float32Array(4);
  return {
    /** bakes every level for this land round `at`; recompiles only when the land's structure changed. Returns the notes. */
    bake(land: unknown, at: [number, number]): { notes: string[]; recompiled: boolean } {
      const c = compile(land);
      const recompiled = c.glsl !== text;
      if (recompiled) {
        prog = build(c.glsl);
        text = c.glsl;
      }
      if (!prog) return { notes: c.notes, recompiled };
      org = at;
      cpu = [];
      gl.useProgram(prog);
      for (const [n, v] of c.uniforms) gl.uniform1fv(gl.getUniformLocation(prog, n), v);
      gl.bindVertexArray(vao);
      LEVELS.forEach((ext, k) => {
        const r = RES[k] ?? 256;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbs[k] as WebGLFramebuffer);
        gl.viewport(0, 0, r, r);
        gl.uniform2f(gl.getUniformLocation(prog as WebGLProgram, 'uOrg'), at[0], at[1]);
        gl.uniform1f(gl.getUniformLocation(prog as WebGLProgram, 'uExt'), ext);
        gl.uniform1f(gl.getUniformLocation(prog as WebGLProgram, 'uRes'), r);
        gl.uniform1f(gl.getUniformLocation(prog as WebGLProgram, 'uPix'), ext / r / 2);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, px); // waits for the pass, so the mark is its true time
        mark(`level ${k}`);
      });
      return { notes: c.notes, recompiled };
    },
    /** the finest level covering each point, bilinear on texel centres (a level is read back once, when first asked) */
    sample(points: [number, number][]): number[] {
      return points.map(([x, z]) => {
        for (let k = 0; k < LEVELS.length; k++) {
          const ext = LEVELS[k] as number;
          const r = RES[k] as number;
          const u = ((x - org[0]) / ext + 0.5) * r - 0.5;
          const v = ((z - org[1]) / ext + 0.5) * r - 0.5;
          if (u < 0 || v < 0 || u > r - 1 || v > r - 1) continue;
          let a = cpu[k];
          if (!a) {
            a = new Float32Array(r * r * 4);
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbs[k] as WebGLFramebuffer);
            gl.readPixels(0, 0, r, r, gl.RGBA, gl.FLOAT, a);
            cpu[k] = a;
          }
          const i = Math.floor(u);
          const j = Math.floor(v);
          const fu = u - i;
          const fv = v - j;
          const at = (ii: number, jj: number) => a[(Math.min(jj, r - 1) * r + Math.min(ii, r - 1)) * 4] as number;
          return (
            (at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fv) +
            (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fv
          );
        }
        return 0;
      });
    },
    org: () => org,
    bytes: () => RES.reduce((s, r) => s + r * r * 4, 0),
  };
}
