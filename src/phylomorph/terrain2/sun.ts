// The light of a time of day: the sun's (or moon's) direction and colour from the sky library's own functions, without its renderer.
// The ambient light (sky, ground, horizon) is the sky's own (sky.ts).
import * as A from './sky/atmosphere.js';
import { skyWeather } from './weather.ts';

export type Light = {
  dir: [number, number, number];
  sun: [number, number, number];
};

/** the light at `hours` (of the day): direction toward the key light in the land's axes (-Z north), colour linear */
export function lightAt(hours: number, sky?: { weather?: unknown }): Light {
  const ls = A.celestialLights(
    A.resolveConditions({ time: hours, weather: skyWeather(sky, hours) }),
    A.DEFAULT_CAMERA,
    1,
  );
  const key = ls.key ? ls[ls.key] : null;
  const d = key ? key.direction : [0, 1, 0];
  const v = [d[0], Math.max(d[1], 0.03), -d[2]]; // the library's +Z is north; a little above the horizon so the shadow march ends
  const l = Math.hypot(v[0] as number, v[1] as number, v[2] as number);
  return {
    dir: [(v[0] as number) / l, (v[1] as number) / l, (v[2] as number) / l],
    sun: key ? key.color.map((x: number) => x * key.intensity) : [0, 0, 0],
  };
}
