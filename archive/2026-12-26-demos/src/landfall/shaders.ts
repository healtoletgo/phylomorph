// The spine's shaders. The field's own GLSL is lowered from the DAG (field.ts)
// and spliced in between the shared prelude and each
// program's body. The sky and its colours are a plain gradient this round (the ported sky library comes in round 3).
import { FIELD_PRELUDE, type Lowered } from './field.ts';
import { FRAME_GLSL } from './gl.ts';
import { CRAG_REACH, CRAG_SPLIT, CRAGS_WIDE, MESH_COLS, STONE_REACH, STRIDE } from './grid.ts';
import { HASH, RESOLVED } from './hash.ts';
import { OUTPUT } from './output.ts';
import { CLOUDS_SIDE } from './sky/math.ts';
import { WATER, WATER_LIGHT } from './water.ts';
import { WIND } from './wind.ts';

/**
 * A rock's constants in the constants texture: x, z, height, width, its number's offsets in the noise and its turn,
 * its colour and roughness (populations.ts rockConstants).
 */
export const ROCK_STRIDE = 12;

export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${FRAME_GLSL}`;

// the grid's own arithmetic and the store reads (needs uStore, and the frame block)
export const GRID = /* glsl */ `
const float STONE_REACH = ${STONE_REACH.toFixed(1)};   // metres from the eye that the small stones lie (stones.ts)
uniform highp sampler2D uStore;
#define R0 fr_grid.x
#define DU fr_grid.y
#define NU int(fr_grid.z)
#define NT int(fr_grid.w)
float gridS(float u) { return R0 * exp(u) * DU; }            // the store's texel size at u: (r + r0) * du
vec2 placeAt(float u, float th) { return fr_origin.xy + R0 * (exp(u) - 1.0) * vec2(cos(th), sin(th)); }
vec4 gridNode4(highp sampler2D t, int i, int j) { return texelFetch(t, ivec2(i, ((j % NT) + NT) % NT), 0); }
float gridNode(highp sampler2D t, int i, int j) { return gridNode4(t, i, j).r; }
float gridRead(highp sampler2D t, float u, float th) {         // bilinear over the nodes, the angle wrapped
  float x = u / DU; float y = th / DU;
  float fx = floor(x); float fy = floor(y); float tx = x - fx; float ty = y - fy;
  int i = int(fx); int j = int(fy); int i1 = min(i + 1, NU);
  return mix(mix(gridNode(t, i, j), gridNode(t, i1, j), tx), mix(gridNode(t, i, j + 1), gridNode(t, i1, j + 1), tx),
    ty);
}
vec4 gridRead4(highp sampler2D t, float u, float th) {          // the same bilinear read of a four-channel store
  float x = u / DU; float y = th / DU;
  float fx = floor(x); float fy = floor(y); float tx = x - fx; float ty = y - fy;
  int i = int(fx); int j = int(fy); int i1 = min(i + 1, NU);
  return mix(mix(gridNode4(t, i, j), gridNode4(t, i1, j), tx), mix(gridNode4(t, i, j + 1), gridNode4(t, i1, j + 1), tx),
    ty);
}
// a place's (u, theta) on the grid
vec2 polarOf(vec2 p) { vec2 d = p - fr_origin.xy; return vec2(log(1.0 + length(d) / R0), atan(d.y, d.x)); }
// where a node's texel is, in a texture of the grid's size
vec2 gridUV(float up, float th) { return vec2((up / DU + 0.5) / float(NU + 1), (th / DU + 0.5) / float(NT)); }
bool inStore(float up) { return up < float(NU) * DU; }
float storeNode(int i, int j) { return gridNode(uStore, i, j); }
float storeH(float u, float th) { return gridRead(uStore, u, th); }
`;

export const DIFFUSE_VARIANCE = /* glsl */ `
float diffuseVariance(float variance) { return 0.4 * (1.0 - exp(-variance / 0.4)); }
`;

/**
 * The shadows' read (needs GRID): what stands between the light and a place, the land (shadow.ts) and the clouds
 * (sky/sky/shadow.ts), and the share of the light that reaches a point `above` metres over the ground there.
 */
export const SHADOW = /* glsl */ `
uniform sampler2D uShadow;
// the light the clouds let through: of a point of the sun, and of the whole disc of the drawn sun
uniform highp sampler2DArray uCloudShadow;
// land: how far over the ground the light is seen from, and half the soft edge (metres); clouds: their share of the
// light, against the mean the light's own colour is already dimmed to (so over 1 in a gap)
// (trees: the share their crowns and trunks leave of the light on the ground under them)
struct Shadow { vec2 land; float clouds; float trees; };
const float CLOUDS_SIDE = ${CLOUDS_SIDE.toFixed(1)};   // metres
// (the sun is drawn many times its true width, and the light comes from the whole of what is drawn: a cloud over a part
// of it dims the land a little, softly, and only one that hides it all puts the land in its shadow)
float cloudsAt(vec3 p) {
  if (fr_clouds.z <= 0.0) return 1.0;
  vec2 q = p.xz - fr_sun.xz / max(fr_sun.y, 0.05) * (p.y - fr_eye.y);   // down the light's ray to the map's level
  vec2 at = (q - fr_clouds.xy) / CLOUDS_SIDE;
  float mean = fr_clouds.w, past = smoothstep(0.38, 0.5, max(abs(at.x), abs(at.y)));
  float t = mix(textureLod(uCloudShadow, vec3(at + 0.5, 1.0), 0.0).r, mean, past);
  return mix(1.0, t / mean, fr_clouds.z);
}
// p: the place, at the height its surface stands
Shadow shadowAt(vec3 p) {
  vec2 q = polarOf(p.xz);
  vec3 land = textureLod(uShadow, gridUV(min(q.x, float(NU) * DU), q.y), 0.0).xyz;
  return Shadow(land.xy, cloudsAt(p), land.z);
}
float landPast(Shadow s, float above) { return smoothstep(-s.land.y, s.land.y, above - s.land.x) * s.clouds; }
// on the ground and what stands low on it
float lightPast(Shadow s, float above) { return landPast(s, above) * s.trees; }
`;

// The sky is Terrain's library, drawn by scene.ts (its cube, ambient light and clouds); the ground reads its light.
// Below: the land's lighting as
// terrain/land.frag.glsl and haze.glsl have it, with their constants.
/** the opening fog's clearing, all in seconds: how much longer overhead takes than the horizon, how long each place
 * takes to come out, how far the banks put a place forward or back, and when the sky at the horizon begins */
export const FOG = { rise: 9, fade: 4.5, banks: 2.4, sky: 9.2 } as const;
export const LAND = /* glsl */ `
// the sky's light, linear, one row: sky, ground, horizon, the clear horizon,
// then the clear air's colour at AIR_N bearings (sky.ts)
uniform sampler2D uAmb;
uniform samplerCube uCube;   // the sky by bearing (x east, y up, z north), display-encoded: the sea's mirror
// the store's slope (dh/dr, dh/dt, metres per metre, in the polar basis) and cavity, a texel to a store node, bilinear
uniform sampler2D uShade;
const int AIR_N = 32;
// the sun on ground whose bumps (slope variance var) are too small to draw:
// Oren-Nayar's diffuse and the bumps' own shadow (land.frag.glsl lit)
float lit(vec3 n, vec3 l, vec3 v, float var) {
  float ci = dot(n, l);
  if (ci <= 0.0) return 0.0;
  if (var <= 1e-6) return ci;
  float A = 1.0 - 0.5 * var / (var + 0.33), B = 0.45 * var / (var + 0.09);
  // The projected light/view dot gives cos(phi) times both sines in the Oren-Nayar term.
  float nv = dot(n, v), cr = max(nv, 0.01);
  float azimuth = max(dot(l, v) - ci * nv, 0.0) / max(ci, cr);
  float diff = ci * (A + B * azimuth);
  float ci2 = ci * ci;
  float shadow = 0.4 * exp(-ci2 / (max(1.0 - ci2, 1e-6) * (var + 1e-3)));
  return diff * (1.0 - shadow);
}
// the sky's own light, one value for a pixel: from above, from the ground, and from the horizon away from the sun
struct SkyLight { vec3 above; vec3 below; vec3 horizon; vec3 horizonDir; };
SkyLight skyLight() {
  // the night's glow comes from overhead, half as much from the ground and the horizon: faces keep their form
  vec3 g = fr_glow.rgb;
  // (away from the sun by day and from the moon by night, turning as the night comes on: never at once)
  vec2 away = -mix(fr_sunAt.xz, fr_moonAt.xz, fr_glow.w);
  // Soft violet skylight in the shade while the low sun picks out warm edges.
  float twilight = 1.0 - smoothstep(0.04, 0.33, abs(fr_sunAt.y));
  vec3 above = texelFetch(uAmb, ivec2(0, 0), 0).rgb;
  above *= mix(vec3(1.0), vec3(1.025, 0.925, 1.16), twilight);
  return SkyLight(above + g, texelFetch(uAmb, ivec2(1, 0), 0).rgb + 0.5 * g,
    texelFetch(uAmb, ivec2(2, 0), 0).rgb + 0.5 * g, normalize(vec3(away.x, 0.4, away.y)));
}
// The light arriving at a surface that faces n: the one sum everything in the land is lit by. sun is the share of the
// direct light it takes (its angle, its shadow), open the share of the sky it sees.
vec3 lightOn(vec3 n, float sun, float open, SkyLight s) {
  return fr_light.rgb * 2.4 * sun + mix(s.below, s.above, 0.5 + 0.5 * n.y) * 0.9 * open
    + s.horizon * 0.45 * max(dot(n, s.horizonDir), 0.0);
}
// A rough solid surface (ground, rock): its slope variance, how sheltered it is, and the light its shadow lets past.
vec3 shade(vec3 albedo, vec3 n, vec3 v, float variance, float cavity, float past) {
  float sun = lit(n, fr_sun.xyz, v, variance) * past;
  return albedo * lightOn(n, sun, 0.75 + 0.35 * cavity, skyLight()) * (0.85 + 0.25 * cavity);
}
// haze.glsl: Koschmieder's law over the air's path, the air's colour toward a bearing the clear sky's own at the
// horizon
const float HAZE_TOP = 3000.0, HAZE_SCALE = 1500.0;
float airBelow(float h) { return h < HAZE_TOP ? h : HAZE_TOP + HAZE_SCALE * (1.0 - exp(-(h - HAZE_TOP) / HAZE_SCALE)); }
float hazeLength(vec3 vP) {
  float d = length(vP), a = fr_weather.y, b = fr_weather.y + vP.y;
  // A shallow veil settles into valleys. Integrate the linear falloff over the sight line
  // with its midpoint rule, clipping the segment above the layer first.
  float bottom = min(a, b), span = max(abs(a - b), 0.001);
  float fraction = clamp((480.0 - bottom) / span, 0.0, 1.0);
  float veil = fraction * clamp(1.0 - (bottom + 0.5 * fraction * span) / 480.0, 0.0, 1.0);
  // A much lower bank of mist burns away in the first hours after sunrise.
  float dawn = smoothstep(0.0, 0.32, fr_sunAt.x) * (1.0 - smoothstep(0.04, 0.30, abs(fr_sunAt.y)));
  float mist = dawn * (1.0 - smoothstep(12.0, 125.0, max(a, b)));
  d *= 1.0 + 4.5 * veil + 68.0 * mist;
  if (abs(a - b) < 1.0) return d * (a < HAZE_TOP ? 1.0 : exp(-(a - HAZE_TOP) / HAZE_SCALE));
  return d * abs(airBelow(a) - airBelow(b)) / abs(a - b);
}
vec3 airAt(vec3 d) {
  float u = atan(-d.z, d.x) / 6.2831853 * float(AIR_N) - 0.5, f = fract(u);
  int i0 = int(floor(u)), i1 = i0 + 1;
  i0 = (i0 % AIR_N + AIR_N) % AIR_N; i1 = (i1 % AIR_N + AIR_N) % AIR_N;
  vec3 clear = mix(texelFetch(uAmb, ivec2(4 + i0, 0), 0).rgb, texelFetch(uAmb, ivec2(4 + i1, 0), 0).rgb, f);
  vec3 cloudy = texelFetch(uAmb, ivec2(2, 0), 0).rgb, clearH = texelFetch(uAmb, ivec2(3, 0), 0).rgb;
  const vec3 L = vec3(0.2126, 0.7152, 0.0722);
  float dim = clamp(dot(cloudy, L) / max(dot(clearH, L), 1e-4), 0.0, 1.0);
  vec3 air = clear * dim;
  return mix(air, vec3(dot(air, L)), 0.6 * fr_weather.x);
}
${OUTPUT}
// The eye in the dark: its colour vision fades with the light that reaches it, and what is left leans blue. It goes by
// each place's own brightness, not the hour alone, so a lamp's pool keeps its colours in the middle of the night.
vec3 byNight(vec3 col) {
  if (fr_glow.w <= 0.0) return col;   // by day
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float dark = fr_glow.w * (1.0 - smoothstep(0.03, 0.3, lum));
  return mix(col, lum * vec3(0.6, 0.98, 1.8), 0.75 * dark);
}
// The fog the world opens in: pale, as fog is, lit by the whole sky, with only a little of the air's own colour. Its
// banks are a texture of the direction alone (the eye never moves), so land and sky at one edge wear the same one and
// no outline is cut out of it; three sizes of it drift at their own speeds.
float fogHash(ivec3 p) {
  uvec3 q = uvec3(p) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint h = (q.x ^ q.y ^ q.z) * 1597334673u;
  return float((h ^ (h >> 16)) & 0xffffu) / 65535.0;
}
float fogNoise(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  const ivec2 e = ivec2(0, 1);
  vec4 a = vec4(fogHash(i), fogHash(i + e.yxx), fogHash(i + e.xyx), fogHash(i + e.yyx));
  vec4 b = vec4(fogHash(i + e.xxy), fogHash(i + e.yxy), fogHash(i + e.xyy), fogHash(i + e.yyy));
  vec4 c = mix(a, b, f.z);
  vec2 d = mix(c.xz, c.yw, f.x);
  return mix(d.x, d.y, f.y);
}
// When the clearing reaches a place: by its distance, and by its height in the view. Distance alone clears a view in
// steps, as a view is not evenly deep (a meadow to 100 m, then a mountain at 9 km and nothing between); but along any
// bearing what is farther stands higher, so height carries the clearing up a mountain and on up the sky.
const float FOG_RISE = ${FOG.rise.toFixed(1)}, FOG_FADE = ${FOG.fade.toFixed(1)};
const float FOG_BANKS = ${FOG.banks.toFixed(1)};
float clearingAt(vec3 d, float far) {
  float near = 1.9 * log(max(far, 4.0) / 4.0), past = 6.12 + 0.45 * log(max(far, 100.0) / 100.0);
  return (far < 100.0 ? near : past) + FOG_RISE * pow(clamp(d.y, 0.0, 1.0), 0.8);
}
const float FOG_SKY = ${FOG.sky.toFixed(1)};   // the sky's share of it for distance: after the farthest land (8.1)
/** rgb: the fog's colour toward d (unit), w: the share it hides of what the clearing reaches at that moment */
vec4 fogAt(vec3 d, float when) {
  vec3 way = vec3(fr_wind.y, 0.0, fr_wind.z) * fr_fog.z;
  vec3 p = d * vec3(1.0, 2.6, 1.0);   // (banks lie flat)
  float n = 0.5 * fogNoise(p * 2.3 - way * 0.10 + 11.0)
    + 0.32 * fogNoise(p * 5.1 - way * 0.21 + vec3(0.0, 0.06 * fr_fog.z, 31.0))
    + 0.18 * fogNoise(p * 11.0 - way * 0.40 + vec3(0.0, 0.11 * fr_fog.z, 57.0));
  n = mix(0.5, smoothstep(0.2, 0.8, n), fr_fog.y);
  vec3 sky = 0.5 * (texelFetch(uAmb, ivec2(0, 0), 0).rgb + texelFetch(uAmb, ivec2(2, 0), 0).rgb);
  vec3 pale = mix(vec3(dot(sky, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.98, 1.0, 1.03), sky, 0.15) * 1.75;
  // thick banks let go later; each place takes FOG_FADE seconds, so its neighbours near and far are always part-way too
  float hidden = 1.0 - smoothstep(0.0, FOG_FADE, fr_fog.w - when - FOG_BANKS * (n - 0.5));
  vec3 own = pale * (0.9 + 0.2 * n) + glowSeen(fr_glow.rgb);
  if (fr_fogFrom.w > 0.0 && fr_fog.y < 0.999) {
    // at first it is the loading screen, to the eye: output_ undone (its curve over 0.6, its exposure)
    vec3 c = fr_fogFrom.rgb;
    c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
    vec3 over = clamp((c - 0.6) / 0.4, 0.0, 0.99);
    own = mix((min(c, 0.6) + 0.4 * over / (1.0 - over)) / fr_sun.w, own, fr_fog.y);
  }
  return vec4(own, hidden);
}
vec3 weathered(vec3 col, vec3 vP) {
  col = mix(byNight(col), airAt(vP) + glowSeen(fr_glow.rgb), 1.0 - exp(-fr_light.w * hazeLength(vP)));
  if (fr_fog.x <= 0.0) return col;
  float far = length(vP);
  vec4 fog = fogAt(vP / far, clearingAt(vP / far, far));
  return mix(col, fog.rgb, fog.w);
}
`;

// the ground's matter, read from the constants texture after the field's:
// colour, roughness, transmission, the layers by slope or height above the sea
/**
 * The skin of bare rock, on a boulder or a cliff: its stone darker and browner in places, pale lichen in patches on
 * what faces the sky, its grain, and the unevenness of it all, as far as a pixel `fp` metres wide shows them. alb: the
 * matter's colour; n: the way it faces; m: the place, metres; slow: the stone's tone over the whole of it, 0 to 1;
 * open: 1, less in a cleft; low: 0 at the ground, where it is damp and dark, to 1.
 */
export const ROCK_SKIN = /* glsl */ `${HASH}${RESOLVED}
void rockSkin(inout vec3 alb, inout vec3 n, vec3 m, float slow, float open, float low, float fp) {
  uint salt = streamSalt(uint(fr_meadow.x), S_ROCK_SPECK);
  vec4 none = vec4(0.0, 0.0, 0.0, 0.5), mid = none, fine = none, grain = none;
  float a = resolved(0.17, fp), b = resolved(0.03, fp), c = resolved(0.008, fp);
  if (a > 0.0) mid = mix(none, vnoise3Grad(m * 6.0, salt), a);
  if (b > 0.0) fine = mix(none, vnoise3Grad(m * 34.0, salt), b);
  if (c > 0.0) grain = mix(none, vnoise3Grad(m * 130.0, salt), c);
  vec3 stone_ = alb;
  alb *= mix(vec3(0.72, 0.64, 0.55), vec3(1.18, 1.16, 1.12), smoothstep(0.25, 0.75, 0.6 * slow + 0.4 * mid.w));
  float spots = 0.45 * slow + 0.35 * mid.w + 0.2 * fine.w;
  float lichen = smoothstep(0.5, 0.58, spots + 0.16 * (n.y - 0.45)) * smoothstep(0.3, 0.9, low);
  alb = mix(alb, stone_ * vec3(1.55, 1.62, 1.28), 0.75 * lichen);
  alb *= (0.8 + 0.4 * fine.w) * (0.8 + 0.4 * grain.w) * open * mix(0.6, 1.0, low);
  vec3 g = 0.22 * mid.xyz + 0.2 * fine.xyz + 0.16 * grain.xyz;
  n = normalize(n - g + n * dot(g, n));
}
`;
/**
 * The land's bare rock: broken along planes, crags down to blocks, each of them a cell of space with a face that tilts
 * its own way and dark joints between it and the next; under the same skin as a boulder's. Each size is drawn as far
 * as a pixel shows it.
 */
const CLIFF = /* glsl */ `
// the cell q is in: which way its face tilts, and how far q is from the next cell (one number a cell, cut in three)
vec3 parts3(uint h) { return vec3(uvec3(h >> 2, h >> 12, h >> 22) & 1023u) / 1023.0 - 0.5; }
vec4 cellAt(vec3 q, uint salt) {
  ivec3 i = ivec3(floor(q - 0.5));
  vec3 from = vec3(i) + 0.5 - q;
  float near = 9.0, next = 9.0;
  uint own = 0u;
  uvec3 at = uvec3(i) * uvec3(0x8da6b343u, 0xd8163841u, 0xcb1ab31fu);
  for (int k = 0; k < 8; k++) {
    ivec3 c = ivec3(k & 1, (k >> 1) & 1, k >> 2);
    uvec3 u = at + uvec3(c) * uvec3(0x8da6b343u, 0xd8163841u, 0xcb1ab31fu);
    uint h = mix32(u.x ^ u.y ^ u.z ^ salt);
    vec3 d = from + vec3(c) + 0.8 * parts3(h);
    float dd = dot(d, d);
    if (dd < near) { next = near; near = dd; own = h; } else next = min(next, dd);
  }
  return vec4(parts3(mix32(own)), sqrt(next) - sqrt(near));
}
const mat3 LIE = mat3(0.86, 0.17, -0.48, -0.23, 0.97, -0.07, 0.45, 0.17, 0.87);   // the beds dip a little
vec4 breakAt(vec3 q, float size, int k, uint salt) {
  return cellAt(q / (size * vec3(1.3, 0.7, 1.1)) + 17.3 * float(k), salt);
}
// how far the blocks stand out of the rock at m, metres (never in), seen no finer than edge
float standsOut(vec3 m, float edge) {
  uint salt = streamSalt(uint(fr_meadow.x), S_ROCK_SHAPE);
  vec3 q = LIE * m;
  float size = 60.0, out_ = 0.0;
  for (int k = 0; k < 4; k++) {
    float share = resolved(size, edge);
    if (share <= 0.0) break;
    vec4 c = breakAt(q, size, k, salt);
    out_ += share * size * (k == 0 ? 0.03 : 0.13) * (0.5 + c.x) * smoothstep(0.0, 0.12, c.w);
    size *= 0.21;
    q = q.zxy;
  }
  return out_;
}
void cliff(inout vec3 alb, inout vec3 n, inout float cavity, vec3 m, float fp) {
  uint salt = streamSalt(uint(fr_meadow.x), S_ROCK_SHAPE);
  vec3 q = LIE * m, tilt = vec3(0.0);
  float size = 60.0, open = 1.0, slow = 0.0, all = 0.0;
  for (int k = 0; k < 4; k++) {
    float share = resolved(size, 4.0 * fp);
    if (share > 0.0) {
      vec4 c = breakAt(q, size, k, salt);
      tilt += share * (k < 3 ? 0.8 : 0.55) * c.xyz;
      float joint = 1.0 - smoothstep(0.0, 0.07 + 2.0 * fp / size, c.w);
      open *= 1.0 - share * (0.5 - 0.09 * float(k)) * joint * smoothstep(0.0, 0.3, c.y);
      slow += share * (c.x + c.z); all += share;
    }
    size *= 0.21;
    q = q.zxy;
  }
  float shown = resolved(4.0, fp), tone = shown > 0.0 ? mix(0.5, vnoise3(m / 4.0, salt), shown) : 0.5;
  slow = clamp(0.5 + 0.9 * (tone - 0.5) + 0.22 * slow / max(all, 1.0), 0.0, 1.0);
  n = normalize(n + tilt - n * dot(tilt, n));
  rockSkin(alb, n, m, slow, open, 1.0, fp);
  cavity -= 0.5 * (1.0 - open);
}
`;
/**
 * Bare ground: what lies where the land would be grass but none stands (by rocks and trunks, at the shore, where
 * the grass thins into a cliff). Dry soil, thin turf in patches, stones lying on it; each size is drawn as far as a
 * pixel shows it, and its mean stands in past that (BARE_MEAN, which the water's mirror reads).
 */
const BARE = /* glsl */ `
// drawn: the share of its stones that are drawn here (near the eye they are bodies)
void bareGround(inout vec3 alb, inout vec3 n, vec3 m, float drawn, float fp, float share, float litter) {
  uint salt = streamSalt(uint(fr_meadow.x), S_ROCK_SPECK);
  vec4 none = vec4(0.0, 0.0, 0.0, 0.5);
  float a = resolved(2.5, fp), b = resolved(0.4, fp), c = resolved(0.05, fp);
  vec4 wide = a > 0.0 ? mix(none, vnoise3Grad(m * 0.4, salt), a) : none;
  vec4 mid = b > 0.0 ? mix(none, vnoise3Grad(m * 2.5, salt), b) : none;
  vec4 fine = c > 0.0 ? mix(none, vnoise3Grad(m * 20.0, salt), c) : none;
  float turf = mix(0.5, smoothstep(0.38, 0.62, 0.5 * wide.w + 0.35 * mid.w + 0.15 * fine.w), max(a, b));
  vec3 col = mix(BARE_SOIL, BARE_TURF, turf) * (0.7 + 0.6 * fine.w) * (0.8 + 0.4 * mid.w);
  if (litter > 0.0) {
    // Moss on the hummocks, ochre needles in between. Two crossed grains catch the light.
    float moss = smoothstep(0.32, 0.71, 0.7 * mid.w + 0.3 * fine.w);
    vec3 duff = mix(vec3(0.138, 0.069, 0.026), vec3(0.065, 0.106, 0.019), moss);
    if (fp < 0.012) {
      vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * m.xz;
      float leaf = max(vnoise(q * vec2(14, 210), salt), vnoise(q * vec2(165, 17), salt));
      duff *= 1.0 + resolved(0.012, fp) * (smoothstep(0.69, 0.89, leaf) - 0.23);
    }
    col = mix(col, duff * (0.52 + 0.85 * fine.w), litter);
  }
  vec3 g = 0.12 * mid.xyz + 0.18 * fine.xyz;
  // the soil's own grain, and the crumbs that lie loose on it: here and there, of all sizes
  for (int k = 0; k < 2; k++) {
    float fine_ = k == 0 ? 0.018 : 0.006, seen = resolved(fine_, fp);
    if (seen <= 0.0) break;
    vec4 v = vnoise3Grad(m / fine_ + 3.3 * float(k), salt);
    col *= 1.0 + seen * 0.5 * (v.w - 0.5);
    g += seen * 0.22 * v.xyz;
  }
  float crumb = 0.06;
  for (int k = 0; k < 2; k++) {
    float seen = resolved(crumb, 2.0 * fp);
    if (seen > 0.0) {
      vec4 s = cellAt(m / crumb + 0.5 * fine.xyz + 5.7 * float(k), salt);
      float rim = 0.16 + 0.7 * (s.x + 0.5) + 0.3 * turf;   // how much of its cell it leaves bare: most leave all
      float body = smoothstep(rim, rim + 0.1, s.w), foot = smoothstep(rim - 0.14, rim, s.w) * (1.0 - body);
      col *= 1.0 + seen * (body * (0.22 + 0.5 * s.y) - 0.13 * foot);
      g -= seen * body * 0.9 * s.xyz;
    }
    crumb *= 0.35;
  }
  float size = 0.26;
  for (int k = 0; k < 2 && drawn > 0.0; k++) {
    float seen = resolved(size, 2.0 * fp);
    vec4 s = seen > 0.0 ? cellAt(m / (size * vec3(1.2, 0.8, 1.0)) + 9.1 * float(k), salt) : vec4(0.0);
    float lies = mix(0.05, step(0.33, s.x) * smoothstep(0.2, 0.32, s.w), seen) * drawn;
    col = mix(col, BARE_STONE * (0.8 + 0.4 * (s.y + 0.5) * seen) * (0.7 + 0.6 * fine.w), lies);
    float edge = smoothstep(0.04, 0.18, s.w) * (1.0 - smoothstep(0.18, 0.26, s.w));   // the shade at its foot
    col *= 1.0 - 0.35 * drawn * seen * step(0.33, s.x) * edge;
    g -= 0.7 * seen * lies * s.xyz;
    size *= 0.24;
  }
  alb = col;
  n = normalize(n - share * (g - n * dot(g, n)));
}
`;
export const MATTER = /* glsl */ `
// bare ground, linear: its soil, its turf, its stones, and the mean of them all (bareGround draws them)
const vec3 BARE_SOIL = vec3(0.2, 0.15, 0.085), BARE_TURF = vec3(0.125, 0.13, 0.05);
const vec3 BARE_STONE = vec3(0.23, 0.205, 0.155);
const vec3 BARE_MEAN = vec3(0.169, 0.146, 0.076);
struct Matter { vec3 color; float roughness; float transmission; };
Matter matterAt(float slope, float above) {
  int o = int(fr_matter.x);
  Matter m = Matter(pow(vec3(K(o), K(o + 1), K(o + 2)), vec3(2.2)), K(o + 3), K(o + 4));
  for (int j = 0, n = int(K(o + 5)); j < n; j++) {
    int q = o + 6 + 8 * j; float at = K(q + 1); float soft = K(q + 2);
    float w = K(q) < 0.5 ? smoothstep(at * (1.0 - soft), at * (1.0 + soft), slope) : smoothstep(at * (1.0 - soft), at,
      above);
    m.color = mix(m.color, pow(vec3(K(q + 3), K(q + 4), K(q + 5)), vec3(2.2)), w);
    m.roughness = mix(m.roughness, K(q + 6), w); m.transmission = mix(m.transmission, K(q + 7), w);
  }
  return m;
}
// the share of the ground that is bare rock: what the steep layers take, less what lies over it (snow)
float bareRock(float slope, float above) {
  int o = int(fr_matter.x); float c = 0.0;
  for (int j = 0, n = int(K(o + 5)); j < n; j++) {
    int q = o + 6 + 8 * j; float at = K(q + 1); float soft = K(q + 2);
    if (K(q) < 0.5) c = mix(c, 1.0, smoothstep(at * (1.0 - soft), at * (1.0 + soft), slope));
    else c *= 1.0 - smoothstep(at * (1.0 - soft), at, above);
  }
  return c;
}
// the share of the ground the layers leave to grass: each layer that takes the land over (steep,
// high) takes that much of the grass
float grassCover(float slope, float above) {
  int o = int(fr_matter.x); float c = 1.0;
  for (int j = 0, n = int(K(o + 5)); j < n; j++) {
    int q = o + 6 + 8 * j; float at = K(q + 1); float soft = K(q + 2);
    c *= 1.0 - (K(q) < 0.5 ? smoothstep(at * (1.0 - soft), at * (1.0 + soft), slope) : smoothstep(at * (1.0 - soft), at,
      above));
  }
  return c;
}
// all three of these at once
struct Layers { Matter matter; float bare; float grass; float level; };   // level: grassCover on even ground
Layers layersAt(float slope, float above) {
  int o = int(fr_matter.x);
  Layers l = Layers(Matter(pow(vec3(K(o), K(o + 1), K(o + 2)), vec3(2.2)), K(o + 3), K(o + 4)), 0.0, 1.0, 1.0);
  for (int j = 0, n = int(K(o + 5)); j < n; j++) {
    int q = o + 6 + 8 * j; float at = K(q + 1), soft = K(q + 2), w;
    if (K(q) < 0.5) {
      w = smoothstep(at * (1.0 - soft), at * (1.0 + soft), slope);
      l.bare = mix(l.bare, 1.0, w);
    } else {
      w = smoothstep(at * (1.0 - soft), at, above);
      l.bare *= 1.0 - w;
      l.level *= 1.0 - w;
    }
    l.grass *= 1.0 - w;
    if (w <= 0.0) continue;
    l.matter.color = mix(l.matter.color, pow(vec3(K(q + 3), K(q + 4), K(q + 5)), vec3(2.2)), w);
    l.matter.roughness = mix(l.matter.roughness, K(q + 6), w);
    l.matter.transmission = mix(l.matter.transmission, K(q + 7), w);
  }
  return l;
}
// the meadow's cover at a place in the store's range: the stored cover (the field, the rivers,
// the small rocks) times the cover the slope leaves, as the matter is drawn
float meadowCoverAt(float stored, float slope, float above) {
  return stored * grassCover(slope, above) / max(grassCover(0.0, above), 1e-3); }
// how tall the grass stands where it covers this much: it is shorter where it thins
float shortened(float cover) { return mix(0.3, 1.0, smoothstep(0.05, 0.9, cover)); }
`;

/**
 * Where snow lies, and its skin. The layer by height says how high the snow begins on even ground; here that height is
 * bent by the land: snow lies lower in hollows and on slopes turned from the noon sun, higher on ribs and on sunny
 * ones, slides off what is steep, and ends in patches. Each size is drawn as far as a pixel shows it.
 */
export const SNOW = /* glsl */ `${HASH}${RESOLVED}
// the first layer by height: where it begins, metres over the sea (1e9: none)
float snowLine() {
  int o = int(fr_matter.x);
  for (int j = 0, n = int(K(o + 5)); j < n; j++) {
    int q = o + 6 + 8 * j;
    if (K(q) > 0.5) return K(q + 1) * (1.0 - 0.5 * K(q + 2));
  }
  return 1e9;
}
// streaks down the slope: noise drawn out along y, each size turned its own way so no lattice shows through them
vec4 streaks(vec3 m, float size, float seen, uint salt) {
  vec4 none = vec4(0.0, 0.0, 0.0, 0.5);
  if (seen <= 0.0) return none;
  float c = cos(size * 1.7), s = sin(size * 1.7);
  vec4 v = vnoise3Grad(vec3(c * m.x - s * m.z, 0.22 * m.y + 0.31 * m.x, s * m.x + c * m.z) / size, salt);
  return mix(none, vec4(c * v.x + s * v.z + 0.31 * v.y, 0.22 * v.y, c * v.z - s * v.x, v.w), seen);
}
// the height the layers are read at, in place of the ground's: the snow's own height there. g: the slope; hollow: the
// land's cavity (under 0 in a hollow); m: the place; fp: the pixel there, metres
float snowHeight(vec2 g, float above, float cavity, vec3 m, float fp) {
  float line = snowLine();
  if (above < 0.35 * line) return above;
  uint salt = streamSalt(uint(fr_meadow.x), S_SNOW);
  float steep = atan(length(g));
  float north = g.y / max(length(g), 1e-3) * smoothstep(0.1, 0.6, steep);   // 1: it faces north, -z
  vec4 a = streaks(m, 420.0, resolved(420.0, fp), salt), b = streaks(m + 91.0, 130.0, resolved(130.0, fp), salt);
  vec4 c = streaks(m + 37.0, 38.0, resolved(38.0, fp), salt), d = streaks(m + 11.0, 11.0, resolved(11.0, fp), salt);
  float broken = 1.1 * (a.w - 0.5) + 1.0 * (b.w - 0.5) + 0.65 * (c.w - 0.5) + 0.4 * (d.w - 0.5);
  float lies = above - line + 620.0 * broken - 420.0 * cavity + 170.0 * north;
  // off the steep it slides, whatever the height: the faces stay rock, and ledges and clefts in them hold some
  // (more the higher they are: it is colder, and falls more often)
  float high = clamp((above - line) / 1400.0, 0.0, 1.0);
  float holds = 1.0 - smoothstep(1.08, 1.38, steep - 0.42 * broken + 0.3 * cavity - 0.17 * high);
  lies = min(lies, mix(-260.0, 700.0, holds));
  return line + 7.0 * lies;   // (a clean edge, where the layer's own is soft over hundreds of metres)
}
void snowSkin(inout vec3 alb, inout vec3 n, inout float cavity, vec2 g, vec3 m, float fp) {
  uint salt = streamSalt(uint(fr_meadow.x), S_SNOW);
  float steep = smoothstep(0.45, 1.0, atan(length(g)));
  // flutes down the steep, drifts across the wind on the level
  vec4 a = streaks(m + 5.0, 90.0, resolved(90.0, fp), salt), b = streaks(m + 23.0, 27.0, resolved(27.0, fp), salt);
  vec4 c = streaks(m + 71.0, 8.0, resolved(8.0, fp), salt);
  vec2 w = fr_wind.yz;
  vec3 over = vec3(dot(m.xz, w) / 9.0, m.y / 14.0, dot(m.xz, vec2(-w.y, w.x)) / 40.0);
  float seen = resolved(9.0, fp);
  vec4 drift = seen > 0.0 ? mix(vec4(0.0, 0.0, 0.0, 0.5), vnoise3Grad(over, salt), seen) : vec4(0.0, 0.0, 0.0, 0.5);
  vec3 across = vec3(drift.x * w.x - drift.z * w.y, 0.0, drift.x * w.y + drift.z * w.x);
  vec3 bump = steep * (0.5 * a.xyz + 0.42 * b.xyz + 0.25 * c.xyz) + (1.0 - steep) * 0.22 * across;
  n = normalize(n - bump + n * dot(bump, n));
  float low = 0.5 * a.w + 0.3 * b.w + 0.2 * c.w;   // 0 in a flute, 1 on its rib; on the level there are none
  low = mix(0.5 + 0.35 * (drift.w - 0.5), low, steep);
  // packed and shaded snow is bluer and darker, the wind's crust warm and bright
  alb *= mix(vec3(0.70, 0.79, 0.90), vec3(1.03, 1.02, 1.0), smoothstep(0.25, 0.65, low));
  cavity -= 0.5 * (0.5 - low);
}
`;

/** the meadow's edge as the ground and the blades both read it: ragged, tongues of grass out into the bare ground */
export const MEADOW_EDGE = /* glsl */ `
float raggedCover(float cover, vec2 p, float fp) {
  if (cover <= 0.0 || cover >= 1.0) return cover;
  uint salt = streamSalt(uint(fr_meadow.x), S_MEADOW_PATCH);
  float v = 0.6 * vnoise(p * 0.9, salt) + 0.4 * vnoise(p * 3.1, salt) - 0.5;
  return clamp(cover + 4.5 * cover * (1.0 - cover) * v * resolved(0.8, fp), 0.0, 1.0);
}
`;
export const FULL =
  'vec4 fullscreen() { vec2 v = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); return vec4(v * 2.0 - ' +
  '1.0, 0.0, 1.0); }';

/**
 * The ground's height anywhere: the store's, and the tail (the bands finer than its texel)
 * at a place seen with footprint f. Needs the field's GLSL (F_), GRID and the store.
 */
export const HEIGHT = /* glsl */ `
float tailAt(vec2 p, float f, out float rough) {
  rough = 0.0;
  float u = polarOf(p).x;
  if (inStore(u)) return F_tail(p, gridS(u), f, rough);
  return F_tail(p, 1e30, f, rough);
}
// the tail at p (u: its place on the grid), f to its east and f to its south
vec3 tailsAt(vec2 p, float u, float f, out float rough) {
  rough = 0.0;
  return F_tail3(p, inStore(u) ? gridS(u) : 1e30, f, rough);
}
float storeAt(vec2 p) {
  vec2 q = polarOf(p);
  return inStore(q.x) ? storeH(q.x, q.y) : F_store(p, 1e30);
}
float groundH(vec2 p, float f) { float r; return storeAt(p) + tailAt(p, f, r); }
`;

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

/**
 * A pass over a course's samples: one texel a sample, the ground's running minimum there (the grid's stores the pass
 * reads are bound by name).
 */
export const levels = (id: number, glsl: string) => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${glsl}
out vec4 o;
void main() { o = vec4(LVX${id}(int(gl_FragCoord.x)), 0.0, 0.0, 1.0); }`,
});

