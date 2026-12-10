// The land's mesh: log-polar rings round the eye out to a fixed radius, the angular density halving in bands as the rings widen.
// Nothing is stored per vertex: the vertex shader places each from its index and reads its height from the level stack.

import { FC, type Frame, R_MAX } from './frame.ts';
import { locations, program } from './gl.ts';
import haze from './haze.glsl';
import frag from './land.frag.glsl';
import vert from './land.vert.glsl';
import { LEVELS } from './levels.ts';
import { shadeRes } from './shade.ts';
import { basics, noise, stars } from './sky/shader.ts';
import waterFrag from './water.frag.glsl';

/** the bands: segments round, and the radius where it hands over to the next. The cell is a fixed share of its distance (2 pi / n) from INNER out; the first band is thin and starts at the eye */
const BANDS = [
  { n: 192, edge: 61 },
  { n: 384, edge: 3000 },
  { n: 192, edge: 15000 },
  { n: 96, edge: 75000 },
  { n: 48, edge: R_MAX },
];
const INNER = 0.25; // metres: the first ring from the eye's own point
const NL = LEVELS.length;
/** the sky's light and cube: the two units after the levels' (16 are guaranteed) */
const AMB = NL;
const CUBE = NL + 1;

type Band = { n: number; nb: number; il: number; rs: number; q: number; first: number; count: number };

/** the head of every program that reads the level stack (or, baking, writes it): `bake` the vertex bake, `fragment` the surface's, `water` its sea variant */
export const header = (bake: boolean, fragment = false, water = false) => {
  const f = (a: number[]) => a.map((v) => v.toFixed(1)).join(', ');
  const pick = (name: string, how: string) =>
    `${how} ${name}(int k, ${bake ? 'ivec2 p' : 'vec2 uv, float lod'}) {\n${LEVELS.map((_, k) => `  if (k == ${k}) return ${bake ? `texelFetch(uL[${k}], p, 0).x` : `textureLod(uS[${k}], uv, lod) * vec4(2.0, 2.0, 1.0, 2.0) - vec4(1.0, 1.0, 0.0, 1.0)`};`).join('\n')}\n  return ${how}(0.0);\n}\n`;
  const defs = `${bake ? '#define BAKE\n' : ''}${water ? '#define WATER\n' : ''}#define NL ${NL}
const float EXT[NL] = float[NL](${f(LEVELS.map((l) => l.ext))});
const float SRES[NL] = float[NL](${f(LEVELS.map((_, k) => shadeRes(k)))});
const float RES[NL] = float[NL](${f(LEVELS.map((l) => l.res))});
uniform sampler2D ${bake ? 'uL' : 'uS'}[NL];
${bake ? pick('texel', 'float') : fragment ? pick('lv', 'vec4') : ''}`;
  return `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${defs}`;
};

/** what the land and sea read of the sky's textures */
export type SkyTextures = {
  ambient: WebGLTexture;
  cube: WebGLTexture;
  noise: WebGLTexture;
  stars: WebGLTexture | null;
  starCam: number[];
  horizon: number[];
};

