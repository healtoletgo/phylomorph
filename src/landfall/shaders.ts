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
// exponentially against elevation; the colours are the world's (fr_skyHorizon, fr_skyZenith). The sun's halo is added in linear light.
const SKY = /* glsl */ `
const float SUN_LUM = 12.0; const float HALO_LUM = 1.6;
const float SUN_CORE = 4040.0;  // Terrain's CORE_FALLOFF (900) at the sun drawn 3x its true size: 900 * (3.39 deg / 1.6 deg)^2
vec3 skyColor(vec3 d) {
  vec3 disp = mix(fr_skyHorizon.rgb, fr_skyZenith.rgb, 1.0 - exp(-max(d.y, 0.0) * 2.6));
  float ang = acos(clamp(dot(d, fr_sun.xyz), -1.0, 1.0));
  float sunVis = smoothstep(-0.06, 0.06, fr_sun.y);
  vec3 sunCol = vec3(1.0, 0.98, 0.92);
  return pow(disp, vec3(2.2)) + sunCol * exp(-ang * 4.0) * 0.22 * HALO_LUM * sunVis;   // the halo: Terrain's pass/sun.glsl
}
// the sun's disc: an overexposed blowout, the core saturating flat and the edge falling off steeply (Terrain's pass/sun.glsl)
vec3 sunDisc(vec3 sky, vec3 d) {
  float ang = acos(clamp(dot(d, fr_sun.xyz), -1.0, 1.0));
  float core = clamp(exp(-ang * ang * SUN_CORE) * 2.2, 0.0, 1.0) * smoothstep(-0.06, 0.06, fr_sun.y);
  return mix(sky, vec3(SUN_LUM), core);
}
// the clouds: Terrain's fair-weather cumulus, reduced (clouds.glsl cloudField, pass/low.glsl's constants, cloudlight.glsl's day palette). The lattice is
// a hash (Terrain read a baked texture); the lump's dome and its fibres are not ported yet, so a lump is lit by the field's own lit-ness and thickness alone
float vlat(ivec2 i) { return float(hash3(uint(i.x), uint(i.y), 77u) >> 8) / 16777216.0; }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = p - i; f = f * f * (3.0 - 2.0 * f); ivec2 c = ivec2(i);
  return mix(mix(vlat(c), vlat(c + ivec2(1, 0)), f.x), mix(vlat(c + ivec2(0, 1)), vlat(c + ivec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; }
  return v;
}
float fbm2(vec2 p) { return vnoise(p) * 0.667 + vnoise(p * 2.03 + vec2(17.3, 9.1)) * 0.333; }
vec3 cloudField(vec2 cuv, float churn, vec2 ldir, float edge, float ramp, float clear, float evo) {
  vec2 q = cuv + (0.30 + churn * 0.34) * vec2(fbm(cuv * 1.6 + evo), fbm(cuv * 1.6 - evo * 0.8));
  vec2 drift = vec2(evo * 0.33, -evo * 0.21);
  float base = fbm(q);
  float dmax = (base * 0.72 + 0.96875 * 0.28 - 0.5) * 2.2 + 0.5;
  if (dmax <= clear) return vec3(0.0, 0.0, dmax);
  float detail = fbm(q * 3.3 + 17.0 + drift);
  float dcomb = (base * 0.72 + detail * 0.28 - 0.5) * 2.2 + 0.5;
  float den = smoothstep(edge - 0.01, edge + ramp, dcomb);
  float lit = 0.0;
  if (dcomb > clear) {
    vec2 ql = q + ldir * 0.16;
    float dl = fbm(ql) * 0.72 + fbm(ql * 3.3 + 17.0 + drift) * 0.28;
    lit = clamp((dcomb - dl) * 2.5, -1.0, 1.0);
  }
  return vec3(den, lit, dcomb);
}
vec3 skyFull(vec3 d) {
  vec3 sky = sunDisc(skyColor(d), d);
  vec3 disp = pow(sky, vec3(1.0 / 2.2));
  float rdY = max(d.y, 0.03);
  float fade = smoothstep(0.03, 0.12, d.y);
  if (fade > 0.0) {
    const float CU_ALT = 1.2; const float CU_L = 2.0; const float CU_STR = 1.15;
    const float AMOUNT = 0.5;                                  // the fair sky's cumulus (cloud cover 0.3: Terrain's defaultCloudMix)
    float evo = fr_origin.w * 0.004; float wind = fr_origin.w * 0.0015;
    vec2 ldir = normalize(fr_sun.xz + vec2(1e-4));
    float ramp = 0.08 + 0.14 * (1.0 - rdY);
    float edge = 0.88 - AMOUNT * 0.52;
    vec2 puv = d.xz / rdY * 1.9 * 2.5 + vec2(wind * 0.7);
    edge += (fbm2(puv * 0.045 + 61.0) - 0.5) * 0.34;
    float cuRamp = (ramp + 0.14) * 0.6; float cuSoft = 0.07;
    vec2 cuv = (d.xz / rdY * CU_ALT / CU_L + vec2(wind / CU_L, wind / CU_L * 0.15)) * vec2(1.0 / CU_STR, 1.0);
    vec3 f = cloudField(cuv, 0.5, ldir, edge, cuRamp, edge - cuSoft - 0.01, evo);
    float alpha = f.x * smoothstep(0.02, 0.30, AMOUNT) * fade;
    if (alpha > 0.0) {
      vec3 ambient = vec3(0.68, 0.73, 0.82); vec3 sunc = vec3(1.05, 1.0, 0.95);
      vec3 shade = ambient * vec3(0.50, 0.54, 0.64) + vec3(0.02, 0.03, 0.05);
      float thick = smoothstep(0.0, 0.40, f.z - edge);
      vec3 c = ambient + sunc * (0.42 + 0.45 * f.y);
      c = mix(c, shade, clamp(thick * 0.62 * (0.75 + 0.25 * (1.0 - f.y)), 0.0, 0.85));
      disp = mix(disp, c, alpha);
    }
  }
  return pow(disp, vec3(2.2));
}
`;

