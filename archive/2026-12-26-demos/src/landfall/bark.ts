// Bark: what the skin of a trunk or a limb is like, baked once as two square pictures that repeat, the pine's (thick
// plates, flaking, with deep cracks between them) and the broad leaf's (long ridges that join and part). Each is a
// relief: the way the surface faces, so that the light is the frame's, and how deep in a crack it is.
import { checkError, checkFramebuffer, type Prog } from './gl.ts';
import { gpuHold } from './gpumem.ts';
import { HASH } from './hash.ts';
import { FULL, HEAD } from './shaders.ts';

const SIDE = 512;
/** a picture's size on the wood, metres: round the limb, along it */
export const BARK_M = [0.8, 1.6] as const;
/** how deep the cracks go, metres */
const DEEP = 0.03;
/**
 * the pine's, the broad leaf's. ridges: the long ones round and along a picture, how they bend, how wide the furrows
 * between them; plates: the same for the plates they are broken into; flakes: theirs, and how big their steps are
 */
const KINDS = [
  { ridges: [8, 3, 1.0, 0.2], plates: [18, 19, 1.2, 0.26], flakes: [38, 44, 0.5], grain: [60, 20] },
  { ridges: [9, 2, 1.3, 0.3], plates: [22, 11, 1.3, 0.34], flakes: [46, 30, 0.42], grain: [90, 16] },
] as const;

/** red, green: the way it faces, round the limb and along it; blue: how high; alpha: its colour's number */
export const barkProgram = () => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${HASH}
uniform vec4 uRidges;
uniform vec4 uPlates;
uniform vec3 uFlakes;
uniform vec2 uGrain;
uniform float uWhich;
out vec4 o;
uint saltOf(int k) { return streamSalt(uint(uWhich) * 16u + uint(k), S_TREE_BARK); }
ivec2 wrapped(ivec2 c, ivec2 n) { return ((c % n) + n) % n; }
// noise that repeats after n cells
float noiseAt(vec2 uv, vec2 n, int k) {
  vec2 p = uv * n, f = fract(p);
  ivec2 c = ivec2(floor(p)), m = ivec2(n);
  uint salt = saltOf(k);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(rand01(salt, ivec3(wrapped(c, m), 0)), rand01(salt, ivec3(wrapped(c + ivec2(1, 0), m), 0)), f.x),
    mix(rand01(salt, ivec3(wrapped(c + ivec2(0, 1), m), 0)), rand01(salt, ivec3(wrapped(c + ivec2(1, 1), m), 0)), f.x),
    f.y);
}
// plates that repeat after n: how far a place is from the crack round its own (0: in it), and the plate's number
vec2 plateAt(vec2 uv, vec2 n, int k) {
  vec2 p = uv * n;
  ivec2 c = ivec2(floor(p)), m = ivec2(n);
  uint salt = saltOf(k);
  float near = 9.0, next = 9.0, own = 0.0;
  for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) {
    ivec2 q = c + ivec2(a, b);
    vec4 r = rand4(salt, ivec3(wrapped(q, m), 0));
    float d = length(vec2(q) + r.xy - p);
    if (d < near) { next = near; near = d; own = r.z; } else next = min(next, d);
  }
  return vec2(next - near, own);
}
// how high the surface stands, and its colour's number
vec2 surface(vec2 uv) {
  float rough = noiseAt(uv, vec2(60.0), 0), wide = noiseAt(uv, vec2(5.0), 1);
  vec2 bend = vec2(noiseAt(uv, vec2(14.0, 10.0), 2), noiseAt(uv, vec2(14.0, 10.0), 3)) - 0.5;
  vec2 sway = vec2(noiseAt(uv, vec2(6.0, 8.0), 10), noiseAt(uv, vec2(6.0, 8.0), 11)) - 0.5;
  vec2 torn = 0.22 * (vec2(rough, noiseAt(uv, vec2(60.0), 4)) - 0.5);
  vec2 ridge = plateAt(uv + (uRidges.z * sway + 0.3 * bend + torn) / uRidges.xy, uRidges.xy, 12);
  vec2 by = (uPlates.z * bend + torn) / uPlates.xy;
  vec2 plate = plateAt(uv + by, uPlates.xy, 5), flake = plateAt(uv + 0.6 * by, uFlakes.xy, 6);
  // the furrows between the ridges go deepest; a ridge is rounded
  float furrow = smoothstep(0.0, uRidges.w * (0.7 + 0.6 * wide), ridge.x);
  // a crack across a ridge is deep here and closes there: a plate runs on into the next
  float open = 0.35 + 0.65 * smoothstep(0.3, 0.62, noiseAt(uv, vec2(16.0, 14.0), 7));
  float top = 1.0 - open * (1.0 - smoothstep(0.0, uPlates.w, plate.x));
  // a plate is a pile of flakes: each ends in a small step
  float pile = 1.0 - uFlakes.z * (0.7 * flake.y + 0.3 * (1.0 - smoothstep(0.0, 0.25, flake.x)));
  float h = (0.15 + 0.85 * furrow) * (0.42 + 0.58 * top) * pile * (0.75 + 0.25 * plate.y)
    + 0.10 * (noiseAt(uv, uGrain, 8) - 0.5) + 0.10 * (noiseAt(uv, vec2(150.0, 170.0), 9) - 0.5);
  return vec2(clamp(h * 1.12, 0.0, 1.0), 0.4 * plate.y + 0.35 * flake.y + 0.25 * rough);
}
void main() {
  vec2 uv = gl_FragCoord.xy / ${SIDE}.0;
  float e = 1.0 / ${SIDE}.0;
  vec2 here = surface(uv);
  vec2 rise = vec2(surface(uv + vec2(e, 0.0)).x - surface(uv - vec2(e, 0.0)).x,
    surface(uv + vec2(0.0, e)).x - surface(uv - vec2(0.0, e)).x);
  vec2 slope = rise * ${DEEP} / (2.0 * e * vec2(${BARK_M[0]}, ${BARK_M[1]}));
  o = vec4(0.5 - 0.5 * slope / sqrt(1.0 + dot(slope, slope)), here);
}`,
});

/** the two pictures, with their smaller copies */
export function makeBark(gl: WebGL2RenderingContext, p: Prog, fbo: WebGLFramebuffer): WebGLTexture {
  const t = gl.createTexture();
  if (!t) throw new Error('the bark: could not create a texture');
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(SIDE) + 1, gl.RGBA8, SIDE, SIDE, KINDS.length);
  gpuHold('other', t, (SIDE * SIDE * 4 * KINDS.length * 4) / 3);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const at = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(p.program, name);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  try {
    gl.viewport(0, 0, SIDE, SIDE);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(p.program);
    for (const [i, k] of KINDS.entries()) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, i);
      checkFramebuffer(gl, 'the bark');
      gl.uniform1f(at('uWhich'), i);
      gl.uniform4fv(at('uRidges'), k.ridges);
      gl.uniform4fv(at('uPlates'), k.plates);
      gl.uniform3fv(at('uFlakes'), k.flakes);
      gl.uniform2fv(at('uGrain'), k.grain);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  } finally {
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  checkError(gl, 'making the bark');
  return t;
}
