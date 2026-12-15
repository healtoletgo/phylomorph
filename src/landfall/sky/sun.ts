// Vendored from Terrain's sun.ts (Terrain's sky, ported unchanged so Landfall owns its sky;
// since 2026-12-15 the only copy: Terrain's pages import it).
// The light of the sky's state: the sun's (or moon's) direction and colour,
// from the same resolved state the sky draws (skystate.ts),
// weather included (cloud, rain, snow and wind dim it, as they dim the sky's own sun).
// The ambient light (sky, ground, horizon) is the sky's own (sky.ts).
import { celestialLights } from './sky/lights.ts';
import type { SkyState } from './skystate.ts';

const RAD = Math.PI / 180;

export type Light = {
  dir: [number, number, number];
  sun: [number, number, number];
};

/**
 * the unit direction of a body in the land's axes: x east, y up, -Z north (the one place the sky's compass bearing
 * meets the land's axes)
 */
const direction = (elevation: number, azimuth: number): [number, number, number] => {
  const c = Math.cos(elevation);
  return [c * Math.sin(azimuth), Math.sin(elevation), -c * Math.cos(azimuth)];
};

/**
 * the light of the state: direction toward the key light, a little above the horizon so the shadow march ends;
 * colour linear
 */
export function lightAt(s: SkyState): Light {
  const ls = celestialLights(
    { ...s, sunAzimuth: s.sunBearing * RAD, moonAzimuth: s.moonBearing * RAD },
    { yaw: 0, pitch: 0, fov: 1 },
    1,
  );
  // biome-ignore lint/suspicious/noExplicitAny: the library's light table, read by its own key
  const key = ls.key ? (ls as Record<string, any>)[ls.key] : null;
  const d = key ? direction(key.elevation, key.azimuth) : [0, 1, 0];
  const v = [d[0] as number, Math.max(d[1] as number, 0.03), d[2] as number];
  const l = Math.hypot(v[0] as number, v[1] as number, v[2] as number);
  return {
    dir: [(v[0] as number) / l, (v[1] as number) / l, (v[2] as number) / l],
    sun: key ? key.color.map((x: number) => x * key.intensity) : [0, 0, 0],
  };
}
