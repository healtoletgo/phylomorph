vec2 shaftGrain(float a, float y) {
  vec2 d = vec2(sin(a), cos(a));
  float sheets = vnoise(d * (12.0 + y * 1.6) + vec2(3.1, u_evo * 0.08));
  float streaks = vnoise(d * (38.0 + y * 2.6) + vec2(0.0, u_evo * 0.20)) * 0.65
                + vnoise(d * (83.0 + y * 4.5) + vec2(5.3, 1.7 - u_evo * 0.35)) * 0.35;
  return vec2(sheets, streaks);
}

// One wavelength's color, 400..700 nm in seven steps, each channel scaled so
// the seven sum to white: light spread evenly across them adds back up to
// the sunlight it came from
vec3 waveColor(int i) {
  if (i == 0) return vec3(0.30, 0.00, 0.55) / vec3(2.95, 2.10, 1.95);
  if (i == 1) return vec3(0.05, 0.10, 0.90) / vec3(2.95, 2.10, 1.95);
  if (i == 2) return vec3(0.00, 0.60, 0.45) / vec3(2.95, 2.10, 1.95);
  if (i == 3) return vec3(0.35, 0.90, 0.05) / vec3(2.95, 2.10, 1.95);
  if (i == 4) return vec3(1.00, 0.45, 0.00) / vec3(2.95, 2.10, 1.95);
  if (i == 5) return vec3(0.90, 0.05, 0.00) / vec3(2.95, 2.10, 1.95);
  return vec3(0.35, 0.00, 0.00) / vec3(2.95, 2.10, 1.95);
}
// The light the raindrops send back at angle a (degrees from the point
// opposite the sun). Each wavelength has its own bow, a little further out
// the redder it is, and every one of them is a bright edge with a tail of
// light toward the inside — so the colors are not bands laid side by side
// but bows overlapping, smeared by the half degree of the sun's disc, and
// inside the primary they add back up to a whitish glow. The secondary is the
// same turned over: wider, fainter, red on the inside, its tail outside
vec3 bowLight(float a) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 7; i++) {
    float f = float(i) / 6.0;                     // 0 violet .. 1 red
    float a1 = 40.4 + f * 2.0;                    // primary: 40.4° violet .. 42.4° red
    float d1 = a - a1;
    float p = exp(-d1 * d1 / 0.36) + (d1 < 0.0 ? 0.40 * exp(d1 / 2.5) : 0.0);
    float a2 = 53.6 - f * 3.2;                    // secondary: 50.4° red .. 53.6° violet
    float d2 = a - a2;
    float q = exp(-d2 * d2 / 0.50) + (d2 > 0.0 ? 0.25 * exp(-d2 / 2.5) : 0.0);
    c += waveColor(i) * (p + q * 0.40);
  }
  return c;
}
