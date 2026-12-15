// The undergrowth as pictures (a study, beside the marched volume of populations.ts): strips of grass seen from the side, standing on the ground across the line of sight, each overlapping the next,
// drawn after the ground with premultiplied alpha. A picture holds material, never lit colour: per texel the blades' number (tint), the height up their own blade, and their coverage. Light, shadow,
// haze and wind are applied each frame. The pictures are made from the same top-view tiles as the volume (the volume's own coverage rules, marched across a slab of depth PIC_DEPTH, seen from the side).
import { FIELD_PRELUDE, type Lowered } from './field.ts';
import { BLADE_LIGHT, MEADOW, MEADOW_BEND, VOLUME } from './populations.ts';
import { FULL, GRID, HEAD, HEIGHT, LAND, MATTER, SHADOW } from './shaders.ts';
import { WIND } from './wind.ts';

export const PIC_W = 1024; // texels across the picture
export const PIC_H = 512; // texels up it
export const THIN0 = 0.85; // the density (the share of blades by number) the pictures are baked at
export const PIC_LAYERS = 4; // pictures, each from its own line through the world
export const PIC_METRES = 2.0; // the picture's width, metres
export const PIC_DEPTH = 0.5; // the slab it shows, metres
export const RING_FIRST = 0.7; // metres: the nearest ring
export const RING_RATIO = 1.04; // a ring is this much farther than the one before (a band 4% deep)
export const RING_LAST = 600;
export const PLACE_W = 1024; // strips across a row of the placement texture (4 texels each)
export const STRIP_WIDTH = 1.6; // metres of a strip: the grass is its true size at every distance

/** The rings, far to near (the draw order), each with the index of its first strip */
export const rings = (): { r: number; n: number; s: number; first: number }[] => {
  const out: { r: number; n: number; s: number; first: number }[] = [];
  let first = 0;
  for (let r = RING_FIRST; r < RING_LAST; r *= RING_RATIO) {
    const n = Math.ceil((2 * Math.PI * r) / STRIP_WIDTH);
    out.push({ r, n, s: r * (RING_RATIO - 1), first: 0 });
    first += n;
  }
  out.reverse();
  first = 0;
  for (const o of out) {
    o.first = first;
    first += o.n;
  }
  return out;
};
export const RING_MAX = 512;
export const stripCount = (): number => rings().reduce((a, r) => a + r.n, 0);

const MEADOW_SET = `${MEADOW_BEND}${MEADOW}${BLADE_LIGHT}`;

