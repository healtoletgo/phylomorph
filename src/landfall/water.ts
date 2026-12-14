// The water (round 6), ported from Terrain's water.frag.glsl, waves.glsl, wind.glsl and resolved.glsl, rewritten for the frame block and the grid's water store:
//   water = level + the bands, each through resolved(size, footprint), what it drops going to `roughness`, never a metre cut. One surface: the sea at the sea's level, a river at its own
//   (the water store's R), drawn where the ground is below it, on the one mesh. Its current is the store's GB, in world x, z (m/s), baked from the course (field.ts, TF).
// The bands: the swell and the wind's waves (analytic, directional); the ripples, two layers carried by the flow whose weights' squares sum to 1 (a low-frequency offset of their ages keeps places
// from pulsing together); foam where the flow is fast; the sun's glints from the bands' own slope; the sea's reflection of the sky (the cube, read at the mip the dropped roughness spreads).
// Round 7's simulated tiles plug in at `waterBand` (a band that only adds: slope += resolved(2 dx, fp) grad h, its dropped share to roughness).
// Needs the frame block, LAND (uAmb, uCube, weathered) and, for the caller, nothing else: it reads no field.
export const WATER = /* glsl */ `
#define uT fr_origin.w
#define uWind fr_weather.z      // the weather's wind, 0 to 1 (windCurve of the speed)
#define uRain fr_weather.w
#define uDetail fr_view.y       // the detail bias: the bands are filtered by the footprint times it
const vec2 WIND_DIR = vec2(-0.989, 0.148);
float resolved(float size, float footprint) { return 1.0 - smoothstep(0.5, 1.0, footprint / size); }
void dropped(inout float roughness, float variance, float share) { roughness += variance * (1.0 - share * share); }
float wsH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wsN(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(wsH(i), wsH(i + vec2(1, 0)), f.x), mix(wsH(i + vec2(0, 1)), wsH(i + vec2(1)), f.x), f.y); }
float wvH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float wvN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wvH(i), wvH(i + vec2(1, 0)), f.x), mix(wvH(i + vec2(0, 1)), wvH(i + vec2(1, 1)), f.x), f.y); }
vec2 wvGrad(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  float a = wvH(i), b = wvH(i + vec2(1, 0)), c = wvH(i + vec2(0, 1)), d = wvH(i + vec2(1, 1));
  return du * vec2(mix(b - a, d - c, u.y), mix(c - a, d - b, u.x));
}
// the gusts at the two larger sizes, each as far as the footprint resolves it (wind.glsl windGustCoarse)
float wsOctave(float a, float c, float fa, float fc, float size, float across, float speed, float ph, float k) {
  float v = wsN(vec2(a - speed * ph, c * size / across) / size + k);
  return mix(0.5, v, (1.0 - smoothstep(0.5, 1.0, fa / size)) * (1.0 - smoothstep(0.5, 1.0, fc / across)));
}
float windGustCoarse(vec2 xz, vec2 fw) {
  vec2 wd = WIND_DIR, wc = vec2(-wd.y, wd.x);
  float fa = dot(abs(wd), fw), fc = dot(abs(wc), fw);
  float a = dot(xz, wd), c = dot(xz, wc), ph = (1.5 + 6.0 * uWind) * uT;
  float g = (0.3 * wsOctave(a, c, fa, fc, 16.0, 40.0, 1.0, ph, 0.0) + 0.4 * wsOctave(a, c, fa, fc, 6.0, 12.0, 1.1, ph, 3.0)) / 0.7;
  return clamp(0.5 + 1.35 * (g - 0.5), 0.0, 1.0);
}

// the wind's wave spectrum, eight analytic waves (waves.glsl): a wave of wavelength L carries a slope A(U) up to the fetch-limited peak, past which it fades; each is as long as it is resolved, the rest of its
// variance is the roughness; they run downwind, crests sharpened, directions spread within about 55 degrees, phases unrelated
const float WL[8] = float[8](6.5000, 3.1700, 1.5500, 0.7550, 0.3680, 0.1800, 0.0876, 0.0427);
const float WOM[8] = float[8](3.0794, 4.4096, 6.3065, 9.0378, 12.9562, 18.5898, 27.0358, 40.9791);
const float WPH[8] = float[8](0.0000, 2.3990, 4.7980, 0.9138, 3.3128, 5.7118, 1.8276, 4.2266);
const float WT[8] = float[8](1.0000, 1.0000, 1.0000, 1.0000, 0.9121, 0.7360, 0.5930, 0.4780);
const vec2 WC[8] = vec2[8](vec2(1.0000, 0.0000), vec2(0.9511, 0.3090), vec2(0.9848, -0.1736), vec2(0.8988, 0.4384), vec2(0.9272, -0.3746), vec2(0.9848, 0.1736), vec2(0.8660, -0.5000), vec2(0.9397, 0.3420));
float wavePhase(int i, vec2 d, vec2 p, float t) {
  float k = 6.2832 / WL[i];
  float a = dot(d, p), c = d.x * p.y - d.y * p.x;
  return k * a - WOM[i] * t + WPH[i] + 0.9 * sin(k * 0.21 * c + WPH[i] * 2.3 + 0.07 * k * a);
}
float seaSpeed(float gust) {
  float U = max(33.0 * pow(max(uWind, 0.0), 1.25), 5.0 * uRain);
  return U * mix(0.55, 1.45, gust);
}
vec2 windWaves(vec2 p, float t, float U, vec2 fx, vec2 fy, out float roughness) {
  roughness = 0.0;
  float A = (0.035 + 0.0045 * U) * (1.0 + 0.025 * U) * smoothstep(0.3, 1.5, U);
  if (A <= 0.0) return vec2(0.0);
  float Lp = 0.09 * U * U + 1e-3;
  vec2 wd = WIND_DIR, wq = vec2(-wd.y, wd.x);
  vec2 sl = vec2(0.0);
  const int nW = 5; // the finest three waves (down to 4 cm) are the ripples' and the roughness's, never made here
  for (int i = 0; i < 8; i++) {
    float L = WL[i];
    float x = L / (1.6 * Lp);
    float s = A / (1.0 + x * x * x) * WT[i];
    float s2 = 0.5 * s * s;
    vec2 d = wd * WC[i].x + wq * WC[i].y;
    float att = resolved(L, abs(dot(d, fx)) + abs(dot(d, fy)));
    dropped(roughness, s2, i >= nW ? 0.0 : att);
    if (i >= nW || att <= 0.0) continue;
    float ph = wavePhase(i, d, p, t);
    if (i < 3) att *= 0.35 + 1.3 * wsN(p * (0.3 / L) + float(i) * 7.3 + 0.05 * t);
    sl += d * (s * att * 2.155 * cos(ph) * exp(sin(ph) - 1.0));
  }
  return sl;
}
vec2 waveSlope(vec2 p, vec2 k, float a, float w, float t) { return a * k * cos(dot(k, p) - w * t); }

// Ripples: two independent layers of slope noise carried by the flow over their own ages a = fract(t / T + k / 2 + o) T, weighted sin(pi a / T) (the one half a period behind the other): the weights'
// squares sum to 1, so the sum of two zero-mean noises keeps its variance and nothing pulses. A layer takes a new number only where its weight is 0; T bounds the stretch, v T |grad v|, and
// what is left reads as streaks. o is a low-frequency offset of the ages, so no two places pulse together. Ripples born and damped in the water, not a fade between two pictures.
vec2 ripples(vec2 p, float t, vec2 flow, vec2 wdir, float fp, float amp, out float roughness) {
  vec2 s = vec2(0.0);
  float size = 0.4;
  float shown = resolved(size, fp);
  roughness = 0.0; dropped(roughness, 0.12 * amp * amp, shown);
  if (shown <= 0.0) return s;
  float fl = length(flow), cf = smoothstep(0.15, 0.8, fl);
  vec2 fd = fl > 1e-3 ? flow / fl : wdir;
  vec2 dir = normalize(mix(wdir, fd, cf)), perp = vec2(-dir.y, dir.x);
  float sp = (0.25 + 0.5 * uWind) * (1.0 - cf);
  vec2 st = vec2(size * (1.8 + 2.5 * cf * min(fl, 4.0)), size);
  const float T = 1.0;
  float o = wvN(p * 0.04 + 5.3);
  for (int k = 0; k < 2; k++) {
    float u = t / T + 0.5 * float(k) + o, c = floor(u), age = fract(u) * T;
    float w = sin(3.14159265 * age / T);
    vec2 pk = p - flow * age + vec2(wvH(vec2(c, float(k))), wvH(vec2(c + 17.0, float(k)))) * 97.0;
    vec2 q = vec2(dot(pk, dir) - sp * t, dot(pk, perp)) / st + 13.7;
    vec2 g = wvGrad(q);
    s += (dir * (g.x / st.x) + perp * (g.y / st.y)) * size * shown * w;
  }
  return s * amp;
}

// round 7: the simulated tiles' band (tiles.ts: height fields of 0.1 m cells in one atlas, a table a texel a tile), which only adds: slope += resolved(2 dx, footprint) grad h, its dropped share to roughness.
// A tile fades to nothing over its outer 2.5 m, so where tiles overlap or end their waves sum and no edge shows. Nothing is read when there are no tiles.
uniform highp sampler2D uSimTiles;   // a texel a tile: x, z of its corner (m), its slot (columns, rows) in the atlas; a slot below 0: none
uniform highp sampler2D uSimH;       // the atlas: R height, G rate, 256 cells a tile
vec2 waterBand(vec2 p, float fp, inout float roughness) {
  const float N = 256.0, DXS = 0.1;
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
  float shown = resolved(2.0 * DXS, fp);
  dropped(roughness, 0.5 * dot(g, g), shown);
  return g * shown;
}

// the surface's slope at world place p (m): the three swells, the wind's waves, the ripples, the simulated band; roughness the slope variance the pixel cannot resolve
vec2 surf(vec2 p, float t, vec2 fx, vec2 fy, float fp, float U, float rippleAmp, vec2 flow, vec2 wdir, vec2 wperp, out float roughness) {
  const float EYEH = 1.6;
  vec2 wp = p / EYEH, slope = vec2(0.0);
  float sw = 0.4 * smoothstep(0.0, 0.12, uWind);
  roughness = 0.0;
  if (sw > 0.0) {
    vec2 sd[3] = vec2[3](wdir * 0.157, (wdir * 0.94 + wperp * 0.34) * 0.233, (wdir * 0.88 - wperp * 0.48) * 0.105);
    float sa[3] = float[3](0.60, 0.30, 0.50), sk[3] = float[3](0.9802, 1.1996, 0.8008);
    for (int i = 0; i < 3; i++) {
      float L = 6.2832 * EYEH / length(sd[i]);
      float att = resolved(L, fp);
      float a = sa[i] * sw * length(sd[i]);
      dropped(roughness, 0.5 * a * a, att);
      if (att > 0.0) slope += waveSlope(wp, sd[i], sa[i] * sw * att, sk[i], t);
    }
  }
  float rw;
  slope += windWaves(p, t, U, fx, fy, rw); roughness += rw;
  if (rippleAmp > 0.0) { float rr; slope += ripples(p, t, flow, wdir, fp, rippleAmp, rr); roughness += rr; }
  slope += waterBand(p, fp, roughness);
  return slope;
}

const float MIRROR_SLOPE = 0.4; // the share of the surface's slope that bends the reflection
const mat2 WR1 = mat2(0.8, -0.6, 0.6, 0.8), WR2 = mat2(0.28, -0.96, 0.96, 0.28);

/** The water's colour (linear, before the haze): rd the view's ray (unit, from the eye), xz the place on the water's plane, depth how far the bed is below it, fx and fy the pixel's steps on
 * the plane, fp its footprint (metres), flow the current there, body the water's own colour (linear, lit), bed what the water shows of the ground, wtrans the share of the body that is the bed, wrough the matter's roughness. */
vec3 waterShade(vec3 rd, vec2 xz, float depth, vec2 fx, vec2 fy, float fp, vec2 flow, vec3 body, vec3 bed, float wtrans, float wrough) {
  vec3 v = -rd;
  float t = uT;
  vec2 wdir = WIND_DIR, wperp = vec2(-wdir.y, wdir.x);
  float gust = windGustCoarse(xz, abs(fx) + abs(fy));
  float windy = smoothstep(0.0, 0.25, uWind);
  float U = seaSpeed(gust);
  float catspaw = 0.15 + 0.85 * smoothstep(0.3, 0.75, gust);
  float rippleAmp = (0.22 + 0.5 * clamp(uWind, 0.0, 1.0)) * max(windy * catspaw, 0.5 * uRain + 0.5 * smoothstep(0.3, 2.0, length(flow)));
  float roughness;
  vec2 slope = surf(xz, t, fx, fy, fp, U, rippleAmp, flow, wdir, wperp, roughness);
  roughness += wrough * wrough;
  vec3 r = reflect(rd, normalize(vec3(-MIRROR_SLOPE * slope.x, 1.0, -MIRROR_SLOPE * slope.y)));
  r.y = max(r.y, 0.01);
  float angSd = sqrt(roughness) * (0.2 + 0.8 * v.y);   // the reflected ray's spread: what the pixel cannot see of the bands
  float lod = clamp(log2(max(angSd / 0.01227, 1.0)), 0.0, 4.0);
  vec3 mir = pow(textureLod(uCube, vec3(r.x, r.y, -r.z), lod).rgb, vec3(2.2));
  float sunVis = clamp(fr_sun.y * 8.0, 0.0, 1.0);
  if (sunVis > 0.0) {   // the key light's image: a lobe as wide as the disc and the roughness together: glints from the bands' slope
    float ang = acos(clamp(dot(r, fr_sun.xyz), -1.0, 1.0));
    const float S0 = 1.0 / 18000.0;
    float ss = S0 + angSd * angSd;
    float core = clamp(2.2 * (S0 / ss) * exp(-ang * ang / (2.0 * ss)), 0.0, 1.0);
    mir += fr_light.rgb * (core * 1.2 + exp(-ang * 4.0) * 0.05) * sunVis;
  }
  float cosT = clamp(dot(v, normalize(vec3(-0.15 * slope.x, 1.0, -0.15 * slope.y))), 0.0, 1.0);
  float f1 = 1.0 - cosT;
  float fres = 0.06 + (0.94 - 0.3 * clamp(3.0 * angSd, 0.0, 1.0)) * sqrt(f1) * (0.5 + 0.5 * f1);
  vec3 skyAmb = texelFetch(uAmb, ivec2(0, 0), 0).rgb;
  vec3 eSun = fr_light.rgb * 2.4 * max(fr_sun.y, 0.0) * 0.7;
  vec3 under = mix(body, bed * exp(-depth * 0.2), wtrans);   // the water's transmission: the share of its body that is the bed showing, dimmed by depth
  vec3 lin = mix(under, mir, fres);
  // foam: where the flow is fast (the rapids, the plume's root); its cover c is the share of the surface white, the lace a noise cut at that cover, drawn as far as the footprint resolves its 0.3 m;
  // what a pixel cannot resolve is the cover itself, so it never shimmers. (Round 7 adds the simulated band's stir here.)
  float c = clamp(0.6 * smoothstep(0.9, 2.2, length(flow)), 0.0, 1.0) * 0.55 * smoothstep(0.0, 0.05, depth);
  if (c > 0.0) {
    float lace = wvN(WR1 * xz * 3.3 + flow * t * -0.5) * 0.65 + wvN(WR2 * xz * 9.0 + flow * t * -0.5) * 0.35;
    float shown = smoothstep(1.0 - c - 0.12, 1.0 - c + 0.12, lace);
    lin = mix(lin, vec3(0.8) * (eSun * 0.5 + skyAmb * 0.9), mix(c, shown, resolved(0.3, fp)) * 0.8);
  }
  return lin;
}
`;
