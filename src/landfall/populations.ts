// Populations (round 5): grass and rocks, instances placed by world cell and drawn over the ground. Ported from Terrain's grass.ts, grass.vert/frag.glsl, meadow.glsl and rocks.ts,
// rewritten for the frame block and the store: the ground's height anywhere is `groundH` (the store and its tail), a blade's rank is its index and own number over a cell's most blades
// (never the zoom), a blade is seen by its length on screen (whole at 6 pixels, gone at 3) and comes and goes by narrowing to nothing, a rock has no cap (its numbers are in the constants texture).
import { FIELD_PRELUDE, type Lowered } from './field.ts';
import { HASH, hash3, RESOLVED, STREAM } from './hash.ts';
import {
  DIFFUSE_VARIANCE,
  FULL,
  GRID,
  HEAD,
  HEIGHT,
  LAND,
  MATTER,
  MEADOW_EDGE,
  ROCK_SKIN,
  ROCK_STRIDE,
  SHADOW,
} from './shaders.ts';
import { WIND } from './wind.ts';

// ---- the meadow's response to the one wind (wind.ts), and its colour (meadow.glsl) ----
const GRASS_LEAN = 0.0329; // (MEADOW_BEND says what it is)
export const MEADOW_BEND = /* glsl */ `
// GRASS_LEAN: how far the blades lean for a metre a second of wind: 0.24 / 7.3 m/s, what the old v8's breeze (0.3) bent them,
// so the meadow looks as it did; the meadow reads the wind's velocity and answers it, the wind knows no meadow
const float GRASS_LEAN = ${GRASS_LEAN};
vec2 meadowBend(vec2 xz) { float un; return wind(xz, 0.0, 0.0, un) * GRASS_LEAN; }
`;

/** metres: a subcell at least this wide can be listed by its quarters or sixteenths */
export const PARTED_M = 2;

export const MEADOW = /* glsl */ `${HASH}${RESOLVED}
#define MEADOW_NO uint(fr_meadow.x)   // the meadow's number: its patches, blades and tufts are streams of it
// Broad patches of warmer seed grass cross the smaller tufts.
float meadowGrain(vec2 xz) { return vnoise(xz * 0.115, streamSalt(MEADOW_NO, S_MEADOW_PATCH)); }
// how far the grass at a place is grown, 0 (none: bare ground) to 1: the meadow's own growth (fr_meadow.w) comes up a patch
// at a time. Every way the grass is drawn reads it, and the ground under it
float meadowGrown(vec2 xz) {
  float g = fr_meadow.w;
  if (g <= 0.0 || g >= 1.0) return g;
  float v = 0.65 * vnoise(xz * 0.07, streamSalt(MEADOW_NO, S_MEADOW_DENSITY_A))
    + 0.35 * vnoise(xz * 0.5, streamSalt(MEADOW_NO, S_MEADOW_DENSITY_B));
  return smoothstep(0.0, 1.0, 1.6 * g - 0.6 * smoothstep(0.25, 0.75, v));
}
// the earth between the blades, as a multiplier of the grass matter (the blades themselves are bladeShade's)
const vec3 VOL_EARTH = vec3(1.4, 1.0, 1.5);
const vec3 MD_BASE = vec3(0.034, 0.064, 0.011), MD_TIP = vec3(0.15, 0.22, 0.038);   // linear, before the light: the reference's meadow (its mean about 0.14, 0.18, 0.035 as lit)
vec3 meadowTint(float grain) {
  return mix(vec3(0.73, 0.86, 1.12), vec3(1.42, 1.1, 0.84), smoothstep(0.12, 0.93, grain));
}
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
// the mean of height squared (what a blade's colour goes by) over what is seen of the blades: much of their length from above, little but the tips from low down, where the neighbours hide the rest (k as in
// hidden). The form is the one blades tapering to a point have; its two numbers are measured: the pair of those tried that held fourteen patches nearest their colour at 9 degrees, out to 50
float seenSquare(float n, float H, float tanElev) {
  return 1.0 - 0.70 / (1.0 + 0.02 * n * BLADE_W_SEEN * H / max(tanElev, 0.03));
}
// what a piece of grass goes by, its own height squared at (own) where every blade is drawn: as they thin (kept, the share drawn) each piece stands for its neighbours too and takes their mean, the blades and
// the pictures behind them alike, so no contrast grows between the two
float standsFor(float own, float kept, float H, float tanElev) {
  return mix(seenSquare(195.0 * GRASS_DENSITY, H, tanElev), own, smoothstep(0.0, 1.0, kept));
}
float meadowThin(float facing, float f, float n) { return min(meadowFacing(facing, f), PIXEL_BLADES * max(facing, 0.02) / max(n * f * f, 1e-9)); }
float bladeSeen(float h, float d, float px) { return resolved(h / BLADE_PX, d * px); }
`;

/** A blade's light, one function for the geometry blades and the volume's hits: the land's own sum (lightOn), the sun with the glow where it is behind the blade, both dimmed toward the root.
 * t is the height up its own blade, n its normal, past the light the land's shadows let reach it. Lit colour, before the haze. */
export const BLADE_LIGHT = /* glsl */ `
// the glow where the light is behind a blade seen along rd: one value for a pixel
float bladeGlow(vec3 rd) { return 0.5 * pow(max(dot(rd, fr_sun.xyz), 0.0), 3.0); }
vec3 bladeShade(vec3 alb, float t, vec3 n, float glow, float past, SkyLight sky) {
  alb *= 1.0 + t * t * t * t;   // the tips a little brighter
  float sun = (max(dot(n, fr_sun.xyz), 0.0) + glow * t) * mix(0.5, 1.0, t) * past;
  return alb * lightOn(n, sun, mix(0.4, 1.0, t), sky);
}
`;

// ---- the wildflowers ----
/** one tuft in so many has a flower, where they stand thickest: the first by rank, so they are the last to thin */
export const FLOWER_SHARE = 0.6;
const FLOWER_PETALS = 10;
/**
 * A flower's corners, by its size on screen: its stem (two lengths), its petals and its middle (4 triangles); a stem and
 * its petals, a triangle each; and, a few pixels wide, a stem and a square of its colour
 */
export const FLOWER_CORNERS = [12 + 6 * FLOWER_PETALS + 12, 3 + 3 * FLOWER_PETALS, 3 + 6] as const;
/**
 * The flowers of the meadow: which stand where, and their mean, for wherever one is smaller than a pixel. What a flower
 * loses by the size of the pixel (flowerSeen) the meadow's own colour takes up (flowered), so a hill keeps its colour.
 */
