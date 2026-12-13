// The overlay: world-anchored strokes drawn after the scene, in the same frame and against its depth (the multisample target's, before it is resolved). A page hands over segments in Terrain's world (x, y up, z;
// metres); each is a capsule drawn in screen space as the composite stroke (halo, dark hairline, gold body, champagne core). Where the scene's depth is in front of it, the stroke is dotted at a lower opacity: the
// dots' phase is a number along the stroke (u, one per dot) that the page sets from arc length, so it is fixed to the curve and does not swim as the view turns. No fill, no tint, no light: only these pixels change.
import { FRAME_GLSL, frameBlock } from './frame.ts';
import { locations, program } from './gl.ts';

/** floats a segment: a (x, y, z, u), b (x, y, z, u), then (width scale, 0, 0, 0) */
export const SEGMENT_FLOATS = 12;

/** the stroke, in CSS pixels (meta/design/selection: proposed_initial_style_values) */
const STROKE = {
  core: 1.2,
  body: 2.8,
  hairline: 4.2,
  halo: 2.5,
  haloOpacity: 0.22,
  occluded: 0.48,
  dot: 2.2,
  pitch: 8,
};

const VERT = `#version 300 es
precision highp float; precision highp int;
//#frame
uniform vec2 uRes; // the target, device pixels
uniform float uReach; // device pixels the quad reaches past the line
uniform float uPostMax; // the longest a post shows on screen, device pixels
layout(location = 0) in vec4 aA;
layout(location = 1) in vec4 aB;
layout(location = 2) in vec4 aW;
out vec2 vL; // device pixels: along the segment from a, across it
out vec3 vS; // length in pixels, the dot phase at a and at b
out float vK; // the segment's width scale
const float R_EARTH = 6371000.0;
const float NEAR = 0.05;
vec3 toView(vec3 p) {
  vec2 q = p.xz - uEyeXZ;
  return vec3(q.x, p.y - dot(q, q) / (2.0 * R_EARTH) - uEyeY, q.y);
}
vec4 project(vec3 v) {
  float d = dot(v, uFwd);
  d = max(d, NEAR);
  vec2 cc = vec2(dot(v, uRight) * uScale.x, dot(v, uUp) * uScale.y);
  // the depth is the scene's (log), a little toward the eye so a line lying on the ground is not lost in it
  float dz = max(0.01, d * 0.9985 - 0.04);
  return vec4(cc, (log2(max(1e-6, 1.0 + dz)) * uFc - 1.0) * d, d);
}
void main() {
  vec3 va = toView(aA.xyz), vb = toView(aB.xyz);
  float da = dot(va, uFwd), db = dot(vb, uFwd);
  if (da < NEAR && db < NEAR) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vL = vec2(0.0); vS = vec3(1.0, 0.0, 0.0); vK = 0.0; return; }
  float ua = aA.w, ub = aB.w;
  if (da < NEAR) { float t = (NEAR - da) / (db - da); va = mix(va, vb, t); ua = mix(ua, ub, t); }
  if (db < NEAR) { float t = (NEAR - db) / (da - db); vb = mix(vb, va, t); ub = mix(ub, ua, t); }
  vec4 ca = project(va), cb = project(vb);
  vec2 pa = ca.xy / ca.w * 0.5 * uRes, pb = cb.xy / cb.w * 0.5 * uRes;
  vec2 ab = pb - pa;
  float len = length(ab);
  vec2 dir = len > 1e-4 ? ab / len : vec2(1.0, 0.0);
  if (aW.y > 0.5) { // a post (1) or its cap (2): near the eye it would be a huge bar, so it is cut to a few tens of pixels
    len = min(len, uPostMax);
    pb = pa + dir * len;
    if (aW.y > 1.5) { pa = pb; len = 0.0; }
  }
  vec2 perp = vec2(-dir.y, dir.x);
  float k = aW.x;
  float reach = uReach * k;
  vec2 c = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  float along = mix(-reach, len + reach, c.x);
  float across = (c.y * 2.0 - 1.0) * reach;
  vec2 p = pa + dir * along + perp * across;
  float zt = mix(ca.z / ca.w, cb.z / cb.w, clamp(along / max(len, 1e-4), 0.0, 1.0));
  gl_Position = vec4(p / (0.5 * uRes), zt, 1.0);
  vL = vec2(along, across);
  vS = vec3(len, ua, ub);
  vK = k;
}
`;

