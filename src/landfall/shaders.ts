// The spine's shaders. The field's own GLSL is lowered from the DAG (field.ts) and spliced in between the shared prelude and each
// program's body. The sky and its colours are a plain gradient this round (the ported sky library comes in round 3).
import { FIELD_PRELUDE, type Lowered } from './field.ts';
import { FRAME_GLSL } from './gl.ts';
import { MESH_COLS } from './grid.ts';

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${FRAME_GLSL}`;

// the grid's own arithmetic and the store reads (needs uStore, and the frame block)
const GRID = /* glsl */ `
uniform highp sampler2D uStore;
const float TAU = 6.28318530718;
#define R0 fr_grid.x
#define DU fr_grid.y
#define NU int(fr_grid.z)
#define NT int(fr_grid.w)
float gridS(float u) { return R0 * exp(u) * DU; }            // the store's texel size at u: (r + r0) * du
vec2 placeAt(float u, float th) { return fr_origin.xy + R0 * (exp(u) - 1.0) * vec2(cos(th), sin(th)); }
float gridNode(highp sampler2D t, int i, int j) { return texelFetch(t, ivec2(i, ((j % NT) + NT) % NT), 0).r; }
float gridRead(highp sampler2D t, float u, float th) {         // bilinear over the nodes, the angle wrapped
  float x = u / DU; float y = th / DU;
  float fx = floor(x); float fy = floor(y); float tx = x - fx; float ty = y - fy;
  int i = int(fx); int j = int(fy); int i1 = min(i + 1, NU);
  return mix(mix(gridNode(t, i, j), gridNode(t, i1, j), tx), mix(gridNode(t, i, j + 1), gridNode(t, i1, j + 1), tx), ty);
}
float storeNode(int i, int j) { return gridNode(uStore, i, j); }
float storeH(float u, float th) { return gridRead(uStore, u, th); }
`;

// the sky's day gradient (Terrain's skyBase, ported): display-encoded colours straight-line interpolated, the zenith approached
// exponentially against elevation; the colours are the world's (fr_skyHorizon, fr_skyZenith). The sun's glow is added in linear light.
const SKY = /* glsl */ `
vec3 skyColor(vec3 d) {
  vec3 disp = mix(fr_skyHorizon.rgb, fr_skyZenith.rgb, 1.0 - exp(-max(d.y, 0.0) * 2.6));
  float sd = max(dot(d, fr_sun.xyz), 0.0);
  return pow(disp, vec3(2.2)) + vec3(1.0, 0.85, 0.6) * (pow(sd, 600.0) * 4.0 + pow(sd, 8.0) * 0.15);
}
`;

const FULL =
  'vec4 fullscreen() { vec2 v = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); return vec4(v * 2.0 - 1.0, 0.0, 1.0); }';

/** The bake: one texel per grid node, the store's part of the field at that node's texel size. */
export const bake = (l: Lowered) => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${l.glsl}
out vec4 o;
void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  float u = float(ij.x) * DU; float th = float(ij.y) * DU;
  o = vec4(F_store(placeAt(u, th), gridS(u)), 0.0, 0.0, 1.0);
}`,
});

/** A pass: one texel per grid node, the pass's own computation at that node's texel size. */
export const pass = (id: number, glsl: string) => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${glsl}
out vec4 o;
void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  float u = float(ij.x) * DU; float th = float(ij.y) * DU;
  o = vec4(B${id}(placeAt(u, th), gridS(u)), 0.0, 0.0, 1.0);
}`,
});

/** The probe: the whole field (every band: the store part at a texel far below the shortest wavelength) at 16 places, one per pixel. */
export const probe = (l: Lowered) => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${l.glsl}
uniform vec2 uP[16];
out vec4 o;
void main() { o = vec4(F_store(uP[int(gl_FragCoord.x)], 0.001), 0.0, 0.0, 1.0); }`,
});

export const sky = {
  vs: `${HEAD}out vec2 vNdc;\n${FULL}\nvoid main() { gl_Position = fullscreen(); vNdc = gl_Position.xy; }`,
  fs: `${HEAD}${SKY}in vec2 vNdc; out vec4 o;
void main() {
  float t = fr_view.z;
  vec3 d = normalize(fr_camF.xyz + vNdc.x * fr_view.w * t * fr_camR.xyz + vNdc.y * t * fr_camU.xyz);
  o = vec4(pow(skyColor(d), vec3(1.0 / 2.2)), 1.0);
}`,
};

