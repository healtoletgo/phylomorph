// Vendored from Terrain's sky/weather.ts (Terrain's sky, ported unchanged so Landfall owns its sky; since 2026-12-15 the only copy: Terrain's pages import it).
// weather presets and the curves from mm/h, m/s, km to 0..1.
// From takustaqu/atmosphere (MIT, see LICENSE): the model verbatim, only moved into a module. Left untyped on purpose (it is the library's own arithmetic).
// @ts-nocheck
import { defaultCloudFeatures, resolveClouds, defaultCloudMix, aggregateCover } from './cloud-mix.ts';

export var WEATHER_PRESETS = {
  clear: { label: "Clear", cloudCover: 0, windSpeed: 2, visibility: 45 },
  fair: { label: "Fair", cloudCover: 0.22, windSpeed: 3, visibility: 35 },
  summer: { label: "Summer sky", cloudCover: 0.38, windSpeed: 3, visibility: 25, convection: 0.7 },
  dappled: { label: "Dappled", clouds: { altocumulus: 1, altostratus: 0.2 }, features: { lenticular: 0.8 }, windSpeed: 4, visibility: 25 },
  overcast: { label: "Overcast", cloudCover: 0.82, windSpeed: 5, visibility: 15 },
  fog: { label: "Fog", cloudCover: 0.75, windSpeed: 1, visibility: 0.6 },
  rain: { label: "Rain", cloudCover: 0.95, windSpeed: 7, visibility: 8, precipitation: 8, thunder: 0.08 },
  thunderstorm: { label: "Thunderstorm", cloudCover: 0.97, windSpeed: 12, visibility: 5, precipitation: 25, thunder: 1, convection: 0.5 },
  snow: { label: "Snow", cloudCover: 0.9, windSpeed: 3, visibility: 4, precipitation: 3, precipitationType: "snow" },
  typhoon: { label: "Typhoon", cloudCover: 1, windSpeed: 30, visibility: 6, precipitation: 40, thunder: 0.5 }
};
export var clamp016 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
export function precipCurve(mmPerHour) {
  return clamp016(Math.pow(clamp016(mmPerHour / 30), 0.55));
}
export function windCurve(mps) {
  return clamp016(Math.pow(clamp016(mps / 33), 0.8));
}
export function snowCurve(mmPerHour) {
  return clamp016(Math.pow(clamp016(mmPerHour / 5), 0.6));
}
export function hazeCurve(km) {
  // the sky's own haze (0..1) from the visibility: what 5 km of air takes by Koschmieder (3.912 over the visibility), as before eased by a power; "infinity" takes nothing
  const beta = km === "infinity" ? 0 : 3.912 / km;
  return clamp016(Math.pow(1 - Math.exp(-5 * beta), 2.6));
}
export function resolveWeather(input) {
  const w = typeof input === "string" ? WEATHER_PRESETS[input] ?? WEATHER_PRESETS.clear : input ?? {};
  const mm = w.precipitation ?? 0;
  const isSnow = w.precipitationType === "snow";
  const rain = isSnow ? 0 : precipCurve(mm);
  const snow = isSnow ? snowCurve(mm) : 0;
  const haze = hazeCurve(w.visibility ?? "infinity");
  const convection = clamp016(w.convection ?? 0);
  let clouds;
  let cloudCover;
  if (w.clouds != null) {
    clouds = resolveClouds(w.clouds);
    cloudCover = aggregateCover(clouds);
  } else {
    cloudCover = clamp016(w.cloudCover ?? 0);
    clouds = defaultCloudMix(cloudCover, Math.max(rain, snow), convection, haze);
  }
  const auto = defaultCloudFeatures(clouds.cumulonimbus);
  return {
    clouds,
    features: {
      anvil: clamp016(w.features?.anvil ?? auto.anvil),
      velum: clamp016(w.features?.velum ?? auto.velum),
      lenticular: clamp016(w.features?.lenticular ?? auto.lenticular),
      distance: clamp016(w.features?.distance ?? auto.distance),
      softness: clamp016(w.features?.softness ?? auto.softness)
    },
    cloudCover,
    rain,
    snow,
    wind: windCurve(w.windSpeed ?? 0),
    thunder: clamp016(w.thunder ?? 0),
    haze,
    icePlates: clamp016(w.icePlates ?? 0)
  };
}
