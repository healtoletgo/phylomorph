// The weather as the land and water read it: terrain/'s numbers from the config's weather (the sky itself is drawn dry).
// visibility (m) for the haze law; fogK per metre (haze, rain, snow over FOG_M); thunder for the flashes; rain and snow as an amount 0..1 from mm/h
// (log curve: 0.2 a few flakes, 2 steady, 20 heavy, 100 a blizzard). The sky's eased state is the sky's own; this is the target the config asks for.
import * as A from './sky/atmosphere.js';

const RAINBOW_TRACE = 2.5; // as terrain/ and sky.ts: the sky is drawn dry but for a trace of rain with the sun up (it adds a little haze and nothing else we read)
const FOG_M = 1500; // metres: the length the weather's fog extinction is counted over

export type Weather = {
  vis: number;
  fogK: number;
  thunder: number;
  rain: number;
  snow: number;
};

/** the weather the sky is drawn with: dry, with the rainbow's trace when rain falls under a sun that is up */
export function skyWeather(sky: { weather?: unknown } | undefined, hours: number): Record<string, unknown> | undefined {
  const w = sky?.weather;
  const p = (typeof w === 'string' ? A.WEATHER_PRESETS[w] : w) as Record<string, unknown> | undefined;
  if (!p) return undefined;
  const dry = { ...p, precipitation: 0 };
  if (p['precipitationType'] === 'snow' || !(Number(p['precipitation']) > 0.05)) return dry;
  const sun = A.celestialLights(A.resolveConditions({ time: hours, weather: dry }), A.DEFAULT_CAMERA, 1).sun;
  return sun.direction[1] > 0 ? { ...dry, precipitation: RAINBOW_TRACE } : dry;
}

export function weatherOf(sky: { weather?: unknown } | undefined, hours: number): Weather {
  const w = sky?.weather;
  const p = ((typeof w === 'string' ? A.WEATHER_PRESETS[w] : w) ?? {}) as Partial<Record<string, number | string>>;
  const S = new A.StateAnimator(A.resolveConditions({ time: hours, weather: skyWeather(sky, hours) })).current;
  const amt = Math.log10(1 + Number(p['precipitation'] ?? 0)) / Math.log10(101);
  const snowy = p['precipitationType'] === 'snow';
  const rain = snowy ? 0 : amt;
  const snow = snowy ? amt : 0;
  return {
    vis: Number(p['visibility'] ?? 30) * 1000, // visibility alone sets how far one sees; precipitation only makes rain or snow
    fogK: (S.haze * 8 + S.rain * 2 + S.snow * 4) / FOG_M,
    thunder: S.thunder,
    rain,
    snow,
  };
}

/** what a frame reads of the sky and the weather: the sky's own (clock, wind, rain, cover, bortle, starF, day, sunVis) and the weather's (visibility, fog, thunder, rain and snow amounts) */
export type Wx = Record<
  | 't'
  | 'wind'
  | 'rain'
  | 'cover'
  | 'bortle'
  | 'starF'
  | 'day'
  | 'sunVis'
  | 'vis'
  | 'fogK'
  | 'thunder'
  | 'pRain'
  | 'pSnow',
  number
>;