/** The ground: the mesh's vertices read the store (past its edge the field directly); the fragment reads store plus tail. */
export const ground = (l: Lowered) => ({
  vs: `${HEAD}${FIELD_PRELUDE}${GRID}${l.glsl}
out vec2 vP; out float vH;
void main() {
  int row = gl_VertexID / ${MESH_COLS}; int col = gl_VertexID % ${MESH_COLS};
  float u = float(row * 2) * DU; float th = float(col * 2) * DU;
  vec2 p = placeAt(u, th);
  float h;
  if (row * 2 <= NU) h = storeNode(row * 2, col * 2);
  else { float rough = 0.0; h = F_store(p, 1e30) + F_tail(p, 1e30, 2.0 * gridS(u), rough); } // past the grid: the field directly
  vP = p; vH = h;
  gl_Position = fr_viewProj * vec4(p.x, h, p.y, 1.0);
}`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${SKY}${l.glsl}
in vec2 vP; in float vH; out vec4 o;
// height at a place seen with pixel footprint f: the store plus the tail inside the grid, the field directly outside it
float heightAt(vec2 p, float f, out float rough) {
  rough = 0.0;
  vec2 d = p - fr_origin.xy;
  float u = log(1.0 + length(d) / R0);
  if (u < float(NU) * DU) return storeH(u, atan(d.y, d.x)) + F_tail(p, gridS(u), f, rough);
  return F_store(p, 1e30) + F_tail(p, 1e30, f, rough);
}
void main() {
  vec3 to = vec3(vP.x, vH, vP.y) - fr_eye.xyz;
  float dist = length(to);
  float f = max(dist * fr_view.x * fr_view.y, 0.003);   // the pixel's size on the ground, metres
  float r0, r1, r2;
  float h0 = heightAt(vP, f, r0);
  float hx = heightAt(vP + vec2(f, 0.0), f, r1);
  float hz = heightAt(vP + vec2(0.0, f), f, r2);
  vec3 n = normalize(vec3(h0 - hx, f, h0 - hz));
  n = normalize(mix(n, vec3(0.0, 1.0, 0.0), clamp(r0 / (2.0 * f), 0.0, 1.0))); // what resolved dropped dulls the normal
  // matter by coverage (Terrain's materials): grass everywhere, rock on steep ground, snow high up; a sea fragment shows the ocean
  float slope = acos(clamp(n.y, 0.0, 1.0));
  float rock = smoothstep(fr_matter.z * (1.0 - fr_matter.w), fr_matter.z * (1.0 + fr_matter.w), slope);
  float above = h0 - fr_sea.x;
  float snow = smoothstep(fr_matter.x * (1.0 - fr_matter.y), fr_matter.x, above);
  vec3 alb = mix(vec3(0.165, 0.166, 0.021), vec3(0.15, 0.17, 0.21), rock);
  alb = mix(alb, vec3(0.8, 0.82, 0.86), snow);
  vec3 amb = mix(vec3(0.18, 0.20, 0.16), vec3(0.35, 0.45, 0.60), n.y * 0.5 + 0.5);
  vec3 col = alb * (vec3(1.0, 0.93, 0.80) * max(dot(n, fr_sun.xyz), 0.0) * 1.5 + amb);
  if (h0 < fr_sea.x) {
    vec3 v = normalize(to); vec3 up = vec3(0.0, 1.0, 0.0);
    float fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(-v, up), 0.0, 1.0), 5.0);
    vec3 body = pow(fr_sea.yzw, vec3(2.2)) * (vec3(1.0, 0.93, 0.80) * max(fr_sun.y, 0.0) * 0.6 + 0.4);
    col = mix(body, skyColor(reflect(v, up)), fres);
  }
  vec3 fogc = skyColor(normalize(vec3(to.x, 0.03, to.z)));
  col = mix(col, fogc, 1.0 - exp(-dist / 14000.0));
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`,
});
