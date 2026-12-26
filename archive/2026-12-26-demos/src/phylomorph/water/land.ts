// The lab's environment is a land in Terrain's own language (terrain/language.ts), compiled by Terrain's own compile() (terrain/land.ts) and baked here
// into a bed texture: R the bed's height (m), GBA the coverage of rock, snow and grass (soil the rest). Terrain's baker (levels.ts) is welded to its page
// (messages toast, level pyramid), so this is the same glue in a few lines: the passes in order, each over the frame widened by what a filter looks aside.
// No new shape words: a wall is a `path` in a `union`, a rock a `cone`, a beach a tilted `flat`.

import { compile } from '../terrain/land.ts';
import type { Land } from '../terrain/language.ts';

/** a compiled and linked program, or an error naming it and the compiler's words */
export function makeProgram(gl: WebGL2RenderingContext, vs: string, fs: string, name: string): WebGLProgram {
  const mk = (type: number, src: string, kind: string) => {
    const s = gl.createShader(type);
    if (!s) throw new Error(`${name}: could not make a ${kind} shader (the graphics context may be lost)`);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw new Error(`${name} ${kind} shader did not compile: ${gl.getShaderInfoLog(s)}`);
    return s;
  };
  const p = gl.createProgram();
  if (!p) throw new Error(`${name}: could not make a program`);
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs, 'vertex'));
  gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs, 'fragment'));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name} did not link: ${gl.getProgramInfoLog(p)}`);
  return p;
}

const FULL = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

export type Bed = { texture: WebGLTexture; size: number; extent: number; notes: string[] };

/** a baker of lands over a square `extent` m (centred on the land's middle) at `size` texels a side */
export function bedBaker(gl: WebGL2RenderingContext, size: number, extent: number, report: (m: string) => void) {
  const texture = gl.createTexture();
  const fbo = gl.createFramebuffer();
  if (!texture || !fbo) throw new Error('could not make the bed texture');
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, size, size, 0, gl.RGBA, gl.FLOAT, null);
  for (const [k, v] of [
    [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
    [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const)
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (st !== gl.FRAMEBUFFER_COMPLETE)
    throw new Error(`the ${size} x ${size} bed framebuffer is incomplete (0x${st.toString(16)})`);
  const temps: { t: WebGLTexture; fb: WebGLFramebuffer }[] = [];
  const grab = (n: number): { t: WebGLTexture; fb: WebGLFramebuffer } => {
    const t = gl.createTexture();
    const fb = gl.createFramebuffer();
    if (!t || !fb) throw new Error('could not make a temporary texture');
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, n, n, 0, gl.RGBA, gl.FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    temps.push({ t, fb });
    return { t, fb };
  };
  const vao = gl.createVertexArray();

  /** bakes `land` into the bed texture; the compile's notes (what the language said it could not do) go to `report` */
  function bake(land: Land): Bed {
    const c = compile(land, extent / size, 200);
    for (const n of c.notes) report(`land: ${n}`);
    if (c.scatters.length)
      throw new Error('the water lab does not bake a scatter (a land of copies); use cones and paths');
    // a path of beds (course.ts) is a small texture its pass samples: made for this bake, dropped after it
    const bedTex = new Map<number, WebGLTexture>();
    for (const x of c.beds) {
      const t = gl.createTexture();
      if (!t) throw new Error('could not make a bed texture for a path of river beds');
      gl.getError(); // clear what came before, so what follows is the upload's
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, x.w, x.h, 0, gl.RGBA, gl.FLOAT, x.data);
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
        [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ] as const)
        gl.texParameteri(gl.TEXTURE_2D, k, v);
      const err = gl.getError();
      if (err !== gl.NO_ERROR)
        throw new Error(`the beds' texture (${x.w} x ${x.h}, RGBA32F) could not be made: WebGL error ${err}`);
      bedTex.set(x.n, t);
    }
    const texel = extent / size;
    const want = Math.ceil(c.reach / texel) + (c.reach > 0 ? 6 : 0);
    const m = Math.min(want, size >> 2);
    if (m < want)
      report(`land: a filter looks ${Math.round(c.reach)} m aside; the lab's margin is ${Math.round(m * texel)} m`);
    const rp = size + 2 * m;
    const extp = texel * rp;
    for (const e of temps.splice(0)) {
      gl.deleteTexture(e.t);
      gl.deleteFramebuffer(e.fb);
    }
    const named = c.material;
    const outs: (WebGLTexture | null)[] = [];
    gl.bindVertexArray(vao);
    gl.disable(gl.DEPTH_TEST);
    c.passes.forEach((p, i) => {
      const body = `uniform vec2 uOrg; uniform float uExt, uRes; layout(location = 0) out vec4 o;\n${p.glsl}\nvoid main() { vec2 xz = (gl_FragCoord.xy / uRes - 0.5) * uExt + uOrg; gXZ = xz; gRelief = 0.0;${named ? ' gMP = xz; gMat = vec3(0.0);' : ''} float h = land(xz);${named ? ' vec3 m = clamp(gMat, 0.0, 1.0);' : ' vec3 m = vec3(0.0);'} ${
        p.final
          ? 'o = vec4(h, m);'
          : 'o = vec4(h, gRelief, m.x, floor(m.y * 4095.0 + 0.5) * 4096.0 + floor(m.z * 4095.0 + 0.5));'
      } }`;
      const prog = makeProgram(
        gl,
        FULL,
        `#version 300 es\nprecision highp float; precision highp int;\n${body}`,
        `land pass ${i}`,
      );
      gl.useProgram(prog);
      for (const [n, v] of c.uniforms.slice(0, p.uniforms)) gl.uniform1fv(gl.getUniformLocation(prog, n), v);
      const sz = p.final ? size : rp;
      const e = p.final ? null : grab(rp);
      outs[i] = e ? e.t : null;
      gl.bindFramebuffer(gl.FRAMEBUFFER, e ? e.fb : fbo);
      gl.viewport(0, 0, sz, sz);
      p.reads.forEach((rd, unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, outs[rd] ?? null);
        gl.uniform1i(gl.getUniformLocation(prog, `t_${rd}`), unit);
      });
      (p.beds ?? []).forEach((id, k) => {
        gl.activeTexture(gl.TEXTURE0 + p.reads.length + k);
        gl.bindTexture(gl.TEXTURE_2D, bedTex.get(id) as WebGLTexture);
        gl.uniform1i(gl.getUniformLocation(prog, `bd_${id}`), p.reads.length + k);
      });
      gl.uniform2f(gl.getUniformLocation(prog, 'uOrg'), 0, 0);
      gl.uniform1f(gl.getUniformLocation(prog, 'uExt'), p.final ? extent : extp);
      gl.uniform1f(gl.getUniformLocation(prog, 'uRes'), sz);
      gl.uniform1f(gl.getUniformLocation(prog, 'footprint'), texel);
      gl.uniform3f(gl.getUniformLocation(prog, 'uTF'), 0, 0, extp);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.deleteProgram(prog);
    });
    gl.activeTexture(gl.TEXTURE0);
    for (const t of bedTex.values()) gl.deleteTexture(t);
    return { texture, size, extent, notes: c.notes };
  }
  return { bake, texture };
}