// the ground's matter, read from the constants texture after the field's: colour, roughness, transmission, the layers by slope or height above the sea
const MATTER = /* glsl */ `
struct Matter { vec3 color; float roughness; float transmission; };
Matter matterAt(float slope, float above) {
  int o = int(fr_matter.x);
  Matter m = Matter(pow(vec3(K(o), K(o + 1), K(o + 2)), vec3(2.2)), K(o + 3), K(o + 4));
  for (int j = 0, n = int(K(o + 5)); j < n; j++) {
    int q = o + 6 + 8 * j; float at = K(q + 1); float soft = K(q + 2);
    float w = K(q) < 0.5 ? smoothstep(at * (1.0 - soft), at * (1.0 + soft), slope) : smoothstep(at * (1.0 - soft), at, above);
    m.color = mix(m.color, pow(vec3(K(q + 3), K(q + 4), K(q + 5)), vec3(2.2)), w);
    m.roughness = mix(m.roughness, K(q + 6), w); m.transmission = mix(m.transmission, K(q + 7), w);
  }
  return m;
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

/** A pass over a course's samples: one texel a sample, the ground's running minimum there (the grid's stores the pass reads are bound by name). */
export const levels = (id: number, glsl: string) => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${glsl}
out vec4 o;
void main() { o = vec4(LVX${id}(int(gl_FragCoord.x)), 0.0, 0.0, 1.0); }`,
});

/** The water's store: the rivers' surface at each grid node (the level within a bed, far below elsewhere). */
export const water = (l: Lowered) => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${l.glsl}
out vec4 o;
void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  float u = float(ij.x) * DU; float th = float(ij.y) * DU;
  o = vec4(F_water(placeAt(u, th), gridS(u)), 0.0, 0.0, 1.0);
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
  fs: `${HEAD}${FIELD_PRELUDE}${SKY}in vec2 vNdc; out vec4 o;
void main() {
  float t = fr_view.z;
  vec3 d = normalize(fr_camF.xyz + vNdc.x * fr_view.w * t * fr_camR.xyz + vNdc.y * t * fr_camU.xyz);
  o = vec4(pow(skyFull(d), vec3(1.0 / 2.2)), 1.0);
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
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${SKY}${MATTER}${l.glsl}
uniform highp sampler2D uWater;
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
  // matter by height and slope (Terrain's materials: grass everywhere, rock on steep ground, snow high up), its colour lit as Terrain lights the land:
  // the sun, the sky's own light from above, the horizon's from the side
  float slope = acos(clamp(n.y, 0.0, 1.0));
  Matter mt = matterAt(slope, h0 - fr_sea.x);
  vec3 alb = mt.color;
  vec3 skyCol = pow(mix(fr_skyHorizon.rgb, fr_skyZenith.rgb, 0.6), vec3(2.2));
  vec3 horCol = pow(fr_skyHorizon.rgb, vec3(2.2));
  vec3 gndCol = vec3(0.10, 0.10, 0.08);
  vec3 fillDir = normalize(vec3(-fr_sun.x, 0.4, -fr_sun.z));
  float fill = max(dot(n, fillDir), 0.0);
  vec3 sunCol = vec3(1.0, 0.98, 0.92);
  vec3 col = alb * (sunCol * 2.4 * max(dot(n, fr_sun.xyz), 0.0) + mix(gndCol, skyCol, 0.5 + 0.5 * n.y) * 0.9 * 0.75 + horCol * 0.45 * fill) * 1.1;
  // the rivers' water: its level in the bed (the water's store), flat; the sea is below the sea's level, a river above it
  float wl = -1e5;
  { vec2 d = vP - fr_origin.xy; float u = log(1.0 + length(d) / R0); if (u < float(NU) * DU) wl = gridRead(uWater, u, atan(d.y, d.x)); }
  bool inRiver = h0 < wl && h0 >= fr_sea.x && fr_matter.z >= 0.0;
  if (h0 < fr_sea.x || inRiver) {
    vec3 v = normalize(to); vec3 up = vec3(0.0, 1.0, 0.0);
    float fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(-v, up), 0.0, 1.0), 5.0);
    vec3 lit = vec3(1.0, 0.93, 0.80) * max(fr_sun.y, 0.0) * 0.6 + 0.4;
    int rm = int(fr_matter.z);
    vec3 wcol = inRiver ? vec3(K(rm), K(rm + 1), K(rm + 2)) : fr_sea.yzw;       // the water's matter: the river's, or the sea's
    float wrough = inRiver ? K(rm + 3) : fr_seaFeel.x; float wtrans = inRiver ? K(rm + 4) : fr_seaFeel.y;
    vec3 body = pow(wcol, vec3(2.2)) * lit;
    body = mix(body, col, wtrans);                                    // the water's transmission: the share of its body that is the bed showing
    vec3 refl = mix(reflect(v, up), up, wrough);                      // its roughness: the reflection turns toward the zenith
    col = mix(body, skyFull(refl), fres);
  }
  vec3 fogc = skyColor(normalize(vec3(to.x, 0.03, to.z))) * pow(fr_air.rgb, vec3(2.2));
  col = mix(col, fogc, 1.0 - exp(-dist / 14000.0));
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`,
});
