// The land's mesh: log-polar rings round the eye out to a fixed radius, the angular density halving in bands as the rings widen.
// Nothing is stored per vertex: the vertex shader places each from its index and reads its height from the level stack.

import frag from './land.frag.glsl';
import vert from './land.vert.glsl';
import { LEVELS, RES } from './levels.ts';

export const R_MAX = 300000; // the visible radius, metres: fixed
const NA = 384; // segments round in the first band
const EDGES = [3000, 15000, 75000]; // where a band hands over to the next (half the segments)

type V3 = [number, number, number];
type Band = { n: number; nb: number; il: number; rs: number; q: number; first: number; count: number };

const header = () => {
  const f = (a: number[]) => a.map((v) => v.toFixed(1)).join(', ');
  const texel = LEVELS.map((_, k) => `  if (k == ${k}) return texelFetch(uL[${k}], p, 0).x;`).join('\n');
  return `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const float EXT[10] = float[10](${f(LEVELS)});
const float RES[10] = float[10](${f(RES)});
`.concat(
    '#ifdef VERTEX\n',
    `uniform sampler2D uL[10];\nfloat texel(int k, ivec2 p) {\n${texel}\n  return 0.0;\n}\n#endif\n`,
  );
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
    if (last || n >> 1 < 96) break;
  }
  const tris = idx.length / 3;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type) as WebGLShader;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`mesh shader: ${gl.getShaderInfoLog(s)}`);
    return s;
  };
  const h = header();
  const prog = gl.createProgram() as WebGLProgram;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, h.replace('#ifdef VERTEX', '#if 1') + vert));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, h.replace('#ifdef VERTEX', '#if 0') + frag));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`mesh program: ${gl.getProgramInfoLog(prog)}`);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  return {
    tris,
    /** draws the land from `eye` (x, y, z) looking by `view` (degrees); the levels are centred on `org` */
    draw(
      eye: [number, number, number],
      view: { yaw: number; pitch: number; fov: number },
      org: [number, number],
      w: number,
      hgt: number,
    ) {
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
      textures.forEach((t, k) => {
        gl.activeTexture(gl.TEXTURE0 + k);
        gl.bindTexture(gl.TEXTURE_2D, t);
      });
      gl.uniform1iv(u('uL[0]'), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      gl.uniform2f(u('uOrg'), org[0], org[1]);
      gl.uniform2f(u('uMid'), eye[0], eye[2]);
      gl.uniform1f(u('uEyeY'), eye[1]);
      gl.uniform1f(u('uRmax'), R_MAX);
      gl.uniform3fv(u('uRight'), right);
      gl.uniform3fv(u('uUp'), up);
      gl.uniform3fv(u('uFwd'), fwd);
      gl.uniform2f(u('uScale'), hgt / w / tn, 1 / tn);
      gl.uniform1f(u('uFc'), 2 / Math.log2(R_MAX * 1.5 + 1));
      for (const b of bands) {
        gl.uniform1i(u('uN'), b.n);
        gl.uniform1i(u('uNb'), b.nb);
        gl.uniform1f(u('uIL'), b.il);
        gl.uniform1f(u('uRs'), b.rs);
        gl.uniform1f(u('uQ'), b.q);
        gl.uniform1f(u('uFpk'), (2 * Math.PI) / b.n);
        gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_INT, b.first * 4);
      }
      gl.bindVertexArray(null);
    },
  };
}
