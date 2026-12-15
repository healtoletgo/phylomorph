// Populations (round 5): grass and rocks, instances placed by world cell and drawn over the ground. Ported from Terrain's grass.ts, grass.vert/frag.glsl, meadow.glsl and rocks.ts,
// rewritten for the frame block and the store: the ground's height anywhere is `groundH` (the store and its tail), a blade's rank is its index and own number over a cell's most blades
// (never the zoom), a blade is seen by its length on screen (whole at 6 pixels, gone at 3) and comes and goes by narrowing to nothing, a rock has no cap (its numbers are in the constants texture).
import { FIELD_PRELUDE, type Lowered } from './field.ts';
import { HASH, hash3, RESOLVED, STREAM } from './hash.ts';
import { FULL, GRID, HEAD, HEIGHT, LAND, MATTER, ROCK_STRIDE } from './shaders.ts';
import { WIND } from './wind.ts';

// ---- the meadow's response to the one wind (wind.ts), and its colour (meadow.glsl) ----
export const MEADOW_BEND = /* glsl */ `
// how far the blades lean for a metre a second of wind: 0.24 / 7.3 m/s, what the old v8's breeze (0.3) bent them,
// so the meadow looks as it did; the meadow reads the wind's velocity and answers it, the wind knows no meadow
const float GRASS_LEAN = 0.0329;
vec2 meadowBend(vec2 xz) { float un; return wind(xz, 0.0, 0.0, un) * GRASS_LEAN; }
`;

export const MEADOW = /* glsl */ `${HASH}${RESOLVED}
#define MEADOW_NO uint(fr_meadow.x)   // the meadow's number: its patches, blades and tufts are streams of it
// the patches (x lush) and the blades' colours; the reference meadow has no dry patches, so the colour takes none; the blades' height is no patch's (it is the blade's own number)
float meadowGrain(vec2 xz) { return vnoise(xz * 0.35, streamSalt(MEADOW_NO, S_MEADOW_PATCH)); }
// the earth between the blades, as a multiplier of the grass matter (the blades themselves are bladeShade's)
const vec3 VOL_EARTH = vec3(1.4, 1.0, 1.5);
const vec3 MD_BASE = vec3(0.034, 0.064, 0.011), MD_TIP = vec3(0.15, 0.22, 0.038);   // linear, before the light: the reference's meadow (its mean about 0.14, 0.18, 0.035 as lit)
vec3 meadowBladeCol(float tm) { return mix(MD_BASE, MD_TIP, tm); }
const float GRASS_DENSITY = 3.2;   // blades a cell holds, in units of the first density, at every distance: the midground is as dense as what is underfoot
const float BLADE_PX = 3.0;       // a blade is lost when its length spans this many pixels, whole at twice that
const float PX_REF = 0.00104;     // radians a pixel spans at a 50 degree view on 900 pixels: where the thinning began (6 m) and its scale (5 m) were measured
const float FAR_PX_M = 0.02;      // metres a pixel spans where the blades are thinned again, to a steady number a pixel (past the look of the first 30 m at an ordinary zoom)
float meadowCount(float d, float px) { float f = d * px; return 1.0 / (1.0 + max(0.0, f - 6.0 * PX_REF) / (5.0 * PX_REF)) / (1.0 + max(0.0, f - FAR_PX_M) / FAR_PX_M); }
const float FACING_REF = 0.25;    // how squarely the eye sees the ground where the look was set (a few metres ahead of a standing eye)
// past FAR_PX_M a pixel spans more ground the lower it is seen (facing: the sine of that angle): the blades thin by it too, so a pixel holds a steady number of them on a low far hill as on a facing one
float meadowFacing(float facing, float f) { return mix(1.0, clamp(facing / FACING_REF, 0.1, 1.0), smoothstep(FAR_PX_M, 2.0 * FAR_PX_M, f)); }
// and never more than PIXEL_BLADES a pixel: n blades a square metre, a pixel f metres across seeing its ground at the sine facing spans f * f / facing of it. Half a blade a
// pixel binds only where a narrow view looks along far ground (counted at 5° on a phone: about six a pixel there, none of the views at 60° changed); the stricter of the two rules applies
const float PIXEL_BLADES = 0.5;
// the height up a blade the dropped ranks hide, as a share of it: a ray to a point at height t up crosses (1-t) H / tan(elevation) of the canopy, meeting n_dropped * w blades a metre of it, so it is
// clear with chance exp(-k (1-t)) with k = n_dropped w H / tan(elevation); the expected hidden share is 1 - (1 - exp(-k)) / k. w: the volume's blade width (0.011) times its taper's mean (a half) and the mean of |sin| of its facing (2/pi)
const float BLADE_W_SEEN = 0.011 * 0.5 * 0.6366;
float hidden(float dropped, float H, float tanElev) { float k = dropped * BLADE_W_SEEN * H / max(tanElev, 0.03); return k < 1e-3 ? 0.5 * k : 1.0 - (1.0 - exp(-k)) / k; }
float meadowThin(float facing, float f, float n) { return min(meadowFacing(facing, f), PIXEL_BLADES * max(facing, 0.02) / max(n * f * f, 1e-9)); }
float bladeSeen(float h, float d, float px) { return resolved(h / BLADE_PX, d * px); }
`;

/** A blade's colour and light, one function for the geometry blades and the volume's hits: its albedo (meadowBladeCol and tone), the sun with the glow where it is behind the blade, the sky and ground
 * ambient dimmed toward the root, the horizon's fill. t is the height up its own blade, n its normal, v the way to the eye. Lit colour, before the haze. */
