// Vendored from Terrain's journey.ts (Terrain's sky, ported unchanged so Landfall owns its sky;
// since 2026-12-15 the only copy: Terrain's pages import it).
// The journey: the whole solar system travels round a loop, a circle 100 light years across (radius 50)
// in the galactic plane, through the Sun; only the
// stars beyond shift (the Sun, the Moon, day and night stay). The loop's place is an angle in degrees, 0 to 360,
// 0 the Sun (home); the eye's offset is in the
// catalogue's frame (equatorial J2000, light years: x to the vernal equinox, z to the north pole). Pure:
// scripts/stars.ts reads it to find the stars the loop passes.

/** the loop's radius, light years */
export const RADIUS = 50;
/** the whole way round, light years */
export const AROUND = 2 * Math.PI * RADIUS;
/** how far round the loop an angle is, light years */
export const travelled = (deg: number) => (RADIUS * deg * Math.PI) / 180;

// the galactic plane's pole (north galactic pole, J2000: RA 192.859 deg, Dec +27.128 deg);
// the loop's centre lies PLANE_TURN round the plane from the
// plane's own first axis. 265 was found by scanning every direction:
// the loop then passes within 5 light years of Alpha Centauri, Sirius, Procyon, Altair and Ruchbah.
const POLE: [number, number, number] = (() => {
  const ra = (192.85948 * Math.PI) / 180;
  const dec = (27.12825 * Math.PI) / 180;
  return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
})();
const PLANE_TURN = (265 * Math.PI) / 180;
type V = [number, number, number];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const E1 = unit(cross(POLE, [0, 0, 1]));
const E2 = cross(POLE, E1);
/** the direction from the Sun to the loop's centre */
const TOWARD: V = [0, 1, 2].map(
  (i) => (E1[i] as number) * Math.cos(PLANE_TURN) + (E2[i] as number) * Math.sin(PLANE_TURN),
) as V;
const ALONG = cross(POLE, TOWARD);

/** the eye's offset from the Sun at `deg` round the loop, light years */
export const eyeAt = (deg: number): V => {
  const t = (deg * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  return [0, 1, 2].map((i) => RADIUS * ((TOWARD[i] as number) * (1 - c) - (ALONG[i] as number) * s)) as V;
};
