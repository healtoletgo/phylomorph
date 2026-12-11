// The sea's waves: the one wind's wave spectrum, summed from eight analytic waves (5 cm to 6.5 m), shared by the water's vertex stage (the height, near the eye) and its fragment stage (the slope, the normal).
// Needs wind.glsl before it (WIND_DIR, windGust) and the frame block (uWind, uRain, uT, uCurrent...).
// The spectrum: a wave of wavelength L carries a slope amplitude A(U) up to the wind's fetch-limited peak, past which it fades (a wind of U m/s has grown waves of about 0.09 U^2 m);
// short waves are saturated, so every octave carries about the same slope. U is the wind's speed in m/s (the frame's uWind is windCurve of it: U = 33 uWind^1.25), made rougher in the gusts' patches.
// Each wave is as long as it is resolved: a wave the pixel's footprint cannot see is taken out of the slope and its variance is returned in `lost`, for the roughness of the reflection (Toksvig's idea,
// analytic here: a sine of slope amplitude s filtered by a box of width f keeps about exp(-20 (f/L)^2) (a wider filter than the box, against aliasing) of it, and the rest of its s^2/2 variance is what the pixel cannot see).
// The waves run downwind, at the deep-water speed with surface tension (w^2 = g k + 7.4e-5 k^3), crests sharpened (exp(sin - 1), the sine's rms kept) and troughs flattened, their directions spread within about 55 degrees
// of the wind (within 30 degrees: crossing trains at a wide angle make a lattice of diamonds), none the mirror of another (mirrored pairs interfere into a regular lattice of crests) and their phases unrelated (irrational ratios of length, so nothing repeats). The pattern is carried by the water's flow, in the water's own two phases (water.frag.glsl).
const float WL[8] = float[8](6.5000, 3.1700, 1.5500, 0.7550, 0.3680, 0.1800, 0.0876, 0.0427);
const float WOM[8] = float[8](3.0794, 4.4096, 6.3065, 9.0378, 12.9562, 18.5898, 27.0358, 40.9791);
const float WPH[8] = float[8](0.0000, 2.3990, 4.7980, 0.9138, 3.3128, 5.7118, 1.8276, 4.2266);
const float WT[8] = float[8](1.0000, 1.0000, 1.0000, 1.0000, 0.9121, 0.7360, 0.5930, 0.4780); // min(1, (L / 0.5)^0.3)
const vec2 WC[8] = vec2[8](vec2(1.0000, 0.0000), vec2(0.9511, 0.3090), vec2(0.9848, -0.1736), vec2(0.8988, 0.4384), vec2(0.9272, -0.3746), vec2(0.9848, 0.1736), vec2(0.8660, -0.5000), vec2(0.9397, 0.3420));

// a wave's phase at p, its crests made to meander along themselves (a slow sine across the crest line, so a train is never ruled straight: two straight trains crossing make a lattice)
float wavePhase(int i, vec2 d, vec2 p, float t) {
  float k = 6.2832 / WL[i];
  float a = dot(d, p), c = d.x * p.y - d.y * p.x;
  return k * a - WOM[i] * t + WPH[i] + 0.9 * sin(k * 0.21 * c + WPH[i] * 2.3 + 0.07 * k * a);
}

uniform float uWater; // the governor's knob for the water, 1 (all of it) down to 0.3: how many of the waves, the foam's trail and the bed's pebbles are made (governor.ts)
uniform float uCurrent; // the water's speed along the courses, m/s (0: still)
uniform highp sampler2DArray uFlow; // the courses' flow, baked (flow.ts): layer 0 near the eye (fine), layer 1 wide; each texel the unit direction of the nearest course times its fade, signed bytes
uniform vec3 uFlowN; // the near layer's centre x, z (world) and side, metres (0: no flow baked)
uniform vec3 uFlowF; // and the wide layer's