/** The pictures' bake: one layer a draw. Each texel marches the slab's depth at that height, the volume's coverage rules at one height and a horizontal view. */
export const pictureProgram = () => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${LAND}${SHADOW}${WIND}${MEADOW_SET}${VOLUME}
uniform float uLayer;
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / vec2(${PIC_W}.0, ${PIC_H}.0);
  float Hm = fr_stand.w;
  float z = uv.y * Hm;
  float a = 2.399963 * (uLayer + 1.0);
  vec2 ax = vec2(cos(a), sin(a)), dr = vec2(-ax.y, ax.x);
  vec2 org = vec2(37.7, 91.3) * (uLayer + 1.0);
  vec2 x0 = org + ax * (uv.x * ${PIC_METRES.toFixed(1)});
  vec2 wob = tileWobble(x0 + dr * ${(PIC_DEPTH / 2).toFixed(2)});
  const int N = 48;
  float ds = ${PIC_DEPTH.toFixed(2)} / float(N);
  float T = 1.0, num = 0.0, zr = 0.0;
  for (int i = 0; i < N; i++) {
    vec2 xz = x0 + dr * ((float(i) + 0.5) * ds);
    vec4 ta = tileRead(0.0, xz, wob, TILE_A, 2.0, 0.0, 0.0);
    vec4 tb = tileRead(1.0, xz, wob, TILE_B, 3.3, 41.0, 0.0);
    float c = ta.w + tb.w - ta.w * tb.w;
    if (c < 0.003) continue;
    vec3 q = mix(tb.xyz / max(tb.w, 1e-3), ta.xyz / max(ta.w, 1e-3), ta.w / (ta.w + tb.w + 1e-5));
    float H = q.x * Hm;
    float vis = smoothstep(H + 0.015, H - 0.015, z);
    float tw = 1.0 - 0.8 * clamp(z / max(H, 1e-3), 0.0, 1.0);
    float inside = smoothstep(tw + 0.12, tw - 0.12, q.z);
    float thin = smoothstep(${THIN0.toFixed(2)} + 0.08, ${THIN0.toFixed(2)} - 0.08, q.y);   // the blades the picture keeps are the ones the volume keeps at the nominal density; a strip's own density only scales the rest (a mean of blade numbers is no blade's)
    float cov = c * vis * inside * thin;
    float alpha = 1.0 - pow(1.0 - min(cov, 0.99), ds / BLADE_W);
    num += T * alpha * q.y;
    zr += T * alpha * clamp(z / max(H, 1e-3), 0.0, 1.0);
    T *= 1.0 - alpha;
  }
  o = vec4(num, zr, 0.0, 1.0 - T);
}`,
});

// The place's work, done once for the eye: where each strip stands, the ground under its feet, the meadow's cover there and the share the geometry blades leave (the world's, not the view's)
const STRIP_PLACE = /* glsl */ `
uniform sampler2D uMeadow;
uniform sampler2D uShade;
float coverAt(vec2 xz, float hg) {
  vec2 pq = polarOf(xz); float up = pq.x, th = pq.y;
  float above = hg - fr_sea.x;
  if (above < 0.0) return 0.0;
  if (up > 0.2 && up < float(NU) * DU - 2.0 * DU) {
    vec2 guv = gridUV(up, th);
    float slope = atan(length(texture(uShade, guv).xy));
    return meadowCoverAt(texture(uMeadow, guv).x, slope, above);
  }
  return grassCover(0.0, above);
}
`;

/** The placement bake: a texel a datum, four a strip. (c, ground left and right) (cover left and right, dropped share, height scale) (density, picture, offset, grain) (ring's depth) */
export const placeProgram = (ground: Lowered) => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${MATTER}${ground.glsl}${HEIGHT}${WIND}${MEADOW_BEND}${MEADOW}${STRIP_PLACE}
uniform vec4 uRings[${RING_MAX}];   // far to near: radius, strips round it, first strip, depth
uniform float uFinePx;
uniform float uTotal;
uniform float uNr;
out vec4 o;
void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  int kk = ij.x & 3;
  int s = ij.y * ${PLACE_W} + (ij.x >> 2);
  o = vec4(0.0);
  if (float(s) >= uTotal) return;
  int ring = 0;
  for (int i = 0; i < ${RING_MAX}; i++) { if (uRings[i].x > 0.0 && float(s) >= uRings[i].z) ring = i; }
  vec4 R = uRings[ring];
  int j = s - int(R.z);
  float k = uNr - 1.0 - float(ring);
  float r = R.x, n = R.y;
  vec4 h = rand4(streamSalt(MEADOW_NO, S_STRIP), ivec3(int(k), j, 0));
  float ang = 6.2831853 * (float(j) + fract(k * 0.618034 + 0.5)) / n;
  vec2 c = fr_eye.xz + r * (1.0 + 0.08 * (h.x - 0.5)) * vec2(cos(ang), sin(ang));
  vec2 rel = c - fr_eye.xz;
  float dist = length(rel);
  float w = ${STRIP_WIDTH.toFixed(1)};
  vec2 lat = normalize(vec2(-rel.y, rel.x));
  float fpx = max(0.05, dist * uFinePx), rr;
  vec2 pL = c - lat * (0.5 * w), pR = c + lat * (0.5 * w);
  float hgL = storeAt(pL) + tailAt(pL, fpx, rr), hgR = storeAt(pR) + tailAt(pR, fpx, rr);
  if (kk == 0) { o = vec4(c, hgL, hgR); return; }
  if (kk == 3) { o = vec4(R.w, 0.0, 0.0, 0.0); return; }
  float hgC = 0.5 * (hgL + hgR);
  float f = max(dist * fr_view.x, 0.003);
  vec3 rdv = normalize(vec3(rel.x, hgC - fr_eye.y, rel.y));
  vec2 pqc = polarOf(c);
  vec2 g = pqc.x < float(NU) * DU - 2.0 * DU && pqc.x > 0.2 ? texture(uShade, gridUV(pqc.x, pqc.y)).xy : vec2(0.0);
  vec3 gn = normalize(vec3(-g.x, 1.0, -g.y));
  float kept = meadowCount(f, 1.0);
  kept *= meadowThin(max(-dot(rdv, gn), 0.0), f, 195.0 * GRASS_DENSITY * kept);
  float dropped = 1.0 - kept;
  float hs = 0.75 + 0.5 * (0.6 * vnoise(c * 0.12, streamSalt(MEADOW_NO, S_MEADOW_HEIGHT_A)) + 0.4 * vnoise(c * 0.3, streamSalt(MEADOW_NO, S_MEADOW_HEIGHT_B)));
  if (kk == 1) { o = vec4(dropped < 0.002 ? 0.0 : coverAt(pL, hgL), dropped < 0.002 ? 0.0 : coverAt(pR, hgR), dropped < 0.002 ? 0.0 : dropped, hs); return; }
  float dw = 0.5 + 0.7 * (0.6 * vnoise(c * 0.2, streamSalt(MEADOW_NO, S_MEADOW_DENSITY_A)) + 0.4 * vnoise(c * 0.08, streamSalt(MEADOW_NO, S_MEADOW_DENSITY_B)));
  o = vec4(dw, floor(4.0 * h.y), h.z, 0.8 + 0.4 * meadowGrain(c));
}`,
});