export const FLOWERS = /* glsl */ `
const int SPECIES = 5;
const float FLOWER_SIZE = 0.066;   // metres across, the mean
// before the light (the petals'): poppy, buttercup, ox-eye daisy, cornflower, mallow. Neighbours in the row mingle, so they
// are in an order whose mixtures are colours too (blue among yellow is grey from afar)
const vec3 PETAL[SPECIES] = vec3[SPECIES](vec3(0.80, 0.075, 0.02), vec3(0.90, 0.56, 0.02), vec3(0.78, 0.78, 0.72),
  vec3(0.085, 0.13, 0.80), vec3(0.62, 0.09, 0.50));
const vec3 MIDDLE[SPECIES] = vec3[SPECIES](vec3(0.02, 0.015, 0.02), vec3(0.60, 0.36, 0.01), vec3(0.75, 0.42, 0.02),
  vec3(0.09, 0.03, 0.32), vec3(0.75, 0.55, 0.50));
// how many petals; how wide one is for its length; how far they stand up from flat, radians; the flower's size; the
// middle's share
const float PETALS[SPECIES] = float[SPECIES](4.0, 5.0, 10.0, 8.0, 5.0);
const float WIDE[SPECIES] = float[SPECIES](1.25, 0.95, 0.34, 0.55, 0.85);
const float CUP[SPECIES] = float[SPECIES](0.55, 0.50, 0.06, 0.45, 0.30);
const float ACROSS[SPECIES] = float[SPECIES](1.35, 0.70, 1.05, 0.90, 1.0);
const float INNER[SPECIES] = float[SPECIES](0.17, 0.24, 0.30, 0.24, 0.14);
// what it is at any size, so that no change of how it is drawn changes it: its petals' area and its middle's, in squares
// of its radius; its middle's share; and its mean colour (a petal is darker toward its root)
float petalsArea(int kind) { return 0.45 * PETALS[kind] * WIDE[kind]; }
float middleArea(int kind) { return 2.6 * INNER[kind] * INNER[kind]; }
float middleShare(int kind) { return middleArea(kind) / (petalsArea(kind) + middleArea(kind)); }
vec3 petalMean(int kind, float tone) { return 0.9 * tone * PETAL[kind]; }
vec3 flowerCol(int kind, float tone) { return mix(petalMean(kind, tone), MIDDLE[kind], middleShare(kind)); }
// how much of its square a flower covers as it is seen: its disc, tilted, its petals' gaps, and the grass before it
const float FLOWER_FACE = 0.105;
// Flowers lie as the land does, but for the meadow the land is laid out round (its origin, where the eye stands), which
// keeps its own beds. How far a place is out of that meadow, 0 to 1. (g, below: a place on the ground, its height in y.
// All that draws flowers asks here.)
float flowerOut(vec3 g) { return smoothstep(75.0, 125.0, length(g.xz)); }
// Out there: swathes along its contours, a few metres of climb each, broken along their way into drifts, their edges
// ragged; open grass between
// In a drift they stand in clumps, a stride across and several, as much as a pixel of f metres can show of them.
float flowerClumps(vec2 xz, float f) {
  uint salt = streamSalt(MEADOW_NO, S_FLOWER_DRIFT);
  float small = (vnoise(xz * 0.9, salt) - 0.5) * resolved(1.1, f), large = (vnoise(xz * 0.27 + 5.0, salt) - 0.5) * resolved(3.7, f);
  return clamp(0.84 + 1.2 * small + 1.2 * large, 0.05, 1.0);
}
float landDrift(vec3 g, float f) {
  uint salt = streamSalt(MEADOW_NO, S_FLOWER_DRIFT);
  float climb = g.y / 7.0 + 2.0 * vnoise(g.xz * 0.013 + 31.0, salt);
  float v = 0.5 * vnoise(vec2(climb, 7.5), salt) + 0.5 * vnoise(g.xz * 0.021 + 57.0, salt);
  v += 0.16 * (vnoise(g.xz * 0.11, salt) - 0.5) + 0.12 * (vnoise(g.xz * 0.42, salt) - 0.5);
  return mix(0.012, 1.0, smoothstep(0.51, 0.57, v)) * flowerClumps(g.xz, f);
}
// dense stands at the peaks of the drift, with scattered blooms between them
float meadowDrift(vec2 xz) {
  uint salt = streamSalt(MEADOW_NO, S_FLOWER_DRIFT);
  // Small colonies cross the long drifts at an angle. Leave a few strays in the open grass.
  vec2 across = mat2(0.8, 0.6, -0.6, 0.8) * xz;
  float v = 0.55 * vnoise(xz * 0.047, salt) + 0.45 * vnoise(across * vec2(0.14, 0.24), salt);
  return mix(0.018, 1.0, smoothstep(0.49, 0.67, v));
}
float flowerDrift(vec3 g, float f) {
  float out_ = flowerOut(g);
  if (out_ <= 0.0) return meadowDrift(g.xz);
  return out_ >= 1.0 ? landDrift(g, f) : mix(meadowDrift(g.xz), landDrift(g, f), out_);
}
// the kind that leads at a place, and how far a flower can stray from it (its own number, 0 to 1)
const float STRAY = 1.3;
float flowerLead(vec3 g) {
  uint salt = streamSalt(MEADOW_NO, S_FLOWER_KIND);
  float lead = 7.0 * vnoise(g.xz * 0.018, salt), out_ = flowerOut(g);
  // (a drift out there is of one kind and a few of the next, and changes over a short way)
  if (out_ > 0.0) {
    float one = 9.0 * vnoise(g.xz * 0.009 + 11.0, salt);
    lead = mix(lead, floor(one) + smoothstep(0.85, 1.0, fract(one)) - 0.2, out_);
  }
  return max(lead, 0.0) + mix(0.8, 0.6, out_) * vnoise(g.xz * 0.31, salt);
}
int flowerKind(vec3 g, float own) { return int(flowerLead(g) + STRAY * own) % SPECIES; }
// the mean colour of the flowers there: each kind by the share of the numbers that choose it
vec3 flowerMean(vec3 g) {
  float from = flowerLead(g);
  vec3 sum = vec3(0.0);
  float all_ = 0.0;
  for (int i = 0; i < 4; i++) {
    float k = floor(from) + float(i), part = max(0.0, min(from + STRAY, k + 1.0) - max(from, k));
    int kind = int(k) % SPECIES;
    part *= ACROSS[kind] * ACROSS[kind] * (petalsArea(kind) + middleArea(kind));   // (a large one shows more)
    all_ += part;
    sum += part * flowerCol(kind, 1.0);
  }
  return sum / all_;
}
// how much of a flower is drawn as one, at f metres a pixel
float flowerSeen(float f) { return resolved(0.7 * FLOWER_SIZE, f); }
// how far one is grown, with its own number: they do not all start at once
float flowerGrown(float own) { return clamp(1.5 * fr_flowers.x - 0.5 * own, 0.0, 1.0); }
// the share of the meadow's colour that is flowers not drawn (too small, or thinned with the blades they stand by): what
// they cover of the ground there, seen at the sine facing
float flowerCovers(vec3 g, float f, float facing) {
  if (fr_flowers.x <= 0.0 || f < 0.01) return 0.0;
  float kept = meadowCount(f, 1.0), thick = ${FLOWER_SHARE} * flowerDrift(g, f);
  kept *= meadowThin(facing, f, 195.0 * GRASS_DENSITY * kept);
  float seen = flowerSeen(f), lost = 1.0 - seen * seen * min(1.0, kept / thick);   // (seen narrows it both ways)
  float many = ${((195 * 3.2) / 3).toFixed(1)} * thick * smoothstep(0.4, 1.0, fr_flowers.x);
  return lost * (1.0 - exp(-many * FLOWER_FACE * FLOWER_SIZE * FLOWER_SIZE / clamp(facing, 0.25, 1.0)));
}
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
// a tile is read through the world cell it stands in: the cell's own turn and offset, its border wobbled by noise (no straight seam)
// the wobble at a place: slow (3 m and up), so a pixel works it out once for all its steps
vec2 tileWobble(vec2 xz) {
  return vec2(vnoise(xz * 0.31, streamSalt(MEADOW_NO, S_TILE_WOBBLE_X)), vnoise(xz * 0.31, streamSalt(MEADOW_NO, S_TILE_WOBBLE_Y))) - 0.5;
}
// the place in the tile (seed: 0 or 41, its own in TILES), and R, the cell's turn over the tile's size
vec2 tileAt(vec2 xz, vec2 wobble, float size, float cell, float seed, out mat2 R) {
  ivec2 id = ivec2(floor(xz / cell + 0.6 * wobble));
  vec4 r = rand4(streamSalt(uint(fr_meadow.x) * 64u + uint(seed), S_TILE_CELL), ivec3(id, 0));
  float a = 6.2831853 * r.x, c = cos(a), s = sin(a);
  R = mat2(c, s, -s, c) / size;
  return R * xz + r.yz;
}
vec4 tileRead(float layer, vec2 xz, vec2 wobble, float size, float cell, float seed, float lod) {
  mat2 R; vec2 uv = tileAt(xz, wobble, size, cell, seed, R);
  return textureLod(uTiles, vec3(uv, layer), lod);
}
// the same read with the pixel's footprint given as two axes on the ground (metres): a long one along the ray's run, a short one across it. The tile's mips are anisotropically filtered, so a thin upright blade
// stays a stroke along the run and does not blur into the mean (the mip follows the short axis)
vec4 tileGrad(float layer, vec2 xz, vec2 wobble, float size, float cell, float seed, vec2 ax, vec2 ay) {
  mat2 R; vec2 uv = tileAt(xz, wobble, size, cell, seed, R);
  return textureGrad(uTiles, vec3(uv, layer), R * ax, R * ay);
}
// the meadow's albedo seen by the ray rdv (eye to ground) arriving at the ground point P, a pixel f metres across: stepped down through the canopy from its top, each step the tile read at the
// ray's place (less the wind's bend at that height), at the mip its footprint (across: f, along the ray: the step's run) asks for, its coverage the step's chance to stop the ray
// Returns the blades' own lit colour (bladeShade at each hit, premultiplied by its coverage) and in .a what the ray leaves for the ground beneath; the clumps (mean one) scales the whole.
vec4 meadowVolume(vec2 P, vec3 rdv, vec3 gn, float f, Shadow shadow) {
  float Hm = fr_stand.w * meadowGrown(P);
  if (Hm <= 0.0 || fr_meadow.y > 0.5) return vec4(0.0, 0.0, 0.0, 1.0);   // fr_meadow.y: the volume switched off (the benchmark's stages, Spine.off)
  // past the blades' end the canopy grows with distance (heights, run and widths alike, by sc): the far meadow is the meadow at the blades' end seen again, its strokes the size they are there.
  // fs is the pixel in that grown canopy. The tile itself is read at Q, sc times the widening kw (a pixel wider than a blade reads fewer, wider blades, as the geometry's survivors widen); Q is
  // never a continuous function of distance in the read (that sends every point along a line of sight to one place in the tile: vertical streaks), but two octaves of it, shared among the steps
  float dE = length(P - fr_eye.xz);
  float sc = 1.0;   // true size at every distance: the grass is not grown with distance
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
  // the population is one: the geometry draws the ranks it keeps (its share, as bladeKeep reckons it), the volume draws what it drops, as the dropped share of the same tile's cover
  float kept = meadowCount(f, 1.0);
  kept *= meadowThin(max(-dot(rdv, gn), 0.0), f, 195.0 * GRASS_DENSITY * kept);
  float dropped = 1.0 - kept;
  // the steps: as many as the canopy's parallax has pixels. The ray's run from the canopy's top to its base is |slope| Hs metres along the ground, a pixel across the view f metres, so the top and base of
  // the canopy separate on screen by |slope| Hs / f pixels, and a step a pixel apart (never fewer than VOL_UNDER_STEPS, never more than 12) shows no gap. The count is a float, the last step cut by the jitter
  float nf = clamp(length(slope) * Hs / max(f, 1e-5), VOL_UNDER_STEPS, 12.0);
  nf = mix(nf, VOL_UNDER_STEPS, smoothstep(FAR_D0, 2.0 * FAR_D0, dE));   // past the blades' first 30 m the geometry blades stand over it everywhere: it shows only between them, so a few steps do
  int n = dropped < 0.002 ? 0 : int(ceil(nf));   // (where the geometry draws every blade, under the eye, no step could add a thing)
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
  vec3 acc = vec3(0.0);
  float T = 1.0;
  // one value for the pixel, out of the steps: the light's inputs, the grain's tone, the lean
  SkyLight sky = skyLight();
  float glow = bladeGlow(rdv);
  vec3 grainK = meadowTint(meadowGrain(P));
  float lean = length(bend) * lenF;
  vec2 wob1 = tileWobble(P / q0), wob2 = tileWobble(P / (2.0 * q0));   // the two octaves'
  for (int i = 0; i < 12; i++) {
    if (i >= n || T < 0.002) break;   // (past the step that leaves under 0.2% of the light, the rest can't be seen)
    if (float(i) + jit >= nf) break;
    float z = Hs * (1.0 - (float(i) + jit) / nf);
    float tt = clamp(z / Hg, 0.0, 1.0);
    vec2 root = P + slope * z - bend * (Hg * lenF * (0.45 * tt + 0.55 * tt * tt));
    // each step reads one of the two octaves, the finer with the chance 1 - qw (a hash of the step and the grass's own jitter): the blend is in the steps, at one read a step
    bool upper = fract(jit * 7.31 + float(i) * 0.618034) < qw;
    float qs = upper ? 2.0 * q0 : q0;
    vec2 wob = upper ? wob2 : wob1;
    vec4 a = tileGrad(0.0, root / qs, wob, TILE_A, 2.0, 0.0, axRun / qs, axAcross / qs);
    vec4 b = tileGrad(1.0, root / qs, wob, TILE_B, 3.3, 41.0, axRun / qs, axAcross / qs);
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
    vec3 tone = mix(0.8 + 0.4 * fract(q.y * 61.7), 1.0, coarse) * grainK;
    // the blade as the geometry draws it: its normal faces the view, leaning with the wind more toward the tip, a share of it up (GRASS_VS)
    vec3 bn = normalize(vec3(eyeDir.x, lean * zr * 0.8, eyeDir.z));
    bn = normalize(mix(vec3(0.0, 1.0, 0.0), bn, 0.4));
    vec3 bc = bladeShade(meadowBladeCol(standsFor(zr * zr, kept, Hm, max(-rdv.y, 0.0) / max(length(rdv.xz), 0.05))) * tone, zr, bn, glow, lightPast(shadow, z), sky);
    acc += T * alpha * bc;
    T *= 1.0 - alpha;
  }
  // past a blade under a pixel the canopy shows its clumps: the tile's own cover and height at the pixel's scale (never finer than 2 cm), a contrast about their mean (so the mean stays)
  float fm = max(1.5 * f, 0.06);
  vec2 wobP = tileWobble(P);
  vec4 ma = tileRead(0.0, P, wobP, TILE_A, 2.0, 0.0, clamp(log2(fm * TILE_PX / TILE_A), 0.0, 10.0));
  vec4 mb = tileRead(1.0, P, wobP, TILE_B, 3.3, 41.0, clamp(log2(fm * TILE_PX / TILE_B), 0.0, 10.0));
  vec4 ta = textureLod(uTiles, vec3(0.5, 0.5, 0.0), 10.0), tb = textureLod(uTiles, vec3(0.5, 0.5, 1.0), 10.0);
  float mot = (ma.x + mb.x) / max(ta.x + tb.x, 1e-4);
  // and the irregular mottling of the pixel's own size (a power of two near it), from the world: two octaves of noise, mean one
  float cell = exp2(floor(log2(max(2.5 * f, 0.04))));
  float fine = (vnoise(P / cell, streamSalt(MEADOW_NO, S_MEADOW_MOTTLE_A)) - 0.5) + 0.7 * (vnoise(P / (3.1 * cell), streamSalt(MEADOW_NO, S_MEADOW_MOTTLE_B)) - 0.5);
  float clump = clamp(1.0 + (mot - 1.0) + 0.4 * fine, 0.4, 1.8);
  float clumpK = mix(1.0, clump, coarse * smoothstep(0.003, 0.025, f) * (1.0 - smoothstep(0.03, 0.09, f)));
  return vec4(acc, T) * clumpK;
}
`;

