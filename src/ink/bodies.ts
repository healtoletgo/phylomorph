// Celestial bodies (design 14, bodies-in-the-sky): the sun, the moon and the Earth, each a sphere seen as a direction and an angular
// radius. One record, three verbs: place (where it is), draw (where and how big it is drawn), visible (the share of its disc a
// point sees). Sunset, a solar eclipse and a lunar eclipse are the one rule: the share of the disc left uncovered.
import { type MoonSky, sunTransmittance } from './air.ts';
import { MOON_MAP } from './moonmap.ts';

type V3 = [number, number, number];

/** (direction, angular radius in radians, radiance, albedo): the sun gives light (radiance, no albedo), the moon and the Earth only reflect it */
export interface CelestialBody {
  direction: V3;
  radius: number;
  radiance: number;
  albedo: number;
}

/** true angular radii, in radians: the sun 0.267 degrees, the moon 0.275 (near perigee: a little larger than the sun, so a central eclipse is total), the Earth seen from the moon 0.95 (asin of 6,371 over 384,400 km) */
export const SUN_RADIUS = 0.00465;
export const MOON_RADIUS = 0.0048;
export const EARTH_RADIUS_FROM_MOON = 0.01657;
/** a disc is drawn 3 degrees across (radius in radians), the sun's and the moon's alike */
export const DRAW_RADIUS = 0.02618;
/** the one draw magnification: drawn size over true size, about each disc's own centre; the overlaps are drawn in the same frame */
export const DRAW_K = DRAW_RADIUS / SUN_RADIUS;
/** the moon's age runs 0 (new) to 29.5 days; it moves 12.2 degrees a day against the sun; its path is tilted 5.1 degrees to the sun's */
export const SYNODIC_DAYS = 29.5;
export const MOON_DEGREES_A_DAY = 12.2;
export const MOON_TILT = 5.1;
/** the share of the sun's light that reaches an eclipsed moon through the ring of the Earth's air (a taste number, drawn against the lit face: the real one is about 1e-3) */
export const RING_SHARE = 0.12;
/** the moon's brightness and the Earth's reflected light on its dark side (drawn against the lit face; the real earthshine is about 1e-4 of the sun's light, far too faint to draw) */
export const EARTHSHINE = 3e-2;

const RAD = Math.PI / 180;
const dot = (a: readonly number[], b: readonly number[]): number =>
  (a[0] as number) * (b[0] as number) + (a[1] as number) * (b[1] as number) + (a[2] as number) * (b[2] as number);
const unit = (v: readonly number[]): V3 => {
  const l = Math.hypot(v[0] as number, v[1] as number, v[2] as number) || 1;
  return [(v[0] as number) / l, (v[1] as number) / l, (v[2] as number) / l];
};
const cross = (a: readonly number[], b: readonly number[]): V3 => [
  (a[1] as number) * (b[2] as number) - (a[2] as number) * (b[1] as number),
  (a[2] as number) * (b[0] as number) - (a[0] as number) * (b[2] as number),
  (a[0] as number) * (b[1] as number) - (a[1] as number) * (b[0] as number),
];
/** the angle between two unit directions */
export const between = (a: readonly number[], b: readonly number[]): number =>
  Math.acos(Math.max(-1, Math.min(1, dot(a, b))));

/** the sun as a body */
export const sunBody = (direction: V3): CelestialBody => ({ direction, radius: SUN_RADIUS, radiance: 1, albedo: 0 });
/** place: the moon, a body on the sun's path run back by its age, then tilted off the path by its latitude (degrees). `normal` is
 * the sun's path's axis (its motion turns about it): the moon is `age` days behind the sun. Age 0 sits on the sun, 14.77 opposite. */
export function placeMoon(sun: V3, normal: V3, age: number, latitude: number): CelestialBody {
  const n = unit(normal);
  const a = -age * MOON_DEGREES_A_DAY * RAD;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const k = cross(n, sun);
  const d = dot(n, sun);
  // Rodrigues' rotation of the sun about the path's axis
  const turned: V3 = [0, 1, 2].map(
    (i) => (sun[i] as number) * c + (k[i] as number) * s + (n[i] as number) * d * (1 - c),
  ) as V3;
  const L = latitude * RAD;
  const direction = unit([0, 1, 2].map((i) => (turned[i] as number) * Math.cos(L) + (n[i] as number) * Math.sin(L)));
  return { direction, radius: MOON_RADIUS, radiance: 0, albedo: 0.12 };
}

