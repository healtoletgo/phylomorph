// Vendored from Terrain's sky/parhelia.ts (Terrain's sky, ported unchanged so Landfall owns its sky; since 2026-12-15 the only copy: Terrain's pages import it).
// sundogs: where they stand, how bright.
// From takustaqu/atmosphere (MIT, see LICENSE): the model verbatim, only moved into a module. Left untyped on purpose (it is the library's own arithmetic).
// @ts-nocheck


export function parhelionAzimuth(elevation, n = 1.31) {
  const s = Math.sin(elevation), c = Math.max(Math.cos(elevation), 1e-3);
  return 2 * Math.asin(Math.min(Math.sqrt(n * n - s * s) / c / 2, 1)) - Math.PI / 3;
}
export var ICE_RED = 1.307;
export var ICE_VIOLET = 1.317;
export function parheliaShape(elevation) {
  const c = Math.cos(elevation), red = parhelionAzimuth(elevation, ICE_RED);
  const t = Math.min(Math.max((0.7 - Math.sin(elevation)) / 0.35, 0), 1);
  return [red, (parhelionAzimuth(elevation, ICE_VIOLET) - red) * c + 0.01, (2 - t) * t, c];
}
export function plateNoise(u) {
  const hash = (i2) => {
    let h = Math.imul(i2 | 0, 2654435761);
    h ^= h >>> 15;
    h = Math.imul(h, 2246822519);
    h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  };
  const i = Math.floor(u), f2 = u - i, t = f2 * f2 * (3 - 2 * f2);
  return hash(i) + (hash(i + 1) - hash(i)) * t;
}
export var PLATE_EVO = 100;
export var PLATE_LO = 0.56;
export var PLATE_HI = 0.82;
export function parheliaPlates(s, evo) {
  const c = s.clouds;
  const u = evo / PLATE_EVO + s.hours * 0.37 + c.cirrus * 5.3 + c.cirrostratus * 7.1 + c.cirrocumulus * 9.7;
  const field = plateNoise(u) * 0.65 + plateNoise(u * 2.37 + 19.3) * 0.35;
  const side = (k) => {
    const t = Math.min(Math.max((field + (plateNoise(u * 1.9 + k) - 0.5) * 0.16 - PLATE_LO) / (PLATE_HI - PLATE_LO), 0), 1);
    return Math.max(t * t * (3 - 2 * t), Math.min(Math.max(s.icePlates, 0), 1));
  };
  return [side(53), side(90)];
}
export function parheliaAmounts(s, evo) {
  const bright = parheliaShape(s.sunElevation)[2], [a, b] = parheliaPlates(s, evo);
  return [bright * a, bright * b];
}
