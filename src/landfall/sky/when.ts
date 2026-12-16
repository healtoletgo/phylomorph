// Vendored from Terrain's when.ts (Terrain's sky, ported unchanged so Landfall owns its sky;
// since 2026-12-15 the only copy: Terrain's pages import it).
// When and where: a day (ISO 'YYYY-MM-DD', years from -10000 to 10000 and beyond),
// the hour (local mean solar time at longitude 0, taken as UT) and a latitude
// give the sun, the moon and the stars' turn, all from one sidereal time, so they always agree.
// The sun and the moon are the sky library's Meeus
// series (sky/ephemeris.ts), their ecliptic longitudes taken to the equator of the date;
// the stars are J2000 and precessed to the date.
import { lunarEclipse, lunarEcliptic, obliquityOfDate, solarEcliptic } from './sky/ephemeris.ts';

const RAD = Math.PI / 180;
const DAY = 86400000;
export const DEFAULT_DATE = '2026-03-21';

/** the day number (days since 1970-01-01) of an ISO date; null if it is not one */
export function dayNumber(iso: string): number | null {
  const m = /^([+-]?\d{4,6})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const d = new Date(0);
  d.setUTCFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const n = d.getTime() / DAY;
  return Number.isFinite(n) ? Math.round(n) : null;
}

