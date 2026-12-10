// The weather as the land and water read it: terrain/'s numbers from the config's weather (the sky itself is drawn dry).
// visibility (m) for the haze law; fogK per metre (haze, rain, snow over FOG_M); thunder for the flashes; rain and snow as an amount 0..1 from mm/h
// (log curve: 0.2 a few flakes, 2 steady, 20 heavy, 100 a blizzard). All of it the sky's one state (skystate.ts).
import type { SkyState } from './skystate.ts';

const FOG_M = 1500; // metres: the length the weather's fog extinction is counted over

export type Weather = {
  vis: number;
  fogK: number;
  thunder: number;
  rain: number;
  snow: number;
};

/** what the land and water read of the sky's state (fog comes and goes with the weather) */
export function weatherOf(s: SkyState): Weather {
  return {
    vis: s.visibility,
    fogK: (s.haze * 8 + s.rain * 2 + s.snow * 4) / FOG_M,
    thunder: s.thunder,
    rain: s.rain,
    snow: s.snow,
  };
}

/** what a frame reads of the sky and the weather: the sky's own (clock, wind, rain, cover, bortle, milkyWay, starF, day, sunVis, the seed's lightning and star streams) and the weather's (visibility, fog, thunder, rain and snow amounts) */
export type Wx = Record<
  | 't'
  | 'wind'
  | 'rain'
  | 'cover'
  | 'bortle'
  | 'milkyWay'
  | 'starF'
  | 'day'
  | 'sunVis'
  | 'vis'
  | 'fogK'
  | 'thunder'
  | 'pRain'
  | 'pSnow'
  | 'seedLight' // the seed's lightning and star streams, as the sky's
  | 'seedStars',
  number
>;
