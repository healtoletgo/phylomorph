// The small stones that lie on bare ground, and under the grass at one's feet: real bodies, placed once for the place.
// One table holds them, a texel to a square of ground, and everything reads it: the draw's list is made from it, the
// ground takes their shadows from it, and no blade of grass stands where one lies (nor inside a rock: those squares
// are marked).

import { FIELD_PRELUDE } from './field.ts';
import { checkError, type Prog, type Textures } from './gl.ts';
import { ROCK_FS } from './populations.ts';
import { DIFFUSE_VARIANCE, GRID, HEAD, LAND, MATTER, SHADOW } from './shaders.ts';
import { made } from './sky/gl.ts';
import { form, NEAR_FINE, type placeStones, STANDS, STONE_CELL, STONE_SIDE, TALL, VARIANTS } from './stone-forms.ts';

export const STONES = /* glsl */ `
uniform highp sampler2D uStones;   // x, z, half width (under 0: inside a rock; 0: none), height
vec4 stoneIn(ivec2 c) { return texelFetch(uStones, c & ${STONE_SIDE - 1}, 0); }
ivec2 stoneCell(vec2 p) { return ivec2(floor(p / ${STONE_CELL})); }
bool underStone(vec2 p) {
  ivec2 c = stoneCell(p);
  if (stoneIn(c).z < 0.0) return true;
  for (int k = 0; k < 9; k++) {
    vec4 s = stoneIn(c + ivec2(k % 3, k / 3) - 1);
    if (s.z > 0.0 && length(p - s.xy) < s.z + 0.006) return true;
  }
  return false;
}
// what the stones leave of the light toward l at a place on the ground (x), and how open to the sky it is (y)
vec2 stonesPast(vec2 p, vec3 l, float fp) {
  l = normalize(vec3(l.x, max(l.y, 0.35), l.z));
  ivec2 c = stoneCell(p + 0.05 * l.xz / l.y);
  vec2 left = vec2(1.0);
  for (int k = 0; k < 9; k++) {
    vec4 s = stoneIn(c + ivec2(k % 3, k / 3) - 1);
    if (s.z <= 0.0) continue;
    vec3 size = vec3(s.z, s.w, s.z), d = vec3(s.x - p.x, ${STANDS} * s.w, s.y - p.y) / size, q = l / size;
    float off = length(d - q * max(dot(d, q) / dot(q, q), 0.0)), seen = 1.0 - smoothstep(0.4, 1.5, fp / s.z);
    left.x *= 1.0 - seen * (1.0 - smoothstep(0.75, 1.0, off));
    left.y *= 1.0 - 0.5 * seen * (1.0 - smoothstep(0.9, 1.7, length(d.xz)));
  }
  return left;
}
`;

/** for a program with no texture unit left to read them by (the water's): the stones cast no shadow there */
export const NO_STONES = 'vec2 stonesPast(vec2 p, vec3 l, float fp) { return vec2(1.0); }';

const STONE_VS = /* glsl */ `
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in vec4 aStone;   // its middle on the ground, its half width
layout(location = 3) in vec4 aLies;    // the ground's slope there (x, z), its turn, its tone
out vec3 vP; out float vOver; out vec3 vN; out float vSlow; out float vCleft;
flat out vec3 vAlb;
flat out float vVariance;
out float vPast;
void main() {
  float c = cos(aLies.z), s = sin(aLies.z), r = aStone.w;
  vec3 size = vec3(r, ${TALL} * r, r), at = aAt * size, n = aN / size;
  at.xz = vec2(c * at.x - s * at.z, s * at.x + c * at.z);
  n.xz = vec2(c * n.x - s * n.z, s * n.x + c * n.z);
  at.y += ${TALL * STANDS} * r;
  vOver = at.y / (${TALL} * r);
  at.y += dot(aLies.xy, at.xz);
  n.xz -= aLies.xy * n.y;
  vec3 p = aStone.xyz + at;
  vP = p - fr_eye.xyz; vN = normalize(n); vSlow = fract(aLies.w * 7.3); vCleft = 0.0;
  // clods of the soil itself among the stones
  vAlb = aLies.w < 0.35 ? BARE_SOIL * 0.85 : mix(0.72 * BARE_STONE, vec3(0.135, 0.128, 0.115), fract(aLies.w * 3.7));
  vVariance = diffuseVariance(0.6);
  vPast = lightPast(shadowAt(p), max(at.y, 0.0));
  gl_Position = fr_viewProj * vec4(p, 1.0);
}`;
export const stonesProgram = () => ({
  vs: `${HEAD}${FIELD_PRELUDE}${GRID}${MATTER}${SHADOW}${DIFFUSE_VARIANCE}${STONE_VS}`,
  fs: `${HEAD}${LAND}${ROCK_FS}`,
});

interface Group {
  vao: WebGLVertexArrayObject;
  list: WebGLBuffer;
  count: number;
  n: number;
}
/** The stones on the GPU: a few forms at two finenesses, each with its list of stones. */
export class Stones {
  private readonly groups: Group[] = [];
  private readonly texture: WebGLTexture;
  private readonly gl: WebGL2RenderingContext;
  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    for (let g = 0; g < 2 * VARIANTS; g++) {
      const { corners, tris } = form(g >> 1, 1 + 2 * (g & 1));
      const vao = made(gl.createVertexArray(), "the stones' vertex array");
      const list = made(gl.createBuffer(), "the stones' list");
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, made(gl.createBuffer(), "the stones' corners"));
      gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
      for (const [at, by] of [
        [0, 0],
        [1, 12],
      ] as const) {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, 3, gl.FLOAT, false, 24, by);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, made(gl.createBuffer(), "the stones' triangles"));
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tris, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, list);
      for (const [at, by] of [
        [2, 0],
        [3, 16],
      ] as const) {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 32, by);
        gl.vertexAttribDivisor(at, 1);
      }
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      this.groups.push({ vao, list, count: tris.length, n: 0 });
    }
    this.texture = made(gl.createTexture(), "the stones' table");
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, STONE_SIDE, STONE_SIDE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    checkError(gl, 'making the stones');
  }
  /** lay them: the table, and each stone in the list of its form */
  lay(laid: ReturnType<typeof placeStones>, eye: readonly [number, number], textures: Textures): void {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, STONE_SIDE, STONE_SIDE, gl.RGBA, gl.FLOAT, laid.table);
    textures.set('uStones', this.texture);
    const lists: number[][][] = this.groups.map(() => []);
    for (const s of laid.stones) {
      const [x, , z, half] = s as [number, number, number, number];
      const fine = half / Math.max(1.5, Math.hypot(x - eye[0], z - eye[1])) > NEAR_FINE ? 1 : 0;
      const variant = Math.floor((s[7] as number) * 977) % VARIANTS;
      (lists[2 * variant + fine] as number[][]).push(s);
    }
    this.groups.forEach((g, i) => {
      const list = lists[i] as number[][];
      g.n = list.length;
      gl.bindBuffer(gl.ARRAY_BUFFER, g.list);
      gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(list.flat()), gl.STATIC_DRAW);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    checkError(gl, 'laying the stones');
  }
  draw(p: Prog, textures: Textures): void {
    const gl = this.gl;
    textures.use(p);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    for (const g of this.groups) {
      if (!g.n) continue;
      gl.bindVertexArray(g.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, g.count, gl.UNSIGNED_SHORT, 0, g.n);
    }
    gl.bindVertexArray(null);
  }
}