/**
 * The store's derived texture: per node the slope in the polar basis (central differences), the height
 * and Terrain's cavity (shade.ts: the height over the mean of a ring of 6 texels, over 0.6 of the radius).
 */
/** the opening's fog over the sky (scene.ts drawFog): the land's own (LAND fogAt), more of it */
export const fog = () => ({
  vs: `${HEAD}${FULL}
out vec2 v;
void main() { gl_Position = fullscreen(); v = gl_Position.xy; }`,
  fs: `${HEAD}${LAND}
in vec2 v;
uniform vec3 uFwd, uRight, uUp;
out vec4 o;
void main() {
  vec3 d = normalize(uFwd + v.x * uRight + v.y * uUp);
  vec4 fog = fogAt(d, FOG_SKY + FOG_RISE * pow(clamp(d.y, 0.0, 1.0), 0.8));
  o = vec4(output_(fog.rgb, fr_sun.w), fog.w);
}`,
});
export const shade = () => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${GRID}
out vec4 o;
float hAt(vec2 p) { vec2 q = polarOf(p); return storeH(min(q.x, float(NU) * DU - 1e-4), q.y); }
void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  int i = ij.x, j = ij.y;
  int i0 = max(i - 1, 0), i1 = min(i + 1, NU);
  float u = float(i) * DU, th = float(j) * DU;
  float r = R0 * (exp(u) - 1.0);
  float hu = (storeNode(i1, j) - storeNode(i0, j)) / (float(i1 - i0) * DU);
  float ht = (storeNode(i, j + 1) - storeNode(i, j - 1)) / (2.0 * DU);
  float rr = 6.0 * gridS(u);
  vec2 p = placeAt(u, th);
  float sum = 0.0;
  for (int k = 0; k < 8; k++) { float a = float(k) * 0.785398; sum += hAt(p + rr * vec2(cos(a), sin(a))); }
  float cav = clamp((storeNode(i, j) - sum / 8.0) / (rr * 0.6), -1.0, 1.0);
  // the height too, over the eye's ground: the shadow map's taps read it filtered, and a half float holds it to a
  // thousandth of itself
  o = vec4(hu / (r + R0), ht / max(r, 0.2 * R0), cav, storeNode(i, j) - fr_origin.z);
}`,
});

/**
 * The probe: the whole field (every band: the store part at a texel far below the shortest wavelength) at 16 places,
 * one per pixel.
 */
export const probe = (l: Lowered) => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${l.glsl}
uniform vec2 uP[16];
out vec4 o;
void main() { o = vec4(F_store(uP[int(gl_FragCoord.x)], 0.001), 0.0, 0.0, 1.0); }`,
});