// The water's velocity at p (m/s): along the nearest course, first point to last, at the scene's current; fading out beyond a couple of hundred metres of any course (both made when the map was baked, flow.ts)
vec2 flowAt(vec2 p) {
  if (uFlowF.z <= 0.0) return vec2(0.0);
  vec2 un = (p - uFlowN.xy) / uFlowN.z + 0.5, uf = (p - uFlowF.xy) / uFlowF.z + 0.5;
  vec2 mf = abs(uf - 0.5), mn = abs(un - 0.5);
  float inF = 1.0 - smoothstep(0.4, 0.5, max(mf.x, mf.y)); // beyond the wide map there are no courses to read
  if (inF <= 0.0) return vec2(0.0);
  vec2 v = texture(uFlow, vec3(uf, 1.0)).rg;
  float wn = 1.0 - smoothstep(0.35, 0.5, max(mn.x, mn.y));
  if (wn > 0.0) v = mix(v, texture(uFlow, vec3(un, 0.0)).rg, wn);
  return v * (uCurrent * inF);
}

// the wind's speed over the water here, m/s (0: a mirror): the frame's wind, a little of the rain's, and the gusts' patches (`gust`, 0 to 1) roughening it
float seaSpeed(float gust) {
  float U = max(33.0 * pow(max(uWind, 0.0), 1.25), 5.0 * uRain);
  return U * mix(0.55, 1.45, gust);
}

// the slope (xy) and height (z, metres) of the waves at p (metres, already carried by the flow) at time t, in wind U, as far as the pixel's footprint (its steps dx and dy on the water, metres) resolves them:
// a wave is judged by the footprint along its own direction (a wave running along the view, at a grazing angle, is far thinner on the screen than one running across it).
// lost: the slope variance of the waves it cannot resolve. crest: 0 to 1, how much the medium waves (0.4 to 3 m) are at a breaking crest here, the whitecaps' signal
vec3 windWaves(vec2 p, float t, float U, vec2 fx, vec2 fy, int drop, out float lost, out float crest) {
  lost = 0.0;
  crest = 0.0;
  float A = (0.035 + 0.0045 * U) * smoothstep(0.3, 1.5, U);
  if (A <= 0.0) return vec3(0.0);
  float Lp = 0.09 * U * U + 1e-3;
  vec2 wd = WIND_DIR, wq = vec2(-wd.y, wd.x);
  vec2 sl = vec2(0.0);
  float h = 0.0, hn = 0.0, den = 0.0, fr = 0.0;
  int nW = clamp(int(8.0 - 5.0 * (1.0 - uWater) + 0.5), 5, 8) - drop; // (`drop`: the finest waves left out, for the flow's second phase) // the knob thins the waves from the finest: what is not made is told to the roughness
  for (int i = 0; i < 8; i++) {
    float L = WL[i];
    float x = L / (1.6 * Lp);
    float s = A / (1.0 + x * x * x) * WT[i]; // short waves carry less slope (the spectrum's tilt: the capillary ripples are gentle)
    float s2 = 0.5 * s * s;
    vec2 d = wd * WC[i].x + wq * WC[i].y;
    float q = (abs(dot(d, fx)) + abs(dot(d, fy))) / L;
    float att = exp(-20.0 * q * q);
    if (i >= nW || att < 0.03) { lost += s2; continue; }
    lost += s2 * (1.0 - att * att);
    float k = 6.2832 / L;
    float ph = wavePhase(i, d, p, t);
    if (i < 3) att *= 0.35 + 1.3 * windN(p * (0.3 / L) + float(i) * 7.3 + 0.05 * t); // the waves come in groups, not in rows (a wave's height varies across the water, mean one)
    float e = exp(sin(ph) - 1.0);
    float sa = s * att * 2.155;
    float c = sa * cos(ph) * e;
    sl += d * c;
    h += sa / k * (e - 0.466);
    if (i >= 1 && i <= 4) {
      hn += s * att * (e - 0.466) / 0.534;
      den += s * att;
      fr += s * att * cos(ph) * e * dot(d, wd);
    }
  }
  if (den > 1e-5) crest = clamp(1.7 * (hn / den + 0.5 * clamp(-fr / (0.4 * den), 0.0, 1.0)) / 1.5, 0.0, 1.0);
  return vec3(sl, h);
}

