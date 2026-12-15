// Vendored from Terrain's skystate.ts (Terrain's sky, ported unchanged so Landfall owns its sky;
// since 2026-12-15 the only copy: Terrain's pages import it).
// The sky's one state, in our words and units.
// Resolved ONCE when the config's sky or time changes (`set`), and there at once (a slider moves the sky as it moves);
// `step` drifts the
// clouds by the frame's clock. The sun's light (sun.ts) and the sky's drawing (sky.ts) both read `current`.
// Units: hours of the day; elevation above the horizon in radians, bearing a compass bearing in degrees (north 0,
// east 90);
// every amount 0..1 (rain and snow by the first terrain page's curve of mm/h, wind of m/s, haze of the visibility).
import { wrapBy } from './math.ts';
import {
  CELESTIAL_PRESETS as CELESTIAL,
  DEFAULT_MOON_MAGNIFICATION,
  DEFAULT_SUN_MAGNIFICATION,
  resolveCelestial,
} from './sky/celestial.ts';
import { resolveWeather, WEATHER_PRESETS as WEATHER } from './sky/weather.ts';
import { DEFAULT_DATE, heaven } from './when.ts';

/**
 * how far one sees, as a config writes it: kilometres (a number above 0), or the word `infinity` (one sees forever:
 * the air takes nothing)
 */
export type Visibility = number | typeof INFINITY;
export const INFINITY = 'infinity';
/** the greatest finite visibility (km), the slider's last stop before infinity */
export const LAST_FINITE_KM = 300;
/**
 * Koschmieder: the contrast left at the visibility is 2%, so the air's extinction a metre is 3.912 over it (0 for
 * infinity); a value that is neither a number above 0 nor `infinity` is a fault, said
 */
export function extinctionOf(v: unknown): number {
  if (v === undefined || v === INFINITY) return 0;
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return 3.912 / (v * 1000);
  throw new Error(`the visibility (${JSON.stringify(v)}) is not a number of km above 0 or the word ${INFINITY}`);
}
/** the weather a sky gets when it names none: Clear */
export const DEFAULT_WEATHER = 'clear';
// the presets are the library's tables, read by name (Clear sees forever;
// the library's own says 45 km)
// biome-ignore lint/suspicious/noExplicitAny: the reason is in the comment above
export const WEATHER_PRESETS: Record<string, any> = {
  ...WEATHER,
  clear: { ...WEATHER.clear, visibility: INFINITY },
};
// biome-ignore lint/suspicious/noExplicitAny: as above
export const CELESTIAL_PRESETS: Record<string, any> = CELESTIAL;

export type Genus =
  | 'cirrus'
  | 'cirrostratus'
  | 'cirrocumulus'
  | 'altostratus'
  | 'altocumulus'
  | 'nimbostratus'
  | 'stratus'
  | 'stratocumulus'
  | 'cumulus'
  | 'cumulonimbus';

export type SkyState = {
  hours: number;
  sunElevation: number;
  sunBearing: number;
  moonElevation: number;
  moonBearing: number;
  moonPhase: number;
  /** 0 new, 0.25 first quarter, 0.5 full */
  moonAge: number;
  moonEclipse: number;
  /** its angular radius (radians) and the direction of its north pole (east, up, north) */
  moonRadius: number;
  moonPole: [number, number, number];
  /** the sun's drawn size, in times its true size */
  sunMagnification: number;
  cloudCover: number;
  clouds: Record<Genus, number>; // a mix of the cloud genera
  features: { anvil: number; velum: number; lenticular: number; distance: number; softness: number };
  rain: number; // amounts 0..1 from mm/h, the log curve (0.2 a few flakes, 2 steady, 20 heavy, 100 a blizzard)
  snow: number;
  extinction: number; // the air's, a metre (from the visibility alone; 0 sees forever)
  wind: number;
  thunder: number;
  haze: number;
  icePlates: number;
  contrails: number;
  /** the seed's independent streams, one per phenomenon: lightning, meteors (0 0 for seed 0: the sky as it was) */
  streams: [number, number];
  /**
   * the rows (east, up, north) taking a J2000 equatorial direction to the horizon:
   * the stars' place, for the date, hour and latitude
   */
  horizon: number[];
  celestial: { bortle: number; milkyWay: number; meteors: number; radiant: [number, number] | null; aurora: number };
};

export type Weather = string | Record<string, unknown> | undefined;
export type SkyConfig =
  | {
      weather?: Weather;
      celestial?: unknown;
      contrails?: unknown;
      rays?: number;
      magnification?: { sun?: number; moon?: number };
    }
  | undefined;

const WIND_START = 41.7; // where the clouds' drift and evolution begin (arbitrary: off the origin)
const EVO_START = 7.3;
const RAINBOW_TRACE_MM = 2.5;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * the first terrain page's SKY_DEFAULT.celestial: a dark site with a little aurora and meteors;
 * a config's own values lay over it
 */
export const CELESTIAL_DEFAULT = { bortle: 2, meteors: 3000, radiant: null, aurora: 0.5 };
const celestialOf = (c: unknown) =>
  c === undefined ? CELESTIAL_DEFAULT : typeof c === 'string' || c === null ? c : { ...CELESTIAL_DEFAULT, ...c };

