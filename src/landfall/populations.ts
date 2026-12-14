// Populations (round 5): grass and rocks, instances placed by world cell and drawn over the ground. Ported from Terrain's grass.ts, grass.vert/frag.glsl, meadow.glsl and rocks.ts,
// rewritten for the frame block and the store: the ground's height anywhere is `groundH` (the store and its tail), a blade's rank is its index and own number over a cell's most blades
// (never the zoom), a blade is seen by its length on screen (whole at 12 pixels, gone at 6) and comes and goes by narrowing to nothing, a rock has no cap (its numbers are in the constants texture).
import { FIELD_PRELUDE, type Lowered } from './field.ts';
import { FULL, GRID, HEAD, HEIGHT, LAND, MATTER } from './shaders.ts';

// ---- the one wind and the meadow's colour (terrain/wind.glsl, meadow.glsl) ----
const WIND_VARS = /* glsl */ `
#define uT fr_origin.w
const float uWind = 0.3;   // the weather's wind, 0 to 1 (the old v8's light breeze)
const vec2 WIND_DIR = vec2(-0.989, 0.148);
`;
export const RESOLVED =
  /* glsl */ 'float resolved(float size, float footprint) { return clamp(size / footprint - 1.0, 0.0, 1.0); }';
export const WIND = /* glsl */ `
float mdH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mdN(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(mdH(i), mdH(i + vec2(1, 0)), f.x), mix(mdH(i + vec2(0, 1)), mdH(i + vec2(1)), f.x), f.y); }
vec2 windDir(vec2 xz) {
  float veer = 0.8 * (mdN(xz * 0.008 + 0.01 * uT) - 0.5);
  float cv = cos(veer), sv = sin(veer);
  return vec2(WIND_DIR.x * cv - WIND_DIR.y * sv, WIND_DIR.x * sv + WIND_DIR.y * cv);
}
float windOctave(float a, float c, float size, float across, float speed, float ph, float k) { return mdN(vec2(a - speed * ph, c * size / across) / size + k); }
float windGust(vec2 xz) {
  vec2 wd = WIND_DIR, wc = vec2(-wd.y, wd.x);
  float a = dot(xz, wd), c = dot(xz, wc), ph = (1.5 + 6.0 * uWind) * uT;
  float g = 0.3 * windOctave(a, c, 16.0, 40.0, 1.0, ph, 0.0) + 0.4 * windOctave(a, c, 6.0, 12.0, 1.1, ph, 3.0) + 0.3 * windOctave(a, c, 2.2, 4.4, 1.2, ph, 5.0);
  return clamp(0.5 + 1.35 * (g - 0.5), 0.0, 1.0);
}
vec2 meadowBend(vec2 xz) { return windDir(xz) * (uWind * (0.2 + 1.2 * windGust(xz))); }
`;

export const MEADOW = /* glsl */ `
// the patches (x lush) and the blades' colours; the reference meadow has no dry patches, so the colour takes none; the blades' height is no patch's (it is the blade's own number)
float meadowGrain(vec2 xz) { return mdN(xz * 0.35); }
const vec3 MD_BASE = vec3(0.034, 0.064, 0.011), MD_TIP = vec3(0.15, 0.22, 0.038);   // linear, before the light: the reference's meadow (its mean about 0.14, 0.18, 0.035 as lit)
vec3 meadowBladeCol(float tm) { return mix(MD_BASE, MD_TIP, tm); }
float grassDensity(float d) { return 1.0 + 2.2 * (1.0 - smoothstep(2.5, 8.0, d)); }
const float BLADE_PX = 6.0;       // a blade is lost when its length spans this many pixels, whole at twice that
const float PX_REF = 0.00104;     // radians a pixel spans at a 50 degree view on 900 pixels: where the thinning began (6 m) and its scale (5 m) were measured
float meadowCount(float d, float px) { float f = d * px; return 1.0 / (1.0 + max(0.0, f - 6.0 * PX_REF) / (5.0 * PX_REF)); }
float bladeSeen(float h, float d, float px) { return resolved(h / BLADE_PX, d * px); }
`;