// where the meadow can stand, one test for the cover store and the blade table's direct read (needs the meadow's `where`, lowered as W): its field positive, the ground clear of the rivers' margin (the
// water's surface falls a metre a metre past the bed's edge, so a height is a distance) and of the small rocks (their mask, stones)
const MEADOW_COVER = /* glsl */ `
const float RIVER_MARGIN = 0.65;   // metres: grass keeps this far off the water
// the share of the ground there that is meadow: it thins over a few metres at its field's edge, toward water and by the rocks
float meadowStands(vec2 p, float h, float wl, float stones) {
  return smoothstep(-2.0, 1.0, W_store(p, 1e30)) * smoothstep(0.3 * RIVER_MARGIN, 1.4 * RIVER_MARGIN, h - wl) * (1.0 - stones);
}
`;

/** The meadow's cover store: per grid node the share of the ground that is meadow (its field is positive, the matter leaves it grass, dry of the rivers, clear of the small rocks). */
export const meadowCoverProgram = (ground: Lowered, where: Lowered) => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${MATTER}${ground.glsl}${where.glsl}${MEADOW_COVER}
uniform highp sampler2D uWater;
uniform sampler2D uRockCover;
uniform highp sampler2D uTrees;   // a row a tree (trees.ts)
out vec4 o;
// what the trees leave of the grass: little over their roots
float underTrees(vec2 p, out float litter) {
  litter = 0.0;
  float left = 1.0;
  for (int i = 0, n = textureSize(uTrees, 0).y; i < n; i++) {
    float reach = texelFetch(uTrees, ivec2(2, i), 0).x;
    vec2 d = p - texelFetch(uTrees, ivec2(0, i), 0).xz;
    // A pine sheds needles beyond its roots. Use the mature trunk even while branches unfold.
    if (reach > 0.0 && dot(d, d) < 64.0 * reach * reach && texelFetch(uTrees, ivec2(1, i), 0).w < 0.5) {
      litter = max(litter, 1.0 - smoothstep(0.8, 6.0, length(d) / reach));
    }
    if (dot(d, d) < 4.0 * reach * reach) left = min(left, mix(0.12, 1.0, smoothstep(0.5, 1.5, length(d) / reach)));
  }
  return left;
}
void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  vec2 p = placeAt(float(ij.x) * DU, float(ij.y) * DU);
  float h = storeNode(ij.x, ij.y);
  float wl = texelFetch(uWater, ij, 0).x;
  float stones = texelFetch(uRockCover, ij, 0).w;
  float cover = h >= fr_sea.x ? meadowStands(p, h, wl, stones) * grassCover(0.0, h - fr_sea.x) : 0.0;
  // Short turf in scattered openings, shared by the blade table and the far grass.
  float lush = vnoise(p * 0.115, streamSalt(uint(fr_meadow.x), S_MEADOW_PATCH));
  cover *= mix(0.71, 1.0, smoothstep(0.10, 0.43, lush));
  float litter;
  cover *= underTrees(p - fr_origin.xy, litter);
  litter = smoothstep(0.08, 0.93, litter + (lush - 0.5) * 0.26 * litter);
  // Rushes in small clumps on the damp margin. Keep the same blade budget.
  float bank = h - wl;
  float rush = smoothstep(0.05, 0.24, bank) * (1.0 - smoothstep(0.53, 1.18, bank));
  rush *= smoothstep(0.36, 0.58, vnoise(p * 0.81, streamSalt(uint(fr_meadow.x), S_MEADOW_DENSITY_B)));
  cover = max(cover, rush * cover * 2.5);
  o = vec4(min(cover, 1.0) * (1.0 - 0.89 * litter), litter, rush, 1.0);
}`,
});

/** The blade table (meta/design/landfall-review-2026-12-15.md, "three clocks"): what a blade is for this PLACE, worked out once (BLADE_BAKE_VS) and read by each of its vertices every frame (GRASS_VS).
 * A table row is (the ground's height under the blade's root, 1), or zero for a slot outside the ring, under the sea or outside the meadow.
 * The root uses the place's finest footprint (uFinePx). Cover uses the store's slope and height, like the ground's matter.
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
layout(location = 2) in float aPart;   // which of the subcell's parts is drawn, when uParts (4 or 16) of them are listed apart; 0 of 1: the whole
uniform float uParts;
const int TABLE_W = ${TABLE_W};
const int TUFT = 3;
const float THIN_BAND = 0.25;
// the draw's slot as the cell's own blade: its tuft is the subcell's, every S*S-th tuft of the cell (so a blade is the same blade at every zoom, its subcell or not)
// the slot in the subcell's block of the draw's slot: a part's tufts are every uParts-th of the subcell's
int blockSlot(int slot) { int tl = slot / TUFT; return (int(aPart) + int(uParts) * tl) * TUFT + (slot - tl * TUFT); }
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
  vec2 at = tu.xy;
  if (uCell >= uSub * ${PARTED_M.toFixed(1)}) {
    // a wide subcell's tufts go round its quarters in turn, and round each quarter's quarters, in an order of the subcell's
    // own: so a part of it is every 4th or 16th tuft, and a narrow view runs only the parts it sees (partOf, below)
    int tl = blade / TUFT / (S * S);
    uint u = hashAt(streamSalt(MEADOW_NO, S_TUFT_PLACE), ivec3(c, sub));
    uint q0 = uint(tl & 3) ^ (u & 3u), q1 = uint((tl >> 2) & 3) ^ ((u >> (2u + 2u * q0)) & 3u);
    at = 0.5 * vec2(float(q0 & 1u), float(q0 >> 1)) + 0.25 * (vec2(float(q1 & 1u), float(q1 >> 1)) + tu.xy);
  }
  return (vec2(c) + (vec2(float(sub % S), float(sub / S)) + at) / uSub) * uCell + (r.xy - 0.5) * 0.012;
}
// the share of the cell's blades kept at this distance and pixel, and the ring's band: a blade is drawn while its rank is under keep
float bladeKeep(float dist, float px, out float share) {
  share = meadowCount(dist, px);
  share *= meadowThin(aCell.w, dist * px, 195.0 * GRASS_DENSITY * share);   // (195: D0, a square metre's blades at the first density)
  float ring = (uBand.y > 0.0 ? smoothstep(uBand.x, uBand.y, dist) : 1.0) * (uBand.w > 0.0 ? 1.0 - smoothstep(uBand.z, uBand.w, dist) : 1.0);
  return share * GRASS_DENSITY * ring / GRASS_DENSITY;
}
int tableRow(int drawn) { return int(aBase) + drawn; }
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
  int blade = bladeOf(blockSlot(slot));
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
  float baseH = storeAt(xz);
  float hg = baseH + tailAt(xz, fpx, rr);   // ground height at the place's finest footprint, the same at every zoom
  if (hg < fr_sea.x) return;
  // where the meadow stands, as the ground's shader reads it: in the store's range the meadow's cover store (its field positive, dry of the rivers, clear of the small rocks: baked once a place)
  // times the cover the slope leaves; past it the matter alone. Within a few metres of the eye (no store there) the field, the water and the rocks are read here
  vec2 pq = polarOf(xz); float up = pq.x, th = pq.y;
  vec2 guv = gridUV(up, th);
  float above = baseH - fr_sea.x;
  float stands, rush = 0.0;
  if (up > 0.2 && up < float(NU) * DU - 2.0 * DU) {
    vec4 sh = texture(uShade, guv);
    float slope = atan(length(sh.xy));
    vec3 cover = texture(uMeadow, guv).xyz;
    stands = meadowCoverAt(cover.x, slope, above);
    rush = cover.z;
  } else if (up <= 0.2) {
    float wl = gridRead(uWater, up, th);
    float stones = texture(uRockCover, guv).w;
    stands = meadowStands(xz, hg, wl, stones) * grassCover(0.0, above);
  } else stands = grassCover(0.0, above);
  stands = raggedCover(stands, xz, fpx);
  if (r.z > 1.1 * stands || (dist < STONE_REACH && underStone(xz))) return;
  vRow = vec4(hg, shortened(stands) * (1.0 + 0.8 * rush), 0.0, 0.0);
}`;
const BLADE_BAKE_FS = /* glsl */ `
flat in vec4 vRow;
out vec4 o;
void main() { o = vRow; }`;