/**
 * The ground, drawn in two programs over the same mesh. groundCache:
 * the work fixed while the view is (the ground's height to the pixel's footprint, its normal,
 * matter, meadow cover, cavity and water), into four textures a texel a pixel, made when the view changes. ground:
 * every frame, the light, the meadow's volume (the
 * wind moves it), the water and the haze, reading those textures; drawn after the blades and rocks,
 * so the depth test skips what they hide. */
const groundVs = (l: Lowered) => `${HEAD}${FIELD_PRELUDE}${GRID}${l.glsl}
out vec2 vP; out float vH;
out vec3 vPush;   // how far a crag stands out of its own ground (0: the ground itself)
uniform highp sampler2D uCrags;
// the near cliffs' fine mesh, its corners from the crags' table: 1 + this run's first cell; 0: the ground
uniform int uCrag;
invariant gl_Position;   // the dry ground and the wet are two programs: their shared edges must meet
void main() {
  vPush = vec3(0.0);
  if (uCrag > 0) {
    int at = (uCrag - 1 + gl_InstanceID) * ${(CRAG_SPLIT + 1) ** 2} + gl_VertexID;
    vec4 c = texelFetch(uCrags, ivec2(at % ${CRAGS_WIDE}, at / ${CRAGS_WIDE}), 0);
    vP = c.xz; vH = c.y;
    vPush = (mod(floor(c.w / vec3(65536.0, 256.0, 1.0)), 256.0) - 128.0) / 16.0;
    gl_Position = fr_viewProj * vec4(c.xyz, 1.0);
    return;
  }
  int row = gl_VertexID / ${MESH_COLS}; int col = gl_VertexID % ${MESH_COLS};
  float u = float(row * ${STRIDE}) * DU; float th = float(col * ${STRIDE}) * DU;
  vec2 p = placeAt(u, th);
  float h;
  if (row * ${STRIDE} <= NU) h = storeNode(row * ${STRIDE}, col * ${STRIDE});
  // past the grid: the field directly
  else { float rough = 0.0; h = F_store(p, 1e30) + F_tail(p, 1e30, ${STRIDE}.0 * gridS(u), rough); }
  vP = p; vH = h;
  gl_Position = fr_viewProj * vec4(p.x, h, p.y, 1.0);
}`;
/** The crags' table: a texel a corner of the near cliffs' fine mesh: its place, pushed out along the ground's normal by
 * the blocks that stand there, and that push (three bytes in one float, sixteenths of a metre). A corner that stands
 * out of nothing lies a little under the ground, so the two never tie. A cell of the grid is an instance, its corners
 * points. */
