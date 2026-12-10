// The sampler's precision is what carries vnoise's interpolation, not the
// texel's: at the default lowp a filtered fetch comes back in ~1/128 steps and
// every cloud edge terraces. The texels themselves are only 8-bit endpoints.
uniform sampler2D u_noise;   // the baked value-noise lattice — see noise.ts
#define NOISE_FETCH(uv) texture(u_noise, (uv))
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return NOISE_FETCH((i + f + 0.5) * NOISE_INV).r;
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec2(17.3, 9.1);
    a *= 0.5;
  }
  return v;
}
float fbm4(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec2(17.3, 9.1);
    a *= 0.5;
  }
  return v;
}
// two octaves, for modulators that only need broad unevenness cheaply
float fbm2(vec2 p) {
  return vnoise(p) * 0.667 + vnoise(p * 2.03 + vec2(17.3, 9.1)) * 0.333;
}
// fbm (the sum itself exactly fbm's), and in b its three coarsest octaves alone,
// the third at twice its weight, so a fold has a little relief in it
float fbmCoarse(vec2 p, out float b) {
  float v = 0.0, a = 0.5;
  b = 0.0;
  for (int i = 0; i < 5; i++) {
    float n = vnoise(p);
    v += a * n;
    if (i == 1) b = v;
    if (i == 2) b += 2.0 * a * n;
    p = p * 2.03 + vec2(17.3, 9.1);
    a *= 0.5;
  }
  return v;
}
