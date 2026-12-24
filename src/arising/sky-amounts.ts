// The weather as the clouds' shaders take it, by Landfall's own reckoning (src/landfall/sky/sky/weather.ts): amounts, 0 to 1.
import { resolveWeather } from '../landfall/sky/sky/weather.ts';

/** `cumulus`: the share of the sky that is fair-weather cloud; `windSpeed` m/s; `visibility` km. What comes back: how much
 * cloud there is, how much of the sky it hides, the wind and the haze. */
export function amountsOf({ cumulus, windSpeed, visibility }: Record<'cumulus' | 'windSpeed' | 'visibility', number>) {
  const { clouds, cloudCover, wind, haze } = resolveWeather({ clouds: { cumulus }, windSpeed, visibility });
  return { cumulus: clouds.cumulus, cover: cloudCover, wind, haze } as Record<
    'cumulus' | 'cover' | 'wind' | 'haze',
    number
  >;
}