// ---- the meadow's strokes: one function the ground (and later the blades) evaluates, at every distance ----
// Four octaves of strokes, 0.3 m x 3^k long (blades, clumps, tussocks, swales), each a streak stretched along the wind's comb in a noise whose cell is its length; an octave shows while a stroke spans
// 3 pixels of the footprint and fades to its own mean (zero: the strokes are symmetric about 1) below that, so the mean colour never changes with distance or zoom. The gust field moves them:
// the swell (150 m to 600 m, travelling faster than the gusts) rolls bands over far hills, the gust turns the strokes and lights the leaning side by the sun.
export const STROKES = /* glsl */ `
float windSwell(vec2 xz, float fp) {
  vec2 wd = WIND_DIR, wc = vec2(-wd.y, wd.x);
  float a = dot(xz, wd), c = dot(xz, wc), ph = (1.5 + 6.0 * uWind) * uT * 2.5;
  float g1 = mix(0.5, mdN(vec2((a - ph) / 150.0, c / 400.0) + 11.0), resolved(150.0, fp));
  float g2 = mix(0.5, mdN(vec2((a - 1.3 * ph) / 600.0, c / 1500.0) + 23.0), resolved(600.0, fp));
  return clamp(0.5 + 1.6 * (0.5 * (g1 + g2) - 0.5), 0.0, 1.0);
}
float windGustLod(vec2 xz, float fp) {
  vec2 wd = WIND_DIR, wc = vec2(-wd.y, wd.x);
  float a = dot(xz, wd), c = dot(xz, wc), ph = (1.5 + 6.0 * uWind) * uT;
  float g = 0.3 * mix(0.5, windOctave(a, c, 16.0, 40.0, 1.0, ph, 0.0), resolved(16.0, fp))
          + 0.4 * mix(0.5, windOctave(a, c, 6.0, 12.0, 1.1, ph, 3.0), resolved(6.0, fp))
          + 0.3 * mix(0.5, windOctave(a, c, 2.2, 4.4, 1.2, ph, 5.0), resolved(2.2, fp));
  return clamp(0.5 + 1.35 * (g - 0.5), 0.0, 1.0);
}
// Strokes STAND: a blade of height H rooted at a ground point, seen from eye height h at distance d, covers the ground along the line of sight for H*d/h, so each octave's cells are made in the view's own
// frame: across the view in metres, along it in log distance (a cell is as long as its stroke is, wherever it stands), a stroke a thin segment from its root away from the eye, its tip leaning with the wind.
// Octave k's blades are 0.35 m x 3^k tall and a tenth as wide; an octave shows while its stroke is 1 to 2 pixels wide and fades to its mean (zero) below that.
// a brightness multiplier about 1 (its mean is 1 at any footprint); f the pixel's footprint across the view, hE the eye's height over the ground there
float meadowStrokes(vec2 xz, float f, float hE) {
  vec2 rel = xz - fr_eye.xz;
  float d = max(length(rel), 0.5);
  // the eye's own polar frame (no camera yaw in it): across = angle round the eye times distance, along = log distance, so the line of sight is the radial direction
  // (the seam where the angle wraps, behind the eye's -x side, only cuts the strokes that cross it)
  float u = atan(rel.y, rel.x) * d;
  vec2 right = vec2(-rel.y, rel.x) / d;
  float gust = windGustLod(xz, f);
  float swell = windSwell(xz, f);
  vec2 wd0 = windDir(xz);
  float sunSide = dot(wd0, normalize(fr_sun.xz + 1e-4));
  float lean = dot(wd0, right) * (0.4 + 1.2 * gust);   // across the view, the tips' lean
  float m = 0.0;
  for (int k = 0; k < 5; k++) {
    float H = 0.35 * pow(3.0, float(k));
    float wS = H * 0.1;
    float w = clamp(wS / f - 1.0, 0.0, 1.0);
    if (w <= 0.0) continue;
    float hEff = max(hE, H);
    float W = wS / 0.35;                                  // the cell across the view
    float vc = 0.7 * (hEff / H) * log(d) + float(k) * 3.1;   // along it, in strokes
    float row = floor(vc);
    // every row of cells is shifted across by a number of its own, and each stroke leans its own way: no column lines up with the next row's, no pattern runs along the view
    vec2 q = vec2(u / W + float(k) * 5.3 + 9.0 * mdH(vec2(row, 1.7 + float(k))), vc);
    vec2 id = floor(q), c = q - id;
    vec3 h = vec3(mdH(id + 17.0 * float(k)), mdH(id.yx * 1.7 + 3.3 + 17.0 * float(k)), mdH(id * 2.3 + 9.1 + float(k)));
    float slant = 0.9 * (mdH(id * 1.31 + 4.7 + float(k)) - 0.5);
    float y0 = 0.5 * h.y, len = 0.45 + 0.4 * h.z;
    float t = (c.y - y0) / len;
    float x0 = 0.5 + 0.3 * (h.z - 0.5) + (slant + 0.28 * lean) * (t - 0.5) * 0.6 * (0.6 + t);
    float hw = 0.175 * (1.0 - 0.75 * clamp(t, 0.0, 1.0));
    float aa = max(f / W, 1e-3);
    float cov = smoothstep(-aa, aa, hw - abs(c.x - x0)) * smoothstep(0.0, 0.03, t) * smoothstep(0.0, 0.03, 1.0 - t) * step(0.4, h.x);
    float body = 0.2;
    float cv = cov * (0.3 + 1.4 * t * t + body) - body;     // dark body, bright wiry tip; the mean is near zero
    m += w * (0.95 - 0.1 * float(k)) * (0.7 + 0.6 * gust) * cv;
  }
  // clumps and dark pockets inside the canopy: smooth noise in the ground's own metres, each scale showing while a pocket spans 3 pixels, fading to its mean below that
  float pocket = 0.0;
  for (int k = 0; k < 3; k++) {
    float sz = 1.1 * pow(5.0, float(k));
    float wp = clamp(sz / (3.0 * f) - 1.0, 0.0, 1.0);
    pocket += wp * (smoothstep(0.55, 0.8, mdN(xz / sz + 31.0 * float(k) + 0.02 * uT)) - 0.14);
  }
  m -= 0.5 * pocket;
  // the fine mottle: the same character at every distance, a cell two pixels wide, in amplitude fading slowly with the air between
  float c1 = max(0.04, 2.2 * f);
  float amp = 1.1 / pow(1.0 + d / 500.0, 0.6);
  m += amp * (0.7 * (mdN(xz / c1 + 3.1) - 0.5) + 0.5 * (mdN(xz / (2.7 * c1) + 7.3) - 0.5) + 0.4 * (mdN(xz / (0.5 * c1) + 1.9) - 0.5)) * (0.7 + 0.6 * gust);
  float side = 0.4 + 0.6 * sunSide;
  return max(0.1, 1.0 + m + 0.5 * (swell - 0.5) * side + 0.35 * (gust - 0.5) * side * resolved(2.0, f));
}
`;