const STRIP_VS = /* glsl */ `
uniform vec4 uWedge;
uniform sampler2D uPlace;
out vec2 vUV;          // across the strip in pictures, up it 0 to 1
out float vMc;         // the meadow's cover at this place along the strip's foot
out vec3 vShd;         // the shadow's land.x, land.y and clouds there
out vec3 vRel;         // from the eye
flat out vec4 vA;      // dropped (the share the geometry blades leave), height scale, density, grain
flat out vec4 vB;      // picture layer, canopy scale, the wind's lateral shift in pictures at full height, the strip's height (m)
flat out vec4 vC;      // eye direction (x, z), the wind's lean, depth exponent
const vec4 OFF = vec4(2.0, 2.0, 2.0, 1.0);
void main() {
  int s = gl_InstanceID, corner = gl_VertexID;
  ivec2 at = ivec2((s % ${PLACE_W}) * 4, s / ${PLACE_W});
  vec4 t0 = texelFetch(uPlace, at, 0);
  vec2 cn = vec2(corner == 1 || corner == 4 || corner == 5 ? 0.5 : -0.5, corner == 2 || corner == 3 || corner == 5 ? 1.0 : 0.0);
  vec2 c = t0.xy;
  vec2 rel = c - fr_eye.xz;
  float dist = length(rel);
  float w = ${STRIP_WIDTH.toFixed(1)};
  float Hm = fr_stand.w;
  if (Hm <= 0.0) { gl_Position = OFF; return; }
  float along = dot(rel, uWedge.xy), aside = abs(rel.x * uWedge.y - rel.y * uWedge.x);
  if (uWedge.z < 3.0 && dist > 3.0 && (along < 0.0 || aside > along * tan(uWedge.z) + (uWedge.w + w) / cos(uWedge.z))) { gl_Position = OFF; return; }
  vec4 t1 = texelFetch(uPlace, at + ivec2(1, 0), 0);
  float dropped = t1.z;
  if (dropped < 0.002) { gl_Position = OFF; return; }
  vec4 t2 = texelFetch(uPlace, at + ivec2(2, 0), 0);
  vec4 t3 = texelFetch(uPlace, at + ivec2(3, 0), 0);
  vec2 lat = normalize(vec2(-rel.y, rel.x));
  vec2 pL = c - lat * (0.5 * w), pR = c + lat * (0.5 * w);
  float hs = t1.w;
  float Hg = 0.8 * Hm * hs, lenF = clamp(Hg / 0.45, 0.6, 1.7);
  vec2 bend = meadowBend(c);
  float lean = length(bend) * lenF;
  float hg = corner == 0 || corner == 2 || corner == 3 ? t0.z : t0.w;
  float side = cn.x > 0.0 ? 1.0 : 0.0;
  vec2 pv = c + lat * (cn.x * w);
  float top = Hm * hs;
  vec3 P = vec3(pv.x, hg - 0.05 + (top + 0.05) * cn.y, pv.y);
  vMc = mix(t1.x, t1.y, side);
  Shadow sL = shadowAt(vec3(pL.x, t0.z, pL.y)), sR = shadowAt(vec3(pR.x, t0.w, pR.y));
  vShd = mix(vec3(sL.land, sL.clouds), vec3(sR.land, sR.clouds), side);
  vUV = vec2(t2.z + (cn.x * w) / ${PIC_METRES.toFixed(1)}, cn.y);
  vRel = P - fr_eye.xyz;
  vA = vec4(dropped, hs, t2.x, t2.w);
  vB = vec4(t2.y, 1.0, -dot(bend, lat) * Hg * lenF / ${PIC_METRES.toFixed(1)}, top);
  vec3 ed = normalize(vec3(-rel.x, 0.0, -rel.y) + vec3(1e-4, 0.0, 0.0));
  vC = vec4(ed.x, ed.z, lean, t3.x / ${PIC_DEPTH.toFixed(2)});
  gl_Position = fr_viewProj * vec4(P, 1.0);
}`;

