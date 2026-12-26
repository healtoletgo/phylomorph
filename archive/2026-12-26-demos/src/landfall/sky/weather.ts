// Vendored from Terrain's weather.ts (Terrain's sky, ported unchanged so Landfall owns its sky;
// since 2026-12-15 the only copy: Terrain's pages import it).
// The air as the land and water read it: the first terrain page's numbers from the config's weather (the sky itself is
// drawn dry).
// beta, the air's extinction a metre, for the haze law (from the visibility alone:
// rain and snow do not fog); thunder for the flashes; rain and snow as an amount 0..1 from mm/h
// (log curve: 0.2 a few flakes, 2 steady, 20 heavy, 100 a blizzard). All of it the sky's one state (skystate.ts).
import { smooth01 } from './math.ts';
import type { SkyState } from './skystate.ts';

/**
 * what a frame reads of the sky: the weather's (extinction, thunder, rain and snow amounts) and the sky's own (wind,
 * cover, bortle, milkyWay, starF, day, sunVis, the seed's lightning stream)
 */
export type Air = {
  beta: number;
  thunder: number;
  rain: number;
  snow: number;
  wind: number;
  cover: number;
  bortle: number;
  milkyWay: number;
  starF: number; // the star field's gate (deep night)
  day: number;
  sunVis: number;
  seedLight: number; // the seed's lightning stream
};

/** what the land and water read of the sky's state (the air is as clear as the visibility says) */
export function airOf(s: SkyState): Air {
  const se = Math.sin(s.sunElevation);
  return {
    beta: s.extinction,
    thunder: s.thunder,
    rain: s.rain,
    snow: s.snow,
    wind: s.wind,
    cover: s.cloudCover,
    bortle: s.celestial.bortle,
    milkyWay: s.celestial.milkyWay,
    starF: 1 - smooth01(-0.22, -0.08, se),
    day: smooth01(-0.17, 0.14, se),
    sunVis: 1 - smooth01(0.55, 0.95, s.cloudCover),
    seedLight: s.streams[0] as number,
  };
}
