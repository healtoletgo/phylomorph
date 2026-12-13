// Rocks: the boulders and stones too small for the land's rings (sub-metre to a few tens of metres). Each is one weathered rock drawn as a displaced, flat-shaded icosphere (an ellipsoid of its width and height, flattened and sunk
// at the base), its shape from one number (the rock's own), standing on the ground read from the level stack in the vertex shader (Hat), lit as the land is (the sun, the sky's light) and hazed by the same air.
import { FRAME_GLSL } from './frame.ts';
import { locations, program } from './gl.ts';
import haze from './haze.glsl';
import { materialColours } from './materials.ts';
import { note, problem } from './problems.ts';

/** a rock: where (Terrain's x, z), how high and wide it stands (metres), and its one number (any real; the shape follows from it) */
export type Rock = { x: number; z: number; height: number; width: number; number: number };

export const MAX_ROCKS = 128;

const VERT = `
uniform int uFirst; // the first instance drawn (an outline's mask draws one rock)
uniform vec4 uA[${MAX_ROCKS}]; // x, z, height, width
uniform vec4 uB[${MAX_ROCKS}]; // the number's offset in the noise (three parts), the turn (radians)
layout(location = 0) in vec3 aD;
out vec3 vP;
out float vY;
out vec3 vW;
const float R_EARTH = 6371000.0;
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void main() {
  vec4 a = uA[gl_InstanceID + uFirst], b = uB[gl_InstanceID + uFirst];
  vec3 o = b.xyz;
  float r = 1.0 + 0.5 * (vn(aD * 1.5 + o) - 0.5) + 0.28 * (vn(aD * 3.3 + o * 1.7) - 0.5) + 0.1 * (vn(aD * 7.1 + o * 2.3) - 0.5);
  float c = cos(b.w), s = sin(b.w);
  vec2 e = aD.xz * r * 0.5 * a.w * vec2(1.0 + 0.25 * sin(b.x), 1.0 - 0.25 * sin(b.x));
  vec2 w = a.xy + vec2(c * e.x - s * e.y, s * e.x + c * e.y);
  float yl = clamp(aD.y * r, -0.3, 1.0); // flat top and flat base
  float ground = Hat(a.xy, 0.3);
  float gv = Hat(w, 0.3);
  float y = max(ground + a.z * (0.15 + 0.85 * yl), gv - 0.15 * a.z);
  vY = yl;
  vW = vec3(w.x, y, w.y);
  vec2 q = w - uEyeXZ;
  vP = vec3(q.x, y - dot(q, q) / (2.0 * R_EARTH) - uEyeY, q.y);
  float d = dot(vP, uFwd);
  vec2 cc = vec2(dot(vP, uRight) * uScale.x, dot(vP, uUp) * uScale.y);
  gl_Position = vec4(cc, (log2(max(1e-6, 1.0 + d)) * uFc - 1.0) * d, d);
}
`;

const FRAG = `
uniform vec3 uMats[4];
uniform int uMask; // 1: only the mask of the rock (an outline's)
in vec3 vP;
in float vY;
in vec3 vW;
out vec4 o;
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  if (uMask == 1) { o = vec4(1.0); return; }
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); // flat facets
  if (dot(n, vP) > 0.0) n = -n;
  float speck = 0.8 + 0.4 * h31(floor(vW * 1.5));
  vec3 alb = uMats[1] * speck * (0.7 + 0.3 * smoothstep(-0.3, 0.5, vY));
  float sun = max(dot(n, uSun), 0.0);
  float sky = 0.5 + 0.5 * n.y;
  vec3 fillDir = normalize(vec3(-uSun.x, 0.4, -uSun.z));
  float fill = max(dot(n, fillDir), 0.0);
  vec3 uSkyCol = texelFetch(uAmb, ivec2(0, 0), 0).rgb, uGndCol = texelFetch(uAmb, ivec2(1, 0), 0).rgb, uHorCol = texelFetch(uAmb, ivec2(2, 0), 0).rgb;
  vec3 col = alb * (uSunCol * 2.4 * sun + mix(uGndCol, uSkyCol, sky) * 0.9 + uHorCol * 0.45 * fill);
  col = weathered(col, vP, alb * FLASH * flashOf() * 4.0 * (0.4 + 0.6 * n.y));
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}
`;

