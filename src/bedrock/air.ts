// Bedrock's air: the numbers of the sky and the light at an hour, a date and a latitude, from Landfall's own sky math
// (src/landfall/sky/*, frozen: the sun's place by date and latitude, the moon, the weather, the light and the night's
// glow). The GPU draws them (bedrock.wgsl); nothing here is redone.
import { DEFAULT_MOON_MAGNIFICATION, sunShape, TRUE_SUN_DISC } from '../landfall/sky/sky/celestial.ts';
import { skyStateOf } from '../landfall/sky/skystate.ts';
import { lightAt } from '../landfall/sky/sun.ts';

/** the v8 weather, as Landfall's scene.ts has it until the scene text carries it (fair-weather cumulus, light wind, 300 km of sight) */
const WEATHER = {
  clouds: { cumulus: 0.28 },
  windSpeed: 33 * 0.3 ** 1.25,
  windFrom: 81.5,
  windGust: 0.75,
  visibility: 300,
};
/** the sun looks as large as the moon (scene.ts SKY) */
const SUN_MAGNIFICATION = DEFAULT_MOON_MAGNIFICATION;
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** compass bearing (degrees from north) and elevation (radians) to the sky's axes: x east, y up, z north */
const skyAxes = (elevation: number, bearing: number): [number, number, number] => {
  const b = (bearing * Math.PI) / 180;
  return [Math.cos(elevation) * Math.sin(b), Math.sin(elevation), Math.cos(elevation) * Math.cos(b)];
};

export interface When {
  /** hours of the day, local mean solar time */
  time: number;
  /** an ISO date */
  date: string;
  /** latitude, degrees */
  lat: number;
}

/** the address's `time=HH:MM` (or hours as a number), `date=YYYY-MM-DD` and `lat=`; a word given wrongly is said, never guessed */
export function whenOfAddress(words: URLSearchParams, now = new Date()): { when: When; mistakes: string[] } {
  const mistakes: string[] = [];
  const when: When = {
    time: now.getHours() + now.getMinutes() / 60,
    date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
    lat: 40,
  };
  const t = words.get('time');
  if (t !== null) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(t);
    const hours = m ? Number(m[1]) + Number(m[2]) / 60 : Number(t);
    if (t.trim() !== '' && Number.isFinite(hours) && hours >= 0 && hours < 24) when.time = hours;
    else mistakes.push(`the address says time=${t}, which is not HH:MM or hours from 0 to 24; the clock's now is used`);
  }
  const d = words.get('date');
  if (d !== null) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) when.date = d;
    else mistakes.push(`the address says date=${d}, which is not YYYY-MM-DD; today is used`);
  }
  const l = words.get('lat');
  if (l !== null) {
    const n = Number(l);
    if (l.trim() !== '' && Number.isFinite(n) && n >= -90 && n <= 90) when.lat = n;
    else mistakes.push(`the address says lat=${l}, which is not degrees from -90 to 90; ${when.lat} is used`);
  }
  return { when, mistakes };
}

/** the light's direction in the land's axes, and what bedrock.wgsl's uniforms hold from `light` on (rows of four) */
export function airOf(when: When): { sun: Float32Array; rows: Float32Array } {
  const s = skyStateOf({ weather: WEATHER, magnification: { sun: SUN_MAGNIFICATION } }, when.time, when.date, when.lat);
  const l = lightAt(s);
  const se = Math.sin(s.sunElevation);
  const dayF = smooth(-0.17, 0.14, se);
  const starF = 1 - smooth(-0.22, -0.08, se);
  const sunsetF = smooth(0.35, 0.02, Math.abs(se));
  const gloom = Math.min(1, Math.max(0, Math.max(s.rain, s.snow * 0.5, s.wind * 0.7)));
  const [core] = sunShape(TRUE_SUN_DISC * s.sunMagnification) as [number, number, number];
  const sun = skyAxes(s.sunElevation, s.sunBearing);
  const moon = skyAxes(s.moonElevation, s.moonBearing);
  // the moon's light on the sky: its phase's share, up over the horizon, less the eclipse (scene.ts, the sky's moonSeen)
  const lit = (1 - (moon[0] * sun[0] + moon[1] * sun[1] + moon[2] * sun[2])) / 2;
  const shown = 2.6 * lit * smooth(-0.02, 0.02, moon[1]) * (1 - Math.min(1, Math.max(0, s.moonEclipse)));
  const H = s.horizon;
  const eq = (i: number): number[] => [H[3 * i] ?? 0, H[3 * i + 1] ?? 0, H[3 * i + 2] ?? 0, 0];
  const rows = [
    [...l.sun, s.extinction],
    [...l.glow, l.night],
    [l.exposure, s.cloudCover, gloom, s.celestial.bortle],
    [dayF, starF, sunsetF, s.celestial.milkyWay],
    [...sun, core],
    [...moon, s.moonRadius],
    [shown, 0.97 * shown, 0.9 * shown, 0],
    eq(0),
    eq(1),
    eq(2),
    [0, 0, 0, 0], // the clock, which the frame sets
  ];
  return { sun: Float32Array.from([...l.dir, 0]), rows: Float32Array.from(rows.flat()) };
}