/** One tuft in so many has a blade that can bear seed; a head's corners to draw, and its length, metres */
export const HEAD_EVERY = 5;
export const HEAD_CORNERS = 12;
export const HEAD_LONG = 0.055;
/** the tallest stalk that bears seed, as a multiple of the meadow's tallest blade */
export const SEED_STALK = 1.3;
/** The blade's vertex shader: Quick_Grass's taper, lean, wind and thickening (SimonDev, MIT), as grass.vert.glsl. Its root and the ground under it are its row of the blade table; the tuft's width and the blade's height are drawn by its own number. */
const GRASS_VS = /* glsl */ `
uniform highp sampler2D uBlades;
uniform vec4 uWedge;   // the view's wedge on the ground: its axis (x, z), its half angle (radians; 4: all round), and how far beside it a blade can stand and lean in (metres, bladeReach)
uniform bool uHeads;   // the seed heads alone, each on the tip of its blade
out vec3 vCol; out vec3 vN; out vec3 vP; out float vT; out float vPast;
void main() {
  int V = uHeads ? ${HEAD_CORNERS} : (2 * int(uSegs) - 1) * 3;
  int drawn = gl_VertexID / V, k = gl_VertexID - drawn * V;
  if (uHeads) {
    // the first blade of every fifth tuft of the subcell (five shares no factor with a part's 4 or 16, so they fall
    // evenly among its parts): the first of them in this part
    int part = int(aPart) % ${HEAD_EVERY}, from = int(uParts) % ${HEAD_EVERY} == 1 ? (${HEAD_EVERY} - part) % ${HEAD_EVERY} : part;
    drawn = (${HEAD_EVERY} * drawn + from) * TUFT;
  }
  int slot = blockSlot(drawn);
  bool seeds = slot % (${HEAD_EVERY} * TUFT) == 0;
  int blade = bladeOf(slot);
  vec4 r, s;
  bladeNumbers(blade, r, s);
  vec2 xz = bladeRoot(blade, r);
  vec3 eye = fr_eye.xyz;
  vec2 rel = xz - eye.xz;
  float dist = length(rel);
  float px = fr_view.x;
  // outside the view's wedge (with a blade's reach beside it): a far cell is wider than a narrow view, so most of its blades are
  float along = dot(rel, uWedge.xy), aside = abs(rel.x * uWedge.y - rel.y * uWedge.x);
  if (uWedge.z < 3.0 && dist > 3.0 && (along < 0.0 || aside > along * tan(uWedge.z) + uWedge.w / cos(uWedge.z))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float share;
  float keep = bladeKeep(dist, px, share);
  float rank = (float(blade) + r.w) / uRing.z;
  if (rank >= keep) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }   // (thinned away: no read of the table)
  float H = mix(fr_stand.z, fr_stand.w, s.y);   // its height is its own number, never its rank or its distance
  float grown = meadowGrown(xz);
  if (grown <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  // some, in patches, bear seed once they are grown: the stalk stands higher then, and its head swells
  float head = seeds ? smoothstep(0.8, 1.0, grown) * smoothstep(0.25, 0.5, vnoise(xz * 0.22, streamSalt(MEADOW_NO, S_MEADOW_PATCH)) + 0.5 * (fract(r.w * 97.3) - 0.5)) : 0.0;
  if (uHeads && head <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  H = grown * mix(H, fr_stand.w * mix(0.8, ${SEED_STALK}, s.y), head);
  float seen = bladeSeen(H, dist, px);
  if (seen <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  int at = tableRow(drawn);
  vec2 row = texelFetch(uBlades, ivec2(at % TABLE_W, at / TABLE_W), 0).xy;
  if (row.y == 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float hg = row.x;
  float rush = smoothstep(1.0, 1.8, row.y);
  H = min(H * row.y, grown * fr_stand.w * ${SEED_STALK});
  vec3 base = vec3(xz.x, hg - 0.05, xz.y);
  if (dot(base - eye, fr_camF.xyz) < -3.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }   // behind the eye
  int tri = k / 3, corner = k - tri * 3;
  int v = tri + (((tri & 1) == 0) ? corner : (corner == 0 ? 0 : 3 - corner));
  float row_ = float(v / 2), side = float(v & 1), t = row_ / uSegs;
  // a head: a spindle over the blade's tip, six corners in a strip
  const vec2 HEAD_AT[6] = vec2[6](vec2(0.0, 0.0), vec2(0.28, -1.0), vec2(0.34, 1.0), vec2(0.66, -0.8), vec2(0.7, 0.8), vec2(1.0, 0.0));
  float long_ = ${HEAD_LONG} * (0.75 + 0.5 * s.w) * head;
  vec2 corner_ = vec2(0.0);
  if (uHeads) {
    corner_ = HEAD_AT[tri + corner];
    t = 1.0 - (1.0 - corner_.x) * min(long_ / H, 0.5);
  }
  float pxm = px * dist;
  float foot = uSegs > 2.5 ? 0.3 : (uSegs > 1.5 ? 0.6 : 1.0);
  float taperW = v == 2 * int(uSegs) ? 0.0 : (t < 0.1 ? mix(foot, 1.0, t / 0.1) : 1.0 - 0.92 * (t - 0.1) / 0.9);
  float W = 0.011 * (0.7 + 0.6 * s.w) / max(share, 1e-3);   // thin and wiry, as the volume's blades
  W = min(max(W, pxm), H / mix(15.0, 6.0, smoothstep(3.0, 12.0, dist))) * taperW;
  W *= seen * clamp((keep - rank) / (THIN_BAND * keep), 0.0, 1.0) / (1.0 - 0.5 * THIN_BAND);
  float a = 6.2831853 * s.x;
  vec2 face = vec2(cos(a), sin(a)), across = vec2(-face.y, face.x);
  vec2 bend = meadowBend(xz);
  float lenF = clamp(H / 0.45, 0.6, 1.7);
  float own = lenF * (0.12 + 0.5 * s.z) * 0.8;
  vec2 Lv = mix(face * own, bend * lenF + face * (0.25 * own), 0.8 * smoothstep(0.0, 0.25, fr_weather.z));
  float flutter = 0.04 * sin(uT * 3.1 + 40.0 * s.x) * (0.3 + fr_weather.z);
  float lean = (length(Lv) + flutter) * (1.0 - 0.63 * rush);
  vec2 ldir = normalize(Lv + 1e-4);
  vec2 vd = normalize(-rel + 1e-4);
  float vdn = abs(dot(face, vd));
  float thick = pow(1.0 - vdn, 4.0) * smoothstep(0.0, 0.2, vdn);
  float tt = t * t;
  vec3 p = base;
  p.xz += across * (side - 0.5) * W * (1.0 + 1.5 * thick) + ldir * (H * lean * (0.45 * t + 0.55 * tt));
  p.y += H * t * (1.0 - 0.25 * lean * lean * tt);
  vec3 n = normalize(vec3(face.x, lean * t * 0.8, face.y));
  if (uHeads) {
    // round, so as wide from every side; one under a pixel is drawn a pixel wide while it can be seen at all
    float wide = max(0.0036 * (0.8 + 0.4 * r.x) * head, 0.5 * pxm) * resolved(long_ / BLADE_PX, pxm)
      * clamp((keep - rank) / (THIN_BAND * keep), 0.0, 1.0);
    p.xz = base.xz + ldir * (H * lean * (0.45 * t + 0.55 * tt)) + vec2(-vd.y, vd.x) * corner_.y * wide;
    n = normalize(vec3(vd.x, 0.5, vd.y) + 0.5 * corner_.y * vec3(-vd.y, 0.0, vd.x));
  }
  vec3 q = p - eye;
  if (dot(n, q) > 0.0) n = -n;
  vN = normalize(mix(vec3(0.0, 1.0, 0.0), n, 0.4));
  vec3 tone = (0.8 + 0.4 * fract(r.w * 61.7)) * meadowTint(meadowGrain(xz));
  // the neighbours the dropped ranks would have been hide the base: a thinned blade is seen from t0 up, its colour the mean of that part
  float tanE = (eye.y - hg) / max(dist, 0.1), nAll = 195.0 * GRASS_DENSITY;
  float t0 = max(hidden(nAll, H, tanE) - hidden(nAll * share, H, tanE), 0.0);
  float tm = standsFor(t * t, share, H, tanE);
  vCol = meadowBladeCol(tm) * tone * mix(vec3(1.0), vec3(0.65, 0.9, 1.3), rush);
  vT = t0 + (1.0 - t0) * t;
  // the flowers too far to draw colour the grass they stand in; they stand at its top, so are lit as its tips are,
  // whatever the height on this blade (bladeShade's own terms, taken out)
  vec3 root = vec3(xz.x, hg, xz.y);
  float flowers = row.y > 1.05 ? 0.0 : flowerCovers(root, px * dist, aCell.w);
  if (flowers > 0.0) vCol = mix(vCol, flowerMean(root) / ((1.0 + vT * vT * vT * vT) * mix(0.5, 1.0, vT)), flowers);
  // straw, some of them purple (half, as bladeShade doubles a tip's)
  if (uHeads) vCol = mix(vec3(0.17, 0.125, 0.052), vec3(0.125, 0.085, 0.062), fract(r.w * 31.1)) * (0.75 + 0.5 * corner_.x);
  vP = q;
  vPast = lightPast(shadowAt(vec3(xz.x, hg, xz.y)), p.y - hg);
  gl_Position = fr_viewProj * vec4(p, 1.0);
}`;