// the whitecaps' signal alone, 0 to 1: how much the medium waves (0.4 to 3 m) are at a breaking crest at p, as windWaves finds it (the same four waves, groups and amplitudes), for the foam's trail:
// foam made at a crest an instant ago, and carried since, is a crest's signal read at an earlier time and place
float crestAt(vec2 p, float t, float U, vec2 fx, vec2 fy) {
  float A = (0.035 + 0.0045 * U) * smoothstep(0.3, 1.5, U);
  if (A <= 0.0) return 0.0;
  float Lp = 0.09 * U * U + 1e-3;
  vec2 wd = WIND_DIR, wq = vec2(-wd.y, wd.x);
  float hn = 0.0, den = 0.0, fr = 0.0;
  for (int i = 1; i <= 4; i++) {
    float L = WL[i];
    float x = L / (1.6 * Lp);
    float s = A / (1.0 + x * x * x) * WT[i];
    vec2 d = wd * WC[i].x + wq * WC[i].y;
    float q = (abs(dot(d, fx)) + abs(dot(d, fy))) / L;
    float att = exp(-20.0 * q * q);
    if (att < 0.03) continue;
    float ph = wavePhase(i, d, p, t);
    att *= 0.35 + 1.3 * windN(p * (0.3 / L) + float(i) * 7.3 + 0.05 * t);
    float e = exp(sin(ph) - 1.0);
    hn += s * att * (e - 0.466) / 0.534;
    den += s * att;
    fr += s * att * cos(ph) * e * dot(d, wd);
  }
  return den > 1e-5 ? clamp(1.7 * (hn / den + 0.5 * clamp(-fr / (0.4 * den), 0.0, 1.0)) / 1.5, 0.0, 1.0) : 0.0;
}

// The flow map's two phases at xz (a pattern carried by a field that changes with place stretches, so it is carried a short way, twice, half a period apart, and faded across the reset).
// Each place has its own clock (a slow noise of place, about 25 m across, so no two far places reset together and the water never pulses as a whole), and each cycle its own jump
// (the pattern is moved by a different amount at each reset, so a cycle is never the last one again): the pattern at xz is the one at xz - current * PERIOD * ph + j, weighted wA (the other, wB)
const float PERIOD = 3.0;
void flowPhases(vec2 xz, float t, out float ph0, out float ph1, out float wA, out float wB, out vec2 jA, out vec2 jB) {
  float c = t / PERIOD + windN(xz * 0.04 + 31.7);
  float c0 = floor(c), c1 = floor(c + 0.5);
  ph0 = c - c0;
  ph1 = fract(c + 0.5);
  wA = 1.0 - abs(2.0 * ph0 - 1.0);
  wB = 1.0 - wA;
  jA = 7.0 * vec2(fract(sin(c0 * 12.9898) * 43758.5453), fract(sin(c0 * 78.233) * 24634.6345));
  jB = 7.0 * vec2(fract(sin(c1 * 12.9898 + 4.0) * 43758.5453), fract(sin(c1 * 78.233 + 4.0) * 24634.6345));
}

// the height of the waves at a vertex of the water's mesh (metres): the long waves only, the ones its rings resolve (`cell` is the ring's cell, metres), faded out far from the eye,
// carried by the current in the same two phases as the fragment's slope. The banks hold the water back (the fragment's slowing is by the bank's distance; here by the water's depth)
float waterRise(vec2 xz, float cell, float depth) {
  if (uWind <= 0.0 && uRain <= 0.0) return 0.0;
  float g = uWind > 0.0 ? windGust(xz, vec2(1.0)) : 0.5;
  float U = seaSpeed(g);
  float fade = 1.0 - smoothstep(100.0, 220.0, cell * 28.0);
  if (U < 0.5 || fade <= 0.0) return 0.0;
  vec2 fv = uCurrent > 0.0 ? flowAt(xz) * mix(0.2, 1.0, smoothstep(0.0, 0.6, depth)) : vec2(0.0);
  float lost, crest;
  vec2 fx = vec2(1.1 * cell, 0.0), fy = vec2(0.0, 1.1 * cell);
  if (dot(fv, fv) > 0.0) {
    float ph0, ph1, wA, wB;
    vec2 jA, jB;
    flowPhases(xz, uT, ph0, ph1, wA, wB, jA, jB);
    float hA = windWaves(xz - fv * PERIOD * ph0 + jA, uT, U, fx, fy, 0, lost, crest).z;
    float hB = windWaves(xz - fv * PERIOD * ph1 + jB, uT, U, fx, fy, 0, lost, crest).z;
    return (hA * wA + hB * wB) * inversesqrt(wA * wA + wB * wB) * fade;
  }
  return windWaves(xz, uT, U, fx, fy, 0, lost, crest).z * fade;
}
