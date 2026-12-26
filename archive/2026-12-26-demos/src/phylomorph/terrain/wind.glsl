// The scene's one wind, read by everything that moves in it: the blades and the land's grass (meadow.glsl's meadowBend), the water's ripples and flecks (water.frag.glsl), the rain's lean (particles.vert.glsl).
// Its direction is the way the clouds drift: the sky's planeUV adds its wind to x and a seventh of it to z, so in the sky's axes the clouds move toward -x and a little -z, and the sky's z runs
// against the world's (sky/shadow.glsl: d = (x, -z)), so in the world they move toward -x and a little +z. Its strength is the frame's uWind, 0 to 1.
const vec2 WIND_DIR = vec2(-0.989, 0.148);
float windH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float windN(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(windH(i), windH(i + vec2(1, 0)), f.x), mix(windH(i + vec2(0, 1)), windH(i + vec2(1)), f.x), f.y); }
// the direction at a place: WIND_DIR veering by at most about 23 degrees, slowly, over hundreds of metres
vec2 windDir(vec2 xz) {
  float veer = 0.8 * (windN(xz * 0.008 + 0.01 * uT) - 0.5);
  float cv = cos(veer), sv = sin(veer);
  return vec2(WIND_DIR.x * cv - WIND_DIR.y * sv, WIND_DIR.x * sv + WIND_DIR.y * cv);
}
// the gusts at a place (0 to 1, mean one half; the same at a place for everything the wind moves): waves travelling downwind at a speed that grows with uWind, 16 m along the wind and 55 m across it, with ripples of 2 m on them.
// `fw` is the pixel's footprint on the ground in metres along x and z (fwidth of the place; 0 for a blade). It is filtered per axis: a gust averages to its mean only where the
// pixel spans it along the wind or across it, so a gust band running across a grazing view stays seen far out (a pixel's long axis there is tens of metres along the view).
// The gusts are laid out along the wind's mean direction, WIND_DIR: windDir veers by place, and measuring a wave along a direction that turns with place, hundreds of metres out, swirled it into marbling.
// The veer turns what the gusts push (meadowBend), not the gusts' own shape.
// one size of gust: `size` m along the wind, `across` m across it, travelling at `speed` times the wind's, seeded by `k`; averaged to its mean (0.5) as the pixel's footprint spans it along or across
float windOctave(float a, float c, float fa, float fc, float size, float across, float speed, float ph, float k) {
  float v = windN(vec2(a - speed * ph, c * size / across) / size + k);
  return mix(0.5, v, (1.0 - smoothstep(0.5, 1.0, fa / size)) * (1.0 - smoothstep(0.5, 1.0, fc / across)));
}
// The gusts at three sizes (Shawn: ripples at every scale, the large bands quieter, more local): 16 m (the broad waves, weakest), 6 m and 2 m, each shown as far as the footprint resolves it, so far out
// only the broad ones are left, faintly; the sum is stretched back to the contrast one size had.
float windGust(vec2 xz, vec2 fw) {
  vec2 wd = WIND_DIR, wc = vec2(-wd.y, wd.x);
  float fa = dot(abs(wd), fw), fc = dot(abs(wc), fw); // the footprint along the wind and across it
  float a = dot(xz, wd), c = dot(xz, wc), ph = (1.5 + 6.0 * uWind) * uT;
  float g = 0.3 * windOctave(a, c, fa, fc, 16.0, 40.0, 1.0, ph, 0.0) + 0.4 * windOctave(a, c, fa, fc, 6.0, 12.0, 1.1, ph, 3.0) + 0.3 * windOctave(a, c, fa, fc, 2.2, 4.4, 1.2, ph, 5.0);
  return clamp(0.5 + 1.35 * (g - 0.5), 0.0, 1.0);
}
// the gusts at the two larger sizes only (16 m and 6 m, the same contrast): for what a pixel need not see finely (the water's roughness), a third cheaper
float windGustCoarse(vec2 xz, vec2 fw) {
  vec2 wd = WIND_DIR, wc = vec2(-wd.y, wd.x);
  float fa = dot(abs(wd), fw), fc = dot(abs(wc), fw);
  float a = dot(xz, wd), c = dot(xz, wc), ph = (1.5 + 6.0 * uWind) * uT;
  float g = (0.3 * windOctave(a, c, fa, fc, 16.0, 40.0, 1.0, ph, 0.0) + 0.4 * windOctave(a, c, fa, fc, 6.0, 12.0, 1.1, ph, 3.0)) / 0.7;
  return clamp(0.5 + 1.35 * (g - 0.5), 0.0, 1.0);
}
