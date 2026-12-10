// The shade: per level, the sun's cast shadow, the cavity and the surface normal (x, z) baked in one pass that reads the level's heights,
// into one RGBA8 texture with mips (r, g: normal x, z; b: shadow; a: cavity; the signed ones as v * 0.5 + 0.5, undone where it is read: mesh.ts). Redone when the world or the sun changes.

import { FULLSCREEN, locations, made, program } from './gl.ts';
import { LEVELS } from './levels.ts';

/** the far levels (from here to the last, all 256 squared) are read through one texture array, one texture unit for the three: a copy of each level's own shade, made after the bake (the bake reads the level above's, which cannot be a layer of the texture it draws into) */
export const FAR_FROM = LEVELS.length - 3;

import { R_EARTH } from './math.ts';
import { complete } from './problems.ts';

// shadow and cavity are the first terrain page's SHADE_FS as written; the normal is the land's slope over a texel, tilted by the Earth's curve
const FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uH, uSA; uniform float uSize, uRes, uSizeA, uBias; uniform vec3 uSun; out vec4 o;
float H(vec2 uv) { return textureLod(uH, uv, 0.0).x; }
void main() {
  vec2 vUV = gl_FragCoord.xy / uRes;
  float py = H(vUV), res = uRes;
  vec2 d2 = normalize(uSun.xz);
  float slope = uSun.y / length(uSun.xz), t = 2.0 / res;
  // the shadow comes from the level above where this level's march ends at its own edge: it starts from the above's shadow at this place (none above the last level: lit)
  float vis = uSizeA > 0.0 ? textureLod(uSA, (vUV - 0.5) * (uSize / uSizeA) + 0.5, 0.0).z : 1.0;
  for (int k = 0; k < 40; k++) {
    vec2 p = vUV + d2 * t;
    if (max(abs(p.x - 0.5), abs(p.y - 0.5)) > 0.5) break;
    float above = py + slope * t * uSize + uBias - H(p);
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

/** a level's shade resolution: the level's own */
export const shadeRes = (k: number): number => (LEVELS[k] as { res: number }).res;

export function createShade(gl: WebGL2RenderingContext, heights: WebGLTexture[]) {
  const prog = program(gl, FULLSCREEN, FS, 'shade');
  const u = locations(gl, prog);
  const vao = gl.createVertexArray();
  const textures: WebGLTexture[] = [];
  const fbs: WebGLFramebuffer[] = [];
  let bytes = 0;
  const far = made(gl.createTexture(), 'texture');
  const farRes = shadeRes(FAR_FROM);
  for (let k = FAR_FROM; k < LEVELS.length; k++)
    if (shadeRes(k) !== farRes)
      throw new Error(`shade: level ${k} is ${shadeRes(k)} squared, not the far levels' ${farRes}`);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, far);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(farRes) + 1, gl.RGBA8, farRes, farRes, LEVELS.length - FAR_FROM);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  bytes += farRes * farRes * 4 * (4 / 3) * (LEVELS.length - FAR_FROM);
  LEVELS.forEach((_, k) => {
    const res = shadeRes(k);
    const mips = Math.log2(res) + 1;
    const t = made(gl.createTexture(), 'texture');
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, mips, gl.RGBA8, res, res);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = made(gl.createFramebuffer(), 'framebuffer');
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    complete(gl, 'shade level');
    textures.push(t);
    fbs.push(fb);
    bytes += res * res * 4 * (4 / 3);
  });
  return {
    textures,
    far,
    bytes: () => bytes,
    /** every level's shade for the sun `dir` (toward the sun, the land's axes), from the heights as they are now */
    bake(dir: [number, number, number]) {
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.uniform3f(u('uSun'), dir[0], dir[1], dir[2]);
      gl.uniform1i(u('uH'), 0);
      gl.uniform1i(u('uSA'), 1);
      // coarse to fine: a level's shadow starts from the shadow of the level above, baked just before
      for (let k = LEVELS.length - 1; k >= 0; k--) {
        const { ext } = LEVELS[k] as (typeof LEVELS)[number];
        const res = shadeRes(k);
        const up = LEVELS[k + 1];
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, (up ? textures[k + 1] : heights[k]) as WebGLTexture); // (the last level has none above: any texture but its own target, unread: uSizeA is 0)
        gl.uniform1f(u('uSizeA'), up ? up.ext : 0);
        gl.uniform1f(u('uBias'), Math.min(2, (2 * ext) / res)); // two texels, up to 2 m: a 6 cm texel can throw a 6 cm shadow
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, heights[k] as WebGLTexture);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbs[k] as WebGLFramebuffer);
        gl.viewport(0, 0, res, res);
        gl.uniform1f(u('uSize'), ext);
        gl.uniform1f(u('uRes'), res);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindTexture(gl.TEXTURE_2D, textures[k] as WebGLTexture);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      for (let k = FAR_FROM; k < LEVELS.length; k++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbs[k] as WebGLFramebuffer);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, far);
        gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k - FAR_FROM, 0, 0, farRes, farRes);
      }
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindVertexArray(null);
    },
  };
}