export const crags = () => ({
  vs: `${HEAD}${FIELD_PRELUDE}${GRID}${MATTER}${ROCK_SKIN}${CLIFF}
layout(location = 0) in ivec2 aCell;   // its row and its column
uniform sampler2D uShade;
uniform float uRows;
flat out vec4 vAt;
void main() {
  const int SIDE = ${CRAG_SPLIT + 1};
  int at = gl_InstanceID * SIDE * SIDE + gl_VertexID;
  vec2 texel = vec2(at % ${CRAGS_WIDE}, at / ${CRAGS_WIDE}) + 0.5;
  gl_Position = vec4(texel / vec2(${CRAGS_WIDE}.0, uRows) * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
  vec2 ij = vec2(aCell) + vec2(gl_VertexID / SIDE, gl_VertexID % SIDE) / ${CRAG_SPLIT}.0;
  float u = ij.x * DU, th = ij.y * DU, c = cos(th), s = sin(th);
  vec2 p = placeAt(u, th), sl = textureLod(uShade, gridUV(u, th), 0.0).xy;
  vec2 g = sl.x * vec2(c, s) + sl.y * vec2(-s, c);
  float h = storeH(u, th), above = h - fr_sea.x;
  // none where it is not bare rock, at the water's edge, or too far for its outline to be read
  float there = smoothstep(0.1, 0.8, bareRock(atan(length(g)), above)) * smoothstep(0.3, 3.0, above)
    * (1.0 - smoothstep(0.7, 1.0, length(p - fr_eye.xz) / ${CRAG_REACH}.0));
  vec3 m = vec3(p.x, h, p.y);
  float out_ = there * standsOut(m, 2.0 * gridS(u) / ${CRAG_SPLIT}.0);
  vec3 up = normalize(vec3(-g.x, 1.0, -g.y));
  float under = 0.12 * gridS(u) * (1.0 - smoothstep(0.0, 0.3, out_));
  // at the sea it goes well under the ground's own coarser mesh, which knows how to be water
  under += 2.0 * gridS(u) * (1.0 - smoothstep(0.0, 0.3, above));
  vAt = vec4(m + up * (out_ - under), dot(floor(up * out_ * 16.0 + 128.5), vec3(65536.0, 256.0, 1.0)));
}`,
  fs: `${HEAD}
flat in vec4 vAt;
out vec4 o;
void main() { o = vAt; }`,
});
/** The ground's depth alone, by the same corners as groundCache. */
export const groundDepth = (l: Lowered) => ({ vs: groundVs(l), fs: `${HEAD}\nvoid main() {}` });
const GROUND_SKINS = `${ROCK_SKIN}${CLIFF}${BARE}${SNOW}${MEADOW_EDGE}`;
const WATER_SURFACE = /* glsl */ `
bool riverAt(float h, float wl) { return h < wl && h >= fr_sea.x && fr_matter.y >= 0.0; }
float surfaceHit(vec3 ray, float level, float dist) {
  return ray.y < -1e-4 ? clamp((level - fr_eye.y) / ray.y, 0.0, dist) : dist;
}
`;
export const groundCache = (l: Lowered, meadow: string) => ({
  vs: groundVs(l),
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${LAND}${WIND}${MATTER}${GROUND_SKINS}${DIFFUSE_VARIANCE}${
    WATER_SURFACE + l.glsl + HEIGHT + meadow
  }
uniform highp sampler2D uWater;
uniform sampler2D uMeadow;     // the share of the ground that is meadow (the meadow's cover store)
// the rocks too small to draw: area density by size class (width under 25 cm, 80 cm, 2.5 m),
// and a mask where the grass keeps off
uniform sampler2D uRockCover;
in vec2 vP; in float vH; in vec3 vPush;
layout(location = 0) out vec4 g0; layout(location = 1) out vec4 g1; layout(location = 2) out vec4 g2;
  layout(location = 3) out vec4 g3;
void main() {
  vec3 to = vec3(vP.x, vH, vP.y) - fr_eye.xyz;
  float dist = length(to);
  float f = max(dist * fr_view.x, 0.003);   // the pixel's size on the ground, metres
  // the ground this pixel belongs to: a crag's matter is its own ground's, not what it hangs over
  vec2 own = vP - vPush.xz;
  float r0;
  vec2 pq = polarOf(own);
  float up = pq.x, th = pq.y;
  vec3 tails = tailsAt(own, up, f, r0);
  float baseH = inStore(up) ? storeH(up, th) : F_store(own, 1e30), h0 = baseH + tails.x;
  bool haveSlope = up > 0.2 && up < float(NU) * DU - 2.0 * DU;
  vec4 sh = vec4(0.0);
  vec2 g;
  if (haveSlope) {
    // the store's slope read from the nodes' own gradients, interpolated:
    // continuous across texels (the height's bilinear slope steps at each one)
    sh = texture(uShade, gridUV(up, th));
    float c = cos(th), s = sin(th);
    g = sh.x * vec2(c, s) + sh.y * vec2(-s, c);      // (dh/dx, dh/dz) of the store
  } else {
    float s = gridS(up);
    vec2 h = vec2(storeAt(own + vec2(s, 0.0)), storeAt(own + vec2(0.0, s)));
    g = (h - baseH) / s;
  }
  vec2 detail = (tails.yz - tails.x) / f;
  vec2 plane = g + detail;
  vec3 gn = normalize(vec3(-plane.x, 1.0, -plane.y));
  // the rocks under a pixel are not drawn: what they would show goes to the roughness too (a class counts once the
  // pixel spans it)
  float rocks = 0.0;
  if (haveSlope) {
    vec4 rc = texture(uRockCover, gridUV(up, th));
    rocks = rc.x * smoothstep(0.1, 0.25, f) + rc.y * smoothstep(0.32, 0.8, f) + rc.z * smoothstep(1.0, 2.5, f);
  }
  float rel = clamp(r0 / (2.0 * f) + rocks, 0.0, 1.0);
  // Unresolved detail softens the relief around the stored slope.
  vec2 litSlope = g + detail * (1.0 - rel);
  vec3 n = normalize(vec3(-litSlope.x, 1.0, -litSlope.y));
  // Rock, snow and meadow follow the store's height and slope at every zoom.
  float slope = atan(length(g)), above = baseH - fr_sea.x;
  // the layers are read where the snow lies, which is not at one height
  vec3 snowAt = vec3(own.x, baseH, own.y);
  above = snowHeight(g, above, sh.z, snowAt, f * max(1.0, 0.5 * length(g)));
  Layers l = layersAt(slope, above);
  Matter mt = l.matter;
  vec3 alb = mt.color;
  float mc = 0.0;
  // The grass shares the matter's slope and height with the baked blades (the store's cover reaches the eye's feet).
  float litter = 0.0;
  if (up < float(NU) * DU - 2.0 * DU) {
    vec2 floorCover = texture(uMeadow, gridUV(up, th)).xy;
    mc = floorCover.x * l.grass / max(l.level, 1e-3);
    litter = floorCover.y;
  }
  // past the store's range the cover is computed directly: grassCover alone. Approximated:
  // the meadow's field (its \`where\`), the rivers' margin and the small rocks are not read there (far away,
  // a pixel spans them)
  else if (above >= 0.0) mc = l.grass;
  if (mc > 0.01) {
    alb *= mix(1.0, 0.95 + 0.1 * meadowGrain(own), mc);   // the earth under the blades: the grass's matter
    alb *= mix(vec3(1.0), VOL_EARTH, mc);
  }
  float cavity = sh.z, bare = l.bare;
  // where the grass is not grown its ground shows, and what stands on it is not marched for
  float grown = meadowGrown(own), sparse = 1.0 - smoothstep(0.05, 0.75, grown), thick = mc;
  mc *= max(smoothstep(0.0, 0.08, grown), step(1e-4, fr_flowers.x));   // (flowers stand without the grass too)
  // where the land is grass and the meadow is not, its bare ground shows; the edge between them is ragged
  float grassy = l.grass;
  // and the same ground lies under the grass at one's feet, darker for the shade there
  float away = length(to.xz), feet = 1.0 - smoothstep(4.0, 11.0, away);
  if (fr_stand.w > 0.0 && grassy > 0.01 && (thick < 0.99 || feet > 0.0 || sparse > 0.0)) {
    float open = max(max(1.0 - smoothstep(0.2, 0.9, raggedCover(thick, own, f)), feet), sparse);
    float drawn = smoothstep(STONE_REACH - 8.0, STONE_REACH, away);   // nearer, the stones are real (stones.ts)
    drawn = max(drawn, sparse * smoothstep(0.6, 0.8, thick) * smoothstep(7.0, 9.0, away));   // (none lie in the grass)
    vec3 bed = alb;
    bareGround(bed, n, vec3(vP.x, vH, vP.y), drawn, f, grassy * open, litter);
    alb = mix(alb, bed * mix(1.0, 0.7, thick * (1.0 - sparse)), grassy * open);
  }
  if (bare > 0.01) {
    vec3 stone_ = mt.color, face = n;
    float hollow = cavity;
    // a crag's own faces, where it stands out
    vec3 crag = cross(dFdy(to), dFdx(to));
    float out_ = length(vPush);
    if (out_ > 0.0 && dot(crag, crag) > 0.0) {
      crag = normalize(crag);
      if (dot(crag, to) > 0.0) crag = -crag;
      face = normalize(mix(face, crag, 0.75 * smoothstep(0.0, 0.3, out_)));
    }
    cliff(stone_, face, hollow, vec3(vP.x, vH, vP.y), f);
    alb = mix(alb, stone_, bare);
    n = normalize(mix(n, face, bare));
    cavity = mix(cavity, hollow, bare);
  }
  float snow = smoothstep(0.0, 1.0, (above - snowLine()) / 200.0);
  if (snow > 0.01) {
    vec3 lit_ = alb, face = n;
    float hollow = cavity;
    snowSkin(lit_, face, hollow, g, snowAt, f);
    alb = mix(alb, lit_, snow);
    n = normalize(mix(n, face, snow));
    cavity = mix(cavity, hollow, snow);
  }
  float wl = -1e5; vec2 wflow = vec2(0.0);
  if (inStore(up)) {
    vec4 wq = gridRead4(uWater, up, th);
    wl = wq.x; wflow = wq.yz;
  }
  // no water read here: far below (the cache holds heights about the mesh's, in half floats)
  if (wl < -1e4) wl = vH - 3e4;
  float painted = 0.0;
  float h = h0 + vPush.y;
  bool river = riverAt(h, wl);
  float damp = 1.0 - smoothstep(0.04, 0.39, h - max(wl, fr_sea.x));
  alb *= mix(vec3(1.0), vec3(0.55, 0.61, 0.69), damp);
  if (fr_whitewater.y > 0.0 && (river || h < fr_sea.x)) {
    vec3 ray = to / dist;
    float hit = surfaceHit(ray, river ? wl : fr_sea.x, dist);
    vec2 waterAt = polarOf(fr_eye.xz + ray.xz * hit);
    if (inStore(waterAt.x)) painted = gridRead4(uWater, waterAt.x, waterAt.y).w;
  }
  g0 = vec4(h0 - (vH - vPush.y), wl - vH, wflow);
  g1 = vec4(n.x, n.z, gn.x, gn.z);
  g2 = vec4(alb, mc);
  // w: ground is present (1), plus painted foam at the water surface; z: ground distance for the half-size pass
  g3 = vec4(diffuseVariance(mt.roughness * mt.roughness + rel * rel), cavity,
    dist, 1.0 + painted);
}`,
});
/** a wet cell's pixel: water where the ground is under its surface, else the ground (the branch left open) */
const WET = /* glsl */ `
  // the one water surface: the sea at the sea's level, a river at its level in the bed (the water's store:
  // R the level, GB the current); the water is drawn where the ground is below it
  float wl = vH + gw.y;
  bool inRiver = riverAt(h0, wl);
  bool inSea = h0 < fr_sea.x;
  // a steep shore's mesh, coarser than its slope, dips under the sea where the land itself is still over it: the ray
  // met the sea before it came there, if the sea is what lies where they cross
  if (!inSea && vH < fr_sea.x && fr_eye.y > fr_sea.x) {
    vec3 ray = normalize(to);
    vec2 met = polarOf(fr_eye.xz + ray.xz * surfaceHit(ray, fr_sea.x, dist));
    inSea = inStore(met.x) && textureLod(uLandSeen, gridUV(met.x, met.y), 0.0).a < fr_sea.x - fr_origin.z;
    if (inSea) inRiver = false;
  }
  if (inSea || inRiver) {
    float lv = inRiver ? wl : fr_sea.x;
    vec3 rdv = normalize(to);
    // where the ray meets the surface (never past the ground it is over)
    float tHit = surfaceHit(rdv, lv, dist);
    vec2 xzw = fr_eye.xz + rdv.xz * tHit;
    // the pixel's steps on the surface, across the view and along it: from the ray itself, so a shore breaks nothing
    float across = max(tHit * fr_view.x, 0.002), fpw = across / max(-rdv.y, 0.004);
    vec2 ahead = normalize(rdv.xz);
    // a river becomes the sea over the last metre and a half it falls: its colour and its clearness
    float sea = inRiver ? 1.0 - smoothstep(0.0, 1.5, lv - fr_sea.x) : 1.0;
    vec3 wcol = pow(mix(fr_river.xyz, fr_sea.yzw, sea), vec3(2.2));
    vec3 at = vec3(xzw.x, lv, xzw.y);
    Shadow sh = shadowAt(at);
    float clouds = sh.clouds;
    sh.clouds = 1.0;   // (the sun's image in the water takes them apart from the land's shadow)
    vec2 past = vec2(lightPast(sh, inRiver ? lv - h0 : 0.0), clouds);
    col = waterShade(rdv, xzw, lv, vec2(-ahead.y, ahead.x) * across, ahead * fpw, fpw, gw.zw,
      wcol, mix(fr_seaFeel.z, fr_seaFeel.y, sea), mix(fr_river.w, fr_seaFeel.x, sea), past, max(0.0, g3.w - 1.0));
    // the haze is the surface's, not the ground's under it
    to = rdv * tHit;
  } else {
`;
/**
 * `wet`: the waters' own waves (waters.ts WATERS) and the land they mirror (mirror.ts MIRROR), for the mesh's cells
 * that hold water; without it the program is the dry ground's alone, and no pixel of land carries the water's shading
 * (0.5 to 0.9 ms of a frame at 2536 x 1336 on an M2 Max, 2026-12-15)
 */
export const ground = (l: Lowered, stones: string, wet?: { waters: string; mirror: string }) => ({
  vs: groundVs(l),
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${LAND}${SHADOW}${
    wet ? `${WIND}${RESOLVED}${wet.waters}${WATER}${wet.mirror}${WATER_LIGHT}${WATER_SURFACE}` : ''
  }
${stones}
in vec2 vP; in float vH; out vec4 o;
uniform highp sampler2D uG0, uG1, uG2, uG3;   // the ground's fixed work for this view (groundCache): a texel a pixel
uniform highp sampler2D uVolC, uVolD;   // the half-size volume (groundVolume): colour, and the depth it has (0: none)
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  // an edge pixel (the ground covers some of its samples, not its centre, where the cache was made):
  // its nearest neighbour that holds ground (g3.w is at least 1 where the cache drew)
  if (texelFetch(uG3, at, 0).w < 0.5) {
    ivec2 o[8] = ivec2[8](ivec2(0, -1), ivec2(-1, 0), ivec2(1, 0), ivec2(0, 1), ivec2(-1, -1), ivec2(1, -1),
      ivec2(-1, 1), ivec2(1, 1));
    for (int k = 0; k < 8; k++) if (texelFetch(uG3, at + o[k], 0).w > 0.5) { at += o[k]; break; }
  }
  vec4 gw = texelFetch(uG0, at, 0), g1 = texelFetch(uG1, at, 0), g2 = texelFetch(uG2, at, 0),
    g3 = texelFetch(uG3, at, 0);
  vec3 to = vec3(vP.x, vH, vP.y) - fr_eye.xyz;
  float dist = length(to);
  float f = max(dist * fr_view.x, 0.003);   // the pixel's size on the ground, metres
  float h0 = vH + gw.x;
  float dd = abs(dFdx(dist)) + abs(dFdy(dist));   // (outside any branch: the upsample's tolerance)
  vec3 col;
${wet ? WET : '  {\n'}    vec3 n = vec3(g1.x, sqrt(max(0.0, 1.0 - g1.x * g1.x - g1.y * g1.y)), g1.y);
    vec3 gn = vec3(g1.z, sqrt(max(0.0, 1.0 - g1.z * g1.z - g1.w * g1.w)), g1.w);
    vec3 alb = g2.rgb;
    float mc = g2.a;
    Shadow shadow = shadowAt(vec3(vP.x, vH, vP.y));
    vec4 vol = vec4(0.0, 0.0, 0.0, 1.0);
    // the blades' volume, marched from the pixel's own footprint, already lit: read from
    // the half-size pass (groundVolume), its four nearest samples weighted by how near they are on screen and in depth
    if (mc > 0.01 && fr_meadow.y < 0.5) {
      ivec2 hs = textureSize(uVolD, 0);
      vec2 hp = gl_FragCoord.xy * 0.5 - 0.5;
      ivec2 b = ivec2(floor(hp));
      vec2 fr = hp - vec2(b);
      vec4 sum = vec4(0.0); float wsum = 0.0;
      float tol = 0.02 * dist + 4.0 * dd;
      for (int k = 0; k < 4; k++) {
        ivec2 q = clamp(b + ivec2(k & 1, k >> 1), ivec2(0), hs - 1);
        float d = texelFetch(uVolD, q, 0).x;
        if (d <= 0.0) continue;   // no volume there: it would darken this pixel's blades
        float bw = ((k & 1) == 1 ? fr.x : 1.0 - fr.x) * ((k >> 1) == 1 ? fr.y : 1.0 - fr.y);
        float r = (d - dist) / tol;
        float w = (bw + 1e-3) / (1e-3 + r * r * r * r);
        sum += w * texelFetch(uVolC, q, 0); wsum += w;
      }
      // a pixel none of whose samples is at its depth takes the nearest in depth. It never marches its own: the march
      // in this shader made every ground pixel dearer, 2 ms of the volume's 2.6 (measured 2026-12-15)
      if (wsum > 0.0) vol = sum / wsum;
    }
    vec3 vv = normalize(-to);
    float past = lightPast(shadow, 0.0), hollow = g3.y, away = length(to.xz);
    if (away < STONE_REACH && f < 0.1 && (mc < 0.99 || away < 11.0 || fr_meadow.w < 0.08)) {
      vec2 left = stonesPast(vP, fr_sun.xyz, f);
      past *= left.x; hollow -= 0.9 * (1.0 - left.y);
    }
    col = shade(alb, n, vv, g3.x, hollow, past);
    // a small glow where the sun is behind the grass
    float glow = 0.5 * pow(max(dot(-vv, fr_sun.xyz), 0.0), 3.0) * smoothstep(0.0, 0.08, fr_meadow.w);
    col += alb * fr_light.rgb * glow * mc * past;
    // the lit blades over the lit earth beneath them; the haze comes once, below
    col = mix(col, vol.rgb + vol.a * col, mc);
  }
  col = weathered(col, to);
  o = vec4(output_(col, fr_sun.w), 1.0);
}`,
});

/** The meadow's volume at half the ground's size in each direction (a quarter of the pixels): the same mesh, each pixel
 * reading the cache at its own place (twice its coordinates), writing the volume's colour and what it leaves
 * and the distance it was marched at (0 where there is no meadow). The ground's pass reads it back,
 * weighted by that distance. */
export const groundVolume = (meadow: string) => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${LAND}${SHADOW}${WIND}${HASH}${RESOLVED}${meadow}
uniform vec3 uFwd, uAcross, uUpward;   // the view's forward, and half its width and height a metre ahead
uniform highp sampler2D uG1, uG2, uG3;
layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oD;
void main() {
  ivec2 sz = textureSize(uG3, 0);
  ivec2 at = min(ivec2(gl_FragCoord.xy * 2.0), sz - 1);
  if (texelFetch(uG3, at, 0).w < 0.5) {
    ivec2 o[8] = ivec2[8](ivec2(0, -1), ivec2(-1, 0), ivec2(1, 0), ivec2(0, 1), ivec2(-1, -1), ivec2(1, -1),
      ivec2(-1, 1), ivec2(1, 1));
    for (int k = 0; k < 8; k++) {
      ivec2 q = clamp(at + o[k], ivec2(0), sz - 1);
      if (texelFetch(uG3, q, 0).w > 0.5) { at = q; break; }
    }
  }
  vec4 g1 = texelFetch(uG1, at, 0), g2 = texelFetch(uG2, at, 0);
  oC = vec4(0.0, 0.0, 0.0, 1.0); oD = vec4(0.0);
  float mc = g2.a;
  if (mc > 0.01) {
    // the place on the ground: along the pixel's ray, as far as the ground's cache has it
    vec2 nd = (vec2(at) + 0.5) / vec2(sz) * 2.0 - 1.0;
    vec3 rdv = normalize(uFwd + nd.x * uAcross + nd.y * uUpward);
    float dist = texelFetch(uG3, at, 0).z;
    vec3 Pw = fr_eye.xyz + rdv * dist;
    vec2 vP = Pw.xz; float vH = Pw.y;
    float f = max(dist * fr_view.x, 0.003);
    vec3 gn = vec3(g1.z, sqrt(max(0.0, 1.0 - g1.z * g1.z - g1.w * g1.w)), g1.w);
    Shadow sh = shadowAt(vec3(vP.x, vH, vP.y));
    // the pictures of the meadow lying on the ground (the standing strips are drawn after), or the marched volume
    oC = fr_meadow.z > 0.5 ? groundLayer(vP, rdv, gn, f, dist, sh) : meadowVolume(vP, rdv, gn, f, sh); oD =
      vec4(dist, 0.0, 0.0, 1.0);
    // the flowers too far to draw, in the light at the top of the grass
    vec3 Pg = vec3(vP.x, vH, vP.y);
    float facing = max(-dot(rdv, gn), 0.0), flowers = flowerCovers(Pg, f, facing);
    if (flowers > 0.0) {
      float past = lightPast(sh, 0.4);
      vec3 lit = bladeShade(0.5 * flowerMean(Pg), 1.0, vec3(0.0, 1.0, 0.0), bladeGlow(rdv), past, skyLight());
      oC = vec4(mix(oC.rgb, lit, flowers), oC.a * (1.0 - flowers));
    }
  }
}`,
});

/** The rocks' coverage store: per grid node, the share of the node's ground that rocks narrower than 25 cm,
  80 cm and 2.5 m cover (a tent a texel wide round each rock's centre), and 1 where a rock under a metre wide
 * stands within a width and a half (the grass keeps off). The rocks are in the constants texture:
 * fr_stand.x their first constant, .y how many, twelve each (x, z, height, width, ...). */
export const rockCover = () => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}
out vec4 o;
void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  float u = float(ij.x) * DU; float th = float(ij.y) * DU;
  vec2 p = placeAt(u, th); float s = gridS(u);
  vec3 dens = vec3(0.0); float keep = 0.0;
  for (int i = 0, n = int(fr_stand.y); i < n; i++) {
    int b = int(fr_stand.x) + ${ROCK_STRIDE} * i;
    float d = length(p - vec2(K(b), K(b + 1))); float w = K(b + 3);
    float area = 0.7854 * w * w;
    float t = max(0.0, 1.0 - d / s) * area / (s * s);
    if (w < 0.25) dens.x += t; else if (w < 0.8) dens.y += t; else if (w < 2.5) dens.z += t;
    // none inside a rock; by a small one it thins from a width and a half off
    keep = max(keep, w < 1.0 ? 1.0 - smoothstep(0.5, 1.7, d / w) : 1.0 - smoothstep(0.35, 0.5, d / w));
  }
  o = vec4(dens, keep);
}`,
});
