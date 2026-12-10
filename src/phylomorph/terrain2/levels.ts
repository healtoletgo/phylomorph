// The levels: the land baked round the eye, one pass per level into an R32F texture, each level wider than the last (metres, centred on the eye).
import { compile } from './land.ts';

export const LEVELS = [1000, 2000, 4000, 8000, 16000, 32000, 64000, 128000, 256000, 600000];
export const RES = [1024, 1024, 1024, 1024, 512, 512, 512, 256, 256, 256];
const VS = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

export type Levels = ReturnType<typeof createLevels>;
export function createLevels(gl: WebGL2RenderingContext, mark: (name: string) => void) {
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('float render targets are not available');
  const linear = gl.getExtension('OES_texture_float_linear') ? gl.LINEAR : gl.NEAREST; // a filter reading a baked step wants to blend texels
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
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); // read with texelFetch
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const fb = gl.createFramebuffer() as WebGLFramebuffer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    texs.push(t);
    fbs.push(fb);
  });
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type) as WebGLShader;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`land shader: ${gl.getShaderInfoLog(s)}`);
    return s;
  };
  const vs = sh(gl.VERTEX_SHADER, VS);
  const build = (glsl: string): WebGLProgram => {
    const p = gl.createProgram() as WebGLProgram;
    gl.attachShader(p, vs);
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
  const SURVEY = 256;
  const stext = gl.createTexture() as WebGLTexture;
  gl.bindTexture(gl.TEXTURE_2D, stext);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, SURVEY, SURVEY);
  const sfb = gl.createFramebuffer() as WebGLFramebuffer;
  gl.bindFramebuffer(gl.FRAMEBUFFER, sfb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, stext, 0);
  type Run = { prog: WebGLProgram; reads: number[]; final: boolean; loc: Record<string, WebGLUniformLocation | null> };
  let texts: string[] = [];
  let runs: Run[] = [];
  let reach = 0;
  const LOCS = ['uOrg', 'uExt', 'uRes', 'uPix', 'uTexel', 'uTF'];
  /** the compiled land as programs, one per pass (recompiled only when a pass's text changed); uniform values are set here */
  const use = (land: unknown): { notes: string[]; recompiled: boolean } => {
    const c = compile(land);
    const next = c.passes.map((p) => p.glsl);
    const recompiled = next.join('\u0000') !== texts.join('\u0000');
    if (recompiled) {
      runs = c.passes.map((p) => {
        const prog = build(p.glsl);
        const loc: Run['loc'] = {};
        for (const n of LOCS) loc[n] = gl.getUniformLocation(prog, n);
        p.reads.forEach((r) => {
          loc[`t_${r}`] = gl.getUniformLocation(prog, `t_${r}`);
        });
        return { prog, reads: p.reads, final: p.final, loc };
      });
      texts = next;
    }
    runs.forEach((r) => {
      gl.useProgram(r.prog);
      for (const [n, v] of c.uniforms) gl.uniform1fv(gl.getUniformLocation(r.prog, n), v);
    });
    reach = c.reach;
    gl.bindVertexArray(vao);
    return { notes: c.notes, recompiled };
  };
  // temporary textures for the passes that are not the last, by size, reused
  const pool = new Map<number, { t: WebGLTexture; fb: WebGLFramebuffer }[]>();
  const grab = (r: number, used: { t: WebGLTexture; fb: WebGLFramebuffer }[]) => {
    const free = pool.get(r) ?? [];
    pool.set(r, free);
    let e = free.pop();
    if (!e) {
      const t = gl.createTexture() as WebGLTexture;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, r, r);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear);
      const fb = gl.createFramebuffer() as WebGLFramebuffer;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      e = { t, fb };
    }
    used.push(e);
    return e;
  };
  /** the whole land over `ext` metres at `r` squared centred on `at`, into `fb`: the passes in order, each over the frame widened by what the filters look aside (a margin of real land) */
  const pass = (fb: WebGLFramebuffer, r: number, ext: number, at: [number, number]) => {
    const texel = ext / r;
    const m = Math.min(Math.ceil(reach / texel) + (reach > 0 ? 6 : 0), r >> 2);
    const rp = r + 2 * m;
    const extp = texel * rp;
    const used: { t: WebGLTexture; fb: WebGLFramebuffer }[] = [];
    const outs: WebGLTexture[] = [];
    runs.forEach((run, i) => {
      gl.useProgram(run.prog);
      const size = run.final ? r : rp;
      const e = run.final ? null : grab(rp, used);
      outs[i] = e ? e.t : (null as unknown as WebGLTexture);
      gl.bindFramebuffer(gl.FRAMEBUFFER, run.final ? fb : (e as { fb: WebGLFramebuffer }).fb);
      gl.viewport(0, 0, size, size);
      run.reads.forEach((rd, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, outs[rd] as WebGLTexture);
        gl.uniform1i(run.loc[`t_${rd}`] ?? null, unit);
      });
      gl.uniform2f(run.loc['uOrg'] ?? null, at[0], at[1]);
      gl.uniform1f(run.loc['uExt'] ?? null, run.final ? ext : extp);
      gl.uniform1f(run.loc['uRes'] ?? null, size);
      gl.uniform1f(run.loc['uPix'] ?? null, texel / 2);
      gl.uniform1f(run.loc['uTexel'] ?? null, texel);
      gl.uniform3f(run.loc['uTF'] ?? null, at[0], at[1], extp);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    for (const e of used) pool.get(rp)?.push(e);
  };
  return {
    /** the compiled land baked at 256 squared over `ext` metres centred on the origin, read back: heights, row by row */
    survey(land: unknown, ext: number): { notes: string[]; h: Float32Array; res: number; ext: number } {
      const u = use(land);
      const a = new Float32Array(SURVEY * SURVEY * 4);
      if (runs.length) {
        pass(sfb, SURVEY, ext, [0, 0]);
        gl.bindFramebuffer(gl.FRAMEBUFFER, sfb);
        gl.readPixels(0, 0, SURVEY, SURVEY, gl.RGBA, gl.FLOAT, a);
      }
      mark('survey');
      const h = new Float32Array(SURVEY * SURVEY);
      for (let i = 0; i < h.length; i++) h[i] = a[i * 4] as number;
      return { notes: u.notes, h, res: SURVEY, ext };
    },
    /** bakes every level for this land round `at`; recompiles only when the land's structure changed. Returns the notes. */
    bake(land: unknown, at: [number, number]): { notes: string[]; recompiled: boolean } {
      const u = use(land);
      if (!runs.length) return u;
      org = at;
      cpu = [];
      LEVELS.forEach((ext, k) => {
        const r = RES[k] as number;
        pass(fbs[k] as WebGLFramebuffer, r, ext, at);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbs[k] as WebGLFramebuffer);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, px); // waits for the pass, so the mark is its true time
        mark(`level ${k}`);
      });
      return u;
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
    textures: texs,
    bytes: () => RES.reduce((s, r) => s + r * r * 4, 0),
  };
}