/**
 * the sun's drawn size for the size it should look: its blown-out edge shows wider than its disc, and more by day than
 * low down, where the air dims it (the same dimming as pass/sun.glsl's `low`). Measured against the moon's disc
 */
const glare = (elevation: number): number => {
  const t = clamp01((0.14 - Math.sin(elevation)) / 0.16);
  const low = t * t * (3 - 2 * t);
  return GLARE_DAY + (GLARE_LOW - GLARE_DAY) * low;
};
const GLARE_DAY = 0.44;
const GLARE_LOW = 0.7;

/**
 * the sky for a config and an hour. As the first terrain page: the clouds are of dry weather (the sky is drawn dry),
 * rain and snow are the weather's own
 */
export function skyStateOf(sky: SkyConfig, hours: number, date = DEFAULT_DATE, lat = 40): SkyState {
  const named = sky?.weather ?? DEFAULT_WEATHER;
  const preset = typeof named === 'string' ? WEATHER_PRESETS[named] : named;
  const h = ((hours % 24) + 24) % 24;
  const sky3 = heaven(date, h, lat);
  const sun = sky3.sun;
  // as the first terrain page: dry, but with the sun up and rain falling a trace of rain (the least that shows the
  // whole bow; the sky's drawing adds it to the light too). For 7d.3
  const bow = preset && preset['precipitationType'] !== 'snow' && preset['precipitation'] > 0.05 && sun.elevation > 0;
  const dry = preset ? { ...preset, precipitation: bow ? RAINBOW_TRACE_MM : 0 } : named;
  const w = resolveWeather(dry);
  const p = (preset ?? {}) as Partial<Record<string, number | string>>;
  const amount = Math.log10(1 + Number(p['precipitation'] ?? 0)) / Math.log10(101);
  const snowy = p['precipitationType'] === 'snow';
  // the moon is where the ephemeris puts it; lit from where the sun is, so its phase follows from the two places
  const moon = sky3.moon;
  const c = sky?.contrails;
  return {
    hours: h,
    sunElevation: sun.elevation,
    sunBearing: sun.bearing,
    moonElevation: moon.elevation,
    moonBearing: moon.bearing,
    moonPhase: moon.phase,
    moonAge: moon.age,
    moonEclipse: moon.eclipse,
    moonRadius: moon.radius * (sky?.magnification?.moon ?? DEFAULT_MOON_MAGNIFICATION),
    sunMagnification: (sky?.magnification?.sun ?? DEFAULT_SUN_MAGNIFICATION) * glare(sun.elevation),
    moonPole: moon.pole,
    horizon: sky3.stars,
    cloudCover: w.cloudCover,
    clouds: w.clouds,
    features: w.features,
    rain: snowy ? 0 : amount,
    snow: snowy ? amount : 0,
    extinction: extinctionOf(p['visibility']),
    wind: w.wind,
    thunder: w.thunder,
    haze: w.haze,
    icePlates: w.icePlates,
    contrails: typeof c === 'number' ? clamp01(c) : c ? 1 : 0,
    streams: [0, 0],
    celestial: resolveCelestial(celestialOf(sky?.celestial)) as SkyState['celestial'],
  };
}

/** stream `k` of `seed`: a number 0..9999 of its own, so the phenomena never move together (0 for seed 0) */
export const stream = (seed: number, k: number) =>
  seed ? (Math.imul(seed ^ Math.imul(k, 0x9e3779b1), 0x85ebca6b) >>> 0) % 9973 : 0;

export function createSkyState() {
  let target = skyStateOf(undefined, 12);
  const current: SkyState = structuredClone(target);
  let first = true;
  let wind = WIND_START; // integrated, so the clouds never jump when the weather changes
  let evolution = EVO_START;
  let dirty = true; // the state has moved since the cube was drawn

  /** a new config or time: resolved here, once, and there at once */
  let seedNow = 0;
  function set(sky: SkyConfig, hours: number, seed = 0, date = DEFAULT_DATE, lat = 40) {
    target = skyStateOf(sky, hours, date, lat);
    target.streams = [stream(seed, 1), stream(seed, 2)];
    if (seed !== seedNow) {
      // the clouds: where their drift and their shapes' change begin, the seed's own stream
      wind += (stream(seed, 4) - stream(seedNow, 4)) * 0.37;
      evolution += (stream(seed, 5) - stream(seedNow, 5)) * 0.11;
      seedNow = seed;
    }
    const hoursMoved = wrapBy(target.hours - current.hours, 24); // signed: back in time, the clouds go back
    if (!first) {
      wind += hoursMoved * 0.25; // a scrubbed hour moves the clouds along, and back as the hour goes back
      evolution += hoursMoved * 0.06;
    }
    first = false;
    Object.assign(current, structuredClone(target)); // at once: a slider moves the sky as it moves
    dirty = true;
  }

  /** the clouds drift by `dt` seconds of the frame's clock */
  function step(dt: number) {
    wind += (6e-3 + current.wind * 0.22) * dt;
    evolution += (0.07 + current.wind * 0.09) * dt;
  }

  return {
    current,
    set,
    step,
    /** the clouds' integrated drift and shape evolution, for the sky's drawing */
    get drift() {
      return { wind, evolution };
    },
    /** true once if the state has moved since last asked */
    moved(): boolean {
      const d = dirty;
      dirty = false;
      return d;
    },
    /** asks for the next `moved` to say yes */
    touch() {
      dirty = true;
    },
  };
}
