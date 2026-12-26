// Vendored from Terrain's sky/celestial.ts (Terrain's sky, ported unchanged so Landfall owns its sky; since 2026-12-15 the only copy: Terrain's pages import it).
// the stars catalogue presets (Bortle, Milky Way, meteors), the sun disc shape.
// From takustaqu/atmosphere (MIT, see LICENSE): the model verbatim, only moved into a module. Left untyped on purpose (it is the library's own arithmetic).
// @ts-nocheck


export var PERSEUS = [48 * Math.PI / 180, 58 * Math.PI / 180]; // radiant: right ascension, declination (radians, J2000)
export var GEMINI = [112 * Math.PI / 180, 33 * Math.PI / 180];
export var CELESTIAL_PRESETS = {
  "dark-sky": { label: "Dark sky", bortle: 2, milkyWay: 1, meteors: 5, radiant: null, aurora: 0 },
  rural: { label: "Rural", bortle: 4, milkyWay: 0.45, meteors: 5, radiant: null, aurora: 0 },
  suburban: { label: "Suburban", bortle: 6, milkyWay: 0, meteors: 0, radiant: null, aurora: 0 },
  city: { label: "City", bortle: 8, milkyWay: 0, meteors: 0, radiant: null, aurora: 0 },
  perseids: { label: "Perseids", bortle: 3, milkyWay: 0.75, meteors: 100, radiant: PERSEUS, aurora: 0 },
  geminids: { label: "Geminids", bortle: 3, milkyWay: 0.75, meteors: 150, radiant: GEMINI, aurora: 0 },
  // a dark northern site on an active night: the Milky Way dimmed by the glow
  aurora: { label: "Aurora", bortle: 2, milkyWay: 0.55, meteors: 5, radiant: null, aurora: 0.8 }
};
export var DEFAULT_CELESTIAL = {
  bortle: 6,
  milkyWay: 0,
  meteors: 0,
  radiant: null,
  aurora: 0
};
export function milkyWayFromBortle(bortle) {
  return Math.min(1, Math.max(0, (5.5 - bortle) / 3.5));
}
export function toCelestial(c) {
  return {
    bortle: c.bortle,
    milkyWay: c.milkyWay,
    meteors: c.meteors,
    radiant: c.radiant ? [c.radiant[0], c.radiant[1]] : null,
    aurora: c.aurora
  };
}
export var clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export function resolveCelestial(input) {
  if (input == null) return toCelestial(DEFAULT_CELESTIAL);
  if (typeof input === "string") {
    return toCelestial(CELESTIAL_PRESETS[input] ?? DEFAULT_CELESTIAL);
  }
  const base = input.id ? CELESTIAL_PRESETS[input.id] ?? DEFAULT_CELESTIAL : DEFAULT_CELESTIAL;
  const bortle = clamp(input.bortle ?? base.bortle, 1, 9);
  return toCelestial({
    bortle,
    // Only derive when the caller neither named a preset nor gave a value —
    // a preset's Milky Way is an authored choice and shouldn't be overwritten
    milkyWay: clamp(
      input.milkyWay ?? (input.id ? base.milkyWay : milkyWayFromBortle(bortle)),
      0,
      1
    ),
    meteors: Math.max(0, input.meteors ?? base.meteors),
    radiant: input.radiant !== void 0 ? input.radiant : base.radiant,
    aurora: clamp(input.aurora ?? base.aurora, 0, 1)
  });
}

export var CORE_FALLOFF = 900;
export var SEA_FALLOFF = 400;
export var CORE_GAIN = 2.2;
export var CORONA_LIMB = 0.035;
export var DEFAULT_SUN_DISC = 2 * Math.sqrt(Math.log(CORE_GAIN) / CORE_FALLOFF) * 180 / Math.PI;
/** the sun's true angular diameter (degrees), at its mean distance */
export var TRUE_SUN_DISC = 0.5334;
/** how many times the true size the sun is drawn by default (Shawn, 2026-12-12: 3; the disc the shape was drawn at, DEFAULT_SUN_DISC, is about 6.4) */
export var DEFAULT_SUN_MAGNIFICATION = 3;
/** the moon's default magnification: the original disc, radius about 0.046 rad */
export var DEFAULT_MOON_MAGNIFICATION = 10;
export function sunShape(disc) {
  const r = DEFAULT_SUN_DISC / disc;
  return [CORE_FALLOFF * r * r, SEA_FALLOFF * r * r, CORONA_LIMB / r];
}

