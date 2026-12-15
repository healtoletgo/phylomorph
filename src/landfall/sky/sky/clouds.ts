// Vendored from Terrain's sky/clouds.ts (Terrain's sky, ported unchanged so Landfall owns its sky; since 2026-12-15 the only copy: Terrain's pages import it).
// cloud genera, the mix of them by weather.
// From takustaqu/atmosphere (MIT, see LICENSE): the model verbatim, only moved into a module. Left untyped on purpose (it is the library's own arithmetic).
// @ts-nocheck


export var CLOUD_GENERA = {
  cirrus: { label: "Cirrus", alias: "Mare's tail", abbr: "Ci", level: "high", form: "filament", opacity: 0.15 },
  cirrostratus: { label: "Cirrostratus", alias: "Veil cloud", abbr: "Cs", level: "high", form: "stratiform", opacity: 0.45 },
  cirrocumulus: { label: "Cirrocumulus", alias: "Mackerel sky", abbr: "Cc", level: "high", form: "granular", opacity: 0.25 },
  altostratus: { label: "Altostratus", alias: "Grey veil", abbr: "As", level: "mid", form: "stratiform", opacity: 0.9 },
  altocumulus: { label: "Altocumulus", alias: "Sheep cloud", abbr: "Ac", level: "mid", form: "granular", opacity: 0.45 },
  nimbostratus: { label: "Nimbostratus", alias: "Rain cloud", abbr: "Ns", level: "mid", form: "stratiform", opacity: 1 },
  stratus: { label: "Stratus", alias: "Fog cloud", abbr: "St", level: "low", form: "stratiform", opacity: 0.95 },
  stratocumulus: { label: "Stratocumulus", alias: "Roll cloud", abbr: "Sc", level: "low", form: "granular", opacity: 0.75 },
  cumulus: { label: "Cumulus", alias: "Cotton cloud", abbr: "Cu", level: "low", form: "convective", opacity: 0.4 },
  cumulonimbus: { label: "Cumulonimbus", alias: "Thunderhead", abbr: "Cb", level: "low", form: "convective", opacity: 0.28 }
};
export var CLOUD_GENERA_IDS = Object.keys(CLOUD_GENERA);
export var clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
export function ramp(x, a, b) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
export var DEFAULT_CB_DISTANCE = 0.65;
export var DEFAULT_CB_SOFTNESS = 0.6;
export function defaultCloudFeatures(cumulonimbus) {
  const cb = clamp01(cumulonimbus);
  return {
    anvil: ramp(cb, 0.68, 1),
    velum: ramp(cb, 0.22, 0.5) * (1 - ramp(cb, 0.68, 0.95)),
    // (nothing to do with the tower: wave clouds are the air's, and asked for)
    lenticular: 0,
    // how developed a storm is says nothing of where it stands
    distance: DEFAULT_CB_DISTANCE,
    softness: DEFAULT_CB_SOFTNESS
  };
}
export var NO_CLOUDS = {
  cirrus: 0,
  cirrostratus: 0,
  cirrocumulus: 0,
  altostratus: 0,
  altocumulus: 0,
  nimbostratus: 0,
  stratus: 0,
  stratocumulus: 0,
  cumulus: 0,
  cumulonimbus: 0
};
export function resolveClouds(input) {
  if (input == null) return { ...NO_CLOUDS };
  if (typeof input === "string") return { ...NO_CLOUDS, [input]: 1 };
  if (Array.isArray(input)) {
    const mix2 = { ...NO_CLOUDS };
    for (const g of input) mix2[g] = 1;
    return mix2;
  }
  const mix = { ...NO_CLOUDS };
  for (const g of CLOUD_GENERA_IDS) mix[g] = clamp01(input[g] ?? 0);
  return mix;
}
export var ALOFT_GONE = 0.02;
export var CUMULUS_SHOWS = 0.025;
export function defaultCloudMix(cover, precipitation, convection, haze) {
  const c = clamp01(cover);
  const wet = clamp01(precipitation);
  const dry = 1 - wet;
  const aloft = 1 - ramp(c, 0.45, 0.85);
  const visibleAloft = aloft < ALOFT_GONE ? 0 : aloft;
  const stillLumpy = 1 - ramp(c, 0.5, 0.85);
  const cumulus = ramp(c, 0.02, 0.1) * Math.min(1, 0.22 + c * 0.95) * stillLumpy * dry;
  return {
    cirrus: ramp(c, 0.02, 0.45) * 0.7 * visibleAloft,
    cirrostratus: ramp(c, 0.1, 0.45) * 0.45 * visibleAloft,
    cirrocumulus: ramp(c, 0.14, 0.4) * 0.35 * visibleAloft * dry,
    altostratus: ramp(c, 0.55, 0.9) * 0.85 * dry,
    altocumulus: ramp(c, 0.22, 0.55) * 0.7 * (1 - ramp(c, 0.7, 0.95)) * dry,
    nimbostratus: wet * ramp(c, 0.5, 0.85),
    stratus: ramp(c, 0.5, 0.9) * haze * 0.9,
    stratocumulus: ramp(c, 0.3, 0.75) * 0.85 * (1 - wet * 0.7),
    cumulus: cumulus < CUMULUS_SHOWS ? 0 : cumulus,
    // Cap convection by cloud cover. Cumulonimbus is itself a cloud, so a
    // towering cumulonimbus in a sky reported as zero cloud cover is a
    // contradiction.
    cumulonimbus: clamp01(convection) * ramp(c, 0.02, 0.25)
  };
}
export function aggregateCover(mix) {
  let clear = 1;
  for (const g of CLOUD_GENERA_IDS) clear *= 1 - mix[g] * CLOUD_GENERA[g].opacity;
  return clamp01(1 - clear);
}

