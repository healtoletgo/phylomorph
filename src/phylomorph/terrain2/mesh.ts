// The land's mesh: log-polar rings round the eye out to a fixed radius, the angular density halving in bands as the rings widen.
// Nothing is stored per vertex: the vertex shader places each from its index and reads its height from the level stack.

import { locations, program } from './gl.ts';
import frag from './land.frag.glsl';
import vert from './land.vert.glsl';
import { LEVELS } from './levels.ts';

export const R_MAX = 300000; // the visible radius, metres: fixed
const NA = 384; // segments round in the first band
const EDGES = [3000, 15000, 75000]; // where a band hands over to the next (half the segments)

type V3 = [number, number, number];
type Band = { n: number; nb: number; il: number; rs: number; q: number; first: number; count: number };

const header = (bake: boolean) => {
  const f = (a: number[]) => a.map((v) => v.toFixed(1)).join(', ');
  const texel = LEVELS.map((_, k) => `  if (k == ${k}) return texelFetch(uL[${k}], p, 0).x;`).join('\n');
  const defs = `#define BAKE
const float EXT[10] = float[10](${f(LEVELS.map((l) => l.ext))});
const float RES[10] = float[10](${f(LEVELS.map((l) => l.res))});
uniform sampler2D uL[10];
float texel(int k, ivec2 p) {
${texel}
  return 0.0;
}
`;
  return `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${bake ? defs : ''}`;
};

export function createMesh(gl: WebGL2RenderingContext, textures: WebGLTexture[]) {
  const bands: Band[] = [];
  const idx: number[] = [];
  let start = 0;
  for (let b = 0, n = NA; ; b++, n >>= 1) {
    const last = b >= EDGES.length;
    const edge = last ? R_MAX : (EDGES[b] as number);
    const q = 1 + (2 * Math.PI) / n;
    const il = b === 0 ? Math.round(n / (2 * Math.PI)) : 0;
    const rs = b === 0 ? il : start;
    const nb = il + Math.ceil(Math.log(edge / rs) / Math.log(q));
    const first = idx.length;
    for (let ri = 0; ri < nb + 2; ri++)
      for (let j = 0; j < n; j++) {
        const a = ri * n + j;
        const c = ri * n + ((j + 1) % n);
        idx.push(a, a + n, c, c, a + n, c + n);
      }
    bands.push({ n, nb, il, rs, q, first, count: idx.length - first });
    start = rs * q ** (nb - il);
    if (last) break;
  }
  const tris = idx.length / 3;
  const fragOf = (bake: boolean) => header(bake) + (bake ? 'void main() {}' : frag);
  const prog = program(gl, header(false) + vert, fragOf(false), 'land');
  const baker = program(gl, header(true) + vert, fragOf(true), 'bake', ['bHN']);
  const u = locations(gl, prog);
  const ub = locations(gl, baker);
  const verts = bands.map((b) => (b.nb + 3) * b.n);
  const offs = verts.map((_, i) => verts.slice(0, i).reduce((x, y) => x + y, 0) * 16); // bytes
  const store = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, store);
  gl.bufferData(gl.ARRAY_BUFFER, verts.reduce((x, y) => x + y, 0) * 16, gl.STATIC_COPY);
  const tf = gl.createTransformFeedback();
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);

  const bandUniforms = (at: (n: string) => WebGLUniformLocation | null, b: Band) => {
    gl.uniform1i(at('uN'), b.n);
    gl.uniform1i(at('uNb'), b.nb);
    gl.uniform1f(at('uIL'), b.il);
    gl.uniform1f(at('uRs'), b.rs);
    gl.uniform1f(at('uQ'), b.q);
    gl.uniform1f(at('uFpk'), (2 * Math.PI) / b.n);
    gl.uniform1f(at('uRmax'), R_MAX);
  };

  return {
    tris,
    /** once per world: every vertex's height and normal from the level stack (centred on `org`, the eye) into a buffer */
    bake(org: [number, number]) {
      gl.bindVertexArray(null); // the store is a feedback target here: no attribute may read it
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); // no level is a render target while the stack is read
      gl.useProgram(baker);
      textures.forEach((t, k) => {
        gl.activeTexture(gl.TEXTURE0 + k);
        gl.bindTexture(gl.TEXTURE_2D, t);
      });
      gl.uniform1iv(ub('uL[0]'), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      gl.uniform2f(ub('uOrg'), org[0], org[1]);
      gl.enable(gl.RASTERIZER_DISCARD);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf);
      bands.forEach((b, i) => {
        bandUniforms(ub, b);
        gl.bindBufferRange(gl.TRANSFORM_FEEDBACK_BUFFER, 0, store, offs[i] as number, (verts[i] as number) * 16);
        gl.beginTransformFeedback(gl.POINTS);
        gl.drawArrays(gl.POINTS, 0, verts[i] as number);
        gl.endTransformFeedback();
      });
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
      gl.disable(gl.RASTERIZER_DISCARD);
    },
    /** draws the baked land from the eye's height `eyeY` looking by `view` (degrees) */
    draw(eyeY: number, view: { yaw: number; pitch: number; fov: number }, w: number, hgt: number) {
      const yaw = (view.yaw * Math.PI) / 180;
      const pit = (view.pitch * Math.PI) / 180;
      const fwd: V3 = [Math.sin(yaw) * Math.cos(pit), Math.sin(pit), -Math.cos(yaw) * Math.cos(pit)];
      const right: V3 = [Math.cos(yaw), 0, Math.sin(yaw)];
      const up: V3 = [
        right[1] * fwd[2] - right[2] * fwd[1],
        right[2] * fwd[0] - right[0] * fwd[2],
        right[0] * fwd[1] - right[1] * fwd[0],
      ];
      const tn = Math.tan((view.fov * Math.PI) / 360);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, hgt);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.clearDepth(1);
      gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.uniform1f(u('uEyeY'), eyeY);
      gl.uniform3fv(u('uRight'), right);
      gl.uniform3fv(u('uUp'), up);
      gl.uniform3fv(u('uFwd'), fwd);
      gl.uniform2f(u('uScale'), hgt / w / tn, 1 / tn);
      gl.uniform1f(u('uFc'), 2 / Math.log2(R_MAX * 1.5 + 1));
      gl.bindBuffer(gl.ARRAY_BUFFER, store);
      gl.enableVertexAttribArray(0);
      bands.forEach((b, i) => {
        gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, offs[i] as number);
        bandUniforms(u, b);
        gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_INT, b.first * 4);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.bindVertexArray(null);
    },
  };
}
