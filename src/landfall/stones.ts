// The small stones that lie on bare ground, and under the grass at one's feet: real bodies, placed once for the place.
// One table holds them, a texel to a square of ground, and everything reads it: the draw's list is made from it, the
// ground takes their shadows from it, and no blade of grass stands where one lies (nor inside a rock: those squares
// are marked).

import { FIELD_PRELUDE } from './field.ts';
import { checkError, type Prog, type Textures } from './gl.ts';
import { STONE_REACH } from './grid.ts';
import { hash3 } from './hash.ts';
import { icosphere, ROCK_FS, type Rock, rockConstants } from './populations.ts';
import { DIFFUSE_VARIANCE, GRID, HEAD, LAND, MATTER, SHADOW } from './shaders.ts';
import { made } from './sky/gl.ts';

/** metres: a square of the table holds one stone at most */
export const STONE_CELL = 0.2;
/** squares to a side of the table, which wraps: over twice the reach */
export const STONE_SIDE = 512;
/** metres from the eye that stones lie under the grass too */
const UNDERFOOT = 7;
/** a stone's height over its half width, and how much of that its middle stands above the ground */
const TALL = 0.62;
const STANDS = 0.2;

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

/** what the land says of a place: the ground's height as drawn, the water's level there, the share that is meadow */
export interface Land {
  height(x: number, z: number): number;
  water(x: number, z: number): number;
  meadow(x: number, z: number): number;
}
/** the table, and the stones as the draw takes them: x, y, z, half width, slope x, slope z, turn, tone */
export function placeStones(
  eye: readonly [number, number],
  land: Land,
  rocks: readonly Rock[],
  sea: number,
  salt: number,
): { table: Float32Array; stones: number[][] } {
  const table = new Float32Array(STONE_SIDE * STONE_SIDE * 4);
  const texel = (i: number, j: number): number => ((j & (STONE_SIDE - 1)) * STONE_SIDE + (i & (STONE_SIDE - 1))) * 4;
  const reach = Math.ceil(STONE_REACH / STONE_CELL);
  const [ci, cj] = [Math.floor(eye[0] / STONE_CELL), Math.floor(eye[1] / STONE_CELL)];
  for (const r of rocks) {
    if (Math.hypot(r.x - eye[0], r.z - eye[1]) > STONE_REACH) continue;
    // its outline on the ground, as rockFormProgram lays it: the planes cut it to about four fifths
    const k = rockConstants(r);
    const long = 0.25 * Math.sin(k[4] as number);
    const turn = k[7] as number;
    const [a, b] = [0.5 * r.width * (1 + long), 0.5 * r.width * (1 - long)];
    const n = Math.ceil((0.65 * r.width) / STONE_CELL);
    const [ri, rj] = [Math.floor(r.x / STONE_CELL), Math.floor(r.z / STONE_CELL)];
    for (let i = ri - n; i <= ri + n; i++)
      for (let j = rj - n; j <= rj + n; j++) {
        const [dx, dz] = [(i + 0.5) * STONE_CELL - r.x, (j + 0.5) * STONE_CELL - r.z];
        const ex = (Math.cos(turn) * dx + Math.sin(turn) * dz) / a;
        const ez = (-Math.sin(turn) * dx + Math.cos(turn) * dz) / b;
        if (ex * ex + ez * ez < 1) table[texel(i, j) + 2] = -1;
      }
  }
  const stones: number[][] = [];
  for (let i = ci - reach; i <= ci + reach; i++)
    for (let j = cj - reach; j <= cj + reach; j++) {
      const own = hash3(i, j, salt);
      const part = (n: number): number => (hash3(own, n, salt) >>> 8) / 16777216;
      const chance = part(0);
      if (chance > 0.4 || table[texel(i, j) + 2] !== 0) continue;
      const [x, z] = [(i + part(1)) * STONE_CELL, (j + part(2)) * STONE_CELL];
      const far = Math.hypot(x - eye[0], z - eye[1]);
      if (far > STONE_REACH) continue;
      const meadow = land.meadow(x, z);
      if (far > UNDERFOOT && meadow > 0.75) continue;
      if (chance > 0.4 - 0.2 * meadow) continue;
      const half = (0.01 + 0.085 * part(3) ** 3) * Math.min(1, (STONE_REACH - far) / 8);
      const y = land.height(x, z);
      // a stone under water would stand through its surface; on a cliff it would not lie
      if (half < 0.006 || y < Math.max(sea, land.water(x, z)) + 0.1) continue;
      const gx = (land.height(x + 0.2, z) - land.height(x - 0.2, z)) / 0.4;
      const gz = (land.height(x, z + 0.2) - land.height(x, z - 0.2)) / 0.4;
      if (Math.hypot(gx, gz) > 1.1) continue;
      table.set([x, z, half, TALL * half], texel(i, j));
      stones.push([x, y, z, half, gx, gz, part(4) * 2 * Math.PI, part(5)]);
    }
  return { table, stones };
}

/** one stone's form: a ball cut by planes; its corners, each with the way it faces (six numbers) */
function form(variant: number, depth: number): { corners: Float32Array; tris: Uint16Array } {
  const { dirs, tris } = icosphere(depth);
  const at = (n: number): number => (hash3(variant, n, 0x5704e) >>> 8) / 16777216;
  const planes = Array.from({ length: 11 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 11;
    const a = i * 2.39996 + 6.2832 * at(90);
    const r = Math.sqrt(1 - y * y);
    const n = [r * Math.cos(a) + at(i) - 0.5, y + at(i + 20) - 0.5, r * Math.sin(a) + at(i + 40) - 0.5];
    const l = Math.hypot(...n);
    return [...n.map((v) => v / l), 0.56 + 0.34 * at(i + 60)] as [number, number, number, number];
  });
  const long = 0.75 + 0.25 * at(91);
  const count = dirs.length / 3;
  const corners = new Float32Array(count * 6);
  for (let v = 0; v < count; v++) {
    const d = [dirs[3 * v], dirs[3 * v + 1], dirs[3 * v + 2]] as [number, number, number];
    let r = 1;
    for (const [a, b, c, w] of planes) {
      const along = d[0] * a + d[1] * b + d[2] * c;
      if (along > 0.2) r = Math.min(r, w / along);
    }
    corners.set([d[0] * r, d[1] * r, d[2] * r * long], 6 * v);
  }
  // which way a corner faces: the mean of its triangles, the wide ones counting more
  const read = (v: number): [number, number, number] =>
    [corners[6 * v], corners[6 * v + 1], corners[6 * v + 2]] as [number, number, number];
  for (let t = 0; t < tris.length; t += 3) {
    const [i, j, k] = [tris[t], tris[t + 1], tris[t + 2]] as unknown as [number, number, number];
    const [p, q, s] = [read(i), read(j), read(k)];
    const e = [q[0] - p[0], q[1] - p[1], q[2] - p[2]] as const;
    const f = [s[0] - p[0], s[1] - p[1], s[2] - p[2]] as const;
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]] as const;
    const out = Math.sign(n[0] * p[0] + n[1] * p[1] + n[2] * p[2]);
    for (const v of [i, j, k])
      for (let c = 0; c < 3; c++) {
        const to = 6 * v + 3 + c;
        corners[to] = (corners[to] as number) + out * (n[c] as number);
      }
  }
  return { corners, tris };
}

const VARIANTS = 6;
/** a stone this wide for its distance is drawn with the finer form */
const NEAR_FINE = 0.008;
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
