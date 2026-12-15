// The one wind: a velocity (m/s) at a place, for everything the air moves (the grass, the water, later the clouds).
// Its numbers come from the frame block's `wind` row (set from the weather by `windRow`), never from GLSL constants:
//   x the mean speed (m/s); y, z the direction it blows toward (a unit vector in world x, z);
//   w the gust amount, 0 to 1: the share of the mean speed the gusts swing, so the speed runs from
//   (1 - w) to (1 + w) times the mean.
// A gust is frozen turbulence carried by the wind: noise sampled at xz - U t, so it travels downwind at the
// wind's speed.
// Each octave is as far as the footprint resolves it; `unresolved` is the share of the gusts' swing it dropped (0 all
// resolved, 1 none), for a reader to add to its roughness or its volume. A reader's response (a lean, a catspaw
// threshold, a fetch) stays in the reader; this function knows no reader.
// The hash is the one value-noise copy (vnoise); a stream of its own comes with the one hash (backlog 1, item 2).

/** The frame block's `wind` row: the mean speed (m/s), the direction it blows toward, and the gust amount.
 * `fromDeg` is the bearing the wind comes from, clockwise from north, north being -z and east +x. */
export function windRow(speed: number, fromDeg: number, gust: number): [number, number, number, number] {
  if (!(speed >= 0) || !Number.isFinite(speed)) throw new Error(`wind: the speed must be 0 or more m/s, got ${speed}`);
  if (!(gust >= 0 && gust <= 1)) throw new Error(`wind: the gust amount must be 0 to 1, got ${gust}`);
  const b = (fromDeg * Math.PI) / 180;
  return [speed, -Math.sin(b), Math.cos(b), gust];
}

export const WIND = /* glsl */ `
#define uT fr_origin.w
#define WIND_DIR fr_wind.yz   // the mean wind's direction (unit, toward), in world x, z
float vhash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(vhash(i), vhash(i + vec2(1, 0)), f.x), mix(vhash(i + vec2(0, 1)), vhash(i + vec2(1)), f.x), f.y);
}
// one gust octave at size metres along the wind and across metres across it, carried by carry metres, as far as fp
// resolves it; the share of its weight it drops is added to lost
float windOctave(float a, float c, float fp, float size, float across, float carry, float k, float weight,
                 inout float lost) {
  float v = vnoise(vec2(a - carry, c * size / across) / size + k);
  float share = (1.0 - smoothstep(0.5, 1.0, fp / size)) * (1.0 - smoothstep(0.5, 1.0, fp / across));
  lost += weight * (1.0 - share);
  return weight * mix(0.5, v, share);
}
vec2 wind(vec2 xz, float above, float footprint, out float unresolved) {
  float U = fr_wind.x, amount = fr_wind.w;
  vec2 wd = WIND_DIR;
  float veer = 0.8 * (vnoise(xz * 0.008 + 0.01 * uT) - 0.5);
  float cv = cos(veer), sv = sin(veer);
  vec2 dir = vec2(wd.x * cv - wd.y * sv, wd.x * sv + wd.y * cv);
  vec2 wc = vec2(-wd.y, wd.x);
  float a = dot(xz, wd), c = dot(xz, wc), carry = U * uT;
  unresolved = 0.0;
  float g = windOctave(a, c, footprint, 16.0, 40.0, carry, 0.0, 0.3, unresolved)
          + windOctave(a, c, footprint, 6.0, 12.0, carry, 3.0, 0.4, unresolved)
          + windOctave(a, c, footprint, 2.2, 4.4, carry, 5.0, 0.3, unresolved);
  g = clamp(0.5 + 1.35 * (g - 0.5), 0.0, 1.0);
  vec2 v = dir * (U * (1.0 - amount + 2.0 * amount * g));
  // FEATURES: terms of the lowered world.wind (a vortex, a source, a region's scale, a fade with the height
  // above) add to v here
  return v;
}
`;
