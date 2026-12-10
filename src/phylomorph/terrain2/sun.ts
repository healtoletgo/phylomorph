// The light of a time of day: the sun's (or moon's) direction and colour from the sky library's own functions, without its renderer.
// Ambient (sky, ground, horizon) is a fixed neutral until the sky stage, dimmed by how far the sun is below the horizon.
import * as A from '../terrain/vendor/atmosphere/atmosphere.js';

export type Light = {
  dir: [number, number, number];
  sun: [number, number, number];
  sky: number[];
  gnd: number[];
  hor: number[];
};

const smooth01 = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** the light at `hours` (of the day): direction toward the key light in the land's axes (-Z north), colour linear */
export function lightAt(hours: number): Light {
  const ls = A.celestialLights(A.resolveConditions({ time: hours }), A.DEFAULT_CAMERA, 1);
  const key = ls.key ? ls[ls.key] : null;
  const d = key ? key.direction : [0, 1, 0];
  const v = [d[0], Math.max(d[1], 0.03), -d[2]]; // the library's +Z is north; a little above the horizon so the shadow march ends
  const l = Math.hypot(v[0] as number, v[1] as number, v[2] as number);
  const day = smooth01(-0.17, 0.14, ls.sun.direction[1]);
  const k = 0.02 + 0.98 * day;
  const dim = (c: number[]) => c.map((x) => x * k);
  return {
    dir: [(v[0] as number) / l, (v[1] as number) / l, (v[2] as number) / l],
    sun: key ? key.color.map((x: number) => x * key.intensity) : [0, 0, 0],
    sky: dim([0.35, 0.45, 0.6]),
    gnd: dim([0.1, 0.12, 0.15]),
    hor: dim([0.25, 0.62, 0.82]),
  };
}