const GRASS_FS = /* glsl */ `
in vec3 vCol; in vec3 vN; in vec3 vP; in float vT; in float vPast;
out vec4 o;
void main() {
  vec3 col = bladeShade(vCol, vT, normalize(vN), bladeGlow(normalize(vP)), vPast, skyLight());
  col = weathered(col, vP);
  o = vec4(output_(col, fr_sun.w), 1.0);
}`;

/** The blade table's bake: the ground's field and the meadow's `where` (lowered as `W`, its constants after the others') are in its one shader. */
export const bladeBakeProgram = (ground: Lowered, where: Lowered, stones: string) => ({
  vs: `${HEAD}${FIELD_PRELUDE}${GRID}${MATTER}${ground.glsl}${HEIGHT}${where.glsl}${MEADOW_COVER}
${WIND}${MEADOW_BEND}${RESOLVED}${MEADOW}${MEADOW_EDGE}${stones}${BLADE_COMMON}${BLADE_BAKE_VS}`,
  fs: `${HEAD}${BLADE_BAKE_FS}`,
});
/** The blades' draw: no field in it; the table holds what the field said. */
export const grassProgram = () => ({
  vs: `${HEAD}${GRID}${SHADOW}${WIND}${MEADOW_BEND}${RESOLVED}${MEADOW}${FLOWERS}${BLADE_COMMON}${GRASS_VS}`,
  fs: `${HEAD}${LAND}${BLADE_LIGHT}${GRASS_FS}`,
});