/** the area of two discs' overlap (radii r and R, centres d apart) */
function lens(r: number, R: number, d: number): number {
  if (d >= r + R) return 0;
  if (d <= Math.abs(r - R)) return Math.PI * Math.min(r, R) ** 2;
  const a = r * r * Math.acos((d * d + r * r - R * R) / (2 * d * r));
  const b = R * R * Math.acos((d * d + R * R - r * r) / (2 * d * R));
  return a + b - 0.5 * Math.sqrt((-d + r + R) * (d + r - R) * (d - r + R) * (d + r + R));
}
/** The share of a disc (radius r) that a disc (radius R), `d` away, leaves uncovered: 1 clear, 0 covered. GLSL twin in the sky shader. */
export const uncovered = (r: number, R: number, d: number): number => 1 - lens(r, R, d) / (Math.PI * r * r);

/** The Earth's air at its limb, at grazing, both ways: the sun's light that comes through the ring is red (normalised to its brightest channel, times RING_SHARE) */
export function ringLight(): V3 {
  const t = sunTransmittance(0, 0);
  const m = Math.max(t[0], t[1], t[2], 1e-12);
  return [0, 1, 2].map((i) => RING_SHARE * ((t[i] as number) / m) ** 2) as V3;
}

/**
 * visible: the share of `body`'s disc a point sees, as RGB, when `front` stands before it (`separation` between their centres as
 * that point sees them). The part of the disc left clear comes through white; the part under `front` comes through only as `through`
 * (the light the occluder's air lets round its limb: none for the moon, red for the Earth).
 * A solar eclipse is visible(sun, moon) from the land (a grey share); a lunar eclipse is visible(sun, Earth) from the moon (a red one).
 */
export function visible(body: CelestialBody, front: CelestialBody, separation: number, through: V3 = [0, 0, 0]): V3 {
  const clear = uncovered(body.radius, front.radius, separation);
  return [0, 1, 2].map((i) => clear + (1 - clear) * (through[i] as number)) as V3;
}

/** the share of the sun's disc the moon leaves clear, seen from the land (true sizes and separation) */
export const sunShareFrom = (sun: V3, moon: V3): number =>
  visible(sunBody(sun), { direction: moon, radius: MOON_RADIUS, radiance: 0, albedo: 0.12 }, between(sun, moon))[0];

/** the sun's light at the moon's centre: the Earth is the occluder, centred on the antisun, as the moon sees it; RGB */
export function sunShareAtMoon(sun: V3, moon: V3): V3 {
  const anti: V3 = [-sun[0], -sun[1], -sun[2]];
  const earth: CelestialBody = { direction: anti, radius: EARTH_RADIUS_FROM_MOON, radiance: 0, albedo: 0.3 };
  return visible(sunBody(sun), earth, between(anti, moon), ringLight());
}

/** the fraction of the moon's disc the sun lights: 0 new, 1 full */
export const litFraction = (sun: V3, moon: V3): number => (1 - dot(sun, moon)) / 2;

/** everything the light and the air need of the moon: its true direction, its lit fraction, the share of the sun left clear, and the
 * colour of the sun's light that reaches the moon (a lunar eclipse reddens it) */
export function moonSky(sun: V3, moon: V3): MoonSky {
  const at = sunShareAtMoon(sun, moon);
  const m = Math.max(at[0], at[1], at[2], 1e-12);
  return {
    dir: moon,
    lit: litFraction(sun, moon),
    sunShare: sunShareFrom(sun, moon),
    tint: [at[0] / m, at[1] / m, at[2] / m],
  };
}

/** draw: the moon's drawn direction. Discs are magnified about their own centres by DRAW_K, so a drawn overlap needs the drawn
 * separation: the true separation times DRAW_K near the sun, easing back to the true one by 10 degrees. */
const NEAR = 1 * RAD;
const FAR = 10 * RAD;
export function drawnMoon(sun: V3, moon: V3): V3 {
  const s = between(sun, moon);
  if (s < 1e-6) return moon;
  const t = Math.min(1, Math.max(0, (s - NEAR) / (FAR - NEAR)));
  const drawn = s < NEAR ? DRAW_K * s : s + (DRAW_K - 1) * NEAR * (1 - t * t * (3 - 2 * t));
  const side = unit([0, 1, 2].map((i) => (moon[i] as number) - (sun[i] as number) * dot(sun, moon)));
  const c = Math.cos(drawn);
  const sn = Math.sin(drawn);
  return [0, 1, 2].map((i) => (sun[i] as number) * c + (side[i] as number) * sn) as V3;
}

/** the moon's albedo map, loaded once (public domain: NASA SVS 4720; see ASSETS.md) */
let mapImage: HTMLImageElement | undefined;
export const moonMapReady = (): HTMLImageElement | undefined => mapImage;
export function loadMoonMap(): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((done) => {
    if (mapImage) return done(mapImage);
    const img = new Image();
    img.onload = () => {
      mapImage = img;
      done(img);
    };
    img.src = MOON_MAP;
  });
}