/** an icosphere's unit directions and triangles, each edge split `depth` times */
function icosphere(depth: number): { dirs: Float32Array; tris: Uint16Array } {
  const t = (1 + Math.sqrt(5)) / 2;
  const v: number[][] = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ];
  let f: number[][] = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];
  const norm = (p: number[]) => {
    const l = Math.hypot(p[0] as number, p[1] as number, p[2] as number);
    return p.map((x) => x / l);
  };
  v.forEach((p, i) => {
    v[i] = norm(p);
  });
  for (let d = 0; d < depth; d++) {
    const cache = new Map<string, number>();
    const mid = (a: number, b: number) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      const known = cache.get(key);
      if (known !== undefined) return known;
      const p = v[a] as number[];
      const q = v[b] as number[];
      v.push(
        norm([
          (p[0] as number) + (q[0] as number),
          (p[1] as number) + (q[1] as number),
          (p[2] as number) + (q[2] as number),
        ]),
      );
      cache.set(key, v.length - 1);
      return v.length - 1;
    };
    const next: number[][] = [];
    for (const [a, b, c] of f as [number, number, number][]) {
      const ab = mid(a, b);
      const bc = mid(b, c);
      const ca = mid(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    f = next;
  }
  return { dirs: Float32Array.from(v.flat()), tris: Uint16Array.from(f.flat()) };
}

/** a number to a seed in [0, 1) (a string's own number, or any real) */
export const fraction = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** `head` is the head of a program that reads the level stack with Hat (mesh.ts header + hat.glsl), as the water's ground bake has it */
export function createRocks(gl: WebGL2RenderingContext, textures: WebGLTexture[], head: string) {
  const prog = program(
    gl,
    head + VERT,
    `#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n${FRAME_GLSL}${haze}${FRAG}`,
    'rocks',
  );
  const u = locations(gl, prog);
  const ico = icosphere(2);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, ico.dirs, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ico.tris, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  gl.useProgram(prog);
  gl.uniform1iv(
    u('uL[0]'),
    textures.map((_, k) => k),
  );
  let n = 0;
  const a = new Float32Array(MAX_ROCKS * 4);
  const b = new Float32Array(MAX_ROCKS * 4);
  const render = (
    centre: [number, number],
    skyTex: { ambient: WebGLTexture },
    amb: number,
    first: number,
    count: number,
    mask: number,
  ) => {
    gl.useProgram(prog);
    gl.bindVertexArray(vao);
    textures.forEach((t, k) => {
      gl.activeTexture(gl.TEXTURE0 + k);
      gl.bindTexture(gl.TEXTURE_2D, t);
    });
    gl.activeTexture(gl.TEXTURE0 + amb);
    gl.bindTexture(gl.TEXTURE_2D, skyTex.ambient);
    gl.uniform1i(u('uAmb'), amb);
    gl.uniform1i(u('uCube'), amb + 1);
    gl.uniform2f(u('uOrg'), centre[0], centre[1]);
    gl.uniform3fv(u('uMats[0]'), materialColours());
    gl.uniform4fv(u('uA[0]'), a.subarray(0, n * 4));
    gl.uniform4fv(u('uB[0]'), b.subarray(0, n * 4));
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.uniform1i(u('uFirst'), first);
    gl.uniform1i(u('uMask'), mask);
    gl.drawElementsInstanced(gl.TRIANGLES, ico.tris.length, gl.UNSIGNED_SHORT, 0, count);
    gl.bindVertexArray(null);
  };
  return {
    set(rocks: Rock[]) {
      if (rocks.length > MAX_ROCKS) problem(`rocks: ${rocks.length} rocks, only the first ${MAX_ROCKS} are drawn`);
      n = Math.min(MAX_ROCKS, rocks.length);
      rocks.slice(0, n).forEach((r, i) => {
        a.set([r.x, r.z, r.height, r.width], i * 4);
        b.set(
          [
            fraction(r.number) * 50,
            fraction(r.number + 1.7) * 50,
            fraction(r.number + 3.1) * 50,
            fraction(r.number + 5.3) * 6.2832,
          ],
          i * 4,
        );
      });
    },
    /** draws the rocks into the bound target (depth-tested with the land); the caller rebinds the units 0..NL-1 after */
    draw(centre: [number, number], skyTex: { ambient: WebGLTexture }, amb: number) {
      if (n === 0) return;
      render(centre, skyTex, amb, 0, n, 0);
    },
    /** one rock as a mask (the overlay's outline) into the bound target */
    drawMask(centre: [number, number], skyTex: { ambient: WebGLTexture }, amb: number, index: number) {
      if (index < 0 || index >= n) {
        note(`rocks: no mask for rock ${index}: ${n} rocks are drawn (at most ${MAX_ROCKS})`);
        return;
      }
      render(centre, skyTex, amb, index, 1, 1);
    },
  };
}
