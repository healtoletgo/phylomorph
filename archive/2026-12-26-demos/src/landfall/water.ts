// The water: one surface, the sea at the sea's level, a river at its own (the water store's R), drawn where the ground is
// below it, on the one mesh; its current is the store's GB, in world x, z (m/s), baked from the course (field.ts, TF).
// Its shape is the waves' picture (waves.ts) and what each place makes of its water (waters.ts); none is simulated. Its light is three things read by each
// pixel: the sky's cube, the land's profile (mirror.ts) and the sun and moon themselves, worked out where they stand in
// this frame; and under it the bed, where the bent ray meets it.
import { HASH, RESOLVED } from './hash.ts';
import { WAVE_TILES } from './waves.ts';

export const WATER = /* glsl */ `${HASH}${RESOLVED}
#define uRain fr_weather.w
#define uCycle fr_seaFeel.w          // the time in the ripples' lives (a second each), wrapped on the CPU
const float TILE_RIPPLES = ${WAVE_TILES[0]}.0, TILE_WAVES = ${WAVE_TILES[1]}.0, TILE_RAPIDS = ${WAVE_TILES[2]}.0;
float wvN(vec2 p, uint stream) { return vnoise(p, streamSalt(WORLD, stream)); }
// The surface's slope at world place p (m) and in rough the variance of the slopes the pixel cannot see: the waves'
// picture (waves.ts), its ripples carried by the flow, and the waves the place itself makes (waters.ts). px, py: the
// pixel's steps on the surface; gust: the wind's share here, round 1.
uniform highp sampler2DArray uWaves;
vec2 surf(vec2 p, vec2 px, vec2 py, float fp, float gust, vec2 flow, out float rough) {
  float open, rapid, unseen = 0.0;
  vec2 placed = placedWaves(p, fp, open, rapid, unseen);
  open = mix(0.3, 1.0, open);
  vec2 a = WIND_DIR, b = vec2(-a.y, a.x);   // the picture's axes: along the wind and across it
  mat2 to = mat2(a.x, b.x, a.y, b.y);
  vec2 q = to * p, qx = to * px, qy = to * py, f = to * flow;
  vec4 big = textureGrad(uWaves, vec3(q / TILE_WAVES, 1.0), qx / TILE_WAVES, qy / TILE_WAVES);
  vec2 s = big.xy * open, all = big.zw * open * open;
  // the ripples ride the flow: two copies, each carried for its own second and born where it weighs nothing, their
  // weights' squares summing to 1 so nothing pulses; a slow offset of the ages keeps places from beating together
  float amp = open * gust + 0.3 * smoothstep(0.2, 1.8, length(flow));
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
  if (rapid > 0.01) {   // the picture's third tile: waves that stay over the bed, rising and sinking, the river through them
    vec4 m = textureGrad(uWaves, vec3(q / TILE_RAPIDS, 2.0), qx / TILE_RAPIDS, qy / TILE_RAPIDS);
    s += m.xy * rapid; all += m.zw * rapid * rapid;
  }
  rough = max(0.5 * (all.x + all.y - dot(s, s)), 0.0) + unseen;   // the variance of the slope one way
  return placed + a * s.x + b * s.y;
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
 * surface; fx, fy: the pixel's steps on it; fp: its footprint (metres); flow: the current there; albedo: the water's
 * own colour (linear); clear: its transmission; wrough: its matter's roughness; past: the share of the direct light the
 * land's shadow lets reach the surface, and the share the clouds do, over the whole disc of the drawn sun.
 * What comes up from it: the bed, where the bent ray meets it, its light filtered by the water both ways, under the
 * water's own scattered light; what it turns back: the sky, the land (mirror.ts), the sun and the moon.
 */
vec3 waterShade(vec3 rd, vec2 xz, float level, vec2 fx, vec2 fy, float fp, vec2 flow, vec3 albedo,
  float clear, float wrough, vec2 past, float painted) {
  vec3 v = -rd;
  float t = uT;
  // cat's paws: the ripples rise and fall with the gusts (the one wind)
  float unres, mean = max(fr_wind.x, 1e-3);
  float gust = clamp(0.25 + 0.75 * length(wind(xz, 0.0, fp, unres)) / mean, 0.3, 1.8) + 0.5 * uRain;
  float rough;
  vec2 slope = surf(xz, fx, fy, fp, gust, flow, rough);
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
  // (the clouds' light is the sun's: by day the moon shines past them all alike)
  mir += past.x * (past.y * fr_sunSeen.rgb * bodySeen(r, fr_sunAt.xyz, fr_sunAt.w, rough, v.y)
    + fr_moonSeen.rgb * bodySeen(r, fr_moonAt.xyz, fr_moonAt.w, rough, v.y));
  vec4 land = landMirrored(xz, level, r, spread);
  mir = mix(mir, land.rgb, land.a);
  // Schlick's mirror share for water (0.02 looking straight down), less at a grazing look where waves are unseen. A
  // measured sea loses far more there (22.7, not 4): a chosen look, as a sea that gives back its sky is the one wanted
  float fres = 0.02 + 0.98 * pow(1.0 - facing, 5.0 * exp(-2.69 * sd)) / (1.0 + 4.0 * pow(sd, 1.5));

  // ---- what comes up from it ----
  SkyLight sky = skyLight();
  const vec3 UP = vec3(0.0, 1.0, 0.0);
  float sunDown = max(fr_sun.y, 0.0) * past.x * past.y;
  // the water takes its own colour's complement out of the light, a metre at a time; a cloudy one sooner
  vec3 takes = -log(clamp(albedo, 0.02, 0.98)) * (0.2 / max(clear, 1e-3));
  vec3 body = albedo * 0.22 * lightOn(UP, sunDown, 1.0, sky);
  vec3 bent = refract(rd, n, 1.0 / 1.333);
  float down = max(-bent.y, 0.2);
  float surface_ = level - fr_origin.z;
  // the bed under the surface, then where the bent ray meets it: twice, as the bed slopes
  vec2 bp = xz;
  float depth = 0.0, bankDepth = 0.0;
  vec4 bed = vec4(0.0);
  for (int k = 0; k < 3; k++) {
    vec2 q = polarOf(bp);
    bed = textureLod(uLandSeen, gridUV(min(q.x, float(NU) * DU), q.y), 0.0);
    depth = clamp(surface_ - bed.a, 0.0, 60.0);
    if (k == 0) {
      bankDepth = depth;
      if (takes.x * depth > 3.0 && takes.y * depth > 3.0 && takes.z * depth > 3.0) break;
    }
    if (k < 2) bp = xz + bent.xz / down * min(depth, 12.0);
  }
  vec3 lin = body;
  vec3 left = exp(-takes * depth * (1.0 / down + 1.1));   // down with the light, up along the ray
  if (max(left.r, max(left.g, left.b)) > 0.01) {
    // Wet gravel near the edge. The same coarse and fine bed samples tint and break up its boundary.
    float patches = mix(0.5, wvN(bp * 2.3, S_BED_A), resolved(0.5, fp));
    float grains = mix(0.5, wvN(WR1 * bp * 7.0, S_BED_B), resolved(0.16, fp));
    float stones = mix(patches, grains, 0.4);
    float gravel = (1.0 - smoothstep(0.04, 0.32, bankDepth + 0.18 * (patches - 0.5)))
      * smoothstep(0.27, 0.75, patches);
    vec3 stone = vec3(0.18, 0.15, 0.115) * (0.58 + 0.92 * grains);
    vec3 bottom = mix(bed.rgb * (0.35 + 1.3 * stones), stone, 0.82 * gravel);
    float web = caustics(bp, t, depth, fp);
    vec3 lit_ = bottom * lightOn(UP, sunDown * web, 0.9, sky);
    lin = mix(body, lit_, left);
  }
  lin = mix(lin, mir, fres);
  // foam: where the flow is fast (the rapids, the plume's root); its cover c is the share of the surface white, the lace a noise cut at that cover, drawn as far as the footprint resolves its 0.3 m;
  // what a pixel cannot resolve is the cover itself, so it never shimmers.
  float c = clamp(0.6 * smoothstep(0.9, 2.2, length(flow)), 0.0, 1.0) * 0.55 * smoothstep(0.0, 0.05, depth);
  c = mix(c, 0.82, painted);
  if (c > 0.0) {
    vec2 carried = flow * t * 0.5;
    // At sea the painted edge brightens and recedes with the two incoming swells.
    bool surfacing = painted > 0.0 && dot(flow, flow) < 0.004;
    if (surfacing) {
      float wash = breaker(xz);
      // From the cliff even a wide breaker is only a few pixels deep. Keep the
      // changing catches of white on the resolved waves when its fine lace vanishes.
      c = min(1.0, c * (0.94 + 0.34 * wash + clamp(3.0 * dot(slope, fr_swell.xy), -0.45, 0.45)));
      carried = fr_swell.xy * (1.5 * wash);
    }
    // At a distance only the coverage is visible. Skip the two fine noise samples there.
    float detail = resolved(0.3, fp);
    if (detail > 0.0) {
      vec2 ribbon = xz * 3.3 - carried;
      // Current stretches the larger holes downstream. Fine grains still catch the light across the lips.
      if (painted > 0.0 && !surfacing) {
        vec2 way = normalize(flow);
        ribbon -= 0.45 * dot(ribbon, way) * way;
      }
      float holes = wvN(WR1 * ribbon, S_FOAM_A);
      float grains = wvN(WR2 * (xz * 12.0 - 1.7 * carried), S_FOAM_B);
      float lace = mix(holes, grains, 0.45);
      float shown = smoothstep(1.0 - c - 0.12, 1.0 - c + 0.12, lace);
      shown *= 1.0 - painted * (1.0 - lace) * 0.65;
      c = mix(c, shown, detail);
    }
    vec3 foam = lightOn(UP, (surfacing ? 0.72 : 0.35) * sunDown, 1.0, sky);
    lin = mix(lin, 0.8 * foam, c * 0.8);
  }
  return lin;
}
`;
