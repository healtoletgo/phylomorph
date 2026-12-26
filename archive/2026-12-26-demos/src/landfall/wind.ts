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
// The hash is hash.ts's: the gusts and the veer each draw from their own stream of the world's number (`fr_world.x`).
// Time stays exact for hours: the gusts' carry (the wind's speed times t, in each octave's cells) and the veer's
// drift come from the CPU in double precision as a whole number of cells and a
// fraction (`gustRows`), the whole cells shifting the lattice, so a gust's place never loses bits as t grows and
// nothing jumps.

import { HASH } from './hash.ts';

/** The frame block's `wind` row: the mean speed (m/s), the direction it blows toward, and the gust amount.
 * `fromDeg` is the bearing the wind comes from, clockwise from north, north being -z and east +x. */
/** The gusts' octaves: size along the wind (m), and across it, the lattice offset k, the weight (the GLSL below holds
 * the same numbers). */
export const GUSTS = [
  { size: 21, across: 44, k: 0, weight: 0.48 },
  { size: 6, across: 12, k: 3, weight: 0.34 },
  { size: 2.2, across: 4.4, k: 5, weight: 0.18 },
] as const;
/** The frame block's `gustInt` and `gustFrac` rows at time t (s): for each octave and then the veer's drift (0.01 t
 * cells), the whole cells and the fraction of how far it has been carried. */
export function gustRows(t: number, speed: number): { whole: number[]; frac: number[] } {
  const carried = [...GUSTS.map((g) => (speed * t) / g.size), 0.01 * t];
  const whole = carried.map((c) => Math.floor(c));
  return { whole, frac: carried.map((c, i) => c - (whole[i] ?? 0)) };
}

export function windRow(speed: number, fromDeg: number, gust: number): [number, number, number, number] {
  if (!(speed >= 0) || !Number.isFinite(speed)) throw new Error(`wind: the speed must be 0 or more m/s, got ${speed}`);
  if (!(gust >= 0 && gust <= 1)) throw new Error(`wind: the gust amount must be 0 to 1, got ${gust}`);
  const b = (fromDeg * Math.PI) / 180;
  return [speed, -Math.sin(b), Math.cos(b), gust];
}

export const WIND = /* glsl */ `${HASH}
#define uT fr_origin.w
#define WORLD uint(fr_world.x)   // the world's number: the wind's and the water's streams are its
#define WIND_DIR fr_wind.yz   // the mean wind's direction (unit, toward), in world x, z
// one gust octave at size metres along the wind and across metres across it, carried by (ci whole cells + cf) of its
// own cells, as far as fp
// resolves it; the share of its weight it drops is added to lost
float windOctave(float a, float c, float fp, float size, float across, int ci, float cf, float k, float weight,
                 uint stream, inout float lost) {
  float v = vnoiseS(vec2(a / size + k - cf, c / across + k), streamSalt(WORLD, stream), ivec2(-ci, 0));
  float share = (1.0 - smoothstep(0.5, 1.0, fp / size)) * (1.0 - smoothstep(0.5, 1.0, fp / across));
  lost += weight * (1.0 - share);
  return weight * mix(0.5, v, share);
}
vec2 wind(vec2 xz, float above, float footprint, out float unresolved) {
  float U = fr_wind.x, amount = fr_wind.w;
  vec2 wd = WIND_DIR;
  uint veerSalt = streamSalt(WORLD, S_WIND_VEER);
  float veer = 0.8 * (vnoiseS(xz * 0.008 + fr_gustFrac.w, veerSalt, ivec2(int(fr_gustInt.w))) - 0.5);
  float cv = cos(veer), sv = sin(veer);
  vec2 dir = vec2(wd.x * cv - wd.y * sv, wd.x * sv + wd.y * cv);
  vec2 wc = vec2(-wd.y, wd.x);
  float a = dot(xz, wd), c = dot(xz, wc);
  unresolved = 0.0;
  float g = windOctave(a, c, footprint, 21.0, 44.0, int(fr_gustInt.x), fr_gustFrac.x, 0.0, 0.48,
                       S_WIND_GUST_A, unresolved)
          + windOctave(a, c, footprint, 6.0, 12.0, int(fr_gustInt.y), fr_gustFrac.y, 3.0, 0.34,
                       S_WIND_GUST_B, unresolved)
          + windOctave(a, c, footprint, 2.2, 4.4, int(fr_gustInt.z), fr_gustFrac.z, 5.0, 0.18,
                       S_WIND_GUST_C, unresolved);
  g = clamp(0.5 + 1.35 * (g - 0.5), 0.0, 1.0);
  vec2 v = dir * (U * (1.0 - amount + 2.0 * amount * g));
  // FEATURES: terms of the lowered world.wind (a vortex, a source, a region's scale, a fade with the height
  // above) add to v here
  return v;
}
`;