/** The meadow's cover store: per grid node the share of the ground that is meadow (its field is positive, the matter leaves it grass, dry of the rivers, clear of the small rocks). */
export const meadowCoverProgram = (ground: Lowered, where: Lowered) => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${MATTER}${ground.glsl}${where.glsl}
uniform highp sampler2D uWater;
uniform sampler2D uShade;
uniform sampler2D uRockCover;
const float RIVER_MARGIN = 0.65;
out vec4 o;
void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  vec2 p = placeAt(float(ij.x) * DU, float(ij.y) * DU);
  float h = storeNode(ij.x, ij.y);
  float slope = atan(length(texelFetch(uShade, ij, 0).xy));
  float wl = texelFetch(uWater, ij, 0).x;
  float stones = texelFetch(uRockCover, ij, 0).w;
  float cover = W_store(p, 1e30) > 0.0 && h >= fr_sea.x && h >= wl + RIVER_MARGIN && stones < 0.5 ? grassCover(slope, h - fr_sea.x) : 0.0;
  o = vec4(cover, 0.0, 0.0, 1.0);
}`,
});

/** The blade's vertex shader: Quick_Grass's taper, lean, wind and thickening (SimonDev, MIT), as grass.vert.glsl; the ground is the store's (`groundH`). The tuft's width and the blade's height are drawn by its own number. */
const GRASS_VS = /* glsl */ `
uniform highp sampler2D uWater;
uniform sampler2D uShade;
uniform sampler2D uRockCover;
uniform float uCell, uW, uSegs;
uniform vec2 uC0;
uniform vec3 uWedge;   // the view's wedge on the ground: its axis (x, z) and the cosine of its half angle (below -1: all round)
uniform vec3 uRing;    // the ring's near and far end, and a cell's blades at the most there can be: a blade's rank is (its index + its jitter) over this, the same at every zoom
uniform vec4 uBand;    // where the ring's blades come in (from, to) and go out (from, to)
out vec3 vCol; out vec3 vN; out vec3 vP; out float vT;
const int TUFT = 3;
const float GRASS_DMAX = 3.2;
const float GROW = 0.25;
const float RIVER_MARGIN = 0.65;   // metres: grass keeps this far off the water (the water's surface falls a metre a metre past the bed's edge, so a height is a distance)
uvec4 pcg4(uvec4 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  v ^= v >> 16u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  return v;
}
void main() {
  int V = (2 * int(uSegs) - 1) * 3;
  int blade = gl_VertexID / V, k = gl_VertexID - blade * V;
  int w = int(uW);
  ivec2 c = ivec2(uC0) + ivec2(gl_InstanceID % w, gl_InstanceID / w);
  vec2 eyeXZ = fr_eye.xz;
  float px = fr_view.x * fr_view.y;
  vec2 cc = (vec2(c) + 0.5) * uCell - eyeXZ;
  float cd = length(cc);
  float slack = 1.5 * uCell;
  if (cd - slack > uRing.y || cd + slack < uRing.x || (cd > 2.0 * slack + 3.0 && dot(cc, uWedge.xy) < uWedge.z * cd)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  uint seed = uint(fr_meadow.x) * 2654435761u;
  vec4 r = vec4(pcg4(uvec4(uvec2(c), uint(blade), 17u ^ seed))) / 4294967295.0;
  vec4 s = vec4(pcg4(uvec4(uvec2(c), uint(blade), 91u ^ seed))) / 4294967295.0;
  vec4 tu = vec4(pcg4(uvec4(uvec2(c), uint(blade / TUFT), 5u ^ seed))) / 4294967295.0;
  vec2 xz = (vec2(c) + tu.xy) * uCell + (r.xy - 0.5) * 0.012;
  vec2 rel = xz - eyeXZ;
  float dist = length(rel);
  float share = meadowCount(dist, px);
  float ring = (uBand.y > 0.0 ? smoothstep(uBand.x, uBand.y, dist) : 1.0) * (uBand.w > 0.0 ? 1.0 - smoothstep(uBand.z, uBand.w, dist) : 1.0);
  float hg = groundH(xz, 0.05);
  vec3 eye = fr_eye.xyz;
  vec3 base = vec3(xz.x, hg - 0.05, xz.y);
  vec3 pe = base - eye;
  float dens = grassDensity(dist);
  float rank = (float(blade) + r.w) / uRing.z;
  float keep = share * dens * ring / GRASS_DMAX;
  if (rank >= keep || hg < fr_sea.x || dot(pe, fr_camF.xyz) < -3.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  // where the meadow stands: its field is positive, the land's matter leaves it grass (not steep, not high), it is dry of the rivers, and clear of the small rocks
  float wl = -1e5; float up = log(1.0 + dist / R0); float th = atan(rel.y, rel.x);
  if (up < float(NU) * DU) wl = gridRead(uWater, up, th);
  float slope = 0.0;
  if (up > 0.2 && up < float(NU) * DU - 2.0 * DU) {
    vec4 sh = texture(uShade, vec2((up / DU + 0.5) / float(NU + 1), (th / DU + 0.5) / float(NT)));
    slope = atan(length(sh.xy));
  }
  float cov = grassCover(slope, hg - fr_sea.x);
  float stones = up < float(NU) * DU ? texture(uRockCover, vec2((up / DU + 0.5) / float(NU + 1), (th / DU + 0.5) / float(NT))).w : 0.0;
  if (W_store(xz, 1e30) <= 0.0 || r.z > cov * 1.1 || hg < wl + RIVER_MARGIN || stones > 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  int tri = k / 3, corner = k - tri * 3;
  int v = tri + (((tri & 1) == 0) ? corner : (corner == 0 ? 0 : 3 - corner));
  float row = float(v / 2), side = float(v & 1), t = row / uSegs;
  float H = mix(fr_stand.z, fr_stand.w, s.y);   // its height is its own number, never its rank or its distance
  float seen = bladeSeen(H, dist, px);
  if (seen <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float pxm = px * dist;
  float foot = uSegs > 2.5 ? 0.3 : (uSegs > 1.5 ? 0.6 : 1.0);
  float taperW = v == 2 * int(uSegs) ? 0.0 : (t < 0.12 ? mix(foot, 1.0, t / 0.12) : 1.0 - 0.92 * (t - 0.12) / 0.88);   // wiry: a third as wide, narrowing the whole length
  float W = 0.011 * (0.7 + 0.6 * s.w) / max(share, 1e-3);
  W = min(W, 1.5 * pxm + 0.01 * (1.0 - smoothstep(4.0, 16.0, dist)));
  W = min(max(W, pxm), H / mix(15.0, 6.0, smoothstep(3.0, 12.0, dist))) * taperW;
  W *= seen * clamp((keep - rank) / (GROW * keep), 0.0, 1.0) / (1.0 - 0.5 * GROW);
  float a = 6.2831853 * s.x;
  vec2 face = vec2(cos(a), sin(a)), across = vec2(-face.y, face.x);
  vec2 bend = meadowBend(xz);
  float lenF = clamp(H / 0.45, 0.6, 1.7);
  float own = lenF * (0.12 + 0.5 * s.z) * 0.8;
  vec2 Lv = mix(face * own, bend * lenF + face * (0.25 * own), 0.8 * smoothstep(0.0, 0.25, uWind));
  float flutter = 0.04 * sin(uT * 3.1 + 40.0 * s.x) * (0.3 + uWind);
  float lean = length(Lv) + flutter;
  vec2 ldir = normalize(Lv + 1e-4);
  vec2 vd = normalize(-rel + 1e-4);
  float vdn = abs(dot(face, vd));
  float thick = pow(1.0 - vdn, 4.0) * smoothstep(0.0, 0.2, vdn);
  float tt = t * t;
  vec3 p = base;
  p.xz += across * (side - 0.5) * W * (1.0 + 1.5 * thick) + ldir * (H * lean * (0.45 * t + 0.55 * tt));
  p.y += H * t * (1.0 - 0.25 * lean * lean * tt);
  vec3 n = normalize(vec3(face.x, lean * t * 0.8, face.y));
  vec3 q = p - eye;
  if (dot(n, q) > 0.0) n = -n;
  vN = normalize(mix(vec3(0.0, 1.0, 0.0), n, 0.4));
  float tone = (0.75 + 0.45 * fract(r.w * 61.7 + s.x)) * (0.8 + 0.4 * meadowGrain(xz));
  float tm = mix(0.33, t * t, smoothstep(0.0, 1.0, share));
  vCol = meadowBladeCol(tm) * tone;
  vT = t;
  vP = q;
  gl_Position = fr_viewProj * vec4(p, 1.0);
}`;

const GRASS_FS = /* glsl */ `
in vec3 vCol; in vec3 vN; in vec3 vP; in float vT;
out vec4 o;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(-vP);
  float sun = max(dot(n, fr_sun.xyz), 0.0) + 0.5 * pow(max(dot(-v, fr_sun.xyz), 0.0), 3.0) * vT;
  float sky = 0.5 + 0.5 * n.y, ao = mix(0.18, 1.0, vT * vT);   // dark at the base, bright at the tip
  vec3 fillDir = normalize(vec3(-fr_sun.x, 0.4, -fr_sun.z));
  float fill = max(dot(n, fillDir), 0.0);
  vec3 skyCol = texelFetch(uAmb, ivec2(0, 0), 0).rgb, gndCol = texelFetch(uAmb, ivec2(1, 0), 0).rgb, horCol = texelFetch(uAmb, ivec2(2, 0), 0).rgb;
  vec3 col = vCol * (fr_light.rgb * 2.4 * sun * mix(0.5, 1.0, vT) + mix(gndCol, skyCol, sky) * 0.9 * ao + horCol * 0.45 * fill);
  col = weathered(col, vP);
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;

/** The grass program's sources: the ground's field and the meadow's `where` (lowered as `W`, its constants after the others') are in the one shader. */
export const grassProgram = (ground: Lowered, where: Lowered) => ({
  vs: `${HEAD}${FIELD_PRELUDE}${GRID}${MATTER}${ground.glsl}${HEIGHT}${where.glsl}${WIND_VARS}${WIND}${RESOLVED}${MEADOW}${GRASS_VS}`,
  fs: `${HEAD}${LAND}${GRASS_FS}`,
});

// ---- rocks ----
const ROCK_VS = /* glsl */ `
uniform highp sampler2D uWater;
layout(location = 0) in vec3 aD;
layout(location = 1) in int aIdx;   // the rock's index, one per instance
out vec3 vP; out float vY; out vec3 vW; out vec3 vAlb;
const float R_EARTH = 6371000.0;
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void main() {
  int b = int(fr_stand.x) + 12 * aIdx;
  vec4 a = vec4(K(b), K(b + 1), K(b + 2), K(b + 3));   // x, z, height, width
  vec3 o = vec3(K(b + 4), K(b + 5), K(b + 6)); float turn = K(b + 7);
  float r = 1.0 + 0.5 * (vn(aD * 1.5 + o) - 0.5) + 0.28 * (vn(aD * 3.3 + o * 1.7) - 0.5) + 0.1 * (vn(aD * 7.1 + o * 2.3) - 0.5);
  float c = cos(turn), s = sin(turn);
  vec2 e = aD.xz * r * 0.5 * a.w * vec2(1.0 + 0.25 * sin(o.x), 1.0 - 0.25 * sin(o.x));
  vec2 w = a.xy + vec2(c * e.x - s * e.y, s * e.x + c * e.y);
  float yl = clamp(aD.y * r, -0.3, 1.0);
  float ground = groundH(a.xy, 0.3);
  float gv = groundH(w, 0.3);
  float y = max(ground + a.z * (0.15 + 0.85 * yl), gv - 0.15 * a.z);
  // a rock under a pixel is not drawn: the ground's roughness carries it (the rock coverage store)
  vec3 c0 = vec3(a.x, ground + 0.5 * a.z, a.y) - fr_eye.xyz;
  if (max(a.w, a.z) < fr_view.x * fr_view.y * length(c0)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vY = yl;
  vW = vec3(w.x, y, w.y);
  vAlb = pow(vec3(K(b + 8), K(b + 9), K(b + 10)), vec3(2.2));
  vec2 q = w - fr_eye.xz;
  vP = vec3(q.x, y - dot(q, q) / (2.0 * R_EARTH) - fr_eye.y, q.y);
  gl_Position = fr_viewProj * vec4(w.x, y, w.y, 1.0);
}`;

const ROCK_FS = /* glsl */ `
in vec3 vP; in float vY; in vec3 vW; in vec3 vAlb;
out vec4 o;
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));   // flat facets
  if (dot(n, vP) > 0.0) n = -n;
  float speck = 0.8 + 0.4 * h31(floor(vW * 1.5));
  vec3 alb = vAlb * speck * (0.7 + 0.3 * smoothstep(-0.3, 0.5, vY));
  float sun = max(dot(n, fr_sun.xyz), 0.0);
  float sky = 0.5 + 0.5 * n.y;
  vec3 fillDir = normalize(vec3(-fr_sun.x, 0.4, -fr_sun.z));
  float fill = max(dot(n, fillDir), 0.0);
  vec3 uSkyCol = texelFetch(uAmb, ivec2(0, 0), 0).rgb, uGndCol = texelFetch(uAmb, ivec2(1, 0), 0).rgb, uHorCol = texelFetch(uAmb, ivec2(2, 0), 0).rgb;
  vec3 col = alb * (fr_light.rgb * 2.4 * sun + mix(uGndCol, uSkyCol, sky) * 0.9 + uHorCol * 0.45 * fill);
  col = weathered(col, vP);
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;

export const rockProgram = (ground: Lowered) => ({
  vs: `${HEAD}${FIELD_PRELUDE}${GRID}${ground.glsl}${HEIGHT}${ROCK_VS}`,
  fs: `${HEAD}${LAND}${ROCK_FS}`,
});

// ---- the CPU's side: what the draw needs of a rock and a ring ----
export const ROCK_STRIDE = 12;
/** a number to a seed in [0, 1) */
export const fraction = (n: number): number => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};
export interface Rock {
  x: number;
  z: number;
  height: number;
  width: number;
  number: number;
  /** display-encoded colour */
  color: [number, number, number];
}
/** a rock's constants (ROCK_STRIDE): x, z, height, width, its number's offsets in the noise and its turn, its colour */
export function rockConstants(r: Rock): number[] {
  return [
    r.x,
    r.z,
    r.height,
    r.width,
    fraction(r.number) * 50,
    fraction(r.number + 1.7) * 50,
    fraction(r.number + 3.1) * 50,
    fraction(r.number + 5.3) * 6.2832,
    ...r.color,
    0,
  ];
}
/** the finest mesh a rock gets: an icosphere's edge splits */
export const MAX_DEPTH = 3;
/** the finest angle a pixel may span (the most zoom: 5 degrees over 1000 pixels): a rock's mesh depth is fixed by it, never by the zoom of the moment */
export const MAX_PX_ANGLE = (2 * Math.tan((5 * Math.PI) / 360)) / 1000;
export const rockDepth = (r: Rock, eye: readonly [number, number]): number => {
  const f = Math.max(1, Math.hypot(r.x - eye[0], r.z - eye[1])) * MAX_PX_ANGLE;
  return Math.min(MAX_DEPTH, Math.max(0, Math.ceil(Math.log2((0.53 * r.width) / (2 * f)))));
};

/** an icosphere's unit directions and triangles, each edge split `depth` times */
export function icosphere(depth: number): { dirs: Float32Array; tris: Uint16Array } {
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

// ---- the grass's rings: cells of 0.16 m x 2^k, each ring's blades in over the last fifth of the one before ----
export const CELL0 = 0.16;
export const RINGS: { end: number; segs: number }[] = [
  { end: 3, segs: 3 },
  { end: 6, segs: 2 },
  { end: 12, segs: 1 },
  { end: 24, segs: 1 },
  { end: 48, segs: 1 },
  { end: 64, segs: 1 },
  { end: 128, segs: 1 },
  { end: 256, segs: 1 },
  { end: 512, segs: 1 },
  { end: 1024, segs: 1 },
];
export const MARGIN = 0.2; // radians added to each side of the view's angle on the ground
export const D0 = 195; // blades a square metre at the first density (5 a cell of 0.16 m)
export const DMAX = 3.2; // the most grassDensity makes of it: a blade's rank is over a cell's blades at this density
export const PX_REF = 0.00104;
export const BLADE_PX = 6;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const dens = (d: number): number => 1 + 2.2 * (1 - smooth(2.5, 8, d));
export const share = (d: number, px: number): number => {
  const f = d * px;
  return 1 / (1 + Math.max(0, f - 6 * PX_REF) / (5 * PX_REF));
};
/** the farthest a blade of the longest length shows (metres): where it spans BLADE_PX pixels; each blade is the same blade at every zoom (its cell and number are the world's) */
export const reach = (longest: number, px: number): number => longest / BLADE_PX / Math.max(1e-6, px);

export interface View {
  eye: readonly [number, number, number];
  fwd: readonly number[];
  right: readonly number[];
  up: readonly number[];
  tn: number; // tan of half the vertical field of view
  aspect: number;
}
/** the ground's angles (radians, from north through east) the view sees: [low, high], or null when it sees all round (looking down or up) */
export function wedge(f: View): [number, number] | null {
  const tx = f.tn * f.aspect;
  const dirs: number[][] = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      dirs.push(
        [0, 1, 2].map((i) => (f.fwd[i] as number) + sx * tx * (f.right[i] as number) + sy * f.tn * (f.up[i] as number)),
      );
  for (const y of [-1, 1]) {
    const z = y * (f.fwd[1] as number);
    if (z > 0 && Math.abs(y * (f.right[1] as number)) <= tx * z && Math.abs(y * (f.up[1] as number)) <= f.tn * z)
      return null;
  }
  const d0 = [
    (f.fwd[0] as number) - tx * (f.right[0] as number) - f.tn * (f.up[0] as number),
    (f.fwd[2] as number) - tx * (f.right[2] as number) - f.tn * (f.up[2] as number),
  ];
  const a0 = Math.atan2(d0[0] as number, -(d0[1] as number));
  let lo = 0;
  let hi = 0;
  for (const d of dirs) {
    let a = Math.atan2(d[0] as number, -(d[2] as number)) - a0;
    a -= 2 * Math.PI * Math.round(a / (2 * Math.PI));
    lo = Math.min(lo, a);
    hi = Math.max(hi, a);
  }
  lo -= MARGIN;
  hi += MARGIN;
  return hi - lo > 2.8 ? null : [a0 + lo, a0 + hi];
}