/** the ISO date of a day number: four digits for years 0 to 9999, else a sign and six */
export function isoOf(day: number): string {
  const d = new Date(Math.round(day) * DAY);
  const y = d.getUTCFullYear();
  const yy =
    y >= 0 && y <= 9999 ? String(y).padStart(4, '0') : `${y < 0 ? '-' : '+'}${String(Math.abs(y)).padStart(6, '0')}`;
  return `${yy}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

/**
 * the three rows (east, up, north) taking an equatorial direction (of the date) to the horizon,
 * for a sidereal time and latitude (radians)
 */
function horizonRows(lst: number, lat: number): number[] {
  const c = Math.cos(lst);
  const s = Math.sin(lst);
  const cp = Math.cos(lat);
  const sp = Math.sin(lat);
  return [-s, c, 0, cp * c, cp * s, sp, -sp * c, -sp * s, cp];
}

/** IAU 1976 precession from J2000 to `t` centuries after it (Lieske angles): the matrix, row by row */
function precession(t: number): number[] {
  const AS = RAD / 3600;
  const zeta = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t ** 3) * AS;
  const z = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t ** 3) * AS;
  const th = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t ** 3) * AS;
  const [cz, sz, cZ, sZ, ct, st] = [
    Math.cos(zeta),
    Math.sin(zeta),
    Math.cos(z),
    Math.sin(z),
    Math.cos(th),
    Math.sin(th),
  ] as [number, number, number, number, number, number];
  return [
    cz * ct * cZ - sz * sZ,
    -sz * ct * cZ - cz * sZ,
    -st * cZ,
    cz * ct * sZ + sz * cZ,
    -sz * ct * sZ + cz * cZ,
    -st * sZ,
    cz * st,
    -sz * st,
    ct,
  ];
}

const mul = (a: number[], b: number[]) =>
  [0, 1, 2].flatMap((i) =>
    [0, 1, 2].map(
      (j) =>
        (a[3 * i] ?? 0) * (b[j] ?? 0) + (a[3 * i + 1] ?? 0) * (b[3 + j] ?? 0) + (a[3 * i + 2] ?? 0) * (b[6 + j] ?? 0),
    ),
  );

const MOON_RADIUS_KM = 1737.4; // the mean radius (IAU)

export type Heaven = {
  sun: { elevation: number; bearing: number };
  moon: {
    elevation: number;
    bearing: number;
    phase: number;
    age: number;
    eclipse: number;
    /** its angular radius, radians, from its distance */
    radius: number;
    /**
     * the direction (east, up, north) of the moon's north pole, the way the ecliptic's pole lies:
     * the face turns with it as the sky does
     */
    pole: [number, number, number];
  };
  /**
   * the rows (east, up, north) taking a J2000 equatorial direction to the horizon:
   * precession and the sidereal turn in one
   */
  stars: number[];
};

/** Greenwich mean sidereal time, radians, at `d` UT days since J2000: the local one, at longitude 0 */
const siderealAt = (d: number) => {
  const T = d / 36525;
  return (280.46061837 + 360.98564736629 * d + 0.000387933 * T * T) * RAD;
};
/** the sun's right ascension and declination, radians, at a moment */
function sunPlace(when: Date): { ra: number; dec: number } {
  const eps = obliquityOfDate(when);
  const sl = solarEcliptic(when).longitude;
  return { ra: Math.atan2(Math.cos(eps) * Math.sin(sl), Math.cos(sl)), dec: Math.asin(Math.sin(eps) * Math.sin(sl)) };
}
/** how high the sun stands, degrees, at `hours` of a day number and a latitude in degrees: as `heaven` has it */
export function sunElevation(day: number, hours: number, lat: number): number {
  const { ra, dec } = sunPlace(new Date((day + hours / 24) * DAY));
  const turn = siderealAt(day + hours / 24 - 10957.5) - ra;
  const up = Math.sin(lat * RAD) * Math.sin(dec) + Math.cos(lat * RAD) * Math.cos(dec) * Math.cos(turn);
  return Math.asin(Math.min(1, Math.max(-1, up))) / RAD;
}

/**
 * the heavens at `hours` of the day `date` and latitude `lat` (degrees):
 * elevations in radians, bearings in degrees (north 0, east 90)
 */
export function heaven(date: string, hours: number, lat: number): Heaven {
  const day = dayNumber(date);
  if (day === null) throw new Error(`the date ${JSON.stringify(date)} is not an ISO date (YYYY-MM-DD)`);
  const when = new Date((day + hours / 24) * DAY);
  const d = day + hours / 24 - 10957.5; // UT days since J2000
  const T = d / 36525;
  const lst = siderealAt(d);
  const H = horizonRows(lst, lat * RAD);
  const eps = obliquityOfDate(when);
  const place = (ra: number, dec: number) => {
    const v = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
    const row = (i: number) =>
      (H[3 * i] ?? 0) * (v[0] ?? 0) + (H[3 * i + 1] ?? 0) * (v[1] ?? 0) + (H[3 * i + 2] ?? 0) * (v[2] ?? 0);
    return {
      elevation: Math.asin(Math.min(1, Math.max(-1, row(1)))),
      bearing: (Math.atan2(row(0), row(2)) / RAD + 360) % 360,
      v: [row(0), row(1), row(2)] as [number, number, number],
    };
  };
  const sl = solarEcliptic(when).longitude;
  const at = sunPlace(when);
  const sun = place(at.ra, at.dec);
  const { longitude: ml, latitude: mb, distance: md } = lunarEcliptic(when);
  const moon = place(
    Math.atan2(Math.sin(ml) * Math.cos(eps) - Math.tan(mb) * Math.sin(eps), Math.cos(ml)),
    Math.asin(Math.sin(mb) * Math.cos(eps) + Math.cos(mb) * Math.sin(eps) * Math.sin(ml)),
  );
  // the moon's axis stands within 1.5 degrees of the ecliptic's pole (right ascension 270,
  // declination 90 less the obliquity)
  const pole = place(-Math.PI / 2, Math.PI / 2 - eps).v;
  const cosE = sun.v[0] * moon.v[0] + sun.v[1] * moon.v[1] + sun.v[2] * moon.v[2];
  return {
    sun,
    moon: {
      elevation: moon.elevation,
      bearing: moon.bearing,
      phase: (1 - cosE) / 2,
      age: ((((ml - sl) / (2 * Math.PI)) % 1) + 1) % 1, // 0 new, 0.25 first quarter, 0.5 full
      eclipse: lunarEclipse(when).umbra,
      radius: Math.asin(MOON_RADIUS_KM / md),
      pole,
    },
    stars: mul(H, precession(T)),
  };
}