const STRIP_FS = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uPics;
uniform float uCount;
in vec2 vUV; in float vMc; in vec3 vShd; in vec3 vRel;
flat in vec4 vA; flat in vec4 vB; flat in vec4 vC;
out vec4 o;
void main() {
  float v = vUV.y;
  float tt = clamp(v / 0.8, 0.0, 1.0);
  float u = vUV.x + vB.z * (0.45 * tt + 0.55 * tt * tt);
  vec4 p = texture(uPics, vec3(u, v, vB.x));
  float A = p.a;
  if (A < 0.003) discard;
  float num = p.r / A, zr = p.g / A;
  float fp = max(length(vec2(dFdx(u), dFdy(u))) * ${PIC_W}.0, length(vec2(dFdx(v), dFdy(v))) * ${PIC_H}.0);
  float coarse = smoothstep(0.5, 2.5, log2(max(fp, 1.0)));
  float dw = vA.z;
  float thin = clamp(dw / ${THIN0.toFixed(2)}, 0.0, 1.4);
  float alpha = (1.0 - pow(1.0 - min(A, 0.995), max(vC.w * vA.x * thin * 0.25, 0.0))) * clamp(vMc, 0.0, 1.0);
  float z = v * vB.w;
  float tone = mix(0.8 + 0.4 * fract(num * 61.7), 1.0, coarse) * vA.w;
  vec3 bn = normalize(vec3(vC.x, vC.z * zr * 0.8, vC.y));
  bn = normalize(mix(vec3(0.0, 1.0, 0.0), bn, 0.4));
  Shadow sh = Shadow(vShd.xy, vShd.z);
  vec3 col = bladeShade(meadowBladeCol(sqrt(zr)) * mix(2.0, 1.0, zr * zr) * tone, zr, bn, bladeGlow(normalize(vRel)), lightPast(sh, z), skyLight());
  col = weathered(col, vRel);
  o = uCount > 0.5 ? vec4(1.0 / 255.0, 0.0, 0.0, 0.0) : vec4(output_(col, fr_sun.w) * alpha, alpha);
}`;

/** The strips' draw: after the ground, premultiplied. The ground's field (its height) is in the vertex shader. */
export const stripProgram = (ground: Lowered) => ({
  vs: `${HEAD}${FIELD_PRELUDE}${GRID}${MATTER}${ground.glsl}${HEIGHT}${SHADOW}${WIND}${MEADOW_BEND}${MEADOW}
${STRIP_VS}`,
  fs: `${HEAD}${GRID}${LAND}${SHADOW}${WIND}${MEADOW_SET}${STRIP_FS}`,
});