// ---- the wildflowers' draw ----
const FLOWER_VS = /* glsl */ `
uniform highp sampler2D uBlades;
uniform vec4 uWedge;
uniform int uLevel;    // which of FLOWER_CORNERS
out vec3 vCol; out vec3 vN; out vec3 vP; out float vT; out float vPast;
const vec4 OFF = vec4(2.0, 2.0, 2.0, 1.0);
void main() {
  gl_Position = OFF;
  bool near = uLevel == 0;
  int V = near ? ${FLOWER_CORNERS[0]} : (uLevel == 1 ? ${FLOWER_CORNERS[1]} : ${FLOWER_CORNERS[2]});
  int nth = gl_VertexID / V, k = gl_VertexID - nth * V, drawn = nth * TUFT;
  int blade = bladeOf(blockSlot(drawn));
  vec4 r, s;
  bladeNumbers(blade, r, s);
  vec2 xz = bladeRoot(blade, r), rel = xz - fr_eye.xz;
  float dist = length(rel), px = fr_view.x, f = dist * px;
  float along = dot(rel, uWedge.xy), aside = abs(rel.x * uWedge.y - rel.y * uWedge.x);
  if (uWedge.z < 3.0 && dist > 3.0 && (along < 0.0 || aside > along * tan(uWedge.z) + uWedge.w / cos(uWedge.z))) return;
  // the same test of rank as the blade it stands by; then the flowers' own, over the ring's band alone
  float share, keep = bladeKeep(dist, px, share), rank = (float(blade) + r.w) / uRing.z;
  if (rank >= keep) return;
  float ring = keep / max(share, 1e-6);
  if (rank >= ${FLOWER_SHARE} * ring) return;   // (before any noise is worked out)
  int at = tableRow(drawn);
  vec2 row = texelFetch(uBlades, ivec2(at % TABLE_W, at / TABLE_W), 0).xy;
  if (row.y < 0.3 || row.y > 1.05) return;
  vec3 root = vec3(xz.x, row.x, xz.y);
  float most = min(${FLOWER_SHARE} * flowerDrift(root, 0.0) * ring, keep);
  if (rank >= most) return;
  vec4 own = rand4(streamSalt(MEADOW_NO, S_FLOWER_TRAIT), ivec3(ivec2(aCell.xy), blade));
  float g = flowerGrown(own.x), seen = flowerSeen(f) * clamp((most - rank) / (THIN_BAND * most), 0.0, 1.0);
  if (g <= 0.0 || seen <= 0.0) return;
  vec3 base = vec3(xz.x, row.x - 0.05, xz.y);
  int kind = flowerKind(root, own.y);
  // it stands a little over the grass; it rises first, then its petals open
  float H = fr_stand.w * mix(0.9, 1.22, own.z) * mix(0.7, 1.0, row.y) * smoothstep(0.0, 0.7, g) + 0.03;
  float open = smoothstep(0.6, 1.0, g), bud = smoothstep(0.15, 0.55, g);
  float a = 6.2831853 * own.w, lenF = clamp(H / 0.45, 0.3, 1.7);
  vec2 face = vec2(cos(a), sin(a));
  vec2 lean = meadowBend(xz) * lenF + face * (0.10 + 0.12 * s.z) * lenF;
  lean += face.yx * 0.03 * sin(uT * 2.3 + 40.0 * s.x) * (0.3 + fr_weather.z);
  vec3 top = base + vec3(lean.x * H, H * (1.0 - 0.25 * dot(lean, lean)), lean.y * H);
  vec2 vd = normalize(-rel + 1e-4);
  vec3 p, n, col;
  float t = 1.0;
  int stem = near ? 12 : 3;
  if (k < stem) {
    // the stem: up to the head, narrowing
    float up = near ? float(k / 6) * 0.5 : 0.0, sideOf = 0.0;
    int c = k % 6;
    if (near) { up += c == 2 || c == 3 || c == 5 ? 0.5 : 0.0; sideOf = c == 0 || c == 2 || c == 3 ? -1.0 : 1.0; }
    else { up = k == 2 ? 1.0 : 0.0; sideOf = k == 0 ? -1.0 : (k == 1 ? 1.0 : 0.0); }
    float wide = max(0.0022 * (1.2 - 0.5 * up), 0.6 * f) * seen;
    p = vec3(base.x + lean.x * H * (0.45 * up + 0.55 * up * up), mix(base.y, top.y, up), base.z + lean.y * H * (0.45 * up + 0.55 * up * up));
    p.xz += vec2(-vd.y, vd.x) * sideOf * wide;
    n = normalize(vec3(vd.x, 0.3, vd.y));
    col = meadowBladeCol(0.75);
    t = up;
  } else {
    // the head: it looks up, a little its own way, and toward the sun
    // (the sun's, not the moon's: it lifts its face as the sun goes down)
    vec3 axis = normalize(vec3(lean.x, 1.0, lean.y) + 1.1 * vec3(face.x, 0.0, face.y) * s.y
      + 0.5 * fr_sunAt.xyz * smoothstep(0.0, 0.25, fr_sunAt.y));
    vec3 ax = normalize(cross(axis, vec3(face.y, 0.0, -face.x))), ay = cross(axis, ax);
    float R = 0.5 * FLOWER_SIZE * ACROSS[kind] * (0.8 + 0.4 * r.x) * seen * mix(0.35, 1.0, open) * bud;
    // (a blade of grass is never drawn under a pixel wide, and hides more of a small flower than it would)
    R *= 1.0 + 0.3 * smoothstep(0.05, 0.3, f / FLOWER_SIZE);
    float many = PETALS[kind];
    int each = uLevel == 1 ? 3 : 6, e = (k - stem) / each, c = (k - stem) % each;
    float tone = 0.85 + 0.3 * r.y;
    if (uLevel == 2) {
      vec2 q = vec2(c == 0 || c == 2 || c == 3 ? -1.0 : 1.0, c == 2 || c == 3 || c == 5 ? 1.0 : -1.0);
      p = top + 0.5 * sqrt(petalsArea(kind) + middleArea(kind)) * R * (ax * q.x + ay * q.y);
      n = axis;
      col = flowerCol(kind, tone);
    } else if (float(e) < many && e < ${FLOWER_PETALS}) {
      // a petal: a kite from the middle, folded up together in the bud
      float q = 6.2831853 * (float(e) + 0.25 * (fract(own.w * float(7 + 3 * e)) - 0.5)) / many;
      float rise = mix(1.35, CUP[kind], open), wide = WIDE[kind] * mix(0.5, 1.0, open);
      vec3 out_ = ax * cos(q) + ay * sin(q), lat = -ax * sin(q) + ay * cos(q);
      vec3 way = out_ * cos(rise) + axis * sin(rise);
      // corners: the root, the two sides, the end (cut off square: its two sides again, nearer)
      vec2 k2 = c == 0 ? vec2(0.1, 0.0) : (c == 1 || c == 3 ? vec2(0.68, -0.5) : (c == 2 || c == 4 ? vec2(0.68, 0.5) : vec2(1.0, 0.0)));
      if (!near && c > 0) k2 = vec2(0.86, c == 1 ? -0.59 : 0.59);   // (as large as the kite)
      p = top + R * (way * k2.x + lat * k2.y * wide);
      n = normalize(axis * cos(rise) - out_ * sin(rise) + 0.35 * lat * k2.y);
      col = PETAL[kind] * tone * mix(0.6, 1.05, k2.x);
      // one triangle for the petal and its part of the middle: a corner is a third of its colour
      if (!near) col = petalMean(kind, tone);
      if (!near && c == 0) col = mix(col, MIDDLE[kind], min(1.0, 3.0 * middleShare(kind)));
    } else if (near && k >= ${FLOWER_CORNERS[0] - 12}) {
      // the middle: six corners, a little raised
      int v = k - ${FLOWER_CORNERS[0] - 12}, tri = v / 3, w = v % 3;
      float q = 1.0471976 * float(w == 0 ? 0 : tri + w);
      p = top + R * INNER[kind] * ((ax * cos(q) + ay * sin(q)) * mix(0.5, 1.0, open) + axis * 0.5);
      n = axis;
      col = MIDDLE[kind];
    } else return;
    col *= 0.5;   // (a tip's is doubled by bladeShade)
  }
  vec3 q_ = p - fr_eye.xyz;
  if (dot(n, q_) > 0.0) n = -n;
  vN = normalize(mix(vec3(0.0, 1.0, 0.0), n, k < stem ? 0.4 : 0.45));
  vCol = col; vT = t; vP = q_;
  vPast = lightPast(shadowAt(vec3(xz.x, row.x, xz.y)), p.y - row.x);
  gl_Position = fr_viewProj * vec4(p, 1.0);
}`;
/** The flowers' draw: from the blades' table, with the blades' own light. */
export const flowerProgram = () => ({
  vs: `${HEAD}${GRID}${SHADOW}${WIND}${MEADOW_BEND}${RESOLVED}${MEADOW}${FLOWERS}${BLADE_COMMON}${FLOWER_VS}`,
  fs: `${HEAD}${LAND}${BLADE_LIGHT}${GRASS_FS}`,
});

// ---- rocks ----
/**
 * A rock's shape: a boulder broken along flat planes (its faces, and the ridges where they meet), worn a little round,
 * with clefts and a rough skin. `stone` is how far its surface lies from its middle toward d, in half widths, d a unit
 * way; `o` its own offsets, `half_` its half width in metres and `fp` the pixel's footprint there, so the roughness is
 * of one size on every rock, and none is drawn that a pixel cannot show.
 */
const ROCK_SHAPE = /* glsl */ `
#define ROCK_SALT streamSalt(uint(fr_meadow.x), S_ROCK_SHAPE)
const int FACES = 13;
vec4 faces[FACES];   // each plane's way out and how far it lies from the middle
void cut(vec3 o) {
  uint salt = ROCK_SALT;
  ivec3 own = ivec3(o * 4096.0);
  for (int i = 0; i < FACES; i++) {
    vec4 r = rand4(salt, own + ivec3(i, 0, 0));
    // spread evenly over the ball, each then knocked aside; the first is its top, broad and a little tilted
    float y = 1.0 - 2.0 * (float(i) + 0.5) / float(FACES), a = float(i) * 2.39996 + 6.2832 * fract(o.x);
    vec3 n = vec3(sqrt(1.0 - y * y) * cos(a), y, sqrt(1.0 - y * y) * sin(a)) + 0.9 * (r.xyz - 0.5);
    if (i == 0) n = vec3(0.7 * (r.x - 0.5), 1.0, 0.7 * (r.y - 0.5));
    faces[i] = vec4(normalize(n), i == 0 ? 0.62 + 0.12 * r.w : 0.66 + 0.3 * r.w);
  }
}
// the clefts, 0 to 1: where a slow noise crosses its middle, a line over the rock, open along a part of its way
float cleft(vec3 d, vec3 o, float wide) {
  uint salt = ROCK_SALT;
  float open = smoothstep(0.5, 0.68, vnoise3(d * 1.6 + o * 3.1, salt));
  if (open <= 0.0) return 0.0;
  return open * (1.0 - smoothstep(0.0, wide, abs(vnoise3(d * vec3(1.2, 2.6, 1.2) + o * 1.7, salt) - 0.5)));
}
float stone(vec3 d, vec3 o, float half_, float fp) {
  uint salt = ROCK_SALT;
  // the planes, the nearest two met in a worn edge
  float near = 1.12, next = 1.2;
  vec3 q = d * 2.6;
  vec3 e = d + 0.1 * (vec3(vnoise3(q + o, salt), vnoise3(q + o.yzx, salt), vnoise3(q + o.zxy, salt)) - 0.5);
  for (int i = 0; i < FACES; i++) {
    float c = dot(e, faces[i].xyz);
    if (c < 0.2) continue;
    float r = faces[i].w / c;
    if (r < near) { next = near; near = r; } else next = min(next, r);
  }
  float wear = max(0.05 - (next - near), 0.0);
  float r = near - 5.0 * wear * wear;
  r -= 0.045 * cleft(d, o, 0.035);
  // the skin, by sizes in metres
  vec3 m = d * half_;
  float size = max(0.45, half_ * 0.35);
  for (int k = 0; k < 2; k++) {   // (the finer sizes are the pixels': rockSkin)
    float share = resolved(size, 2.0 * fp);
    if (share <= 0.0) break;
    // broken in ridges where it is coarse, only uneven where it is fine
    float v = vnoise3(m / size + o * 2.3 + float(k) * 7.0, salt) - 0.5;
    r += share * size / half_ * (k == 0 ? 0.2 * (abs(2.0 * v) - 0.4) : 0.1 * v);
    size *= 0.4;
  }
  return r;
}
`;
/** a rock's baked form: two texels a corner, this many corners to a row */
export const ROCKS_WIDE = 1024;
/**
 * The rocks' forms, worked out once for the place, as neither they nor the eye move: a corner's place from the eye and
 * how far over the ground it is (in heights), then which way its surface faces, its stone's slow tone and its cleft.
 */