export const BLADE_LIGHT = /* glsl */ `
// what bladeShade reads that is one value for a pixel (the sky's light, the fill's way, the glow toward the eye v): the volume makes it once, before its steps
struct BladeAmb { vec3 sky; vec3 gnd; vec3 hor; vec3 fillDir; float glow; };
BladeAmb bladeAmb(vec3 v) {
  return BladeAmb(texelFetch(uAmb, ivec2(0, 0), 0).rgb, texelFetch(uAmb, ivec2(1, 0), 0).rgb, texelFetch(uAmb, ivec2(2, 0), 0).rgb,
    normalize(vec3(-fr_sun.x, 0.4, -fr_sun.z)), 0.5 * pow(max(dot(-v, fr_sun.xyz), 0.0), 3.0));
}
vec3 bladeShadeA(vec3 alb, float t, vec3 n, BladeAmb a) {
  alb *= 1.0 + t * t * t * t;   // the tips a little brighter
  float sun = max(dot(n, fr_sun.xyz), 0.0) + a.glow * t;
  float sky = 0.5 + 0.5 * n.y, ao = mix(0.4, 1.0, t);
  float fill = max(dot(n, a.fillDir), 0.0);
  return alb * (fr_light.rgb * 2.4 * sun * mix(0.5, 1.0, t) + mix(a.gnd, a.sky, sky) * 0.9 * ao + a.hor * 0.45 * fill);
}
vec3 bladeShade(vec3 alb, float t, vec3 n, vec3 v) { return bladeShadeA(alb, t, n, bladeAmb(v)); }
`;

