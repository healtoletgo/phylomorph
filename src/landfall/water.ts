// The water: one surface, the sea at the sea's level, a river at its own (the water store's R), drawn where the ground is
// below it, on the one mesh; its current is the store's GB, in world x, z (m/s), baked from the course (field.ts, TF).
// Its shape is the waves' picture (waves.ts) and the simulated tiles (tiles.ts). Its light is three things read by each
// pixel: the sky's cube, the land's profile (mirror.ts) and the sun and moon themselves, worked out where they stand in
// this frame; and under it the bed, where the bent ray meets it.
import { HASH, RESOLVED } from './hash.ts';
import { WAVE_TILES } from './waves.ts';

export const WATER = /* glsl */ `${HASH}${RESOLVED}
#define uRain fr_weather.w
#define uCycle fr_seaFeel.w          // the time in the ripples' lives (a second each), wrapped on the CPU
const float TILE_RIPPLES = ${WAVE_TILES[0]}.0, TILE_WAVES = ${WAVE_TILES[1]}.0;
float wvN(vec2 p, uint stream) { return vnoise(p, streamSalt(WORLD, stream)); }
// round 7: the simulated tiles' band (tiles.ts: height fields of 0.1 m cells in one atlas, a table a texel a tile), which only adds: slope += resolved(2 dx, footprint) grad h, its dropped share to roughness.
// A tile fades to nothing over its outer 2.5 m, so where tiles overlap or end their waves sum and no edge shows. Nothing is read when there are no tiles.
uniform highp sampler2D uSimTiles;   // a texel a tile: x, z of its corner (m), its slot (columns, rows) in the atlas; a slot below 0: none
uniform highp sampler2D uSimH;       // the atlas: R height, G rate, 256 cells a tile
vec2 waterBand(vec2 p, float fp, inout float roughness) {
  const float N = 256.0, DXS = 0.1;
  float shown = resolved(2.0 * DXS, fp);
  if (shown <= 0.0) return vec2(0.0);   // (too far for any tile to show: none is stepped there either)
  vec2 atlas = vec2(textureSize(uSimH, 0)), g = vec2(0.0);
  int n = textureSize(uSimTiles, 0).x;
  for (int k = 0; k < n; k++) {
    vec4 t = texelFetch(uSimTiles, ivec2(k, 0), 0);
    vec2 c = (p - t.xy) / DXS;
    if (t.z < 0.0 || c.x < 1.0 || c.y < 1.0 || c.x > N - 1.0 || c.y > N - 1.0) continue;
    float w = smoothstep(0.0, 25.0, min(min(c.x, N - c.x), min(c.y, N - c.y)));
    vec2 a = t.zw * N + c;
    float hx = texture(uSimH, (a + vec2(1.0, 0.0)) / atlas).x - texture(uSimH, (a - vec2(1.0, 0.0)) / atlas).x;
    float hz = texture(uSimH, (a + vec2(0.0, 1.0)) / atlas).x - texture(uSimH, (a - vec2(0.0, 1.0)) / atlas).x;
    g += w * vec2(hx, hz) / (2.0 * DXS);
  }
  dropped(roughness, 0.5 * dot(g, g), shown);
  return g * shown;
}

// The surface's slope at world place p (m) and in rough the variance of the slopes the pixel cannot see: the waves'
// picture (waves.ts), its ripples carried by the flow, and the simulated tiles. px, py: the pixel's steps on the
// surface; gust: the wind's share here, round 1; open: the water's room for waves, 1 on the sea, little in a river.
uniform highp sampler2DArray uWaves;
vec2 surf(vec2 p, vec2 px, vec2 py, float fp, float gust, float open, vec2 flow, out float rough) {
  vec2 a = WIND_DIR, b = vec2(-a.y, a.x);   // the picture's axes: along the wind and across it
  mat2 to = mat2(a.x, b.x, a.y, b.y);
  vec2 q = to * p, qx = to * px, qy = to * py, f = to * flow;
  vec4 big = textureGrad(uWaves, vec3(q / TILE_WAVES, 1.0), qx / TILE_WAVES, qy / TILE_WAVES);
  vec2 s = big.xy * open, all = big.zw * open * open;
  // the ripples ride the flow: two copies, each carried for its own second and born where it weighs nothing, their
  // weights' squares summing to 1 so nothing pulses; a slow offset of the ages keeps places from beating together
  float amp = mix(0.3, 1.0, open) * gust + 0.3 * smoothstep(0.2, 1.8, length(flow));
  if (dot(flow, flow) < 4e-3) {   // (under 6 cm/s nothing is seen to be carried)
    // two readings, the second turned and larger, so the tile's repeat never lines up
    const mat2 TURN = mat2(0.8, -0.6, 0.6, 0.8);
    const float LARGER = 1.37 * TILE_RIPPLES;
    vec4 m = textureGrad(uWaves, vec3(q / TILE_RIPPLES, 0.0), qx / TILE_RIPPLES, qy / TILE_RIPPLES);
    vec4 l = textureGrad(uWaves, vec3(TURN * q / LARGER, 0.0), TURN * qx / LARGER, TURN * qy / LARGER);
    float w = 0.707 * amp;
    s += (m.xy + l.xy * TURN) * w; all += (m.zw + l.zw) * w * w;
  } else {
    float o = wvN(p * 0.04 + 5.3, S_RIPPLE_AGE);
    for (int k = 0; k < 2; k++) {
      float u = uCycle + 0.5 * float(k) + o, age = fract(u), w = sin(3.14159265 * age) * amp;
      vec2 born = vec2(0.37, 0.71) * float(k) + fract(floor(u) * vec2(0.618034, 0.754878));
      vec4 m = textureGrad(uWaves, vec3((q - f * (age - 0.5)) / TILE_RIPPLES + born, 0.0),
        qx / TILE_RIPPLES, qy / TILE_RIPPLES);
      s += m.xy * w; all += m.zw * w * w;
    }
  }
  rough = max(0.5 * (all.x + all.y - dot(s, s)), 0.0);   // the variance of the slope one way
  vec2 slope = a * s.x + b * s.y;
  return slope + waterBand(p, fp, rough);
}
`;
/** The water's shading (needs LAND, SHADOW, WATER and mirror.ts's MIRROR). */
export const WATER_LIGHT = /* glsl */ `
const mat2 WR1 = mat2(0.8, -0.6, 0.6, 0.8), WR2 = mat2(0.28, -0.96, 0.96, 0.28);

// A body's image in the water (the sun's, the moon's): its drawn disc seen by the reflected ray r. What the pixel cannot
// see of the waves (slope variance rough) spreads it, twice a slope's angle up and down and, from low down, hardly at
// all sideways: the long path of light under a low sun. way: toward it; falloff: the disc's own (sky pass/sun.glsl)
float bodySeen(vec3 r, vec3 way, float falloff, float rough, float low) {
  float up = asin(clamp(way.y, -1.0, 1.0)) - asin(clamp(r.y, -1.0, 1.0));
  vec2 a = normalize(way.xz + vec2(1e-6, 0.0)), b = normalize(r.xz + vec2(1e-6, 0.0));
  float side = atan(a.x * b.y - a.y * b.x, dot(a, b)) * sqrt(max(1.0 - way.y * way.y, 0.0));
  float s0 = 0.5 / falloff;                       // the disc's own variance
  float tall = s0 + 4.0 * rough, wide = s0 + 4.0 * rough * low * low;
  float sharp = s0 / sqrt(tall * wide);           // the same light over a larger image
  return min(2.2 * exp(-0.5 * (up * up / tall + side * side / wide)), 1.0 + 1.2 * (1.0 - sharp)) * sharp;
}

// The light the surface's waves gather on the bed: a web of bright lines, mean 1, drifting with the water.
float caustics(vec2 p, float t, float depth, float fp) {
  float shown = resolved(0.22, fp) * smoothstep(0.03, 0.25, depth) * exp(-0.35 * depth);
  if (shown <= 0.02) return 1.0;
  float a = wvN(WR1 * p * 3.1 + vec2(0.55, 0.2) * t, S_CAUSTIC_A), b = wvN(WR2 * p * 4.3 - vec2(0.3, 0.5) * t, S_CAUSTIC_B);
  float web = 1.0 - abs(a - b) * 2.6;
  web = max(web, 0.0); web *= web * web;
  return 1.0 + shown * (2.6 * web - 0.75);
}

/**
 * The water's colour (linear, before the haze). rd: the view's ray (unit, from the eye); xz, level: the place on the
 * surface; fx, fy: the pixel's steps on it; fp: its footprint (metres); flow: the current there; open: its room for
 * waves (surf); albedo: the water's
 * own colour (linear); clear: its transmission; wrough: its matter's roughness; past: the share of the direct light the
 * land's and the clouds' shadows let reach the surface.
 * What comes up from it: the bed, where the bent ray meets it, its light filtered by the water both ways, under the
 * water's own scattered light; what it turns back: the sky, the land (mirror.ts), the sun and the moon.
 */
vec3 waterShade(vec3 rd, vec2 xz, float level, vec2 fx, vec2 fy, float fp, vec2 flow, float open, vec3 albedo,
  float clear, float wrough, float past) {
  vec3 v = -rd;
  float t = uT;
  // cat's paws: the ripples rise and fall with the gusts (the one wind)
  float unres, mean = max(fr_wind.x, 1e-3);
  float gust = clamp(0.25 + 0.75 * length(wind(xz, 0.0, fp, unres)) / mean, 0.3, 1.8) + 0.5 * uRain;
  float rough;
  vec2 slope = surf(xz, fx, fy, fp, gust, open, flow, rough);
  rough += wrough * wrough;
  float sd = sqrt(rough);
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  float facing = dot(n, v);
  if (facing < 0.02) { n = normalize(n + v * (0.02 - facing)); facing = 0.02; }   // a wave's far side is not seen

  // ---- what it turns back ----
  vec3 r = reflect(rd, n);
  // the waves too small to see: those that face the eye show most, and they look higher
  r.y = abs(r.y) + sd * exp(-v.y / (sd + 0.02));
  r = normalize(r);
  float spread = 2.0 * sd * (0.35 + 0.65 * v.y);
  float lod = clamp(log2(max(spread / 0.01227, 1.0)), 0.0, 4.0);   // 0.01227: a texel of the sky's cube, radians
  vec3 mir = pow(textureLod(uCube, vec3(r.x, r.y, -r.z), lod).rgb, vec3(2.2)) + glowSeen(fr_glow.rgb);
  // a narrow direct image, never a flash wider than its light: the land's shadow on the water hides it there
  mir += past * (fr_sunSeen.rgb * bodySeen(r, fr_sunAt.xyz, fr_sunAt.w, rough, v.y)
    + fr_moonSeen.rgb * bodySeen(r, fr_moonAt.xyz, fr_moonAt.w, rough, v.y));
  vec4 land = landMirrored(xz, level, r, spread);
  mir = mix(mir, land.rgb, land.a);
  // Schlick's mirror share for water (0.02 looking straight down), less at a grazing look where waves are unseen
  float fres = 0.02 + 0.98 * pow(1.0 - facing, 5.0 * exp(-2.69 * sd)) / (1.0 + 22.7 * pow(sd, 1.5));

  // ---- what comes up from it ----
  SkyLight sky = skyLight();
  const vec3 UP = vec3(0.0, 1.0, 0.0);
  float sunDown = max(fr_sun.y, 0.0) * past;
  // the water takes its own colour's complement out of the light, a metre at a time; a cloudy one sooner
  vec3 takes = -log(clamp(albedo, 0.02, 0.98)) * (0.2 / max(clear, 1e-3));
  vec3 body = albedo * 0.22 * lightOn(UP, sunDown, 1.0, sky);
  vec3 bent = refract(rd, n, 1.0 / 1.333);
  float down = max(-bent.y, 0.2);
  float surface_ = level - fr_origin.z;
  // the bed under the surface, then where the bent ray meets it: twice, as the bed slopes
  vec2 bp = xz;
  float depth = 0.0;
  vec4 bed = vec4(0.0);
  for (int k = 0; k < 3; k++) {
    vec2 q = polarOf(bp);
    bed = textureLod(uLandSeen, gridUV(min(q.x, float(NU) * DU), q.y), 0.0);
    depth = clamp(surface_ - bed.a, 0.0, 60.0);
    if (k == 0 && takes.x * depth > 3.0 && takes.y * depth > 3.0 && takes.z * depth > 3.0) break;   // too deep to see
    if (k < 2) bp = xz + bent.xz / down * min(depth, 12.0);
  }
  vec3 lin = body;
  vec3 left = exp(-takes * depth * (1.0 / down + 1.1));   // down with the light, up along the ray
  if (max(left.r, max(left.g, left.b)) > 0.01) {
    // stones on it, as far as the pixel shows them
    float stones = mix(0.5, wvN(bp * 2.3, S_BED_A), resolved(0.5, fp)) * 0.6
      + mix(0.5, wvN(WR1 * bp * 7.0, S_BED_B), resolved(0.16, fp)) * 0.4;
    float web = caustics(bp, t, depth, fp);
    vec3 lit_ = bed.rgb * (0.35 + 1.3 * stones) * lightOn(UP, sunDown * web, 0.9, sky);
    lin = mix(body, lit_, left);
  }
  lin = mix(lin, mir, fres);
  // foam: where the flow is fast (the rapids, the plume's root); its cover c is the share of the surface white, the lace a noise cut at that cover, drawn as far as the footprint resolves its 0.3 m;
  // what a pixel cannot resolve is the cover itself, so it never shimmers. (Round 7 adds the simulated band's stir here.)
  float c = clamp(0.6 * smoothstep(0.9, 2.2, length(flow)), 0.0, 1.0) * 0.55 * smoothstep(0.0, 0.05, depth);
  if (c > 0.0) {
    float lace = wvN(WR1 * xz * 3.3 + flow * t * -0.5, S_FOAM_A) * 0.65 + wvN(WR2 * xz * 9.0 + flow * t * -0.5, S_FOAM_B) * 0.35;
    float shown = smoothstep(1.0 - c - 0.12, 1.0 - c + 0.12, lace);
    lin = mix(lin, 0.8 * lightOn(UP, 0.35 * sunDown, 1.0, sky), mix(c, shown, resolved(0.3, fp)) * 0.8);
  }
  return lin;
}
`;