export const rockFormProgram = (ground: Lowered) => ({
  vs: `${HEAD}${FIELD_PRELUDE}${GRID}${ground.glsl}${HEIGHT}${HASH}${RESOLVED}${ROCK_SHAPE}
layout(location = 0) in vec3 aD;
layout(location = 1) in ivec2 aRock;   // its index, its first corner in the table
uniform highp sampler2D uWater;
uniform float uRows;
uniform int uHalf;     // which of the two texels
uniform float uEdge;   // the mesh's edge, of the unit ball: nothing finer is in the form
flat out vec4 vOut;
void main() {
  int at = aRock.y + gl_VertexID;
  vec2 texel = vec2(float(2 * (at % ${ROCKS_WIDE}) + uHalf), float(at / ${ROCKS_WIDE})) + 0.5;
  gl_Position = vec4(texel / vec2(${2 * ROCKS_WIDE}.0, uRows) * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
  int b = int(fr_stand.x) + ${ROCK_STRIDE} * aRock.x;
  vec4 a = vec4(K(b), K(b + 1), K(b + 2), K(b + 3));   // x, z, height, width
  vec3 o = vec3(K(b + 4), K(b + 5), K(b + 6)); float turn = K(b + 7);
  cut(o);
  // half its extent along each of its axes (the planes cut the ball to about four fifths of its width)
  float long_ = 0.25 * sin(o.x), half_ = 0.62 * a.w, fp = uEdge * half_;
  vec3 size = vec3(half_ * (1.0 + long_), 1.3 * a.z, half_ * (1.0 - long_));
  float c = cos(turn), s = sin(turn), r = stone(aD, o, half_, fp);
  if (uHalf == 0) {
    vec2 e = aD.xz * r * size.xz;
    vec2 w = a.xy + vec2(c * e.x - s * e.y, s * e.x + c * e.y);
    float gv = groundH(w, 0.3);
    // it leans with the ground it lies on, sunk deeper where that is steep, and its underside reaches into it: ground
    // that falls away never leaves it hanging
    vec2 k = vec2(0.4 * a.w, 0.0);
    vec2 g = vec2(groundH(a.xy + k.xy, 0.3) - groundH(a.xy - k.xy, 0.3),
      groundH(a.xy + k.yx, 0.3) - groundH(a.xy - k.yx, 0.3)) / (2.0 * k.x);
    float sunk = a.z * (0.08 - 0.35 * smoothstep(0.35, 1.2, length(g)));
    // A boulder keeps its mass on a cliff. Shearing by the full slope stretches it into a blade.
    g *= min(1.0, 0.45 / max(length(g), 0.001));
    float y = groundH(a.xy, 0.3) + dot(g, w - a.xy) + sunk + size.y * max(aD.y * r, -0.3);
    y = mix(y, min(y, gv - 0.15 * a.z), smoothstep(0.0, -0.3, aD.y));
    y = max(y, gv - 0.4 * a.z);
    // The water is shaded on the bed. Clip the rock at the painted surface so foam can cross its foot.
    // One float holds both heights: whole steps of 1/4096 rock height for shadow, fraction for the wet edge.
    vec2 q = polarOf(w);
    float water = inStore(q.x) ? max(fr_sea.x, gridRead(uWater, q.x, q.y)) : fr_sea.x;
    float over = floor((y - gv) / a.z * 4096.0);
    float edge = clamp(0.5 + (y - water) / a.z * 0.25, 0.0, 0.99);
    vOut = vec4(w.x - fr_eye.x, y - fr_eye.y, w.y - fr_eye.z, over + edge);
    return;
  }
  // which way it faces: from its shape toward two ways close by
  vec3 t1 = normalize(abs(aD.y) < 0.9 ? vec3(aD.z, 0.0, -aD.x) : vec3(0.0, -aD.z, aD.y)), t2 = cross(aD, t1);
  float by = 0.5 * uEdge;
  float r1 = stone(normalize(aD + by * t1), o, half_, fp), r2 = stone(normalize(aD + by * t2), o, half_, fp);
  vec3 n = (aD - ((r1 - r) * t1 + (r2 - r) * t2) / (by * r)) / size;
  n = normalize(vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z));
  float slow = vnoise3(aD * 1.9 + o.zxy, ROCK_SALT);
  vOut = vec4(n, floor(slow * 255.0) + 0.99 * cleft(aD, o, 0.03 + uEdge));
}`,
  fs: `${HEAD}
flat in vec4 vOut;
out vec4 o;
void main() { o = vOut; }`,
});

const ROCK_VS = /* glsl */ `
layout(location = 1) in ivec2 aRock;
uniform highp sampler2D uRockForms;
out vec3 vP; out float vOver; out vec3 vN; out float vSlow; out float vCleft;
flat out vec3 vAlb;
flat out float vVariance;
out float vPast, vDry;
flat out float vGrain;
const float R_EARTH = 6371000.0;
void main() {
  int b = int(fr_stand.x) + ${ROCK_STRIDE} * aRock.x;
  int at = aRock.y + gl_VertexID;
  ivec2 texel = ivec2(2 * (at % ${ROCKS_WIDE}), at / ${ROCKS_WIDE});
  vec4 place = texelFetch(uRockForms, texel, 0), face = texelFetch(uRockForms, texel + ivec2(1, 0), 0);
  float tall = K(b + 2);
  vP = place.xyz; vOver = floor(place.w) / 4096.0;
  // Larger outcrops show broad seams at the same scale as the ridges in their baked shape.
  vGrain = 1.0 / max(1.0, K(b + 3) * 0.4);
  vDry = (fract(place.w) - 0.5) * 4.0 * tall;
  vN = face.xyz; vSlow = floor(face.w) / 255.0; vCleft = fract(face.w) / 0.99;
  vAlb = pow(vec3(K(b + 8), K(b + 9), K(b + 10)), vec3(2.2));
  float roughness = K(b + 11);
  vVariance = diffuseVariance(roughness * roughness);
  vPast = lightPast(shadowAt(vP + fr_eye.xyz), vOver * tall);
  gl_Position = fr_viewProj * vec4(vP + fr_eye.xyz, 1.0);
  // a rock under a pixel is not drawn: the ground's roughness carries it (the rock coverage store)
  if (max(K(b + 3), tall) < fr_view.x * length(vP)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vP.y -= dot(vP.xz, vP.xz) / (2.0 * R_EARTH);
}`;

export const ROCK_FS = /* glsl */ `
in vec3 vP; in float vOver; in vec3 vN; in float vSlow; in float vCleft;
flat in vec3 vAlb;
flat in float vVariance;
in float vPast;
#ifdef BOULDER
in float vDry;
flat in float vGrain;
#endif
out vec4 o;
${ROCK_SKIN}
void main() {
  vec3 n = normalize(vN), v = normalize(-vP), alb = vAlb;
#ifdef BOULDER
  if (vDry < 0.0) discard;
  float scale = vGrain;
  alb *= mix(0.48, 1.0, smoothstep(0.025, 0.11 + 0.08 * vSlow, vDry));
#else
  float scale = 1.0;
#endif
  float low = smoothstep(-0.05, 0.35, vOver), open = 1.0 - 0.55 * vCleft;
  rockSkin(alb, n, (vP + fr_eye.xyz) * scale, vSlow, open, low, fr_view.x * length(vP) * scale);
  if (dot(n, v) < 0.02) n = normalize(n + v * (0.02 - dot(n, v)));
  vec3 col = shade(alb, n, v, vVariance, mix(-0.6, 0.6, low) * open, vPast);
  col = weathered(col, vP);
  o = vec4(output_(col, fr_sun.w), 1.0);
}`;

