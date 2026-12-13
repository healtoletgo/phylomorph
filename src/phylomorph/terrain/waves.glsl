// The sea's waves: the one wind's wave spectrum, summed from eight analytic waves (5 cm to 6.5 m), shared by the water's vertex stage (the height, near the eye) and its fragment stage (the slope, the normal).
// Needs wind.glsl before it (WIND_DIR, windGust) and the frame block (uWind, uRain, uT...).
// The spectrum: a wave of wavelength L carries a slope amplitude A(U) up to the wind's fetch-limited peak, past which it fades (a wind of U m/s has grown waves of about 0.09 U^2 m);
// short waves are saturated, so every octave carries about the same slope. U is the wind's speed in m/s (the frame's uWind is windCurve of it: U = 33 uWind^1.25), made rougher in the gusts' patches.
// Each wave is as long as it is resolved: a wave the pixel's footprint cannot see is taken out of the slope and its variance is returned in `roughness`, for the roughness of the reflection (Toksvig's idea,
// analytic here: a sine of slope amplitude s is shown by resolved(L, f), f the footprint along its direction, and the rest of its s^2/2 variance is what the pixel cannot see).
// The waves run downwind, at the deep-water speed with surface tension (w^2 = g k + 7.4e-5 k^3), crests sharpened (exp(sin - 1), the sine's rms kept) and troughs flattened, their directions spread within about 55 degrees
// of the wind (within 30 degrees: crossing trains at a wide angle make a lattice of diamonds), none the mirror of another (mirrored pairs interfere into a regular lattice of crests) and their phases unrelated (irrational ratios of length, so nothing repeats). 
// Near the eye the simulation (landfall/water) makes the three longest waves, which the banks reflect and the current carries: here they are only the water outside its window (`longer` is their share),
// and the two shorter ones the water makes (0.37 to 0.75 m) are the detail the simulation's texels are too coarse for; the finer three (down to 4 cm) are left to the ripples and to the roughness `roughness` tells the reflection.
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

uniform float uDetail; // the governor's one detail bias, 1 (the footprint as it is) up to about 3: the water's bands are filtered by the footprint times it (governor.ts)

// the wind's speed over the water here, m/s (0: a mirror): the frame's wind, a little of the rain's, and the gusts' patches (`gust`, 0 to 1) roughening it
float seaSpeed(float gust) {
  float U = max(33.0 * pow(max(uWind, 0.0), 1.25), 5.0 * uRain);
  return U * mix(0.55, 1.45, gust);
}

// the slope (xy) and height (z, metres) of the waves at p (metres) at time t, in wind U, as far as the pixel's footprint (its steps dx and dy on the water, metres) resolves them:
// a wave is judged by the footprint along its own direction (a wave running along the view, at a grazing angle, is far thinner on the screen than one running across it).
// `longer` (0 to 1) is how much of the three longest waves is made (the simulation makes them where it reaches). roughness: the slope variance of the waves it cannot resolve
vec3 windWaves(vec2 p, float t, float U, vec2 fx, vec2 fy, float longer, out float roughness) {
  roughness = 0.0;
  float A = (0.035 + 0.0045 * U) * (1.0 + 0.025 * U) * smoothstep(0.3, 1.5, U); // (a gale's waves are much steeper than a breeze's)
  if (A <= 0.0) return vec3(0.0);
  float Lp = 0.09 * U * U + 1e-3;
  vec2 wd = WIND_DIR, wq = vec2(-wd.y, wd.x);
  vec2 sl = vec2(0.0);
  float h = 0.0;
  const int nW = 5; // the finest three waves (down to 4 cm) are the ripples' and the roughness's, never made here
  for (int i = 0; i < 8; i++) {
    float L = WL[i];
    float x = L / (1.6 * Lp);
    float s = A / (1.0 + x * x * x) * WT[i]; // short waves carry less slope (the spectrum's tilt: the capillary ripples are gentle)
    float s2 = 0.5 * s * s;
    vec2 d = wd * WC[i].x + wq * WC[i].y;
    float att = resolved(L, abs(dot(d, fx)) + abs(dot(d, fy))); // the share of the wave the footprint along its own direction shows (resolved.glsl)
    dropped(roughness, s2, i >= nW ? 0.0 : att);
    if (i >= nW || att <= 0.0) continue;
    if (i < 3) { att *= longer; if (att <= 0.0) continue; }
    float k = 6.2832 / L;
    float ph = wavePhase(i, d, p, t);
    if (i < 3) att *= 0.35 + 1.3 * windN(p * (0.3 / L) + float(i) * 7.3 + 0.05 * t); // the waves come in groups, not in rows (a wave's height varies across the water, mean one)
    float e = exp(sin(ph) - 1.0);
    float sa = s * att * 2.155;
    sl += d * (sa * cos(ph) * e);
    h += sa / k * (e - 0.466);
  }
  return vec3(sl, h);
}

// the height of the waves at a vertex of the water's mesh (metres): the long waves only, the ones its rings resolve (`cell` is the ring's cell, metres), faded out far from the eye
float waterRise(vec2 xz, float cell, float depth) {
  float fade = 1.0 - smoothstep(100.0, 220.0, cell * 28.0);
  if ((uWind <= 0.0 && uRain <= 0.0) || fade <= 0.0) return 0.0; // (most of the mesh is far: nothing is made there)
  float g = uWind > 0.0 ? windGust(xz, vec2(1.0)) : 0.5;
  float U = seaSpeed(g);
  if (U < 0.5) return 0.0;
  float roughness;
  vec2 fx = vec2(1.1 * cell, 0.0), fy = vec2(0.0, 1.1 * cell);
  return windWaves(xz, uT, U, fx, fy, 1.0, roughness).z * fade * smoothstep(0.0, 0.6, depth); // (the banks hold the water back: no rise where it is shallow)
}
