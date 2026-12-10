// The sky's one state, in our words and units.
// Resolved ONCE when the config's sky or time changes (`set`), and there at once (a slider moves the sky as it moves); `step` drifts the
// clouds by the frame's clock. The sun's light (sun.ts) and the sky's drawing (sky.ts) both read `current`.
// Units: hours of the day; elevation above the horizon in radians, bearing a compass bearing in degrees (north 0, east 90);
// every amount 0..1 (rain and snow by terrain/'s curve of mm/h, wind of m/s, haze of the visibility).
import { CELESTIAL_PRESETS as CELESTIAL, resolveCelestial } from './sky/celestial.ts';
import { nominalSolarPosition } from './sky/ephemeris.ts';
import { resolveWeather, WEATHER_PRESETS as WEATHER } from './sky/weather.ts';

// biome-ignore lint/suspicious/noExplicitAny: the presets are the library's tables, read by name
export const WEATHER_PRESETS: Record<string, any> = WEATHER;
// biome-ignore lint/suspicious/noExplicitAny: as above
export const CELESTIAL_PRESETS: Record<string, any> = CELESTIAL;
const DEG = 180 / Math.PI;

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
  moonEclipse: number;
  cloudCover: number;
  clouds: Record<Genus, number>; // a mix of the cloud genera
  features: { anvil: number; velum: number; lenticular: number; distance: number; softness: number };
  rain: number; // amounts 0..1 from mm/h, the log curve (0.2 a few flakes, 2 steady, 20 heavy, 100 a blizzard)
  snow: number;
  visibility: number; // metres: how far one sees
  wind: number;
  thunder: number;
  haze: number;
  icePlates: number;
  contrails: number;
  /** the seed's independent streams, one per phenomenon: lightning, meteors, stars (0 0 0 for seed 0: the sky as it was) */
  streams: [number, number, number];
  celestial: { bortle: number; milkyWay: number; meteors: number; radiant: [number, number] | null; aurora: number };
};

export type Weather = string | Record<string, unknown> | undefined;
/** moon: its age, 0 new, 0.25 first quarter, 0.5 full (the default), 0.75 last quarter, 1 new again */
export type SkyConfig =
  | { weather?: Weather; celestial?: unknown; contrails?: unknown; rays?: number; moon?: number }
  | undefined;

const WIND_START = 41.7; // where the clouds' drift and evolution begin (arbitrary: off the origin)
const EVO_START = 7.3;
const RAINBOW_TRACE_MM = 2.5;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** terrain/'s SKY_DEFAULT.celestial: a dark site with a little aurora and meteors; a config's own values lay over it */
const CELESTIAL_DEFAULT = { bortle: 2, meteors: 3000, radiant: null, aurora: 0.5 };
const celestialOf = (c: unknown) =>
  c === undefined ? CELESTIAL_DEFAULT : typeof c === 'string' || c === null ? c : { ...CELESTIAL_DEFAULT, ...c };

/** the sky for a config and an hour. As terrain/: the clouds are of dry weather (the sky is drawn dry), rain and snow are the weather's own */
export function resolve(sky: SkyConfig, hours: number): SkyState {
  const preset = typeof sky?.weather === 'string' ? WEATHER_PRESETS[sky.weather] : sky?.weather;
  const h = ((hours % 24) + 24) % 24;
  const sun = nominalSolarPosition(h);
  // as terrain/: dry, but with the sun up and rain falling a trace of rain (the least that shows the whole bow; the sky's drawing adds it to the light too). For 7d.3
  const bow = preset && preset['precipitationType'] !== 'snow' && preset['precipitation'] > 0.05 && sun.elevation > 0;
  const dry = preset ? { ...preset, precipitation: bow ? RAINBOW_TRACE_MM : 0 } : sky?.weather;
  const w = resolveWeather(dry ?? 'clear');
  const p = (preset ?? {}) as Partial<Record<string, number | string>>;
  const amount = Math.log10(1 + Number(p['precipitation'] ?? 0)) / Math.log10(101);
  const snowy = p['precipitationType'] === 'snow';
  // the moon trails the sun by its age (a whole turn a month): new with the sun, first quarter highest at sunset, full opposite. Lit from
  // where the sun is, so its phase follows from the two places; the fraction lit is for the moonlight
  const age = (((sky?.moon ?? 0.5) % 1) + 1) % 1;
  const moon = { ...nominalSolarPosition(h - age * 24), phase: (1 - Math.cos(2 * Math.PI * age)) / 2 };
  const c = sky?.contrails;
  return {
    hours: h,
    sunElevation: sun.elevation,
    sunBearing: sun.azimuth * DEG,
    moonElevation: moon.elevation,
    moonBearing: moon.azimuth * DEG,
    moonPhase: moon.phase,
    moonEclipse: 0,
    cloudCover: w.cloudCover,
    clouds: w.clouds,
    features: w.features,
    rain: snowy ? 0 : amount,
    snow: snowy ? amount : 0,
    visibility: Number(p['visibility'] ?? 30) * 1000,
    wind: w.wind,
    thunder: w.thunder,
    haze: w.haze,
    icePlates: w.icePlates,
    contrails: typeof c === 'number' ? clamp01(c) : c ? 1 : 0,
    streams: [0, 0, 0],
    celestial: resolveCelestial(celestialOf(sky?.celestial)) as SkyState['celestial'],
  };
}

/** the shorter way round a turn of `period` */
const turn = (d: number, period: number) => ((((d + period / 2) % period) + period) % period) - period / 2;

/** stream `k` of `seed`: a number 0..9999 of its own, so the phenomena never move together (0 for seed 0) */
export const stream = (seed: number, k: number) =>
  seed ? (Math.imul(seed ^ Math.imul(k, 0x9e3779b1), 0x85ebca6b) >>> 0) % 9973 : 0;

export function createSkyState() {
  let target = resolve(undefined, 12);
  const current: SkyState = structuredClone(target);
  let first = true;
  let wind = WIND_START; // integrated, so the clouds never jump when the weather changes
  let evolution = EVO_START;
  let dirty = true; // the state has moved since the cube was drawn

  /** a new config or time: resolved here, once, and there at once */
  let seedNow = 0;
  function set(sky: SkyConfig, hours: number, seed = 0) {
    target = resolve(sky, hours);
    target.streams = [stream(seed, 1), stream(seed, 2), stream(seed, 3)];
    if (seed !== seedNow) {
      // the clouds: where their drift and their shapes' change begin, the seed's own stream
      wind += (stream(seed, 4) - stream(seedNow, 4)) * 0.37;
      evolution += (stream(seed, 5) - stream(seedNow, 5)) * 0.11;
      seedNow = seed;
    }
    const hoursMoved = turn(target.hours - current.hours, 24); // signed: back in time, the clouds go back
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
