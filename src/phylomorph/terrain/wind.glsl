// The scene's one wind, read by everything that moves in it: the blades and the land's grass (meadow.glsl's meadowBend), the water's ripples and flecks (water.frag.glsl), the rain's lean (particles.vert.glsl).
// Its direction is the way the clouds drift (the sky's planeUV adds its wind to x and a seventh of it to z, so the clouds move toward -x and a little -z). Its strength is the frame's uWind, 0 to 1.
const vec2 WIND_DIR = vec2(-0.989, -0.148);
float windH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float windN(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(windH(i), windH(i + vec2(1, 0)), f.x), mix(windH(i + vec2(0, 1)), windH(i + vec2(1)), f.x), f.y); }
// the direction at a place: WIND_DIR veering by at most about 23 degrees, slowly, over hundreds of metres
vec2 windDir(vec2 xz) {
  float veer = 0.8 * (windN(xz * 0.008 + 0.01 * uT) - 0.5);
  float cv = cos(veer), sv = sin(veer);
  return vec2(WIND_DIR.x * cv - WIND_DIR.y * sv, WIND_DIR.x * sv + WIND_DIR.y * cv);
}
// the gusts at a place (0 to 1, mean one half; the same at a place for everything the wind moves): waves travelling downwind at a speed that grows with uWind, 16 m along the wind and 55 m across it, with ripples of 2 m on them.
// `fp` is the footprint in metres: a gust no wider than it averages to its mean, so far away nothing shimmers (0 for a blade).
float windGust(vec2 xz, float fp) {
  vec2 wd = windDir(xz), wc = vec2(-wd.y, wd.x);
  float a = dot(xz, wd), c = dot(xz, wc), ph = (1.5 + 6.0 * uWind) * uT;
  float g1 = mix(0.5, windN(vec2(a - ph, c * 0.29) / 16.0), 1.0 - smoothstep(0.5, 1.0, fp / 16.0));
  float g2 = mix(0.5, windN(vec2(a - 1.2 * ph, c * 0.31) / 2.2 + 5.0), 1.0 - smoothstep(0.5, 1.0, fp / 2.2));
  return 0.75 * g1 + 0.25 * g2;
}