const FRAG = `#version 300 es
precision highp float; precision highp int;
uniform float uDpr;
uniform int uLayer; // 0 halo, 1 hairline, 2 body, 3 core; 4 hidden hairline dots, 5 hidden dots
uniform vec4 uColour;
uniform vec4 uStroke; // core, body, hairline widths; halo sigma (CSS px)
uniform vec4 uDots; // dot diameter, opacity, halo opacity, 0
in vec2 vL;
in vec3 vS;
in float vK;
out vec4 o;
float edge(float d, float r) { return clamp(r - d + 0.5, 0.0, 1.0); }
void main() {
  float len = vS.x;
  float x = clamp(vL.x, 0.0, len);
  float dist = length(vec2(vL.x - x, vL.y)); // the distance to the segment, a capsule
  float s = uDpr * vK;
  if (uLayer >= 4) {
    if (vL.x < 0.0 || vL.x > len) discard; // dots only along the segment: a cap would draw them twice
    float u = mix(vS.y, vS.z, len > 1e-4 ? x / len : 0.0);
    float pitch = len / max(abs(vS.z - vS.y), 1e-5); // pixels a dot here
    float f = fract(u) - 0.5;
    float dd = length(vec2(f * pitch, vL.y));
    float r = (uLayer == 4 ? uDots.x + 1.6 : uDots.x) * 0.5 * s;
    float a = edge(dd, r) * uDots.y;
    if (a <= 0.0) discard;
    o = vec4(uColour.rgb, a);
    return;
  }
  float a;
  if (uLayer == 0) { float sg = uStroke.w * s; a = exp(-0.5 * dist * dist / (sg * sg)) * uColour.a; }
  else if (uLayer == 1) a = edge(dist, uStroke.z * 0.5 * s);
  else if (uLayer == 2) a = edge(dist, uStroke.y * 0.5 * s);
  else a = edge(dist, uStroke.x * 0.5 * s);
  if (a <= 0.0) discard;
  o = vec4(uColour.rgb, a);
}
`;

const hex = (h: number): [number, number, number] => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
// sRGB to the display's: the canvas is written as is, so the colours are the hex values
const CORE = hex(0xfff4cc);
const BODY = hex(0xffd478);
const HALO = hex(0xffb521);
const HAIR = hex(0x18130b);
const HIDDEN = hex(0xffe8ac);

export function createOverlay(gl: WebGL2RenderingContext) {
  const prog = program(gl, VERT.replace('//#frame', FRAME_GLSL), FRAG, 'overlay');
  frameBlock(gl).attach(prog, 'overlay');
  const u = locations(gl, prog);
  const vao = gl.createVertexArray();
  const buf = gl.createBuffer();
  let n = 0;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, SEGMENT_FLOATS * 4, i * 16);
    gl.vertexAttribDivisor(i, 1);
  }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  return {
    /** the segments to draw (null: none) */
    set(segments: Float32Array | null) {
      n = segments ? Math.floor(segments.length / SEGMENT_FLOATS) : 0;
      if (!segments || n === 0) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, segments, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    },
    get on() {
      return n > 0;
    },
    /** draws into the bound target, depth-tested against what is in it: solid where seen, dotted where the scene is in front */
    draw(w: number, h: number, dpr: number) {
      if (n === 0) return;
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.uniform2f(u('uRes'), w, h);
      gl.uniform1f(u('uDpr'), dpr);
      gl.uniform1f(u('uPostMax'), 70 * dpr);
      gl.uniform1f(u('uReach'), (STROKE.hairline / 2 + 3 * STROKE.halo + 1) * dpr);
      gl.uniform4f(u('uStroke'), STROKE.core, STROKE.body, STROKE.hairline, STROKE.halo);
      gl.uniform4f(u('uDots'), STROKE.dot, STROKE.occluded, STROKE.haloOpacity, 0);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.SCISSOR_TEST);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const layer = (i: number, c: number[], a: number) => {
        gl.uniform1i(u('uLayer'), i);
        gl.uniform4f(u('uColour'), c[0] as number, c[1] as number, c[2] as number, a);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      };
      gl.depthFunc(gl.GREATER); // the hidden: the scene is nearer than the stroke
      layer(4, HAIR, 1);
      layer(5, HIDDEN, 1);
      gl.depthFunc(gl.LEQUAL); // the visible
      layer(0, HALO, STROKE.haloOpacity);
      layer(1, HAIR, 1);
      layer(2, BODY, 1);
      layer(3, CORE, 1);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    },
  };
}
