// The shade: per level, the sun's cast shadow, the cavity and the surface normal (x, z) baked in one pass that reads the level's heights,
// into one RGBA8 texture with mips (r, g: normal x, z; b: shadow; a: cavity; the signed ones as v * 0.5 + 0.5, undone where it is read: mesh.ts). Redone when the world or the sun changes.

import { locations, program } from './gl.ts';
import { LEVELS } from './levels.ts';
import { complete } from './problems.ts';

const R_EARTH = 6371000;
const VS = `#version 300 es
void main() { gl_Position = vec4(float((gl_VertexID & 1) << 2) - 1.0, float((gl_VertexID & 2) << 1) - 1.0, 0.0, 1.0); }`;
// shadow and cavity are the first terrain page's SHADE_FS as written; the normal is the land's slope over a texel, tilted by the Earth's curve
const FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uH; uniform float uSize, uRes; uniform vec3 uSun; out vec4 o;
float H(vec2 uv) { return textureLod(uH, uv, 0.0).x; }
void main() {
  vec2 vUV = gl_FragCoord.xy / uRes;
  float py = H(vUV), res = uRes;
  vec2 d2 = normalize(uSun.xz);
  float slope = uSun.y / length(uSun.xz), vis = 1.0, t = 2.0 / res;
  for (int k = 0; k < 40; k++) {
    vec2 p = vUV + d2 * t;
    if (max(abs(p.x - 0.5), abs(p.y - 0.5)) > 0.5) break;
    float above = py + slope * t * uSize + 2.0 - H(p);
    vis = min(vis, clamp(above / (t * uSize * 0.25) + 0.5, 0.0, 1.0));
    if (vis <= 0.0) break;
    t *= 1.12;
  }
  float r = 6.0 / res, sum = 0.0;
  for (int k = 0; k < 8; k++) { float a = float(k) * 0.785398; sum += H(vUV + r * vec2(cos(a), sin(a))); }
  float cav = clamp((py - sum / 8.0) / (r * uSize * 0.6), -1.0, 1.0);
  float e = uSize / res, s = 1.0 / res;
  vec2 rel = (vUV - 0.5) * uSize;
  float hx = (H(vUV + vec2(s, 0.0)) - H(vUV - vec2(s, 0.0))) / (2.0 * e) - rel.x / ${R_EARTH}.0;
  float hz = (H(vUV + vec2(0.0, s)) - H(vUV - vec2(0.0, s))) / (2.0 * e) - rel.y / ${R_EARTH}.0;
  vec3 n = normalize(vec3(-hx, 1.0, -hz));
  o = vec4(n.x * 0.5 + 0.5, n.z * 0.5 + 0.5, vis, cav * 0.5 + 0.5);
}`;

const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
/** a level's shade resolution, chosen once at load: the level's own, but on a touch device (memory) half of it for levels 1-3, whose texels are 2-16 m */
export const shadeRes = (k: number): number =>
  (LEVELS[k] as { res: number }).res >> (touch && k >= 1 && k <= 3 ? 1 : 0);

export function createShade(gl: WebGL2RenderingContext, heights: WebGLTexture[]) {
  const prog = program(gl, VS, FS, 'shade');
  const u = locations(gl, prog);
  const linear = gl.getExtension('OES_texture_float_linear') ? gl.LINEAR : gl.NEAREST;
  const vao = gl.createVertexArray();
  const textures: WebGLTexture[] = [];
  const fbs: WebGLFramebuffer[] = [];
  let bytes = 0;
  LEVELS.forEach((_, k) => {
    const res = shadeRes(k);
    const mips = Math.log2(res) + 1;
    const t = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, mips, gl.RGBA8, res, res);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer() as WebGLFramebuffer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    complete(gl, 'shade level');
    const h = heights[k] as WebGLTexture; // read by the pass with clamped edges and, where the card allows, bilinear
    gl.bindTexture(gl.TEXTURE_2D, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    textures.push(t);
    fbs.push(fb);
    bytes += res * res * 4 * (4 / 3);
  });
  return {
    textures,
    bytes: () => bytes,
    /** every level's shade for the sun `dir` (toward the sun, the land's axes), from the heights as they are now */
    bake(dir: [number, number, number]) {
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.uniform3f(u('uSun'), dir[0], dir[1], dir[2]);
      gl.uniform1i(u('uH'), 0);
      gl.activeTexture(gl.TEXTURE0);
      LEVELS.forEach(({ ext }, k) => {
        const res = shadeRes(k);
        gl.bindTexture(gl.TEXTURE_2D, heights[k] as WebGLTexture);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbs[k] as WebGLFramebuffer);
        gl.viewport(0, 0, res, res);
        gl.uniform1f(u('uSize'), ext);
        gl.uniform1f(u('uRes'), res);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindTexture(gl.TEXTURE_2D, textures[k] as WebGLTexture);
        gl.generateMipmap(gl.TEXTURE_2D);
      });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindVertexArray(null);
    },
  };
}
