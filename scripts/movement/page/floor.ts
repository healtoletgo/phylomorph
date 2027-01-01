/// <reference path="./painting-tooth.d.ts" />
// What is behind the body, for each pixel by the way one looks through it: a floor that goes on to the horizon. Painted, it is a
// meadow under a painted sky. And the painted look itself: Arising's (src/arising/painting-wgsl.js), here for one body close by.
import { TOOTH, toothed } from '../../../src/arising/painting-tooth.js';
import type { V } from '../../../src/arising/turns.ts';

/** the way to the sun in the painted look: from one side, so that forms turn from light to shade and the shadow lies beside the body */
export const SUN: V = [0.8, 0.6, 0.02];
/** what painted people wear and are, and the meadow, as paint: linear */
export const PAINTS = { skin: [0.6, 0.27, 0.13] as V, clothes: [0.84, 0.83, 0.8] as V };

/** The brush, the light and how both are laid on, as in Arising: honey in the light, violet in the shade, a few values of paint and not a
 * smooth run, and one tile of strokes, which run along its x. Strokes lie on things, and not on the picture, as the eye moves here. */
export const PAINTED = `
uniform sampler2D tooth;
const vec3 SUN = normalize(vec3(${SUN.join(', ')}));
const vec3 DIRECT = vec3(0.45, 0.39, 0.17);
const vec3 FILL = vec3(0.30, 0.29, 0.49);
float eased(float met) { return smoothstep(-0.30, 0.95, met); }
float litShare(float met) { return mix(0.12, 1.45, met); }
float stepped(float x, float steps, float soft) {
  float on = clamp(x, 0.0, 1.0) * steps;
  float low = floor(on);
  return (low + smoothstep(0.5 - soft, 0.5 + soft, on - low)) / steps;
}
vec2 strokesAt(vec2 p) { return vec2(texture(tooth, p).y, texture(tooth, 0.5 * p + 0.37).y) - 0.5; }
vec3 brushed(vec2 p, vec2 strokes, float near) {
  vec4 broad = texture(tooth, 0.4 * p + 0.37);
  float much = 1.0 + near * (0.03 * (texture(tooth, 2.0 * p).x - 0.5) + 0.12 * strokes.x)
    + mix(0.55, 1.0, near) * (0.16 * strokes.y + 0.14 * (broad.z - 0.5));
  return much * mix(vec3(0.95, 0.99, 1.07), vec3(1.05, 1.01, 0.92), smoothstep(0.2, 0.8, broad.w + 0.5 * strokes.y));
}
vec3 shown(vec3 c) { return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }`;

/** (one triangle covers the picture; `reach` is for a body that stands in a part of it: the floor goes on round that) */
export const FLOOR_VERTEX = `#version 300 es
uniform mat4 view;
uniform vec4 reach;
out vec4 from;
out vec4 to;
void main() {
  vec2 on = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  mat4 back = inverse(view);
  vec2 at = on * reach.xz + reach.yw;
  from = back * vec4(at, -1.0, 1.0);
  to = back * vec4(at, 1.0, 1.0);
  gl_Position = vec4(on, 0.0, 1.0);
}`;
export const FLOOR_FRAGMENT = `#version 300 es
precision highp float;
in vec4 from;
in vec4 to;
uniform vec3 ground;
uniform vec3 lines;
uniform float pixel;
uniform bool painted;
out vec4 out_colour;
${PAINTED}
/** the lines so far apart: one pixel wide however near or far, and gone before they are too close to tell apart */
float grid(vec2 at, vec2 wide, float apart) {
  vec2 off = abs(fract(at / apart + 0.5) - 0.5) * apart / wide;
  vec2 on = clamp(0.5 + 0.5 * pixel - off, 0.0, 1.0) * smoothstep(2.0, 9.0, apart / (wide * pixel));
  return max(on.x, on.y);
}
vec3 sky(vec3 way) {
  float up = max(way.y, 0.0);
  // (round to where a whole turn begins again, the other count of it goes on with no step)
  float turn = atan(way.x, way.z);
  float other = atan(-way.x, -way.z) + 3.14159265;
  vec2 on = vec2((fwidth(turn) > fwidth(other) + 1e-3 ? other : turn) * 0.9549297, 1.7 * up);
  vec2 strokes = strokesAt(on);
  float clouds = smoothstep(0.42, 0.66, texture(tooth, vec2(on.x / 3.0, 0.45 * on.y) + 0.2).z + 0.25 * strokes.y + 0.1 * strokes.x);
  vec3 blue = mix(vec3(0.66, 0.73, 0.88), vec3(0.30, 0.47, 0.78), smoothstep(0.0, 0.75, up));
  vec3 colour = mix(blue, vec3(0.86, 0.85, 0.90), 0.75 * clouds);
  return mix(vec3(0.82, 0.79, 0.84), colour, smoothstep(0.0, 0.2, up)) * (1.0 + 0.10 * strokes.y + 0.05 * strokes.x);
}
vec3 meadow(vec2 at, float far) {
  float near = mix(1.0, 0.25, smoothstep(2.0, 60.0, far));
  vec2 on = at / 3.2;
  vec2 strokes = strokesAt(on);
  vec4 broad = texture(tooth, at.yx * vec2(1.0, 0.6) / 31.0 + 0.1);
  float ragged = 0.5 * (strokes.x + strokes.y);
  vec3 tint = mix(vec3(1.12, 1.00, 0.80), vec3(0.84, 0.95, 0.96), smoothstep(-0.16, 0.16, broad.z - 0.5 + 0.1 * ragged));
  tint = mix(tint, vec3(1.16, 1.02, 0.72), smoothstep(0.0, 0.24, broad.w - 0.5 + 0.1 * ragged));
  vec3 lit = vec3(0.36, 0.47, 0.26) * tint * brushed(on, strokes, near) * (DIRECT * litShare(eased(SUN.y)) + 1.1 * FILL);
  return mix(lit, vec3(0.70, 0.70, 0.78), 1.0 - exp(-far / 90.0));
}
void main() {
  vec3 eye = from.xyz / from.w;
  vec3 way = normalize(to.xyz / to.w - eye);
  // (how far along the floor is; the sky has none, and there the other side of the floor is taken, so that no edge shows in what is asked of it)
  float off = -eye.y / (abs(way.y) < 1e-5 ? -1e-5 : way.y);
  vec2 at = eye.xz + way.xz * off;
  vec2 wide = max(vec2(length(vec2(dFdx(at.x), dFdy(at.x))), length(vec2(dFdx(at.y), dFdy(at.y)))), 1e-6);
  if (painted) {
    vec3 over = sky(way);
    vec3 under = meadow(at, abs(off));
    out_colour = vec4(shown(off > 0.0 ? under : over), 1.0);
    return;
  }
  if (off <= 0.0) { out_colour = vec4(ground, 1.0); return; }
  float line = max(grid(at, wide, 0.5), max(grid(at, wide, 5.0), grid(at, wide, 50.0)));
  out_colour = vec4(mix(ground, lines, line * (1.0 - smoothstep(60.0, 400.0, off))), 1.0);
}`;