// ---- the meadow's blade volume: the ground's shader marches through the blades' own tile ----
// The tile is our blades (tufts of three, their own heights, widths and numbers, as GRASS_VS draws them) seen from above and baked once per meadow into a repeating texture with mips: per texel
// the blade standing there (its height fraction, its own number, how far from its axis), all multiplied by how much of the texel it covers. Two tiles of incommensurate sizes carry half the blades each;
// each is read through the world cell it stands in (a cell's own turn and offset, the cell's border wobbled by noise) and the world's own noise thins, raises and tints them, so the repeat never shows.
/** the farthest the geometry blades stand (metres), whatever the zoom: past it the meadow is the ground's volume of blades, which carries the same look (the view's zoom computes nothing) */
export const GRASS_REACH = 1024;
export const TILE_PX = 1024;
export const TILES = [
  { size: 1.7, cells: 12, tufts: 4, seed: 0 },
  { size: 2.9, cells: 16, tufts: 5, seed: 41 },
] as const;
export const tileProgram = () => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}
uniform float uSize, uCells, uTufts, uSeed;
uniform vec2 uHeights;   // the meadow's blade height, lowest and highest
out vec4 o;
${HASH}
void main() {
  float texel = uSize / ${TILE_PX}.0;
  vec2 p = gl_FragCoord.xy * texel;
  float cs = uSize / uCells;
  int N = int(uCells);
  ivec2 c0 = ivec2(floor(p / cs));
  uint tn = uint(fr_meadow.x) * 64u + uint(uSeed);   // this tile's own number: the meadow's and its place in TILES
  uint sTuft = streamSalt(tn, S_TILE_TUFT), sRoot = streamSalt(tn, S_TILE_BLADE_ROOT), sTrait = streamSalt(tn, S_TILE_BLADE_TRAIT);
  float best = -1.0;
  vec4 res = vec4(0.0);
  for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
    ivec2 cc = c0 + ivec2(dx, dy);
    ivec2 cw = ((cc % N) + N) % N;
    for (int k = 0; k < int(uTufts); k++) {
      vec4 tu = rand4(sTuft, ivec3(cw, k));
      vec2 tp = (vec2(cc) + tu.xy) * cs;
      for (int b = 0; b < 3; b++) {
        int blade = k * 3 + b;
        vec4 r = rand4(sRoot, ivec3(cw, blade));
        vec4 s = rand4(sTrait, ivec3(cw, blade));
        vec2 pos = tp + (r.xy - 0.5) * 0.012;
        float r0 = 0.003 * (0.7 + 0.6 * s.w);
        float d = length(p - pos);
        float occ = clamp((r0 - d) / texel + 0.5, 0.0, 1.0);
        float hf = mix(uHeights.x / max(uHeights.y, 1e-3), 1.0, s.y);
        if (occ > 0.0 && hf > best) { best = hf; res = vec4(hf, r.w, d / r0, 1.0) * occ; }
      }
    }
  }
  o = res;
}`,
});

export const VOLUME = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uTiles;
const float TILE_A = ${TILES[0].size}, TILE_B = ${TILES[1].size}, TILE_PX = ${TILE_PX}.0;
const float BLADE_W = 0.006;
const float FAR_F0 = 0.03;    // metres a pixel spans where the blades are first read wider than they are, among the geometry blades
const float FAR_F1 = 0.004;   // and past them (from twice their reach): earlier, so the far meadow's blades stay strokes and never thin to speckle
const float FAR_D0 = 30.0;   // the geometry blades' end: past it the canopy grows with distance
const float VOL_UNDER_STEPS = 3.0;   // the volume's steps under the geometry blades, past twice FAR_D0
// a tile read through the world cell it stands in: the cell's own turn and offset, its border wobbled by noise (no straight seam)
// the cell a tile is read through: its turn a and offset off, from the cell's number and the tile's own (the meadow's, and 0 or 41: its place in TILES), the border wobbled by noise
void tileCellOf(vec2 xz, float size, float cell, float seed, out float a, out vec2 off) {
  uint tn = uint(fr_meadow.x) * 64u + uint(seed);
  vec2 w = vec2(vnoise(xz * 0.31, streamSalt(tn, S_TILE_WOBBLE_X)), vnoise(xz * 0.31, streamSalt(tn, S_TILE_WOBBLE_Y))) - 0.5;
  ivec2 id = ivec2(floor(xz / cell + 0.6 * w));
  a = 6.2831853 * rand01(streamSalt(tn, S_TILE_TURN), ivec3(id, 0));
  uint so = streamSalt(tn, S_TILE_OFFSET);
  off = vec2(rand01(so, ivec3(id, 0)), rand01(so, ivec3(id, 1))) * size;
}
// a tile read through the world cell it stands in
vec4 tileRead(float layer, vec2 xz, float size, float cell, float seed, float lod) {
  float a; vec2 off; tileCellOf(xz, size, cell, seed, a, off);
  float c = cos(a), s = sin(a);
  return textureLod(uTiles, vec3((vec2(c * xz.x - s * xz.y, s * xz.x + c * xz.y) + off) / size, layer), lod);
}
// the same read with the pixel's footprint given as two axes on the ground (metres): a long one along the ray's run, a short one across it. The tile's mips are anisotropically filtered, so a thin upright blade
// stays a stroke along the run and does not blur into the mean (the mip follows the short axis)
vec4 tileGrad(float layer, vec2 xz, float size, float cell, float seed, vec2 ax, vec2 ay) {
  float a; vec2 off; tileCellOf(xz, size, cell, seed, a, off);
  float c = cos(a), s = sin(a);
  mat2 R = mat2(c, s, -s, c) / size;
  return textureGrad(uTiles, vec3((vec2(c * xz.x - s * xz.y, s * xz.x + c * xz.y) + off) / size, layer), R * ax, R * ay);
}
// the meadow's albedo seen by the ray rdv (eye to ground) arriving at the ground point P, a pixel f metres across: stepped down through the canopy from its top, each step the tile read at the
// ray's place (less the wind's bend at that height), at the mip its footprint (across: f, along the ray: the step's run) asks for, its coverage the step's chance to stop the ray
// Returns the blades' own lit colour (bladeShade at each hit, premultiplied by its coverage) and in .a what the ray leaves for the ground beneath; clumpK (mean one) scales the whole.
vec4 meadowVolume(vec2 P, vec3 rdv, vec3 gn, float f, out float clumpK) {
  clumpK = 1.0;
  float Hm = fr_stand.w;
  if (Hm <= 0.0 || fr_meadow.y > 0.5) return vec4(0.0, 0.0, 0.0, 1.0);   // fr_meadow.y: the volume switched off (the benchmark's stages, Spine.off)
  // past the blades' end the canopy grows with distance (heights, run and widths alike, by sc): the far meadow is the meadow at the blades' end seen again, its strokes the size they are there.
  // fs is the pixel in that grown canopy. The tile itself is read at Q, sc times the widening kw (a pixel wider than a blade reads fewer, wider blades, as the geometry's survivors widen); Q is
  // never a continuous function of distance in the read (that sends every point along a line of sight to one place in the tile: vertical streaks), but two octaves of it, shared among the steps
  float dE = length(P - fr_eye.xz);
  float sc = max(1.0, dE / FAR_D0);
  float fs = f / sc;
  float kw = max(1.0, fs / mix(FAR_F0, FAR_F1, smoothstep(FAR_D0, 2.0 * FAR_D0, dE)));
  float Q = sc * kw;
  float lq = log2(Q), q0 = exp2(floor(lq)), qw = smoothstep(0.0, 1.0, fract(lq));
  float Hs = Hm * sc;
  // metres along the ground, toward the eye, a metre higher above the ground's own plane (gn its normal): a face that looks at the eye is crossed in a short run, as the ground is
  vec2 slope = rdv.xz / min(dot(rdv, gn) / max(gn.y, 0.2), -0.04);
  float sl = length(slope);
  if (sl > 5.0) slope *= 5.0 / sl;                // (the canopy seen from under 11 degrees is read as from 11: the run stays within a few tile cells)
  // the start's jitter belongs to the grass: a hash of where the ray enters the canopy, in cells of a power of two near the pixel (a cell that grows with distance streaks the same way)
  float jcell = exp2(floor(log2(max(0.004 * Q, 0.5 * f))));
  float jit = rand01(streamSalt(MEADOW_NO, S_MEADOW_JITTER), ivec3(ivec2(floor((P + slope * Hs) / jcell)), 0));
  vec3 eyeDir = normalize(vec3(-rdv.x, 0.0, -rdv.z) + vec3(1e-4, 0.0, 0.0));   // toward the eye along the ground: an upright blade turns its face to the view
  // the steps: as many as the canopy's parallax has pixels. The ray's run from the canopy's top to its base is |slope| Hs metres along the ground, a pixel across the view f metres, so the top and base of
  // the canopy separate on screen by |slope| Hs / f pixels, and a step a pixel apart (never fewer than VOL_UNDER_STEPS, never more than 12) shows no gap. The count is a float, the last step cut by the jitter
  float nf = clamp(length(slope) * Hs / max(f, 1e-5), VOL_UNDER_STEPS, 12.0);
  nf = mix(nf, VOL_UNDER_STEPS, smoothstep(FAR_D0, 2.0 * FAR_D0, dE));   // past the blades' first 30 m the geometry blades stand over it everywhere: it shows only between them, so a few steps do
  int n = int(ceil(nf));
  float ds = length(slope) * Hs / nf;
  float fp = 1.5 * f / Q;   // the pixel in the tile's own metres: what blurs a blade into the mean is the pixel across the view; the run along the ray is read as a stroke (tileGrad)
  float lodA = clamp(log2(fp * TILE_PX / TILE_A), 0.0, 10.0), lodB = clamp(log2(fp * TILE_PX / TILE_B), 0.0, 10.0);
  float coarse = smoothstep(0.5, 2.5, 0.5 * (lodA + lodB));
  vec2 sd = slope / max(length(slope), 1e-4);
  vec2 axRun = sd * max(ds, f), axAcross = vec2(-sd.y, sd.x) * f;
  // the world's own variation at 3 to 15 m: blade height, clump density, tone
  float hs = 0.75 + 0.5 * (0.6 * vnoise(P * 0.12, streamSalt(MEADOW_NO, S_MEADOW_HEIGHT_A)) + 0.4 * vnoise(P * 0.3, streamSalt(MEADOW_NO, S_MEADOW_HEIGHT_B)));
  float dw = 0.5 + 0.7 * (0.6 * vnoise(P * 0.2, streamSalt(MEADOW_NO, S_MEADOW_DENSITY_A)) + 0.4 * vnoise(P * 0.08, streamSalt(MEADOW_NO, S_MEADOW_DENSITY_B)));
  vec2 bend = meadowBend(P);
  float Hg = 0.8 * Hs * hs, lenF = clamp(Hg / (0.45 * sc), 0.6, 1.7);
  // the population is one: the geometry draws the ranks it keeps (its share, as bladeKeep reckons it), the volume draws what it drops, as the dropped share of the same tile's cover
  float kept = meadowCount(f, 1.0);
  kept *= meadowThin(max(-dot(rdv, gn), 0.0), f, 195.0 * GRASS_DENSITY * kept);
  float dropped = unbakedAt(P, dE) ? 1.0 : 1.0 - kept;   // a subcell whose rows are not baked yet draws no blades: the volume stands in for all of them
  vec3 acc = vec3(0.0);
  float T = 1.0;
  // one value for the pixel, out of the steps: the light's inputs, the grain's tone, the lean
  BladeAmb amb = bladeAmb(-rdv);
  float grainK = 0.8 + 0.4 * meadowGrain(P);
  float lean = length(bend) * lenF;
  for (int i = 0; i < 12; i++) {
    if (i >= n || T < 0.002) break;   // (past the step that leaves under 0.2% of the light, the rest can't be seen)
    if (float(i) + jit >= nf) break;
    float z = Hs * (1.0 - (float(i) + jit) / nf);
    float tt = clamp(z / Hg, 0.0, 1.0);
    vec2 root = P + slope * z - bend * (Hg * lenF * (0.45 * tt + 0.55 * tt * tt));
    // each step reads one of the two octaves, the finer with the chance 1 - qw (a hash of the step and the grass's own jitter): the blend is in the steps, at one read a step
    float qs = fract(jit * 7.31 + float(i) * 0.618034) < qw ? 2.0 * q0 : q0;
    vec4 a = tileGrad(0.0, root / qs, TILE_A, 2.0, 0.0, axRun / qs, axAcross / qs);
    vec4 b = tileGrad(1.0, root / qs, TILE_B, 3.3, 41.0, axRun / qs, axAcross / qs);
    float c = a.w + b.w - a.w * b.w;
    if (c < 0.003) continue;
    vec3 q = mix(b.xyz / max(b.w, 1e-3), a.xyz / max(a.w, 1e-3), a.w / (a.w + b.w + 1e-5));   // height fraction, number, radius
    float H = q.x * Hs * hs;
    float vis = smoothstep(H + 0.015 * sc, H - 0.015 * sc, z);
    float tw = 1.0 - 0.8 * clamp(z / max(H, 1e-3), 0.0, 1.0);
    float inside = mix(smoothstep(tw + 0.12, tw - 0.12, q.z), tw, coarse);
    float thin = mix(smoothstep(dw + 0.08, dw - 0.08, q.y), clamp(dw, 0.0, 1.0), coarse);
    float cov = c * vis * inside * thin;
    float alpha = (1.0 - pow(1.0 - min(cov, 0.99), clamp(ds / (BLADE_W * Q), 1.0, 12.0))) * dropped;
    float zr = clamp(z / max(H, 1e-3), 0.0, 1.0);
    float tone = mix(0.8 + 0.4 * fract(q.y * 61.7), 1.0, coarse) * grainK;
    // the blade as the geometry draws it: its normal faces the view, leaning with the wind more toward the tip, a share of it up (GRASS_VS)
    vec3 bn = normalize(vec3(eyeDir.x, lean * zr * 0.8, eyeDir.z));
    bn = normalize(mix(vec3(0.0, 1.0, 0.0), bn, 0.4));
    vec3 bc = bladeShadeA(meadowBladeCol(sqrt(zr)) * mix(2.0, 1.0, zr * zr) * tone, zr, bn, amb);
    acc += T * alpha * bc;
    T *= 1.0 - alpha;
  }
  // past a blade under a pixel the canopy shows its clumps: the tile's own cover and height at the pixel's scale (never finer than 2 cm), a contrast about their mean (so the mean stays)
  float fm = max(1.5 * f, 0.06);
  vec4 ma = tileRead(0.0, P, TILE_A, 2.0, 0.0, clamp(log2(fm * TILE_PX / TILE_A), 0.0, 10.0));
  vec4 mb = tileRead(1.0, P, TILE_B, 3.3, 41.0, clamp(log2(fm * TILE_PX / TILE_B), 0.0, 10.0));
  vec4 ta = textureLod(uTiles, vec3(0.5, 0.5, 0.0), 10.0), tb = textureLod(uTiles, vec3(0.5, 0.5, 1.0), 10.0);
  float mot = (ma.x + mb.x) / max(ta.x + tb.x, 1e-4);
  // and the irregular mottling of the pixel's own size (a power of two near it), from the world: two octaves of noise, mean one
  float cell = exp2(floor(log2(max(2.5 * f, 0.04))));
  float fine = (vnoise(P / cell, streamSalt(MEADOW_NO, S_MEADOW_MOTTLE_A)) - 0.5) + 0.7 * (vnoise(P / (3.1 * cell), streamSalt(MEADOW_NO, S_MEADOW_MOTTLE_B)) - 0.5);
  float clump = clamp(1.0 + (mot - 1.0) + 0.4 * fine, 0.4, 1.8);
  clumpK = mix(1.0, clump, coarse * smoothstep(0.003, 0.025, f) * (1.0 - smoothstep(0.03, 0.09, f)));
  return vec4(acc, T);
}
`;

