// The levels: the land baked round the eye, one pass per level into an R32F texture, each level wider than the last (metres, centred on the eye).

import { FULLSCREEN, floatLinear, locations, made, program } from './gl.ts';
import { compile, type Scale } from './land.ts';
import type { Land } from './language.ts';
import { complete, note, problem } from './problems.ts';
import { COPY_W } from './scatter.ts';

/** the stack: each level `ext` metres wide (centred on the eye) at `res` texels a side */
export const LEVELS = [
  { ext: 1000, res: 1024 },
  { ext: 2000, res: 1024 },
  { ext: 4000, res: 1024 },
  { ext: 8000, res: 1024 },
  { ext: 16000, res: 512 },
  { ext: 32000, res: 512 },
  { ext: 64000, res: 512 },
  { ext: 128000, res: 256 },
  { ext: 256000, res: 256 },
  { ext: 600000, res: 256 },
];

export type Levels = ReturnType<typeof createLevels>;
export function createLevels(gl: WebGL2RenderingContext, mark: (name: string) => void) {
  if (!gl.getExtension('EXT_color_buffer_float')) {
    problem('this device cannot draw to float textures (EXT_color_buffer_float): the land cannot be baked');
    throw new Error('float render targets are not available');
  }
  gl.getExtension('EXT_color_buffer_half_float');
  const linear = floatLinear(gl);
  const texs: WebGLTexture[] = [];
  const fbs: WebGLFramebuffer[] = [];
  let org: [number, number] = [0, 0];
  const vao = gl.createVertexArray();
  LEVELS.forEach(({ res: r }) => {
    const t = made(gl.createTexture(), 'texture');
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, r, r);
    // read with texelFetch by the bake, and by the shade with clamped edges and, where the card allows, bilinear (`linear`)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = made(gl.createFramebuffer(), 'framebuffer');
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    complete(gl, 'levels');
    texs.push(t);
    fbs.push(fb);
  });
  const build = (glsl: string): WebGLProgram =>
    program(
      gl,
      FULLSCREEN,
      `#version 300 es\nprecision highp float; precision highp int;\nuniform vec2 uOrg; uniform float uExt, uRes; out vec4 o;\n${glsl}\nvoid main() { vec2 xz = (gl_FragCoord.xy / uRes - 0.5) * uExt + uOrg; o = vec4(land(xz), 0.0, 0.0, 1.0); }`,
      'land',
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
  type Run = {
    prog: WebGLProgram;
    reads: number[];
    uniforms: number;
    scatters: number[];
    final: boolean;
    loc: (n: string) => WebGLUniformLocation | null;
  };
  let texts: string[] = [];
  let runs: Run[] = [];
  let reach = 0;
  let scTex = new Map<number, WebGLTexture[]>(); // a scatter's textures: its copies, its bins
  let key = '';
  let scales: Scale[] = [];
  let lastUse: { notes: string[]; recompiled: boolean } = { notes: [], recompiled: false };
  const cut = new Set<number>(); // the levels whose margin was cut, for this land
  /** the compiled land as programs, one per pass (recompiled only when a pass's text changed; the same land twice is compiled once); uniform values are set here */
  const use = (land: Land): { notes: string[]; recompiled: boolean } => {
    const k = JSON.stringify(land);
    if (k === key) return { notes: lastUse.notes, recompiled: false };
    const c = compile(land);
    scales = c.scales;
    cut.clear();
    const next = c.passes.map((p) => p.glsl);
    const recompiled = next.join('\u0000') !== texts.join('\u0000');
    if (recompiled) {
      for (const r of runs) gl.deleteProgram(r.prog); // the replaced programs go
      runs = c.passes.map((p) => {
        const prog = build(p.glsl);
        return {
          prog,
          reads: p.reads,
          scatters: p.scatters,
          final: p.final,
          uniforms: p.uniforms,
          loc: locations(gl, prog),
        };
      });
      texts = next;
    }
    for (const ts of scTex.values()) for (const t of ts) gl.deleteTexture(t);
    scTex = new Map();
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
    runs.forEach((r) => {
      gl.useProgram(r.prog);
      for (const [n, v] of c.uniforms.slice(0, r.uniforms)) gl.uniform1fv(r.loc(n), v); // only those it declares
      r.scatters.forEach((id, i) => {
        const x = c.scatters.find((y) => y.n === id);
        if (!x) throw new Error(`levels: a pass reads scatter ${id}, which the compiler did not make`);
        gl.uniform1i(r.loc(`sct_${id}`), 8 + 2 * i);
        gl.uniform1i(r.loc(`scb_${id}`), 9 + 2 * i);
        gl.uniform4f(r.loc(`uSc_${id}`), ...x.geom);
        gl.uniform2f(r.loc(`uScG_${id}`), x.gx, x.gz);
      });
    });
    reach = c.reach;
    gl.bindVertexArray(vao);
    key = k;
    lastUse = { notes: c.notes, recompiled };
    return lastUse;
  };
  // temporary textures for the passes that are not the last, by size, reused
  const pool = new Map<number, { t: WebGLTexture; fb: WebGLFramebuffer }[]>();
  const grab = (r: number, used: { t: WebGLTexture; fb: WebGLFramebuffer }[]) => {
    const free = pool.get(r) ?? [];
    pool.set(r, free);
    let e = free.pop();
    if (!e) {
      const t = made(gl.createTexture(), 'texture');
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, r, r);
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
  const pass = (fb: WebGLFramebuffer, r: number, ext: number, at: [number, number]) => {
    const texel = ext / r;
    const want = Math.ceil(reach / texel) + (reach > 0 ? 6 : 0);
    const m = Math.min(want, r >> 2);
    if (m < want) cut.add(ext);
    const rp = r + 2 * m;
    const extp = texel * rp;
    const used: { t: WebGLTexture; fb: WebGLFramebuffer }[] = [];
    const outs: (WebGLTexture | null)[] = []; // each run's output (the last goes to `fb`, to nobody's read)
    runs.forEach((run, i) => {
      gl.useProgram(run.prog);
      const size = run.final ? r : rp;
      const e = run.final ? null : grab(rp, used);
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
        gl.activeTexture(gl.TEXTURE8 + 2 * k);
        gl.bindTexture(gl.TEXTURE_2D, tc as WebGLTexture);
        gl.activeTexture(gl.TEXTURE9 + 2 * k);
        gl.bindTexture(gl.TEXTURE_2D, tb as WebGLTexture);
      });
      gl.uniform2f(run.loc('uOrg'), at[0], at[1]);
      gl.uniform1f(run.loc('uExt'), run.final ? ext : extp);
      gl.uniform1f(run.loc('uRes'), size);
      gl.uniform1f(run.loc('uPix'), texel / 2);
      gl.uniform1f(run.loc('uTexel'), texel);
      gl.uniform3f(run.loc('uTF'), at[0], at[1], extp);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    for (const e of used) pool.get(rp)?.push(e);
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
    for (const s of scales) {
      const wide = LEVELS.filter((l) => s.m < l.ext / l.res);
      if (wide.length)
        out.push(
          `${s.op} of ${s.m} m is narrower than a texel at ${wide.length} of ${LEVELS.length} levels (from ${wide[0]?.ext} m wide): widened to the texel there`,
        );
    }
    return out;
  };
  return {
    /** the compiled land baked at 256 squared over `ext` metres centred on the origin, read back: heights, row by row */
    survey(land: Land, ext: number): { notes: string[]; h: Float32Array; res: number; ext: number } {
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
    bake(land: Land, at: [number, number]): { notes: string[]; recompiled: boolean } {
      const u = use(land);
      if (!runs.length) return u;
      org = at;
      LEVELS.forEach(({ ext, res }, k) => {
        pass(fbs[k] as WebGLFramebuffer, res, ext, at);
      });
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, px);
      mark('levels');
      return { notes: [...u.notes, ...levelNotes()], recompiled: u.recompiled };
    },
    /** the finest level covering each point, bilinear on texel centres; reads back only the texels asked for (one rectangle per level when the points are close, else 2 by 2 each) */
    sample(points: [number, number][]): number[] {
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
            a[(Math.min(j, y0 + nh - 1) - y0) * nw * 4 + (Math.min(i, x0 + nw - 1) - x0) * 4] as number;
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
    bytes: () => LEVELS.reduce((s, l) => s + l.res * l.res * 4, 0),
  };
}