/** the tile of strokes, made when it is first asked for (a fifth of a second) */
function paintTile(gl: WebGL2RenderingContext): WebGLTexture {
  const tile = gl.createTexture();
  if (!tile) throw new Error('WebGL made no texture for the painted look.');
  gl.bindTexture(gl.TEXTURE_2D, tile);
  for (const [level, pixels] of toothed().entries()) {
    const side = TOOTH >> level;
    gl.texImage2D(gl.TEXTURE_2D, level, gl.RGBA, side, side, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  // (a floor seen along its length would be a blur)
  const along = gl.getExtension('EXT_texture_filter_anisotropic');
  if (along) gl.texParameterf(gl.TEXTURE_2D, along.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  return tile;
}
/** what `draw` draws darkens what is there, each pixel once however often it is met */
export function darkening(gl: WebGL2RenderingContext, draw: () => void): void {
  for (const one of [gl.BLEND, gl.STENCIL_TEST]) gl.enable(one);
  gl.disable(gl.DEPTH_TEST);
  gl.blendFunc(gl.DST_COLOR, gl.ZERO);
  gl.stencilFunc(gl.EQUAL, 0, 255);
  gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
  draw();
  for (const one of [gl.BLEND, gl.STENCIL_TEST]) gl.disable(one);
  gl.enable(gl.DEPTH_TEST);
}
/** a view of the shadow on the floor of what stands so many metres higher */
export function shadowed(view: Float32Array, lift: number, sun: V): Float32Array {
  const m = view.slice();
  for (let r = 0; r < 4; r++) {
    const [x, z] = [view[r] as number, view[8 + r] as number];
    m[4 + r] = (-sun[0] * x - sun[2] * z) / sun[1];
    m[12 + r] = (view[12 + r] as number) + (m[4 + r] as number) * lift;
  }
  return m;
}
/** a part of the canvas by the part of it that the body is seen in: how many times as wide, how far aside, and the same of its height */
export type Reach = readonly [number, number, number, number];
/** @param under the program of the two shaders above */
export function floorOn(gl: WebGL2RenderingContext, under: WebGLProgram, ground: V, lines: V) {
  const [uView, uReach, uGround, uLines, uPixel, uPainted] = [
    'view',
    'reach',
    'ground',
    'lines',
    'pixel',
    'painted',
  ].map((name) => gl.getUniformLocation(under, name));
  const nothing = gl.createVertexArray();
  const made: { tile?: WebGLTexture } = {};
  return {
    /** have the tile of strokes */
    paint(): void {
      made.tile ??= paintTile(gl);
    },
    /** the floor, all over the part of the canvas that is set, and painted the sky too
     * @param reach that part, by the part that the body is seen in */
    floor(view: Float32Array, painted: boolean, reach: Reach = [1, 0, 1, 0]): void {
      gl.useProgram(under);
      gl.uniformMatrix4fv(uView as WebGLUniformLocation, false, view);
      gl.uniform4f(uReach as WebGLUniformLocation, ...reach);
      gl.uniform3fv(uGround as WebGLUniformLocation, ground);
      gl.uniform3fv(uLines as WebGLUniformLocation, lines);
      gl.uniform1f(uPixel as WebGLUniformLocation, devicePixelRatio);
      gl.uniform1i(uPainted as WebGLUniformLocation, Number(painted));
      gl.bindVertexArray(nothing);
      gl.disable(gl.DEPTH_TEST);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
    },
  };
}