export function createMesh(gl: WebGL2RenderingContext, textures: WebGLTexture[], shade: WebGLTexture[]) {
  const bands: Band[] = [];
  const idx: number[] = [];
  let start = 0;
  BANDS.forEach(({ n, edge }, b) => {
    const q = 1 + (2 * Math.PI) / n;
    const il = b === 0 ? 1 : 0; // the first band's first ring is the eye's own point
    const rs = b === 0 ? INNER : start;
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
  });
  const tris = idx.length / 3;
  const prog = program(gl, header(false) + vert, header(false, true) + haze + frag, 'land');
  const wprog = program(
    gl,
    header(false, false, true) + vert,
    header(false, true, true) + haze + basics + noise + stars + waterFrag,
    'water',
  );
  const uw = locations(gl, wprog);
  const baker = program(gl, header(true) + vert, `${header(true)}void main() {}`, 'bake', ['bH']);
  const u = locations(gl, prog);
  const ub = locations(gl, baker);
  const verts = bands.map((b) => (b.nb + 3) * b.n);
  const offs = verts.map((_, i) => verts.slice(0, i).reduce((x, y) => x + y, 0) * 4); // bytes
  const store = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, store);
  gl.bufferData(gl.ARRAY_BUFFER, verts.reduce((x, y) => x + y, 0) * 4, gl.STATIC_COPY);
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
  };
  // what never changes after the link is set once: the sampler units, the ring radius and the log depth's constant
  const UNITS = LEVELS.map((_, k) => k);
  gl.useProgram(baker);
  gl.uniform1iv(ub('uL[0]'), UNITS);
  gl.uniform1f(ub('uRmax'), R_MAX);
  gl.useProgram(prog);
  gl.uniform1iv(u('uS[0]'), UNITS);
  gl.uniform1i(u('uAmb'), AMB);
  gl.uniform1i(u('uCube'), CUBE);
  gl.uniform1f(u('uRmax'), R_MAX);
  gl.uniform1f(u('uFc'), FC);
  gl.useProgram(wprog);
  gl.uniform1i(uw('uAmb'), AMB);
  gl.uniform1i(uw('uCube'), CUBE);
  gl.uniform1i(uw('u_noise'), 12);
  gl.uniform1i(uw('uStars'), 13);
  gl.uniform1f(uw('uRmax'), R_MAX);
  gl.uniform1f(uw('uFc'), FC);

  const airUniforms = (at: (n: string) => WebGLUniformLocation | null, f: Frame) => {
    gl.uniform1f(at('uVis'), f.vis);
    gl.uniform1f(at('uFogK'), f.fogK);
    gl.uniform1f(at('uT'), f.t);
    gl.uniform1f(at('uThunder'), f.thunder);
    gl.uniform1f(at('uSeedL'), f.seedLight);
  };

  let centre: [number, number] = [0, 0]; // the rings' and the levels' centre: under the eye, or from Above where it looks
  return {
    tris,
    /** the vertex store and the index buffer, in bytes */
    bytes: () => verts.reduce((x, y) => x + y, 0) * 4 + idx.length * 4,
    /** once per world, and from Above again where the view looks: every vertex's height from the level stack (centred on `org`) into a buffer */
    bake(org: [number, number]) {
      centre = [org[0], org[1]];
      gl.bindVertexArray(null); // the store is a feedback target here: no attribute may read it
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); // no level is a render target while the stack is read
      gl.useProgram(baker);
      textures.forEach((t, k) => {
        gl.activeTexture(gl.TEXTURE0 + k);
        gl.bindTexture(gl.TEXTURE_2D, t);
      });
      gl.uniform2f(ub('uOrg'), org[0], org[1]);
      gl.enable(gl.RASTERIZER_DISCARD);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf);
      bands.forEach((b, i) => {
        bandUniforms(ub, b);
        gl.bindBufferRange(gl.TRANSFORM_FEEDBACK_BUFFER, 0, store, offs[i] as number, (verts[i] as number) * 4);
        gl.beginTransformFeedback(gl.POINTS);
        gl.drawArrays(gl.POINTS, 0, verts[i] as number);
        gl.endTransformFeedback();
      });
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
      gl.disable(gl.RASTERIZER_DISCARD);
    },
    /** draws the baked land and the sea after it into the bound target, as the frame sees them: the caller picks the target and lays rain and veil after */
    draw(f: Frame, skyTex: SkyTextures) {
      const { right, up, fwd, light } = f;
      const eyeY = f.eye[1];
      const org = f.eye; // x and z are read below
      gl.disable(gl.BLEND); // the pass sets its own state in full: the sky before it leaves none of ours
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.SCISSOR_TEST);
      gl.colorMask(true, true, true, true);
      gl.depthMask(true);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.clearDepth(1);
      gl.clear(gl.DEPTH_BUFFER_BIT); // the colour is the sky's
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      shade.forEach((t, k) => {
        gl.activeTexture(gl.TEXTURE0 + k);
        gl.bindTexture(gl.TEXTURE_2D, t);
      });
      gl.uniform2f(u('uOrg'), centre[0], centre[1]);
      gl.uniform2f(u('uEyeXZ'), org[0], org[2]);
      gl.uniform3fv(u('uSun'), light.dir);
      gl.uniform3fv(u('uSunCol'), light.sun);
      gl.activeTexture(gl.TEXTURE0 + AMB);
      gl.bindTexture(gl.TEXTURE_2D, skyTex.ambient);
      gl.activeTexture(gl.TEXTURE0 + CUBE);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex.cube);
      gl.activeTexture(gl.TEXTURE0);
      airUniforms(u, f);
      gl.uniform1f(u('uEyeY'), eyeY);
      gl.uniform1f(u('uSea'), f.sea);
      gl.uniform3fv(u('uRight'), right);
      gl.uniform3fv(u('uUp'), up);
      gl.uniform3fv(u('uFwd'), fwd);
      gl.uniform2f(u('uScale'), f.scale[0], f.scale[1]);
      gl.bindBuffer(gl.ARRAY_BUFFER, store);
      gl.enableVertexAttribArray(0);
      bands.forEach((b, i) => {
        gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, offs[i] as number);
        bandUniforms(u, b);
        gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_INT, b.first * 4);
      });
      // the sea after the land, the same rings flat at its level (no depth offset: at a grazing angle it would push the far water behind the land)
      gl.useProgram(wprog);
      gl.uniform3fv(uw('uSun'), light.dir);
      gl.uniform3fv(uw('uSunCol'), light.sun);
      gl.uniform2f(uw('uOrg'), centre[0], centre[1]);
      gl.uniform2f(uw('uEyeXZ'), org[0], org[2]);
      gl.activeTexture(gl.TEXTURE12);
      gl.bindTexture(gl.TEXTURE_2D, skyTex.noise);
      gl.activeTexture(gl.TEXTURE13);
      gl.bindTexture(gl.TEXTURE_2D, skyTex.stars);
      gl.uniform4fv(uw('uStarCam'), skyTex.starCam);
      gl.uniformMatrix3fv(uw('u_toEq'), false, skyTex.horizon); // the sky's turn: the water's stars and band in the celestial frame
      gl.activeTexture(gl.TEXTURE0);
      airUniforms(uw, f);
      gl.uniform1f(uw('uEyeY'), eyeY);
      gl.uniform1f(uw('uSea'), f.sea);
      gl.uniform3fv(uw('uRight'), right);
      gl.uniform3fv(uw('uUp'), up);
      gl.uniform3fv(uw('uFwd'), fwd);
      gl.uniform2f(uw('uScale'), f.scale[0], f.scale[1]);
      gl.uniform1f(uw('uPxAng'), f.px);
      gl.uniform1f(uw('u_t'), f.t);
      gl.uniform1f(uw('u_wind'), f.wind);
      gl.uniform1f(uw('u_cover'), f.cover);
      gl.uniform1f(uw('u_bortle'), f.bortle);
      gl.uniform1f(uw('u_milkyWay'), f.milkyWay);
      gl.uniform1f(uw('u_starF'), f.starF);
      gl.uniform1f(uw('u_day'), f.day);
      gl.uniform1f(uw('u_sunVis'), f.sunVis);
      gl.uniform1f(uw('u_rain'), f.rain);
      bands.forEach((b, i) => {
        gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, offs[i] as number);
        bandUniforms(uw, b);
        gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_INT, b.first * 4);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.bindVertexArray(null);
    },
  };
}