/** (the ground's field is not in it: the forms hold what the field said) */
export const rockProgram = () => ({
  vs: `${HEAD}${FIELD_PRELUDE}${GRID}${SHADOW}${DIFFUSE_VARIANCE}${ROCK_VS}`,
  fs: `${HEAD}${LAND}\n#define BOULDER\n${ROCK_FS}`,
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
  roughness: number;
}
/** a rock's constants (ROCK_STRIDE): x, z, height, width, noise offsets, turn, colour and roughness */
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
    r.roughness,
  ];
}
/** the finest mesh a rock gets: an icosphere's edge splits */
export const MAX_DEPTH = 5;
/** the finest angle a pixel may span (the most zoom: 5 degrees over 1000 pixels): a rock's mesh depth is fixed by it, never by the zoom of the moment */
export const MAX_PX_ANGLE = (2 * Math.tan((5 * Math.PI) / 360)) / 1000;
export const rockDepth = (r: Rock, eye: readonly [number, number]): number => {
  const f = Math.max(1, Math.hypot(r.x - eye[0], r.z - eye[1])) * MAX_PX_ANGLE;
  // an edge spans no more than some 25 pixels there: the pixels draw what is finer
  return Math.min(MAX_DEPTH, Math.max(1, Math.ceil(Math.log2((0.53 * r.width) / (25 * f)))));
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
/** how far (metres) the tallest blade's tip can lean from its root, at the wind's strongest gust (GRASS_VS's lean, every term at its most), and a tuft's spread */
export const bladeReach = (tallest: number, windSpeed: number): number => {
  const lenF = Math.min(1.7, Math.max(0.6, tallest / 0.45));
  const own = lenF * 0.62 * 0.8;
  return tallest * (Math.max(own, 2 * windSpeed * GRASS_LEAN * lenF + 0.25 * own) + 0.06) + 0.01;
};
/** The number of a subcell's part (its place cx, cz among side x side, side 2 or 4): what its tufts' numbers leave over side * side (bladeRoot's order, undone). u: the subcell's own hash */
export function partOf(u: number, cx: number, cz: number, side: number): number {
  const half = side / 2;
  const p0 = Math.floor(cx / half) + 2 * Math.floor(cz / half);
  const t0 = p0 ^ (u & 3);
  if (side === 2) return t0;
  const p1 = (cx % 2) + 2 * (cz % 2);
  return t0 + 4 * (p1 ^ ((u >>> (2 + 2 * p0)) & 3));
}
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
/** What one draw runs: subcells (or parts of them, parts of the subcell's 4 or 16 at a time; 1: whole) that need the same number of tufts. at holds PART_FLOATS numbers each: the cell i, j, the
 * subcell, its sine, the part, and the rows its own block must hold (a power of two) */
export interface GrassGroup {
  parts: number;
  tufts: number;
  at: number[];
}
export const PART_FLOATS = 6;
/** a ring of cells: its near and far end, its cell's size, and where its blades come in (from, to) and go out (from, to; 0, 0: not) */
export interface Ring {
  near: number;
  far: number;
  cell: number;
  band: readonly [number, number, number, number];
}
const TUFT = 3; // as the shader's: blades a tuft
/** tufts rounded up to at most a quarter more: so subcells share draws and few slots run for nothing */
const roundTufts = (n: number): number => {
  const step = 2 ** Math.max(0, Math.floor(Math.log2(n)) - 2);
  return Math.ceil(n / step) * step;
};
/** the rows of the block that holds that many blades. A draw may run a few slots past it (roundTufts): their ranks are past every blade kept, so whatever rows they read, none is drawn */
const blockRows = (blades: number): number => 2 ** Math.ceil(Math.log2(Math.max(1, Math.ceil(blades))));
/** Part of a subcell is listed apart when the subcell is wider than this share of the view's width where it stands */
const PART_VIEW = 0.25;
/** The cells of one ring the view's wedge holds, grouped by how many tufts each needs: the most its nearest point can keep (share falls with distance, and the ring's band). Each group is one draw,
 * so a far cell no longer runs the slots of the ring's nearest. A cell wider than SUB_M is listed by subcells of about SUB_M (subdivisions), and a subcell much wider than the view where it stands
 * by its quarters or sixteenths (parts), so a narrow view runs few blades beside it. The blades are the same however they are listed. */
export function grassCells(
  eye: readonly [number, number, number],
  facts: (i: number, j: number, cell: number) => CellFacts,
  order: (i: number, j: number, sub: number) => number,
  view: { fwd: readonly number[]; up: readonly number[]; tn: number },
  w: [number, number] | null,
  ring: Ring,
  px: number,
  reach: number,
): GrassGroup[] {
  const [ex, ey, ez] = eye;
  const { near, far, cell: whole, band } = ring;
  const S = subdivisions(whole);
  const cell = whole / S;
  const groups = new Map<number, GrassGroup>();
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
      Math.acos(Math.max(-1, Math.min(1, (cx * ax + cz * az) / cd))) > half + (reach + slack) / cd
    );
  };
  const ease = (a: number, b: number, d: number): number => {
    const t = Math.max(0, Math.min(1, (d - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  // the most of the ring's band a square from d0 to d1 from the eye reaches (bladeKeep's ring)
  const banded = (d0: number, d1: number): number =>
    (band[1] > 0 ? ease(band[0], band[1], d1) : 1) * (band[3] > 0 ? 1 - ease(band[2], band[3], d0) : 1);
  const [fx, fy, fz] = view.fwd as [number, number, number];
  const [ux, uy, uz] = view.up as [number, number, number];
  // above or below the view: a square's ground and its grass (a blade's height, a metre at most) wholly past the bottom or top edge of the screen (its own spread as slack)
  const offScreen = (cx: number, cz: number, size: number, c: CellFacts): boolean => {
    const spread = 0.75 * size + Math.abs(c.nx) + Math.abs(c.nz);
    const ahead = (y: number): number => cx * fx + (y - ey) * fy + cz * fz;
    const upward = (y: number): number => cx * ux + (y - ey) * uy + cz * uz;
    return upward(c.h + 1) + view.tn * ahead(c.h + 1) < -spread || upward(c.h) - view.tn * ahead(c.h) > spread;
  };
  // the blades a square keeps at the most, at the thinning of its subcell's sine (as the shader thins it)
  const blades = (cd: number, size: number, sine: number): number => {
    const dmin = Math.max(0, cd - 0.75 * size);
    const n = D0 * GRASS_DENSITY * share(dmin, px);
    return n * thin(sine, dmin * px, n) * size * size * banded(dmin, cd + 0.75 * size);
  };
  const add = (parts: number, most: number, at: number[]): void => {
    const tufts = roundTufts(Math.ceil(most / TUFT));
    const key = tufts * 32 + parts;
    let g = groups.get(key);
    if (!g) {
      g = { parts, tufts, at: [] };
      groups.set(key, g);
    }
    for (const v of at) g.at.push(v);
  };
  const subcell = (pi: number, pj: number, si: number, sj: number): void => {
    const i = pi * S + si;
    const j = pj * S + sj;
    const cx = (i + 0.5) * cell - ex;
    const cz = (j + 0.5) * cell - ez;
    const cd = Math.sqrt(cx * cx + cz * cz);
    if (!inside(cx, cz, cd, cell)) return;
    const c = facts(i, j, cell);
    if (c.hidden || offScreen(cx, cz, cell, c)) return;
    const most = blades(cd, cell, c.sine);
    if (most <= 0) return;
    // the subcell's number among the cell's S x S, which its tufts' numbers fall in (GRASS_VS)
    const sub = si + S * sj;
    const wide = cell / Math.max(1e-6, 2 * PART_VIEW * half * cd);
    const side = cell < PARTED_M || wide <= 1 ? 1 : wide <= 2 ? 2 : 4;
    if (side === 1) {
      add(1, most, [pi, pj, sub, c.sine, 0, blockRows(most)]);
      return;
    }
    const size = cell / side;
    const u = order(pi, pj, sub);
    for (let qz = 0; qz < side; qz++)
      for (let qx = 0; qx < side; qx++) {
        const qi = i * side + qx;
        const qj = j * side + qz;
        const gx = (qi + 0.5) * size - ex;
        const gz = (qj + 0.5) * size - ez;
        const gd = Math.sqrt(gx * gx + gz * gz);
        if (!inside(gx, gz, gd, size)) continue;
        const q = facts(qi, qj, size);
        if (q.hidden || offScreen(gx, gz, size, q)) continue;
        const some = blades(gd, size, c.sine);
        if (some > 0) add(side * side, some, [pi, pj, sub, c.sine, partOf(u, qx, qz, side), blockRows(some)]);
      }
  };
  // the ring's own cells first, then (a cell wider than SUB_M) the subcells of those that pass
  const pi0 = Math.floor((x0 - reach) / whole) - 1;
  const pi1 = Math.floor((x1 + reach) / whole) + 1;
  const pj0 = Math.floor((z0 - reach) / whole) - 1;
  const pj1 = Math.floor((z1 + reach) / whole) + 1;
  for (let pj = pj0; pj <= pj1; pj++)
    for (let pi = pi0; pi <= pi1; pi++) {
      if (S > 1) {
        const px0 = (pi + 0.5) * whole - ex;
        const pz0 = (pj + 0.5) * whole - ez;
        if (!inside(px0, pz0, Math.hypot(px0, pz0), whole)) continue;
      }
      for (let sj = 0; sj < S; sj++) for (let si = 0; si < S; si++) subcell(pi, pj, si, sj);
    }
  return [...groups.values()];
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