// where the meadow can stand, one test for the cover store and the blade table's direct read (needs the meadow's `where`, lowered as W): its field positive, the ground clear of the rivers' margin (the
// water's surface falls a metre a metre past the bed's edge, so a height is a distance) and of the small rocks (their mask, stones)
const MEADOW_COVER = /* glsl */ `
const float RIVER_MARGIN = 0.65;   // metres: grass keeps this far off the water
bool meadowDry(vec2 p, float h, float wl, float stones) { return W_store(p, 1e30) > 0.0 && h >= wl + RIVER_MARGIN && stones < 0.5; }
`;

/** The meadow's cover store: per grid node the share of the ground that is meadow (its field is positive, the matter leaves it grass, dry of the rivers, clear of the small rocks). */
export const meadowCoverProgram = (ground: Lowered, where: Lowered) => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${MATTER}${ground.glsl}${where.glsl}${MEADOW_COVER}
uniform highp sampler2D uWater;
uniform sampler2D uRockCover;
out vec4 o;
void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  vec2 p = placeAt(float(ij.x) * DU, float(ij.y) * DU);
  float h = storeNode(ij.x, ij.y);
  float wl = texelFetch(uWater, ij, 0).x;
  float stones = texelFetch(uRockCover, ij, 0).w;
  float cover = h >= fr_sea.x && meadowDry(p, h, wl, stones) ? grassCover(0.0, h - fr_sea.x) : 0.0;   // (the slope is the pixel's: the matter it is drawn as, see the ground's shader)
  o = vec4(cover, 0.0, 0.0, 1.0);
}`,
});

/** The blade table (meta/design/landfall-review-2026-12-15.md, "three clocks"): what a blade is for this PLACE, worked out once (BLADE_BAKE_VS) and read by each of its vertices every frame (GRASS_VS).
 * A table row is (the ground's height under the blade's root, 1), or zero for a slot that is nothing here: outside the ring, under the sea, not meadow. Nothing in it depends on the view: the ground
 * and the cover are read at the place's finest footprint (uFinePx), so a row baked at any zoom is right at every zoom. The view's own tests (the wedge, rank against keep, bladeSeen, behind the eye) are the draw's.
 * The root itself is not in it: the draw works it out from the blade's numbers (three hashes) to thin by rank before it reads the table, as most slots are thinned away.
 * A subcell's slots are a block of rows: the instance's aBase, then the slot; laid in rows of TABLE_W (the scene's pool keeps a block for each subcell while the place lasts). */
export const TABLE_W = 4096;
const BLADE_COMMON = /* glsl */ `
uniform float uCell, uSegs;
uniform float uSub;   // the cell's subcells a side (subdivisions): a draw is of one subcell's blades, those whose tuft's number falls in it
layout(location = 0) in vec4 aCell;   // the cell (its world index), the subcell, and how squarely the eye sees its ground (grassCells lists the subcells the view's wedge holds, so none is run only to be thrown away)
uniform vec3 uRing;    // the ring's near and far end, and a cell's blades at the most there can be: a blade's rank is (its index + its jitter) over this, the same at every zoom
uniform vec4 uBand;    // where the ring's blades come in (from, to) and go out (from, to)
layout(location = 1) in float aBase;   // the first row of the subcell's block in the blade table
const int TABLE_W = ${TABLE_W};
const int TUFT = 3;
const float GROW = 0.25;
// the draw's slot as the cell's own blade: its tuft is the subcell's, every S*S-th tuft of the cell (so a blade is the same blade at every zoom, its subcell or not)
int bladeOf(int slot) { int S = int(uSub), sub = int(aCell.z), tl = slot / TUFT; return (sub + S * S * tl) * TUFT + (slot - tl * TUFT); }
// its own numbers: r (jitter, cover, rank), s (facing, height, lean, width); and its root on the ground
void bladeNumbers(int blade, out vec4 r, out vec4 s) {
  ivec3 at = ivec3(ivec2(aCell.xy), blade);
  r = rand4(streamSalt(MEADOW_NO, S_BLADE_ROOT), at);
  s = rand4(streamSalt(MEADOW_NO, S_BLADE_TRAIT), at);
}
vec2 bladeRoot(int blade, vec4 r) {
  ivec2 c = ivec2(aCell.xy);
  int S = int(uSub), sub = int(aCell.z);
  vec4 tu = rand4(streamSalt(MEADOW_NO, S_TUFT), ivec3(c, blade / TUFT));
  return (vec2(c) + (vec2(float(sub % S), float(sub / S)) + tu.xy) / uSub) * uCell + (r.xy - 0.5) * 0.012;
}
// the share of the cell's blades kept at this distance and pixel, and the ring's band: a blade is drawn while its rank is under keep
float bladeKeep(float dist, float px, out float share) {
  share = meadowCount(dist, px);
  share *= meadowThin(aCell.w, dist * px, 195.0 * GRASS_DENSITY * share);   // (195: D0, a square metre's blades at the first density)
  float ring = (uBand.y > 0.0 ? smoothstep(uBand.x, uBand.y, dist) : 1.0) * (uBand.w > 0.0 ? 1.0 - smoothstep(uBand.z, uBand.w, dist) : 1.0);
  return share * GRASS_DENSITY * ring / GRASS_DENSITY;
}
int tableRow(int slot) { return int(aBase) + slot; }
`;

/** The bake: one point a slot, its row written into the table. Everything here is fixed while the view is: the eye's place, the camera and the zoom. */
const BLADE_BAKE_VS = /* glsl */ `
uniform highp sampler2D uWater;
uniform sampler2D uShade;
uniform sampler2D uRockCover;
uniform sampler2D uMeadow;
uniform float uTableRows;
uniform float uFinePx;   // radians a pixel spans at the place's tightest zoom: the footprint the ground and the cover are read at, whatever the view
flat out vec4 vRow;
void main() {
  int slot = gl_VertexID, at = tableRow(slot);
  gl_Position = vec4((vec2(float(at % TABLE_W), float(at / TABLE_W)) + 0.5) / vec2(float(TABLE_W), uTableRows) * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
  vRow = vec4(0.0);
  int blade = bladeOf(slot);
  ivec2 c = ivec2(aCell.xy);
  vec2 eyeXZ = fr_eye.xz;
  vec2 cc = (vec2(c) + 0.5) * uCell - eyeXZ;
  float cd = length(cc);
  float slack = 1.5 * uCell;
  if (cd - slack > uRing.y || cd + slack < uRing.x) return;
  vec4 r, s;
  bladeNumbers(blade, r, s);
  vec2 xz = bladeRoot(blade, r);
  vec2 rel = xz - eyeXZ;
  float dist = length(rel);
  float fpx = max(0.05, dist * uFinePx), rr;
  float hg = storeAt(xz) + tailAt(xz, fpx, rr);   // the ground as it is drawn at this distance at the tightest zoom (its finest bands kept), the same at every zoom
  if (hg < fr_sea.x) return;
  // where the meadow stands, as the ground's shader reads it: in the store's range the meadow's cover store (its field positive, dry of the rivers, clear of the small rocks: baked once a place)
  // times the cover the slope leaves; past it the matter alone. Within a few metres of the eye (no store there) the field, the water and the rocks are read here
  vec2 pq = polarOf(xz); float up = pq.x, th = pq.y;
  vec2 guv = gridUV(up, th);
  float above = hg - fr_sea.x;
  bool gone;
  if (up > 0.2 && up < float(NU) * DU - 2.0 * DU) {
    vec4 sh = texture(uShade, guv);
    float slope = atan(length(sh.xy)) * (1.0 - clamp(rr / (2.0 * fpx), 0.0, 1.0));   // dulled as the ground's shader dulls its normal (what the pixel's footprint dropped)
    gone = r.z > 1.1 * meadowCoverAt(texture(uMeadow, guv).x, slope, above);
  } else if (up <= 0.2) {
    float wl = gridRead(uWater, up, th);
    float stones = texture(uRockCover, guv).w;
    gone = !meadowDry(xz, hg, wl, stones) || r.z > 1.1 * grassCover(0.0, above);
  } else gone = r.z > 1.1 * grassCover(0.0, above);
  if (gone) return;
  vRow = vec4(hg, 1.0, 0.0, 0.0);
}`;
const BLADE_BAKE_FS = /* glsl */ `
flat in vec4 vRow;
out vec4 o;
void main() { o = vRow; }`;

/** The blade's vertex shader: Quick_Grass's taper, lean, wind and thickening (SimonDev, MIT), as grass.vert.glsl. Its root and the ground under it are its row of the blade table; the tuft's width and the blade's height are drawn by its own number. */
const GRASS_VS = /* glsl */ `
uniform highp sampler2D uBlades;
uniform vec3 uWedge;   // the view's wedge on the ground: its axis (x, z) and half angle (radians; 4: all round). A blade is drawn within 2 m (WEDGE_M) of it
uniform float uNoPixels;   // 1: the benchmark's stage that times the blades' vertices alone (each drawn with no width)
out vec3 vCol; out vec3 vN; out vec3 vP; out float vT;
void main() {
  int V = (2 * int(uSegs) - 1) * 3;
  int slot = gl_VertexID / V, k = gl_VertexID - slot * V;
  int blade = bladeOf(slot);
  vec4 r, s;
  bladeNumbers(blade, r, s);
  vec2 xz = bladeRoot(blade, r);
  vec3 eye = fr_eye.xyz;
  vec2 rel = xz - eye.xz;
  float dist = length(rel);
  float px = fr_view.x;
  // outside the view's wedge (with WEDGE_M beside it): a far cell is wider than a narrow view, so most of its blades are
  float along = dot(rel, uWedge.xy), aside = abs(rel.x * uWedge.y - rel.y * uWedge.x);
  if (uWedge.z < 3.0 && dist > 3.0 && (along < 0.0 || aside > along * tan(uWedge.z) + 2.0)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float share;
  float keep = bladeKeep(dist, px, share);
  float rank = (float(blade) + r.w) / uRing.z;
  if (rank >= keep) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }   // (thinned away: no read of the table)
  float H = mix(fr_stand.z, fr_stand.w, s.y);   // its height is its own number, never its rank or its distance
  float seen = bladeSeen(H, dist, px);
  if (seen <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  int at = tableRow(slot);
  vec2 row = texelFetch(uBlades, ivec2(at % TABLE_W, at / TABLE_W), 0).xy;
  if (row.y == 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float hg = row.x;
  vec3 base = vec3(xz.x, hg - 0.05, xz.y);
  if (dot(base - eye, fr_camF.xyz) < -3.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }   // behind the eye
  int tri = k / 3, corner = k - tri * 3;
  int v = tri + (((tri & 1) == 0) ? corner : (corner == 0 ? 0 : 3 - corner));
  float row_ = float(v / 2), side = float(v & 1), t = row_ / uSegs;
  float pxm = px * dist;
  float foot = uSegs > 2.5 ? 0.3 : (uSegs > 1.5 ? 0.6 : 1.0);
  float taperW = v == 2 * int(uSegs) ? 0.0 : (t < 0.1 ? mix(foot, 1.0, t / 0.1) : 1.0 - 0.92 * (t - 0.1) / 0.9);
  float W = 0.011 * (0.7 + 0.6 * s.w) / max(share, 1e-3);   // thin and wiry, as the volume's blades
  W = min(max(W, pxm), H / mix(15.0, 6.0, smoothstep(3.0, 12.0, dist))) * taperW;
  W *= seen * clamp((keep - rank) / (GROW * keep), 0.0, 1.0) / (1.0 - 0.5 * GROW) * (1.0 - uNoPixels);
  float a = 6.2831853 * s.x;
  vec2 face = vec2(cos(a), sin(a)), across = vec2(-face.y, face.x);
  vec2 bend = meadowBend(xz);
  float lenF = clamp(H / 0.45, 0.6, 1.7);
  float own = lenF * (0.12 + 0.5 * s.z) * 0.8;
  vec2 Lv = mix(face * own, bend * lenF + face * (0.25 * own), 0.8 * smoothstep(0.0, 0.25, fr_weather.z));
  float flutter = 0.04 * sin(uT * 3.1 + 40.0 * s.x) * (0.3 + fr_weather.z);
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
  float tone = (0.8 + 0.4 * fract(r.w * 61.7)) * (0.8 + 0.4 * meadowGrain(xz));
  // the neighbours the dropped ranks would have been hide the base: a thinned blade is seen from t0 up, its colour the mean of that part
  float tanE = (eye.y - hg) / max(dist, 0.1), nAll = 195.0 * GRASS_DENSITY;
  float t0 = max(hidden(nAll, H, tanE) - hidden(nAll * share, H, tanE), 0.0);
  float tm = mix((1.0 + t0 + t0 * t0) / 3.0, t * t, smoothstep(0.0, 1.0, share));
  vCol = meadowBladeCol(tm) * tone;
  vT = t0 + (1.0 - t0) * t;
  vP = q;
  gl_Position = fr_viewProj * vec4(p, 1.0);
}`;

const GRASS_FS = /* glsl */ `
in vec3 vCol; in vec3 vN; in vec3 vP; in float vT;
out vec4 o;
void main() {
  vec3 col = bladeShade(vCol, vT, normalize(vN), normalize(-vP));
  col = weathered(col, vP);
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;

/** The blade table's bake: the ground's field and the meadow's `where` (lowered as `W`, its constants after the others') are in its one shader. */
export const bladeBakeProgram = (ground: Lowered, where: Lowered) => ({
  vs: `${HEAD}${FIELD_PRELUDE}${GRID}${MATTER}${ground.glsl}${HEIGHT}${where.glsl}${MEADOW_COVER}
${WIND}${MEADOW_BEND}${RESOLVED}${MEADOW}${BLADE_COMMON}${BLADE_BAKE_VS}`,
  fs: `${HEAD}${BLADE_BAKE_FS}`,
});
/** The blades' draw: no field in it; the table holds what the field said. */
export const grassProgram = () => ({
  vs: `${HEAD}${WIND}${MEADOW_BEND}${RESOLVED}${MEADOW}${BLADE_COMMON}${GRASS_VS}`,
  fs: `${HEAD}${LAND}${BLADE_LIGHT}${GRASS_FS}`,
});

// ---- rocks ----
const ROCK_VS = /* glsl */ `
uniform highp sampler2D uWater;
layout(location = 0) in vec3 aD;
layout(location = 1) in int aIdx;   // the rock's index, one per instance
out vec3 vP; out float vY; out vec3 vW; out vec3 vAlb;
const float R_EARTH = 6371000.0;
${HASH}
float vn(vec3 x) { return vnoise3(x, streamSalt(uint(fr_meadow.x), S_ROCK_SHAPE)); }
void main() {
  int b = int(fr_stand.x) + ${ROCK_STRIDE} * aIdx;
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
  if (max(a.w, a.z) < fr_view.x * length(c0)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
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
${HASH}
void main() {
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));   // flat facets
  if (dot(n, vP) > 0.0) n = -n;
  float speck = 0.8 + 0.4 * rand01(streamSalt(uint(fr_meadow.x), S_ROCK_SPECK), ivec3(floor(vW * 1.5)));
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
/** a number to a seed in [0, 1) */
export const fraction = (n: number): number => (hash3(n | 0, STREAM.ROCK_SHAPE, 0) >>> 8) / 16777216;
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
export const WEDGE_M = 2; // metres a cell may lie outside the view's wedge on the ground (as GRASS_VS's): a blade leaning in from beside the view
export const FACING_REF = 0.25; // as GRASS_VS's
export const facing = (sine: number, f: number): number => {
  const t = Math.max(0, Math.min(1, (f - FAR_PX_M) / FAR_PX_M));
  const k = t * t * (3 - 2 * t);
  return 1 + (Math.max(0.1, Math.min(1, sine / FACING_REF)) - 1) * k;
};
export const PIXEL_BLADES = 0.5; // as GRASS_VS's: the most blades a pixel holds
/** the share the blades keep for their angle and their pixel (as GRASS_VS's meadowThin): the stricter of facing and PIXEL_BLADES a pixel */
export const thin = (sine: number, f: number, n: number): number =>
  Math.min(facing(sine, f), (PIXEL_BLADES * Math.max(sine, 0.02)) / Math.max(n * f * f, 1e-9));
export const SUB_M = 8; // metres: a ring's cell wider than this is listed by subcells (a power of two of them a side), each about this wide or a little more
/** the unbaked-subcell flags' table: a texel a hash of (ring, subcell) */
export const UNBAKED_W = 1024;
/** the hash of a subcell (its ring, and its index at the ring's subcell size), as unbakedAt's: the texel the scene sets while the subcell's blades are listed but not baked */
export const unbakedIndex = (k: number, i: number, j: number): number => {
  let h = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  h = Math.imul(h, 2246822519) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  return h & (UNBAKED_W * UNBAKED_W - 1);
};
/** where the volume stands in for blades not yet baked (before VOLUME): the ring a pixel is in, the subcell it is in, its flag */
export const UNBAKED = /* glsl */ `
uniform highp sampler2D uUnbaked;   // R8, ${UNBAKED_W} x ${UNBAKED_W}
const float RING_END[${RINGS.length}] = float[${RINGS.length}](${RINGS.map((r) => r.end.toFixed(1)).join(', ')});
bool unbakedAt(vec2 P, float dE) {
  float before = 0.0;
  for (int k = 0; k < ${RINGS.length}; k++) {
    float end = RING_END[k];
    if (dE >= 0.8 * before && dE <= min(end, ${GRASS_REACH}.0)) {
      float whole = ${CELL0} * exp2(float(k));
      float sub = whole / exp2(max(0.0, floor(log2(whole / ${SUB_M}.0))));
      ivec2 c = ivec2(floor(P / sub));
      uint h = uint(c.x) * 73856093u ^ uint(c.y) * 19349663u ^ uint(k) * 83492791u;
      h ^= h >> 15; h *= 2246822519u; h ^= h >> 13;
      uint at = h & ${UNBAKED_W * UNBAKED_W - 1}u;
      if (texelFetch(uUnbaked, ivec2(int(at) % ${UNBAKED_W}, int(at) / ${UNBAKED_W}), 0).x > 0.5) return true;
    }
    before = end;
  }
  return false;
}
`;
export const subdivisions = (cell: number): number => 2 ** Math.max(0, Math.floor(Math.log2(cell / SUB_M)));
/** What a (sub)cell's ground is for the eye of a place: fixed while the eye only turns and zooms, so made once a place (the scene keeps them). h its height mid-cell, nx and nz
 * the height's fall across it (x, z), sine how squarely the eye sees it, hidden whether its grass lies wholly behind nearer ground */
export interface CellFacts {
  h: number;
  nx: number;
  nz: number;
  sine: number;
  hidden: boolean;
}
/** The cells of one ring the view's wedge holds, grouped by how many blade slots each needs: the most its nearest point can keep (share falls with distance), rounded up to a power of two.
 * Each group is one draw, so a far cell no longer runs the slots of the ring's nearest. A cell wider than SUB_M is listed by subcells of about SUB_M (subdivisions), each with its own slots: at a narrow view a far ring's cell is far wider than the view and spans a long run of distance. Returns slot count to the (cell i, cell j, subcell, sine) of each. */
export function grassCells(
  eye: readonly [number, number, number],
  facts: (i: number, j: number, cell: number) => CellFacts,
  view: { fwd: readonly number[]; up: readonly number[]; tn: number },
  w: [number, number] | null,
  near: number,
  far: number,
  whole: number,
  px: number,
): Map<number, number[]> {
  const [ex, ey, ez] = eye;
  const S = subdivisions(whole);
  const cell = whole / S;
  const groups = new Map<number, number[]>();
  const near_ = new Map<number, [number, number, number, number, number][]>();
  let x0 = ex - far;
  let x1 = ex + far;
  let z0 = ez - far;
  let z1 = ez + far;
  const mid = w ? 0.5 * (w[0] + w[1]) : 0;
  const half = w ? 0.5 * (w[1] - w[0]) : 4;
  const ax = Math.sin(mid);
  const az = -Math.cos(mid);
  if (w) {
    x0 = x1 = ex;
    z0 = z1 = ez;
    for (let i = 0; i <= 8; i++) {
      const a = w[0] + ((w[1] - w[0]) * i) / 8;
      x0 = Math.min(x0, ex + Math.sin(a) * far);
      x1 = Math.max(x1, ex + Math.sin(a) * far);
      z0 = Math.min(z0, ez - Math.cos(a) * far);
      z1 = Math.max(z1, ez - Math.cos(a) * far);
    }
  }
  // in the ring and the view's wedge, for a square of side size centred (cx, cz) from the eye (its half diagonal, and a little, as slack: its blades stand within it)
  const inside = (cx: number, cz: number, cd: number, size: number): boolean => {
    const slack = 0.75 * size;
    if (cd - slack > far || cd + slack < near) return false;
    return !(
      w &&
      cd > 2 * slack + 3 &&
      Math.acos(Math.max(-1, Math.min(1, (cx * ax + cz * az) / cd))) > half + (WEDGE_M + slack) / cd
    );
  };
  const [fx, fy, fz] = view.fwd as [number, number, number];
  const [ux, uy, uz] = view.up as [number, number, number];
  // the ring's own cells first, then (a cell wider than SUB_M) the subcells of those that pass
  const pi0 = Math.floor((x0 - WEDGE_M) / whole) - 1;
  const pi1 = Math.floor((x1 + WEDGE_M) / whole) + 1;
  const pj0 = Math.floor((z0 - WEDGE_M) / whole) - 1;
  const pj1 = Math.floor((z1 + WEDGE_M) / whole) + 1;
  for (let pj = pj0; pj <= pj1; pj++)
    for (let pi = pi0; pi <= pi1; pi++) {
      if (S > 1) {
        const px0 = (pi + 0.5) * whole - ex;
        const pz0 = (pj + 0.5) * whole - ez;
        if (!inside(px0, pz0, Math.hypot(px0, pz0), whole)) continue;
      }
      for (let sj = 0; sj < S; sj++)
        for (let si = 0; si < S; si++) {
          const i = pi * S + si;
          const j = pj * S + sj;
          const cx = (i + 0.5) * cell - ex;
          const cz = (j + 0.5) * cell - ez;
          const cd = Math.hypot(cx, cz);
          if (!inside(cx, cz, cd, cell)) continue;
          const c = facts(i, j, cell);
          if (c.hidden) continue;
          // above or below the view: the cell's ground and its grass (a blade's height, a metre at most) wholly past the bottom or top edge of the screen (the cell's own spread as slack)
          const spread = 0.75 * cell + Math.abs(c.nx) + Math.abs(c.nz);
          const ahead = (y: number): number => cx * fx + (y - ey) * fy + cz * fz;
          const upward = (y: number): number => cx * ux + (y - ey) * uy + cz * uz;
          if (upward(c.h + 1) + view.tn * ahead(c.h + 1) < -spread) continue;
          if (upward(c.h) - view.tn * ahead(c.h) > spread) continue;
          const dmin = Math.max(0, cd - 0.75 * cell);
          const n = D0 * GRASS_DENSITY * share(dmin, px);
          const want = Math.max(1, Math.ceil(n * thin(c.sine, dmin * px, n) * cell * cell));
          const slots = 2 ** Math.ceil(Math.log2(want));
          // the subcell's number among the cell's S x S, which its tufts' numbers fall in (GRASS_VS)
          const sub = si + S * sj;
          const g = near_.get(slots);
          if (g) g.push([cd, pi, pj, sub, c.sine]);
          else near_.set(slots, [[cd, pi, pj, sub, c.sine]]);
        }
    }
  // each group nearest first: a nearer blade drawn first hides those behind it from the blade's pixel shader (the depth test before it), and a far ring's cells stand hill behind hill
  for (const [slots, list] of near_) {
    list.sort((a, b) => a[0] - b[0]);
    const flat: number[] = [];
    for (const [, pi, pj, sub, sine] of list) flat.push(pi, pj, sub, sine);
    groups.set(slots, flat);
  }
  return groups;
}
export const D0 = 195; // blades a square metre at the first density (5 a cell of 0.16 m)
export const GRASS_DENSITY = 3.2; // as the shader's: blades a cell holds at every distance, in units of D0 (a blade's rank is over them)
const PX_REF = 0.00104;
const FAR_PX_M = 0.02; // as meadowCount's: metres a pixel spans where the blades are thinned to a steady number a pixel
export const share = (d: number, px: number): number => {
  const f = d * px;
  return 1 / (1 + Math.max(0, f - 6 * PX_REF) / (5 * PX_REF)) / (1 + Math.max(0, f - FAR_PX_M) / FAR_PX_M);
};

interface View {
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
  return hi - lo > 2.8 ? null : [a0 + lo, a0 + hi];
}
