// Vendored from Terrain's sun.ts (Terrain's sky, ported unchanged so Landfall owns its sky;
// since 2026-12-15 the only copy: Terrain's pages import it).
// The light of the sky's state: the sun's (or moon's) direction and colour,
// from the same resolved state the sky draws (skystate.ts),
// weather included (cloud, rain, snow and wind dim it, as they dim the sky's own sun).
// The ambient light (sky, ground, horizon) is the sky's own (sky.ts).
import { celestialLights } from './sky/lights.ts';
import type { SkyState } from './skystate.ts';

const RAD = Math.PI / 180;

export type Light = {
  dir: [number, number, number];
  sun: [number, number, number];
  /** what the output multiplies by this moment (1 by day; where the eye is adapting to, not where it is) */
  exposure: number;
  /** the night's own light from overhead (linear): added to the sky's everywhere, zero by day, never zero at night */
  glow: [number, number, number];
  /** how far the eye sees by night, 0 to 1: its dark places lose their colour with it */
  night: number;
};

/**
 * the unit direction of a body in the land's axes: x east, y up, -Z north (the one place the sky's compass bearing
 * meets the land's axes)
 */
const direction = (elevation: number, azimuth: number): [number, number, number] => {
  const c = Math.cos(elevation);
  return [c * Math.sin(azimuth), Math.sin(elevation), -c * Math.cos(azimuth)];
};

const DISC = 0.27 * RAD; // the sun's and the moon's true angular radius
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * the light of the state: one directional light, the sun and the moon summed by their intensities (the sky model's
 * own, zero for a body under its horizon), so it moves continuously through dusk and has no switch. The direction is
 * the true one of the sum; the radiance of each colour channel is the length of the sum of that channel's
 * intensity-weighted directions, which is exact for diffuse light on any face that sees both bodies. A sky with no
 * light has radiance 0 (dark), and its direction is the sun's. Colour linear.
 */
export function lightAt(s: SkyState): Light {
  const ls = celestialLights(
    { ...s, sunAzimuth: s.sunBearing * RAD, moonAzimuth: s.moonBearing * RAD },
    { yaw: 0, pitch: 0, fov: 1 },
    1,
  );
  // the direct light is the body's own visible share: its disc over the horizon (the library's intensity ramp gave
  // about 0.3 at -1 degree, which lit the land and sea after sunset); weather dims it as the library says. The sun is
  // drawn many times its true width, so it lights until the last of the drawn disc is down. It dims all the way down
  // from SUN_DIMS, as the air before it thickens, and the moon's light comes as the dusk goes (MOON_COMES): the one
  // gives way to the other while both are faint, so the light never jumps from the sun's place to the moon's
  const under = [DISC * s.sunMagnification, DISC];
  const ramp = [smooth(-0.06, 0.06, Math.sin(s.sunElevation)), smooth(-0.03, 0.03, Math.sin(s.moonElevation))];
  const height = Math.sin(s.sunElevation);
  const share = [smooth(-(under[0] as number), SUN_DIMS, height), smooth(...MOON_COMES, -height)];
  // Low sunlight catches the ridges and the seed heads in peach, easing back to daylight by 23 degrees.
  const amber = 1 - smooth(0.05, 0.39, height);
  const sunlight = [1 + 0.26 * amber, 1 + 0.035 * amber, 1 - 0.21 * amber];
  const bodies = [ls.sun, ls.moon].map((b, n) => ({
    d: direction(b.elevation, b.azimuth),
    i:
      ((b.intensity as number) / Math.max(ramp[n] as number, 1e-6)) *
      (n === 1 ? smooth(-(under[1] as number), MOON_DIMS, Math.sin(b.elevation)) : 1) *
      (share[n] as number),
    c: (b.color as number[]).map((x, k) => x * ((n === 1 ? MOONLIGHT : sunlight)[k] as number)),
  }));
  const sum = (f: (b: (typeof bodies)[number]) => number[]): number[] =>
    [0, 1, 2].map((k) => bodies.reduce((a, b) => a + (f(b)[k] as number), 0));
  const v = sum((b) => b.d.map((x) => x * b.i));
  const l = Math.hypot(v[0] as number, v[1] as number, v[2] as number);
  const dir = (l > 1e-9 ? v.map((x) => x / l) : (bodies[0] as (typeof bodies)[number]).d) as [number, number, number];
  const radiance = [0, 1, 2].map((ch) =>
    Math.hypot(...[0, 1, 2].map((k) => bodies.reduce((a, b) => a + b.i * (b.c[ch] as number) * (b.d[k] as number), 0))),
  ) as [number, number, number];
  // the eye's adaptation, from the sky's own day factor (lights.ts): the night is read up to EXPOSURE_NIGHT times
  const day = smooth(-0.17, 0.14, Math.sin(s.sunElevation));
  // starlight through what the clouds leave open, over a floor no weather takes away
  const night = 1 - day;
  const open = night * (NIGHT_FLOOR + (1 - NIGHT_FLOOR) * (1 - s.cloudCover));
  const glow = NIGHT_GLOW.map((x) => x * open) as [number, number, number];
  return { dir, sun: radiance, exposure: EXPOSURE_NIGHT + (1 - EXPOSURE_NIGHT) * day, glow, night };
}

/** the sine of the sun's height under which its light on the land dims toward nothing at its setting (7 degrees) */
const SUN_DIMS = 0.122;
/** the same of the moon's height, at its rising and its setting (4 degrees) */
const MOON_DIMS = 0.07;
/** the sines of the sun's depth under the horizon from which the moon lights the land, and where it does in full */
const MOON_COMES = [0, 0.14] as const;
/** the most the eye's adaptation reads the night up by (the day is 1) */
const EXPOSURE_NIGHT = 1.4;
// The night is lit as a film lights it (Shawn, 2026-12-15): always visible, cool, the moon clearly brighter than the
// stars, and never black.
/** the clear, moonless night's light from overhead, linear */
const NIGHT_GLOW = [0.09, 0.135, 0.22] as const;
/** the share of it that is left under a full overcast */
const NIGHT_FLOOR = 0.7;
/** what the moon's light on the land is multiplied by: brighter than the sky library's, and cool */
const MOONLIGHT = [2.25, 2.68, 3.21] as const;
