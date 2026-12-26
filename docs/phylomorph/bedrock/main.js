// src/landfall/sky/sky/celestial.ts
var PERSEUS = [48 * Math.PI / 180, 58 * Math.PI / 180];
var GEMINI = [112 * Math.PI / 180, 33 * Math.PI / 180];
var CELESTIAL_PRESETS = {
  "dark-sky": { label: "Dark sky", bortle: 2, milkyWay: 1, meteors: 5, radiant: null, aurora: 0 },
  rural: { label: "Rural", bortle: 4, milkyWay: 0.45, meteors: 5, radiant: null, aurora: 0 },
  suburban: { label: "Suburban", bortle: 6, milkyWay: 0, meteors: 0, radiant: null, aurora: 0 },
  city: { label: "City", bortle: 8, milkyWay: 0, meteors: 0, radiant: null, aurora: 0 },
  perseids: { label: "Perseids", bortle: 3, milkyWay: 0.75, meteors: 100, radiant: PERSEUS, aurora: 0 },
  geminids: { label: "Geminids", bortle: 3, milkyWay: 0.75, meteors: 150, radiant: GEMINI, aurora: 0 },
  // a dark northern site on an active night: the Milky Way dimmed by the glow
  aurora: { label: "Aurora", bortle: 2, milkyWay: 0.55, meteors: 5, radiant: null, aurora: 0.8 }
};
var DEFAULT_CELESTIAL = {
  bortle: 6,
  milkyWay: 0,
  meteors: 0,
  radiant: null,
  aurora: 0
};
function milkyWayFromBortle(bortle) {
  return Math.min(1, Math.max(0, (5.5 - bortle) / 3.5));
}
function toCelestial(c) {
  return {
    bortle: c.bortle,
    milkyWay: c.milkyWay,
    meteors: c.meteors,
    radiant: c.radiant ? [c.radiant[0], c.radiant[1]] : null,
    aurora: c.aurora
  };
}
var clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function resolveCelestial(input) {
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
var CORE_FALLOFF = 900;
var SEA_FALLOFF = 400;
var CORE_GAIN = 2.2;
var CORONA_LIMB = 0.035;
var DEFAULT_SUN_DISC = 2 * Math.sqrt(Math.log(CORE_GAIN) / CORE_FALLOFF) * 180 / Math.PI;
var TRUE_SUN_DISC = 0.5334;
var DEFAULT_SUN_MAGNIFICATION = 3;
var DEFAULT_MOON_MAGNIFICATION = 10;
function sunShape(disc) {
  const r = DEFAULT_SUN_DISC / disc;
  return [CORE_FALLOFF * r * r, SEA_FALLOFF * r * r, CORONA_LIMB / r];
}

// src/landfall/sky/math.ts
var TOUCH = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

// src/landfall/sky/sky/clouds.ts
var CLOUD_GENERA = {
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
var CLOUD_GENERA_IDS = Object.keys(CLOUD_GENERA);
var clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
function ramp(x, a, b) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
var DEFAULT_CB_DISTANCE = 0.65;
var DEFAULT_CB_SOFTNESS = 0.6;
function defaultCloudFeatures(cumulonimbus) {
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
var NO_CLOUDS = {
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
function resolveClouds(input) {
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
var ALOFT_GONE = 0.02;
var CUMULUS_SHOWS = 0.025;
function defaultCloudMix(cover, precipitation, convection, haze) {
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
function aggregateCover(mix) {
  let clear = 1;
  for (const g of CLOUD_GENERA_IDS) clear *= 1 - mix[g] * CLOUD_GENERA[g].opacity;
  return clamp01(1 - clear);
}

// src/landfall/sky/sky/weather.ts
var WEATHER_PRESETS = {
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
var clamp016 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
function precipCurve(mmPerHour) {
  return clamp016(Math.pow(clamp016(mmPerHour / 30), 0.55));
}
function windCurve(mps) {
  return clamp016(Math.pow(clamp016(mps / 33), 0.8));
}
function snowCurve(mmPerHour) {
  return clamp016(Math.pow(clamp016(mmPerHour / 5), 0.6));
}
function hazeCurve(km) {
  const beta = km === "infinity" ? 0 : 3.912 / km;
  return clamp016(Math.pow(1 - Math.exp(-5 * beta), 2.6));
}
function resolveWeather(input) {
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

// src/landfall/sky/sky/ephemeris.ts
var RAD = Math.PI / 180;
var DAY_MS = 864e5;
var J1970 = 2440588;
var J2000 = 2451545;
var OBLIQUITY = 23.4397 * RAD;
function daysSinceJ2000(date) {
  return date.getTime() / DAY_MS - 0.5 + J1970 - J2000;
}
function deltaT(date) {
  const y = Math.min(Math.max(date.getUTCFullYear(), 1950), 2050);
  return y < 2e3 ? 29 + (y - 1950) * 0.68 : 64 + (y - 2e3) * 0.2;
}
function centuriesTT(date) {
  return (daysSinceJ2000(date) + deltaT(date) / 86400) / 36525;
}
var norm360 = (x) => (x % 360 + 360) % 360;
var LR_TERMS = [
  [0, 0, 1, 0, 6288774, -20905355],
  [2, 0, -1, 0, 1274027, -3699111],
  [2, 0, 0, 0, 658314, -2955968],
  [0, 0, 2, 0, 213618, -569925],
  [0, 1, 0, 0, -185116, 48888],
  [0, 0, 0, 2, -114332, -3149],
  [2, 0, -2, 0, 58793, 246158],
  [2, -1, -1, 0, 57066, -152138],
  [2, 0, 1, 0, 53322, -170733],
  [2, -1, 0, 0, 45758, -204586],
  [0, 1, -1, 0, -40923, -129620],
  [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755],
  [2, 0, 0, -2, 15327, 10321],
  [0, 0, 1, 2, -12528, 0],
  [0, 0, 1, -2, 10980, 79661],
  [4, 0, -1, 0, 10675, -34782],
  [0, 0, 3, 0, 10034, -23210],
  [4, 0, -2, 0, 8548, -21636],
  [2, 1, -1, 0, -7888, 24208],
  [2, 1, 0, 0, -6766, 30824],
  [1, 0, -1, 0, -5163, -8379],
  [1, 1, 0, 0, 4987, -16675],
  [2, -1, 1, 0, 4036, -12831],
  [2, 0, 2, 0, 3994, -10445],
  [4, 0, 0, 0, 3861, -11650],
  [2, 0, -3, 0, 3665, 14403],
  [0, 1, -2, 0, -2689, -7003],
  [2, 0, -1, 2, -2602, 0],
  [2, -1, -2, 0, 2390, 10056],
  [1, 0, 1, 0, -2348, 6322],
  [2, -2, 0, 0, 2236, -9884],
  [0, 1, 2, 0, -2120, 5751],
  [0, 2, 0, 0, -2069, 0],
  [2, -2, -1, 0, 2048, -4950],
  [2, 0, 1, -2, -1773, 4130],
  [2, 0, 0, 2, -1595, 0],
  [4, -1, -1, 0, 1215, -3958],
  [0, 0, 2, 2, -1110, 0],
  [3, 0, -1, 0, -892, 3258],
  [2, 1, 1, 0, -810, 2616],
  [4, -1, -2, 0, 759, -1897],
  [0, 2, -1, 0, -713, -2117],
  [2, 2, -1, 0, -700, 2354],
  [2, 1, -2, 0, 691, 0],
  [2, -1, 0, -2, 596, 0],
  [4, 0, 1, 0, 549, -1423],
  [0, 0, 4, 0, 537, -1117],
  [4, -1, 0, 0, 520, -1571],
  [1, 0, -2, 0, -487, -1739],
  [2, 0, -1, -2, 0, 8752]
];
var B_TERMS = [
  [0, 0, 0, 1, 5128122],
  [0, 0, 1, 1, 280602],
  [0, 0, 1, -1, 277693],
  [2, 0, 0, -1, 173237],
  [2, 0, -1, 1, 55413],
  [2, 0, -1, -1, 46271],
  [2, 0, 0, 1, 32573],
  [0, 0, 2, 1, 17198],
  [2, 0, 1, -1, 9266],
  [0, 0, 2, -1, 8822],
  [2, -1, 0, -1, 8216],
  [2, 0, -2, -1, 4324],
  [2, 0, 1, 1, 4200],
  [2, 1, 0, -1, -3359],
  [2, -1, -1, 1, 2463],
  [2, -1, 0, 1, 2211],
  [2, -1, -1, -1, 2065],
  [0, 1, -1, -1, -1870],
  [4, 0, -1, -1, 1828],
  [0, 1, 0, 1, -1794],
  [0, 0, 0, 3, -1749],
  [0, 1, -1, 1, -1565],
  [1, 0, 0, 1, -1491],
  [0, 1, 1, 1, -1475],
  [0, 1, 1, -1, -1410],
  [0, 1, 0, -1, -1344],
  [1, 0, 0, -1, -1335],
  [0, 0, 3, 1, 1107],
  [4, 0, 0, -1, 1021],
  [4, 0, -1, 1, 833]
];
function lunarEcliptic(date) {
  const T = centuriesTT(date);
  const T2 = T * T, T3 = T2 * T, T4 = T3 * T;
  const Lp = RAD * norm360(218.3164477 + 481267.88123421 * T - 15786e-7 * T2 + T3 / 538841 - T4 / 65194e3);
  const D = RAD * norm360(297.8501921 + 445267.1114034 * T - 18819e-7 * T2 + T3 / 545868 - T4 / 113065e3);
  const M = RAD * norm360(357.5291092 + 35999.0502909 * T - 1536e-7 * T2 + T3 / 2449e4);
  const Mp = RAD * norm360(134.9633964 + 477198.8675055 * T + 87414e-7 * T2 + T3 / 69699 - T4 / 14712e3);
  const F = RAD * norm360(93.272095 + 483202.0175233 * T - 36539e-7 * T2 - T3 / 3526e3 + T4 / 86331e4);
  const A1 = RAD * norm360(119.75 + 131.849 * T);
  const A2 = RAD * norm360(53.09 + 479264.29 * T);
  const A3 = RAD * norm360(313.45 + 481266.484 * T);
  const E = 1 - 2516e-6 * T - 74e-7 * T2;
  const eFactor = (m) => m === 0 ? 1 : Math.abs(m) === 1 ? E : E * E;
  let sl = 0, sr = 0, sb = 0;
  for (const [d, m, mp, f2, l, r] of LR_TERMS) {
    const arg = d * D + m * M + mp * Mp + f2 * F;
    const e = eFactor(m);
    sl += l * e * Math.sin(arg);
    sr += r * e * Math.cos(arg);
  }
  for (const [d, m, mp, f2, b] of B_TERMS) {
    sb += b * eFactor(m) * Math.sin(d * D + m * M + mp * Mp + f2 * F);
  }
  sl += 3958 * Math.sin(A1) + 1962 * Math.sin(Lp - F) + 318 * Math.sin(A2);
  sb += -2235 * Math.sin(Lp) + 382 * Math.sin(A3) + 175 * Math.sin(A1 - F) + 175 * Math.sin(A1 + F) + 127 * Math.sin(Lp - Mp) - 115 * Math.sin(Lp + Mp);
  return {
    longitude: RAD * norm360(Lp / RAD + sl / 1e6),
    latitude: RAD * (sb / 1e6),
    distance: 385000.56 + sr / 1e3
  };
}
function solarEcliptic(date) {
  const T = centuriesTT(date);
  const L0 = 280.46646 + 36000.76983 * T + 3032e-7 * T * T;
  const M = RAD * norm360(357.52911 + 35999.05029 * T - 1537e-7 * T * T);
  const C2 = (1.914602 - 4817e-6 * T - 14e-6 * T * T) * Math.sin(M) + (0.019993 - 101e-6 * T) * Math.sin(2 * M) + 289e-6 * Math.sin(3 * M);
  const e = 0.016708634 - 42037e-9 * T;
  const R = 1.000001018 * (1 - e * e) / (1 + e * Math.cos(M + RAD * C2));
  return { longitude: RAD * norm360(L0 + C2 - 5691611e-9 / R), distance: R };
}
function obliquityOfDate(date) {
  return RAD * (23.4392911 - 0.0130042 * centuriesTT(date));
}
function lunarEclipse(date) {
  const moon = lunarEcliptic(date);
  const sun = solarEcliptic(date);
  const cosSigma = Math.cos(moon.latitude) * Math.cos(moon.longitude - sun.longitude - Math.PI);
  const sigma = Math.acos(Math.min(Math.max(cosSigma, -1), 1)) / RAD;
  const parallax = Math.asin(6378.14 / moon.distance) / RAD;
  const sunRadius = 0.266563 / sun.distance;
  const sunParallax = 244e-5 / sun.distance;
  const moonRadius = 0.272481 * parallax;
  const umbraR = 1.02 * (0.99834 * parallax - sunRadius + sunParallax);
  const penumbraR = 1.02 * (0.99834 * parallax + sunRadius + sunParallax);
  return {
    umbra: discCovered(moonRadius, umbraR, sigma),
    penumbra: discCovered(moonRadius, penumbraR, sigma),
    magnitude: (umbraR + moonRadius - sigma) / (2 * moonRadius)
  };
}
function discCovered(r, R, d) {
  if (d >= r + R) return 0;
  if (d <= R - r) return 1;
  if (d <= r - R) return R * R / (r * r);
  const acos = (x) => Math.acos(Math.min(Math.max(x, -1), 1));
  const a = acos((d * d + r * r - R * R) / (2 * d * r));
  const b = acos((d * d + R * R - r * r) / (2 * d * R));
  const lens = r * r * a + R * R * b - 0.5 * Math.sqrt(Math.max((-d + r + R) * (d + r - R) * (d - r + R) * (d + r + R), 0));
  return Math.min(Math.max(lens / (Math.PI * r * r), 0), 1);
}

// src/landfall/sky/when.ts
var RAD2 = Math.PI / 180;
var DAY = 864e5;
var DEFAULT_DATE = "2026-03-21";
function dayNumber(iso) {
  const m = /^([+-]?\d{4,6})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const d = /* @__PURE__ */ new Date(0);
  d.setUTCFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const n = d.getTime() / DAY;
  return Number.isFinite(n) ? Math.round(n) : null;
}
function horizonRows(lst, lat) {
  const c = Math.cos(lst);
  const s = Math.sin(lst);
  const cp = Math.cos(lat);
  const sp = Math.sin(lat);
  return [-s, c, 0, cp * c, cp * s, sp, -sp * c, -sp * s, cp];
}
function precession(t) {
  const AS = RAD2 / 3600;
  const zeta = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t ** 3) * AS;
  const z = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t ** 3) * AS;
  const th = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t ** 3) * AS;
  const [cz, sz, cZ, sZ, ct, st] = [
    Math.cos(zeta),
    Math.sin(zeta),
    Math.cos(z),
    Math.sin(z),
    Math.cos(th),
    Math.sin(th)
  ];
  return [
    cz * ct * cZ - sz * sZ,
    -sz * ct * cZ - cz * sZ,
    -st * cZ,
    cz * ct * sZ + sz * cZ,
    -sz * ct * sZ + cz * cZ,
    -st * sZ,
    cz * st,
    -sz * st,
    ct
  ];
}
var mul = (a, b) => [0, 1, 2].flatMap(
  (i) => [0, 1, 2].map(
    (j) => (a[3 * i] ?? 0) * (b[j] ?? 0) + (a[3 * i + 1] ?? 0) * (b[3 + j] ?? 0) + (a[3 * i + 2] ?? 0) * (b[6 + j] ?? 0)
  )
);
var MOON_RADIUS_KM = 1737.4;
var siderealAt = (d) => {
  const T = d / 36525;
  return (280.46061837 + 360.98564736629 * d + 387933e-9 * T * T) * RAD2;
};
function sunPlace(when) {
  const eps = obliquityOfDate(when);
  const sl = solarEcliptic(when).longitude;
  return { ra: Math.atan2(Math.cos(eps) * Math.sin(sl), Math.cos(sl)), dec: Math.asin(Math.sin(eps) * Math.sin(sl)) };
}
function heaven(date, hours, lat) {
  const day = dayNumber(date);
  if (day === null) throw new Error(`the date ${JSON.stringify(date)} is not an ISO date (YYYY-MM-DD)`);
  const when = new Date((day + hours / 24) * DAY);
  const d = day + hours / 24 - 10957.5;
  const T = d / 36525;
  const lst = siderealAt(d);
  const H = horizonRows(lst, lat * RAD2);
  const eps = obliquityOfDate(when);
  const place = (ra, dec) => {
    const v = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
    const row = (i) => (H[3 * i] ?? 0) * (v[0] ?? 0) + (H[3 * i + 1] ?? 0) * (v[1] ?? 0) + (H[3 * i + 2] ?? 0) * (v[2] ?? 0);
    return {
      elevation: Math.asin(Math.min(1, Math.max(-1, row(1)))),
      bearing: (Math.atan2(row(0), row(2)) / RAD2 + 360) % 360,
      v: [row(0), row(1), row(2)]
    };
  };
  const sl = solarEcliptic(when).longitude;
  const at = sunPlace(when);
  const sun = place(at.ra, at.dec);
  const { longitude: ml, latitude: mb, distance: md } = lunarEcliptic(when);
  const moon = place(
    Math.atan2(Math.sin(ml) * Math.cos(eps) - Math.tan(mb) * Math.sin(eps), Math.cos(ml)),
    Math.asin(Math.sin(mb) * Math.cos(eps) + Math.cos(mb) * Math.sin(eps) * Math.sin(ml))
  );
  const pole = place(-Math.PI / 2, Math.PI / 2 - eps).v;
  const cosE = sun.v[0] * moon.v[0] + sun.v[1] * moon.v[1] + sun.v[2] * moon.v[2];
  return {
    sun,
    moon: {
      elevation: moon.elevation,
      bearing: moon.bearing,
      phase: (1 - cosE) / 2,
      age: ((ml - sl) / (2 * Math.PI) % 1 + 1) % 1,
      // 0 new, 0.25 first quarter, 0.5 full
      eclipse: lunarEclipse(when).umbra,
      radius: Math.asin(MOON_RADIUS_KM / md),
      pole
    },
    stars: mul(H, precession(T))
  };
}

// src/landfall/sky/skystate.ts
var INFINITY = "infinity";
function extinctionOf(v) {
  if (v === void 0 || v === INFINITY) return 0;
  if (typeof v === "number" && Number.isFinite(v) && v > 0) return 3.912 / (v * 1e3);
  throw new Error(`the visibility (${JSON.stringify(v)}) is not a number of km above 0 or the word ${INFINITY}`);
}
var DEFAULT_WEATHER = "clear";
var WEATHER_PRESETS2 = {
  ...WEATHER_PRESETS,
  clear: { ...WEATHER_PRESETS.clear, visibility: INFINITY }
};
var RAINBOW_TRACE_MM = 2.5;
var clamp012 = (x) => Math.min(1, Math.max(0, x));
var CELESTIAL_DEFAULT = { bortle: 2, meteors: 3e3, radiant: null, aurora: 0.5 };
var celestialOf = (c) => c === void 0 ? CELESTIAL_DEFAULT : typeof c === "string" || c === null ? c : { ...CELESTIAL_DEFAULT, ...c };
var glare = (elevation) => {
  const t = clamp012((0.14 - Math.sin(elevation)) / 0.16);
  const low = t * t * (3 - 2 * t);
  return GLARE_DAY + (GLARE_LOW - GLARE_DAY) * low;
};
var GLARE_DAY = 0.44;
var GLARE_LOW = 0.7;
function skyStateOf(sky, hours, date = DEFAULT_DATE, lat = 40) {
  const named = sky?.weather ?? DEFAULT_WEATHER;
  const preset = typeof named === "string" ? WEATHER_PRESETS2[named] : named;
  const h = (hours % 24 + 24) % 24;
  const sky3 = heaven(date, h, lat);
  const sun = sky3.sun;
  const bow = preset && preset["precipitationType"] !== "snow" && preset["precipitation"] > 0.05 && sun.elevation > 0;
  const dry = preset ? { ...preset, precipitation: bow ? RAINBOW_TRACE_MM : 0 } : named;
  const w = resolveWeather(dry);
  const p = preset ?? {};
  const amount = Math.log10(1 + Number(p["precipitation"] ?? 0)) / Math.log10(101);
  const snowy = p["precipitationType"] === "snow";
  const moon = sky3.moon;
  const c = sky?.contrails;
  return {
    hours: h,
    sunElevation: sun.elevation,
    sunBearing: sun.bearing,
    moonElevation: moon.elevation,
    moonBearing: moon.bearing,
    moonPhase: moon.phase,
    moonAge: moon.age,
    moonEclipse: moon.eclipse,
    moonRadius: moon.radius * (sky?.magnification?.moon ?? DEFAULT_MOON_MAGNIFICATION),
    sunMagnification: (sky?.magnification?.sun ?? DEFAULT_SUN_MAGNIFICATION) * glare(sun.elevation),
    moonPole: moon.pole,
    horizon: sky3.stars,
    cloudCover: w.cloudCover,
    clouds: w.clouds,
    features: w.features,
    rain: snowy ? 0 : amount,
    snow: snowy ? amount : 0,
    extinction: extinctionOf(p["visibility"]),
    wind: w.wind,
    thunder: w.thunder,
    haze: w.haze,
    icePlates: w.icePlates,
    contrails: typeof c === "number" ? clamp012(c) : c ? 1 : 0,
    streams: [0, 0],
    celestial: resolveCelestial(celestialOf(sky?.celestial))
  };
}

// src/landfall/sky/sky/lights.ts
var MOON_RELATIVE = 0.15;
var clamp017 = (v) => Math.min(1, Math.max(0, v));
var smoothstep = (e0, e1, x) => {
  const t = clamp017((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
var decode = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
function dirFromAngles(elevation, azimuth) {
  const ce = Math.cos(elevation);
  return [ce * Math.sin(azimuth), Math.sin(elevation), ce * Math.cos(azimuth)];
}
function normalizedColor(display) {
  const lin = [decode(display[0]), decode(display[1]), decode(display[2])];
  const m = Math.max(lin[0], lin[1], lin[2], 1e-6);
  return [lin[0] / m, lin[1] / m, lin[2] / m];
}
function toView(d, cam) {
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
  const x = d[0] * cy - d[2] * sy, z0 = d[0] * sy + d[2] * cy;
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  return [x, d[1] * cp - z0 * sp, d[1] * sp + z0 * cp];
}
function celestial(elevation, azimuth, cam, aspect, color, visibility, scale) {
  const direction2 = dirFromAngles(elevation, azimuth);
  const view = toView(direction2, cam);
  const t = Math.tan(cam.fov / 2);
  const z = Math.max(view[2], 1e-4);
  return {
    direction: direction2,
    elevation,
    azimuth,
    view,
    screen: {
      x: view[0] / (z * t * aspect) * 0.5 + 0.5,
      y: 0.5 - view[1] / (z * t) * 0.5,
      inFront: view[2] > 0
    },
    color,
    visibility,
    intensity: visibility * scale
  };
}
function celestialLights(s, camera, aspect) {
  const sunY = Math.sin(s.sunElevation);
  const dayF = smoothstep(-0.17, 0.14, sunY);
  const nightF = 1 - dayF;
  const sunsetF = smoothstep(0.35, 0.02, Math.abs(sunY));
  const gloom = clamp017(Math.max(s.rain, Math.max(s.snow * 0.5, s.wind * 0.7)));
  const sunVis = smoothstep(-0.06, 0.06, sunY) * clamp017(1 - s.cloudCover * 0.75 - gloom * 0.95);
  const sunDisplay = [
    1 + (1.05 - 1) * sunsetF,
    0.98 + (0.6 - 0.98) * sunsetF,
    0.92 + (0.3 - 0.92) * sunsetF
  ];
  const sun = celestial(
    s.sunElevation,
    s.sunAzimuth,
    camera,
    aspect,
    normalizedColor(sunDisplay),
    sunVis,
    1
  );
  const moonUp = smoothstep(-0.03, 0.03, Math.sin(s.moonElevation));
  const moonVis = moonUp * clamp017(1 - s.cloudCover * 0.9 - gloom);
  const eclipse = clamp017(s.moonEclipse ?? 0);
  const moon = celestial(
    s.moonElevation,
    s.moonAzimuth,
    camera,
    aspect,
    normalizedColor([1, 0.96 - 0.5 * eclipse, 0.88 - 0.62 * eclipse]),
    moonVis,
    MOON_RELATIVE * s.moonPhase * (0.4 + 0.6 * nightF) * (1 - 0.9 * eclipse)
  );
  const key = sun.intensity <= 0 && moon.intensity <= 0 ? null : sun.intensity >= moon.intensity ? "sun" : "moon";
  return { sun, moon, key };
}

// src/landfall/sky/sun.ts
var RAD3 = Math.PI / 180;
var direction = (elevation, azimuth) => {
  const c = Math.cos(elevation);
  return [c * Math.sin(azimuth), Math.sin(elevation), -c * Math.cos(azimuth)];
};
var DISC = 0.27 * RAD3;
var smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function lightAt(s) {
  const ls = celestialLights(
    { ...s, sunAzimuth: s.sunBearing * RAD3, moonAzimuth: s.moonBearing * RAD3 },
    { yaw: 0, pitch: 0, fov: 1 },
    1
  );
  const under = [DISC * s.sunMagnification, DISC];
  const ramp2 = [smooth(-0.06, 0.06, Math.sin(s.sunElevation)), smooth(-0.03, 0.03, Math.sin(s.moonElevation))];
  const height = Math.sin(s.sunElevation);
  const share = [smooth(-under[0], SUN_DIMS, height), smooth(...MOON_COMES, -height)];
  const amber = 1 - smooth(0.05, 0.39, height);
  const sunlight = [1 + 0.26 * amber, 1 + 0.035 * amber, 1 - 0.21 * amber];
  const bodies = [ls.sun, ls.moon].map((b, n) => ({
    d: direction(b.elevation, b.azimuth),
    i: b.intensity / Math.max(ramp2[n], 1e-6) * (n === 1 ? smooth(-under[1], MOON_DIMS, Math.sin(b.elevation)) : 1) * share[n],
    c: b.color.map((x, k) => x * (n === 1 ? MOONLIGHT : sunlight)[k])
  }));
  const sum = (f) => [0, 1, 2].map((k) => bodies.reduce((a, b) => a + f(b)[k], 0));
  const v = sum((b) => b.d.map((x) => x * b.i));
  const l = Math.hypot(v[0], v[1], v[2]);
  const dir = l > 1e-9 ? v.map((x) => x / l) : bodies[0].d;
  const radiance = [0, 1, 2].map(
    (ch) => Math.hypot(...[0, 1, 2].map((k) => bodies.reduce((a, b) => a + b.i * b.c[ch] * b.d[k], 0)))
  );
  const day = smooth(-0.17, 0.14, Math.sin(s.sunElevation));
  const night = 1 - day;
  const open = night * (NIGHT_FLOOR + (1 - NIGHT_FLOOR) * (1 - s.cloudCover));
  const glow = NIGHT_GLOW.map((x) => x * open);
  return { dir, sun: radiance, exposure: EXPOSURE_NIGHT + (1 - EXPOSURE_NIGHT) * day, glow, night };
}
var SUN_DIMS = 0.122;
var MOON_DIMS = 0.07;
var MOON_COMES = [0, 0.14];
var EXPOSURE_NIGHT = 1.4;
var NIGHT_GLOW = [0.09, 0.135, 0.22];
var NIGHT_FLOOR = 0.7;
var MOONLIGHT = [2.25, 2.68, 3.21];

// src/bedrock/air.ts
var WEATHER = {
  clouds: { cumulus: 0.28 },
  windSpeed: 33 * 0.3 ** 1.25,
  windFrom: 81.5,
  windGust: 0.75,
  visibility: 300
};
var SUN_MAGNIFICATION = DEFAULT_MOON_MAGNIFICATION;
var smooth2 = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
var skyAxes = (elevation, bearing) => {
  const b = bearing * Math.PI / 180;
  return [Math.cos(elevation) * Math.sin(b), Math.sin(elevation), Math.cos(elevation) * Math.cos(b)];
};
function whenOfAddress(words, now = /* @__PURE__ */ new Date()) {
  const mistakes = [];
  const when = {
    time: now.getHours() + now.getMinutes() / 60,
    date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
    lat: 40
  };
  const t = words.get("time");
  if (t !== null) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(t);
    const hours = m ? Number(m[1]) + Number(m[2]) / 60 : Number(t);
    if (t.trim() !== "" && Number.isFinite(hours) && hours >= 0 && hours < 24) when.time = hours;
    else mistakes.push(`the address says time=${t}, which is not HH:MM or hours from 0 to 24; the clock's now is used`);
  }
  const d = words.get("date");
  if (d !== null) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) when.date = d;
    else mistakes.push(`the address says date=${d}, which is not YYYY-MM-DD; today is used`);
  }
  const l = words.get("lat");
  if (l !== null) {
    const n = Number(l);
    if (l.trim() !== "" && Number.isFinite(n) && n >= -90 && n <= 90) when.lat = n;
    else mistakes.push(`the address says lat=${l}, which is not degrees from -90 to 90; ${when.lat} is used`);
  }
  return { when, mistakes };
}
function airOf(when) {
  const s = skyStateOf({ weather: WEATHER, magnification: { sun: SUN_MAGNIFICATION } }, when.time, when.date, when.lat);
  const l = lightAt(s);
  const se = Math.sin(s.sunElevation);
  const dayF = smooth2(-0.17, 0.14, se);
  const starF = 1 - smooth2(-0.22, -0.08, se);
  const sunsetF = smooth2(0.35, 0.02, Math.abs(se));
  const gloom = Math.min(1, Math.max(0, Math.max(s.rain, s.snow * 0.5, s.wind * 0.7)));
  const [core] = sunShape(TRUE_SUN_DISC * s.sunMagnification);
  const sun = skyAxes(s.sunElevation, s.sunBearing);
  const moon = skyAxes(s.moonElevation, s.moonBearing);
  const shown = smooth2(-0.02, 0.02, moon[1]) * (1 - Math.min(1, Math.max(0, s.moonEclipse)));
  const H = s.horizon;
  const eq = (i) => [H[3 * i] ?? 0, H[3 * i + 1] ?? 0, H[3 * i + 2] ?? 0, 0];
  const rows = [
    [...l.sun, s.extinction],
    [...l.glow, l.night],
    [l.exposure, s.cloudCover, gloom, s.celestial.bortle],
    [dayF, starF, sunsetF, s.celestial.milkyWay],
    [...sun, core],
    [...moon, s.moonRadius],
    [shown, 0, 0, 0],
    eq(0),
    eq(1),
    eq(2),
    [0, 0, 0, 0]
    // the clock, which the frame sets
  ];
  return { sun: Float32Array.from([...l.dir, 0]), rows: Float32Array.from(rows.flat()) };
}

// src/bedrock/main.ts
import init, { Bedrock } from "./bedrock.js?v=2026-12-26T14%3A15%3A30.417Z";

// src/bedrock/notes.ts
var notes = [];
function note(text) {
  const line = `${(/* @__PURE__ */ new Date()).toISOString().slice(11, 19)} ${text}`;
  notes.push(line);
  if (notes.length > 50) notes.shift();
  console.warn(text);
  const el = document.getElementById("note");
  if (el) el.textContent = text;
}

// src/bedrock/scene.ts
var NO_SKY = 1;
var REFERENCE_TERRAIN = 8;
var SOLID = 16;
var PANORAMA = 32;
var DIRECT_TERRAIN = 64;
var FALLBACK_TERRAIN = 128;
var RESOLVED_TERRAIN = 256;
var RESPONSE_TERRAIN = 512;
var NO_STARS = 1024;
var NO_MOON = 2048;
var NO_MILKY_WAY = 4096;
var summerLight = (time) => ({ time, date: "2026-06-21", lat: 40 });
function clockLight(start2, elapsedMs, previousMs, rate, fov, { w, h }) {
  const vertical = Math.tan(fov / 2);
  const horizontal = vertical * w / h;
  const radians = vertical / (h * (1 + vertical ** 2 + horizontal ** 2));
  const stepMs = radians * 864e5 / (2 * Math.PI * rate);
  const sampledMs = elapsedMs >= previousMs + stepMs ? elapsedMs : previousMs;
  const hours = start2.time + sampledMs * rate / 36e5;
  const days = Math.floor(hours / 24);
  const date = days === 0 ? start2.date : new Date(Date.parse(start2.date) + days * 864e5).toISOString().slice(0, 10);
  return { when: { ...start2, time: hours % 24, date }, sampledMs, nextMs: sampledMs + stepMs };
}
function sceneEvaluator(bedrock, canvas2) {
  let lit;
  let appliedMask = 0;
  return ({ view, footprint, when }, mask) => {
    const { w, h } = footprint;
    if (canvas2.width !== w || canvas2.height !== h) {
      canvas2.width = w;
      canvas2.height = h;
      bedrock.resize(w, h);
    }
    if (!lit || lit.time !== when.time || lit.date !== when.date || lit.lat !== when.lat) {
      const air = airOf(when);
      bedrock.set_air(air.sun, air.rows);
      lit = when;
    }
    if (appliedMask !== mask) {
      bedrock.set_skip(mask);
      appliedMask = mask;
    }
    bedrock.frame(when.time * 3600, view.yaw, view.pitch, view.fov);
    return bedrock.wants_frame();
  };
}

// src/bedrock/bench.ts
var seen = {};
var report = () => void 0;
var recording = null;
function watchGpu(say) {
  report = say;
  if (!("gpu" in navigator)) return;
  const gpu = navigator.gpu;
  const request = gpu.requestAdapter.bind(gpu);
  gpu.requestAdapter = async (o) => {
    const a = await request(o);
    if (a) seen.adapter = a;
    return a;
  };
  const submit = GPUQueue.prototype.submit;
  GPUQueue.prototype.submit = function(buffers) {
    submit.call(this, buffers);
    const into = recording;
    if (!into) return;
    const { done, yaw, hour } = into;
    const t = performance.now();
    this.onSubmittedWorkDone().then(
      () => done.push({ ms: performance.now() - t, yaw, hour }),
      (e) => report(`bench: onSubmittedWorkDone failed: ${e}`)
    );
  };
  const requestDevice = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function(d) {
    const dev = await requestDevice.call(this, d);
    seen.device = dev;
    return dev;
  };
}
var wait = (ms) => new Promise((r) => setTimeout(r, ms));
var nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
var gpuDone = async () => seen.device?.queue.onSubmittedWorkDone();
var PHASE_MS = 650;
function stats(frames, done) {
  const s = [...frames].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  const d = [...done].sort((a, b) => a - b);
  const over = (t) => s.filter((x) => x > t).length;
  const f = (x) => x?.toFixed(1) ?? "n/a";
  return `rAF gaps in ms p50 ${f(q(0.5))} p90 ${f(q(0.9))} p99 ${f(q(0.99))} max ${f(q(1))}  over 20 ms ${over(20)}  over 34 ms ${over(34)} (${s.length} gaps)
  submit-to-done p50 ${f(d[d.length >> 1])} p99 ${f(d[Math.floor(d.length * 0.99)])} ms (${d.length} submits, includes cache fills)`;
}
function cpuLine(c) {
  const q = (v, p) => {
    const s = [...v].sort((a, b) => a - b);
    return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : "n/a";
  };
  const mean = (v) => v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(3) : "n/a";
  return `  CPU ms a frame (JS only): scene evaluation mean ${mean(c.frame)} median ${q(c.frame, 0.5)} p90 ${q(c.frame, 0.9)}, whole rAF callback mean ${mean(c.draw)} median ${q(c.draw, 0.5)} p90 ${q(c.draw, 0.9)} (${c.draw.length} callbacks)`;
}
function passLines(times, timer) {
  if (!timer) return "  no GPU timer";
  const f = (x) => x?.toFixed(2) ?? "n/a";
  const lines = [...times].map(([n, v]) => {
    const s = [...v].sort((a, b) => a - b);
    return `  GPU frame including fills (${n}): p50 ${f(s[s.length >> 1])} ms, p99 ${f(s[Math.floor(0.99 * s.length)])} ms (${s.length} reads)`;
  });
  return lines.length ? lines.join("\n") : "  GPU timer present but nothing read";
}
function bearings(done) {
  const sectors = Array.from({ length: 12 }, () => []);
  for (const sample of done) {
    const yaw2 = (sample.yaw % 360 + 360) % 360;
    sectors[Math.floor(yaw2 / 30)]?.push(sample);
  }
  const worst = done.reduce((a, b) => !a || b.ms > a.ms ? b : a, void 0);
  if (!worst) return "  No completion samples\n";
  const yaw = (worst.yaw % 360 + 360) % 360;
  const hour = worst.hour === null ? "" : ` at ${(worst.hour % 24).toFixed(2)} solar hours`;
  const p90 = sectors.map((list) => {
    list.sort((a, b) => a.ms - b.ms);
    return list[Math.floor(list.length * 0.9)]?.ms.toFixed(1) ?? "n/a";
  });
  return `  pan: ${done.length}/360 samples, p90 completion ms per 30\xB0 from north: ${p90.join(" ")}. Peak ${worst.ms.toFixed(1)} ms at ${yaw.toFixed(1)}\xB0${hour}
`;
}
function cacheLine(before, after, draws, mask) {
  const counts = Array.from(after.stats, (n, i) => n - (before.stats[i] ?? 0));
  const [
    responseHits,
    resolvedHits,
    responseEvictions,
    resolvedEvictions,
    invalidations,
    ,
    resolved,
    response,
    bypass,
    analytic,
    budgetHits,
    budgetSum,
    budgetN,
    baseSum,
    costSum
  ] = counts;
  const other = draws - (resolved ?? 0) - (response ?? 0);
  const path = mask === SOLID ? "solid" : mask === PANORAMA ? "panorama" : "direct";
  return [
    `  paths: ${resolved} resolved, ${response} response, ${other} ${path} (${bypass} capacity bypasses)`,
    `  response tiles: ${after.response - before.response} generated, ${responseHits} hits, ${responseEvictions} evictions`,
    `  resolved tiles: ${after.resolved - before.resolved} generated, ${resolvedHits} hits, ${resolvedEvictions} evictions, ${invalidations} invalidations`,
    `  frames that hit the page budget: ${budgetHits} of ${draws}`,
    `  response page budget: mean ${((budgetSum ?? 0) / Math.max(1, budgetN ?? 0)).toFixed(1)} a frame (colours twice that); learned base ${((baseSum ?? 0) / Math.max(1, budgetN ?? 0) / 1e3).toFixed(2)} ms, cost ${((costSum ?? 0) / Math.max(1, budgetN ?? 0) / 1e5).toFixed(3)} ms a page`,
    `  analytic sky/sea page requests: ${analytic}`,
    `  cache bytes: ${after.stats[5]} occupied of ${after.allocated} allocated`
  ].join("\n");
}
async function phase(b, spec, deadline) {
  const { name, mask = 0, hour = 10, steps = 0, move, force = false, pan = false, clear, rate = 0 } = spec;
  const yaw = spec.yaw ?? b.yaw();
  const zoom2 = b.zoom();
  const setup = { done: [], yaw, hour };
  const before = b.cache();
  const drawn0 = b.gpu().drawn;
  recording = setup;
  if (clear) b.clearCache();
  b.skip(mask);
  b.force(false);
  b.aim(yaw, hour);
  await nextFrame();
  await gpuDone();
  await nextFrame();
  const g0 = b.gpu();
  const cache0 = b.cache();
  b.cpu();
  const times = /* @__PURE__ */ new Map();
  let lastSample = g0.sample;
  const frames = [];
  let last = 0;
  const done = [];
  const recordTimes = ({ sample, times: latest }) => {
    if (sample === lastSample) return;
    lastSample = sample;
    for (const [n, v] of latest) {
      if (!Number.isFinite(v)) continue;
      const a = times.get(n) ?? [];
      a.push(v);
      times.set(n, a);
    }
  };
  const capture = { done, yaw, hour };
  recording = capture;
  const started = performance.now();
  if (rate) b.clock(rate);
  b.force(force);
  if (move) {
    await new Promise((resolve) => {
      const timeout = setTimeout(resolve, Math.max(0, deadline - started));
      b.onFrame((ms) => {
        const gpu = b.gpu();
        recordTimes(gpu);
        if (last) frames.push(ms - last);
        last = ms;
        const step = gpu.drawn - g0.drawn + 1;
        if (step > steps) {
          clearTimeout(timeout);
          b.force(false);
          b.onFrame(null);
          resolve();
          return;
        }
        const pose = move(step, steps);
        capture.yaw = yaw + (pose.turn ?? 0);
        capture.hour = pose.hour ?? hour;
        b.aim(capture.yaw, capture.hour, zoom2 * (pose.scale ?? 1));
      });
    });
  } else {
    if (force || rate) {
      b.onFrame((ms) => {
        if (last) frames.push(ms - last);
        last = ms;
        recordTimes(b.gpu());
      }, force);
    }
    await wait(Math.max(0, Math.min(deadline - started, spec.ms ?? PHASE_MS)));
  }
  const seconds = (performance.now() - started) / 1e3;
  recording = null;
  b.onFrame(null);
  b.force(false);
  const g = b.gpu();
  const cache = b.cache();
  const cpu = b.cpu();
  await gpuDone();
  if (g.drawn > g0.drawn) recordTimes(b.gpu());
  const submitted = g.drawn - g0.drawn;
  const setupMs = setup.done.map((frame) => frame.ms.toFixed(1)).join(", ") || "none";
  const setupLine = `  ${clear ? "cold tile cache" : "entry with cache retained"} (submit-to-done ms ${setupMs}):
${cacheLine(before, cache0, g0.drawn - drawn0, mask)}`;
  return `${name}: ${b.canvas.width}x${b.canvas.height} px, start yaw ${yaw.toFixed(1)}\xB0, ${hour} h solar
${setupLine}
  workload: ${submitted}${steps ? `/${steps}` : ""} frames submitted in ${seconds.toFixed(2)} s (${(submitted / seconds).toFixed(1)} fps), ${g.skipped - g0.skipped} callbacks skipped when GPU occupied
  ${stats(
    frames,
    done.map((x) => x.ms)
  )}
${pan ? bearings(done) : ""}${cacheLine(cache0, cache, submitted, mask)}
${cpuLine(cpu)}
${passLines(times, g.timer)}`;
}
function header(b) {
  const a = seen.adapter;
  const info = a?.info;
  const lim = seen.device?.limits ?? a?.limits;
  const keys = [
    "maxTextureDimension2D",
    "maxBufferSize",
    "maxStorageBufferBindingSize",
    "maxComputeInvocationsPerWorkgroup",
    "maxComputeWorkgroupStorageSize"
  ];
  return [
    `Bedrock benchmark, commit ${"2639b971+edits"}, ${(/* @__PURE__ */ new Date()).toISOString()}`,
    "configuration response cache + hardware-filtered color atlas",
    `UA ${navigator.userAgent}`,
    `devicePixelRatio ${window.devicePixelRatio}, canvas ${b.canvas.width}x${b.canvas.height} px, window ${innerWidth}x${innerHeight}, screen ${screen.width}x${screen.height}`,
    `adapter vendor "${info?.vendor}" architecture "${info?.architecture}" device "${info?.device}" description "${info?.description}"`,
    `features ${a ? [...a.features].sort().join(", ") || "none" : "unknown"}; timestamp-query ${a?.features.has("timestamp-query") ? "yes" : "no"}`,
    `limits ${lim ? keys.map((k) => `${k} ${lim[k]}`).join(", ") : "unknown"}`,
    `view ${b.view()}`,
    "Full turns advance 1\xB0 per submitted frame. Comparisons use 40\xB0 latitude on June 21\u201322, 2026. Steady daylight is 10 h. Clocks use the page\u2019s half-device-pixel light steps.",
    `notes ${notes.length ? `
  ${notes.join("\n  ")}` : "none"}`
  ].join("\n");
}
var turn = { steps: 360, move: (step) => ({ turn: step }), pan: true };
var sweep = (start2, hours, pan = false) => (step, steps) => ({ turn: pan ? step : 0, hour: start2 + hours * step / steps });
var zoom = {
  steps: 60,
  force: true,
  move: (step, steps) => ({ scale: 1 - 0.7 * Math.sin(Math.PI * step / steps) })
};
var twilight = { yaw: 78, hour: 19, steps: 90, move: sweep(19, 3) };
var midnight = { ...turn, hour: 0, clear: true };
var phases = [
  { mask: RESOLVED_TERRAIN, name: "Color atlas still", clear: true, force: true },
  { ...turn, mask: RESOLVED_TERRAIN, name: "Color atlas 360\xB0" },
  { ...turn, mask: RESOLVED_TERRAIN, name: "Color atlas 360\xB0 repeat" },
  { ...zoom, mask: RESOLVED_TERRAIN, name: "Color atlas zoom in and out" },
  { ...turn, mask: RESOLVED_TERRAIN, low: true, clear: true, name: "Low wide 360\xB0" },
  { ...turn, mask: RESOLVED_TERRAIN, low: true, name: "Low wide 360\xB0 repeat" },
  { mask: RESPONSE_TERRAIN, name: "First frame", clear: true },
  { mask: RESPONSE_TERRAIN, name: "Response still", clear: true, force: true },
  { ...turn, mask: RESPONSE_TERRAIN, name: "Response 360\xB0" },
  { ...turn, mask: RESPONSE_TERRAIN, name: "Response 360\xB0 repeat" },
  { name: "Recent bearings", steps: 32, move: (step) => ({ turn: -Math.min(step, 32 - step) }) },
  { ...turn, name: "Automatic 360\xB0 \xB7 day", hour: 6, move: sweep(6, 12, true) },
  { ...turn, name: "Automatic 360\xB0 \xB7 night", hour: 18, move: sweep(18, 12, true) },
  { ...midnight, mask: RESPONSE_TERRAIN, name: "Response 360\xB0 \xB7 midnight" },
  { ...midnight, mask: RESPONSE_TERRAIN | NO_STARS, name: "Response 360\xB0 \xB7 midnight, stars off" },
  { ...twilight, mask: RESPONSE_TERRAIN, name: "Response twilight 19\u201322 h \xB7 yaw 78\xB0" },
  { ...twilight, mask: RESPONSE_TERRAIN | NO_STARS, name: "Response twilight \xB7 stars off" },
  { ...twilight, mask: RESPONSE_TERRAIN | NO_MOON, name: "Response twilight \xB7 moon off" },
  { ...twilight, mask: RESPONSE_TERRAIN | NO_MILKY_WAY, name: "Response twilight \xB7 Milky Way off" },
  { ...twilight, mask: RESPONSE_TERRAIN | NO_SKY, name: "Response twilight \xB7 sky off" },
  { mask: DIRECT_TERRAIN, name: "Direct still", force: true },
  { ...turn, mask: DIRECT_TERRAIN, name: "Direct 360\xB0" },
  { ...turn, mask: DIRECT_TERRAIN, name: "Direct 360\xB0 \xB7 day", hour: 6, move: sweep(6, 12, true) },
  { ...turn, mask: DIRECT_TERRAIN, name: "Direct 360\xB0 \xB7 night", hour: 18, move: sweep(18, 12, true) },
  { mask: RESPONSE_TERRAIN, name: "Response with moving sun, fixed view", hour: 6, steps: 120, move: sweep(6, 12) },
  { name: "Zoom to 2\xD7", steps: 1, force: true, move: () => ({ scale: 0.5 }) },
  { name: "Return and repeat zoom", steps: 4, force: true, move: (step) => ({ scale: step % 2 ? 0.5 : 1 }) },
  { ...zoom, name: "Zoom in and out" },
  {
    name: "Turn, zoom and moving light",
    hour: 6,
    steps: 60,
    move: (step, steps) => ({ ...sweep(6, 12, true)(step, steps), ...zoom.move(step, steps) })
  },
  {
    name: "Interactive time edits and held light",
    hour: 6,
    steps: 30,
    force: true,
    move: (step) => ({ turn: step, hour: 6 + 4 * Math.floor(step / 10) })
  },
  { name: "Real-time clock", hour: 7, rate: 1, ms: 6300 },
  { name: "60\xD7 clock", hour: 7, rate: 60, ms: 1e3 },
  { name: "Automatic idle" },
  { mask: PANORAMA, name: "Panorama still", force: true },
  { mask: SOLID, name: "Solid still", force: true }
];
var running = false;
async function runPhases(b, deadlineMs, progress) {
  const restorePage = b.saveView();
  b.standardView();
  const restoreView = b.saveView();
  const out = [header(b), ""];
  running = true;
  try {
    const deadline = performance.now() + deadlineMs;
    for (const [i, spec] of phases.entries()) {
      if (performance.now() >= deadline) {
        out.push(`Time limit reached before ${spec.name}.`);
        break;
      }
      progress?.(`${i + 1}/${phases.length} \xB7 ${spec.name}`);
      b.clock(0);
      restoreView();
      if (spec.low) b.lowView();
      out.push(await phase(b, spec, deadline));
    }
  } finally {
    b.clock(0);
    b.skip(null);
    b.aim(b.yaw(), null);
    b.force(false);
    b.onFrame(null);
    recording = null;
    running = false;
    restorePage();
  }
  return out.join("\n");
}
function runBench(b, progress) {
  if (running) throw new Error("The benchmark is already running.");
  return runPhases(b, 14e4, progress);
}
function wireBenchButton(bench, show2) {
  const button = document.getElementById("bench");
  const note2 = document.getElementById("bench-note");
  const box = document.getElementById("bench-text");
  button.addEventListener("click", () => {
    button.disabled = true;
    box.hidden = true;
    note2.textContent = "Benchmark running, about 2 minutes. Keep this page open and still.";
    let result;
    const text = new Promise((resolve, reject) => {
      result = runBench(bench, (line) => {
        note2.textContent = line;
      });
      result.then((t) => resolve(new Blob([t], { type: "text/plain" })), reject);
    });
    const copied = navigator.clipboard.write([new ClipboardItem({ "text/plain": text })]).then(() => "Copied. Paste the results into the chat.");
    copied.catch(async (e) => {
      show2(`bench: could not copy to the clipboard: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`);
      box.value = await result;
      box.hidden = false;
      return "The browser would not copy by itself (see the messages). Tap Copy below, or select the text.";
    }).then((m) => {
      note2.textContent = m;
      button.disabled = false;
    }).catch((e) => {
      show2(`bench: the benchmark failed: ${e instanceof Error ? `${e.message}
${e.stack ?? ""}` : String(e)}`);
      note2.textContent = "The benchmark failed (see the messages).";
      button.disabled = false;
    });
  });
  const copyButton = document.getElementById("bench-copy");
  copyButton.addEventListener("click", () => {
    navigator.clipboard.writeText(box.value).then(
      () => {
        note2.textContent = "Copied. Paste the results into the chat.";
      },
      (e) => {
        show2(`bench: could not copy to the clipboard: ${e instanceof Error ? e.message : String(e)}`);
        box.select();
        note2.textContent = "Could not copy; the text is selected, so use the system Copy.";
      }
    );
  });
}

// src/bedrock/follow.ts
var OVER_MS = 40;
var STOPPED_MS = 50;
var MOST_MS = 34;
var SLOW = 0.1;
var FAST = 0.6;
var TAKEN_UP = 60;
var FLUNG = 0.12;
function follow(p, t) {
  let path = [{ p, t }];
  let finger = p;
  let drawn = p;
  let left = [0, 0];
  const speed = () => {
    const first = path[0];
    const last = path[path.length - 1];
    const took = Math.max(16, last.t - first.t);
    return [(last.p[0] - first.p[0]) / took, (last.p[1] - first.p[1]) / took];
  };
  return {
    move(q, at) {
      const before = path.filter((s) => s.t < at);
      const recent = before.filter((s) => at - s.t <= OVER_MS);
      const kept = recent.length ? recent : before.slice(-1);
      path = [...kept, { p: q, t: at }];
    },
    at(ahead) {
      const last = path[path.length - 1].p;
      const went = [last[0] - finger[0], last[1] - finger[1]];
      const far = Math.hypot(...went);
      finger = last;
      if (far === 0) return drawn;
      const v = speed();
      const k = Math.min(1, Math.max(0, (Math.hypot(...v) - SLOW) / (FAST - SLOW)));
      const on = k * k * (3 - 2 * k) * Math.min(MOST_MS, ahead);
      const taken = Math.exp(-far / TAKEN_UP);
      left = [left[0] * taken, left[1] * taken];
      const to = [last[0] + v[0] * on + left[0], last[1] + v[1] * on + left[1]];
      const way = [went[0] / far, went[1] / far];
      const back = Math.max(0, (drawn[0] - to[0]) * way[0] + (drawn[1] - to[1]) * way[1]);
      left = [left[0] + back * way[0], left[1] + back * way[1]];
      drawn = [to[0] + back * way[0], to[1] + back * way[1]];
      return drawn;
    },
    flung(now) {
      const last = path[path.length - 1];
      const v = speed();
      const prev = path[path.length - 2];
      const stopped = Math.max(STOPPED_MS, prev ? 1.5 * (last.t - prev.t) : 0);
      return now - last.t > stopped || Math.hypot(...v) < FLUNG ? [0, 0] : v;
    }
  };
}
function seenAt({ yaw, pitch }, [x, y]) {
  const on = Math.cos(pitch) - y * Math.sin(pitch);
  return { yaw: yaw + Math.atan2(x, on), pitch: Math.atan2(Math.sin(pitch) + y * Math.cos(pitch), Math.hypot(x, on)) };
}
function turnedTo(what, [x, y], from) {
  const high = Math.sin(what.pitch) * Math.hypot(1, x, y) / Math.hypot(1, y);
  const a = Math.asin(Math.min(1, Math.max(-1, high)));
  const turn2 = Math.atan(y);
  const near = [a - turn2, Math.sign(a || 1) * Math.PI - a - turn2].sort(
    (p, q) => Math.abs(p - from.pitch) - Math.abs(q - from.pitch)
  );
  const most = 89 * Math.PI / 180;
  const pitch = Math.min(most, Math.max(-most, near[0]));
  const yaw = what.yaw - Math.atan2(x, Math.cos(pitch) - y * Math.sin(pitch));
  const round = 2 * Math.PI;
  return { yaw: yaw - round * Math.round((yaw - from.yaw) / round), pitch };
}

// src/bedrock/version.ts
var BUILD_TIME = "2026-12-26T14:15:30.417Z";
var REPO = "https://github.com/healtoletgo/phylomorph";
var stamp = (iso) => {
  const d = new Date(iso);
  const h = d.getHours();
  return `${d.toLocaleString("en-US", { month: "short" })} ${d.getDate()} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
};
function wireVersion(note2) {
  const built = document.getElementById("built");
  const reload = document.getElementById("reload");
  built.textContent = `${stamp(BUILD_TIME)} \xB7 ${"2639b9717cdd00076a1d6b667440eaa6cdb0b30f".slice(0, 7)}${true ? " + edits" : ""}`;
  built.href = `${REPO}/commit/${"2639b9717cdd00076a1d6b667440eaa6cdb0b30f"}`;
  built.title = `the commit this build is from: ${"2639b9717cdd00076a1d6b667440eaa6cdb0b30f".slice(0, 7)}${true ? ", with edits since" : ""}`;
  let latest = BUILD_TIME;
  reload.onclick = () => {
    location.href = `${location.pathname}?v=${encodeURIComponent(latest)}${location.hash}`;
  };
  let failing = false;
  const check = async () => {
    if (document.hidden) return;
    try {
      const res = await fetch(`built.txt?${Date.now()}`, { cache: "no-store", signal: AbortSignal.timeout(15e3) });
      if (!res.ok) throw new Error(`built.txt: HTTP ${res.status}`);
      const t = (await res.text()).trim();
      if (!/^\d{4}-/.test(t)) throw new Error(`built.txt is not a build stamp: ${t.slice(0, 40)}`);
      failing = false;
      latest = t;
      const newer = t !== BUILD_TIME;
      reload.classList.toggle("newer", newer);
      reload.title = newer ? "New version: reload" : "Reload";
      reload.setAttribute("aria-label", reload.title);
    } catch (e) {
      if (!failing) note2(`whether a new version is out could not be checked: ${e}`);
      failing = true;
    }
  };
  const tick = () => {
    check().catch((e) => note2(`checking for a new version failed: ${e}`));
  };
  setInterval(tick, 5e3);
  document.addEventListener("visibilitychange", tick);
  tick();
}

// src/bedrock/main.ts
var canvas = document.getElementById("view");
var messages = document.getElementById("messages");
var frameMs = document.getElementById("frame-ms");
function pairs(flat) {
  const out = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([String(flat[i]), Number(flat[i + 1])]);
  return out;
}
function show(text) {
  console.error(text);
  messages.textContent += `${text}
`;
}
wireVersion(note);
var sizeChanged = true;
var wake = () => void 0;
function size() {
  const dpr = window.devicePixelRatio || 1;
  return {
    w: Math.max(1, Math.round(canvas.clientWidth * dpr)),
    h: Math.max(1, Math.round(canvas.clientHeight * dpr))
  };
}
for (const g of ["gesturestart", "gesturechange", "gestureend"])
  document.addEventListener(g, (e) => e.preventDefault());
addEventListener("wheel", (e) => e.ctrlKey && e.preventDefault(), { passive: false });
async function chosenView() {
  const landUrl = new URL(`land.json?v=${BUILD_TIME}`, import.meta.url);
  const landReply = await fetch(landUrl);
  if (!landReply.ok) throw new Error(`could not read ${landUrl}: ${landReply.status} ${landReply.statusText}`);
  const land = await landReply.json();
  const wanted = new URLSearchParams(location.hash.slice(1)).get("view");
  if (wanted === null) return land.views[0];
  const found = land.views.find((v) => v.name === wanted);
  if (found) return found;
  show(
    `the address says view=${wanted}, which the scene has none of; it has: ${land.views.map((v) => v.name).join(", ")}. The first is used.`
  );
  return land.views[0];
}
async function start() {
  if (!("gpu" in navigator)) {
    throw new Error("This browser has no WebGPU, which Bedrock needs. Try a current Chrome, Edge or Safari.");
  }
  watchGpu(show);
  await init({ module_or_path: new URL(`bedrock_bg.wasm?v=${BUILD_TIME}`, import.meta.url) });
  let footprint = size();
  new ResizeObserver(() => {
    sizeChanged = true;
    wake();
  }).observe(canvas);
  canvas.width = footprint.w;
  canvas.height = footprint.h;
  const bedrock = await Bedrock.create(canvas, show);
  const evaluate = sceneEvaluator(bedrock, canvas);
  const openedAt = /* @__PURE__ */ new Date();
  const readAddress = () => {
    const words = new URLSearchParams(location.hash.slice(1));
    const asked = whenOfAddress(words, openedAt);
    for (const m of asked.mistakes) show(m);
    const modes = [
      ["reference", REFERENCE_TERRAIN],
      ["direct", DIRECT_TERRAIN],
      ["fallback", FALLBACK_TERRAIN],
      ["resolved", RESOLVED_TERRAIN],
      ["lit", RESOLVED_TERRAIN],
      ["response", RESPONSE_TERRAIN],
      ["surface", RESPONSE_TERRAIN],
      ["solid", SOLID],
      ["panorama", PANORAMA]
    ];
    const mask = modes.find(([name]) => words.has(name))?.[1] ?? 0;
    const rate = Number(words.get("rate"));
    if (words.has("rate") && rate !== 1 && rate !== 60) show("rate must be 1 or 60");
    return { when: asked.when, mask, sun: words.has("sun"), rate: rate === 1 || rate === 60 ? rate : 0 };
  };
  const SCROLL_TURNS = 2.5;
  const COAST_MS = 325;
  const MAX_ZOOM = 5;
  const WIDEST = 50;
  const RAD4 = Math.PI / 180;
  let view = { zoom: 40, yaw: 0, pitch: 7 };
  const chosen = await chosenView();
  if (chosen) view = { zoom: chosen.fov, yaw: chosen.pan, pitch: chosen.tilt };
  let address = readAddress();
  let addressChanged = false;
  let sunStarted;
  let sunPaused;
  let benchMask = null;
  addEventListener("hashchange", () => {
    addressChanged = true;
    wake();
  });
  const tanHalf = (deg) => Math.tan(deg * Math.PI / 360);
  const fromTanHalf = (t) => 2 * Math.atan(t) * 180 / Math.PI;
  const ref = () => Math.max(1, Math.min(innerWidth, innerHeight));
  const widest = () => fromTanHalf(tanHalf(WIDEST) * ref() / Math.max(1, canvas.clientWidth, canvas.clientHeight));
  const fovAt = (f) => fromTanHalf(tanHalf(Math.min(f, widest())) * canvas.clientHeight / ref());
  const look = (v) => {
    view = { ...view, ...v };
    wake();
    view.pitch = Math.min(89, Math.max(-89, view.pitch));
    view.zoom = Math.min(widest(), Math.max(MAX_ZOOM, view.zoom));
    return view;
  };
  const carry = (right, down) => {
    const per = 360 / Math.PI * tanHalf(fovAt(view.zoom)) / canvas.clientHeight;
    const turn2 = per / Math.max(0.2, Math.cos(view.pitch * RAD4));
    look({ yaw: view.yaw - right * turn2, pitch: view.pitch + down * per });
  };
  const magnify = (times) => {
    look({ zoom: Math.min(view.zoom, widest()) / times });
  };
  const touches = /* @__PURE__ */ new Map();
  const lookNow = () => ({ yaw: view.yaw * RAD4, pitch: view.pitch * RAD4 });
  const spotOf = ([x, y]) => {
    const t = 2 * tanHalf(fovAt(view.zoom)) / canvas.clientHeight;
    return [(x - canvas.clientWidth / 2) * t, (canvas.clientHeight / 2 - y) * t];
  };
  const gaps = [];
  let grabbed = null;
  const grab = (p, t) => {
    grabbed = { finger: follow(p, t), what: seenAt(lookNow(), spotOf(p)) };
  };
  const keepUnder = () => {
    if (!grabbed) return;
    const recent = gaps.slice(-9).sort((a, b) => a - b);
    const p = grabbed.finger.at(recent[recent.length >> 1] ?? 1e3 / 60);
    const to = turnedTo(grabbed.what, spotOf(p), lookNow());
    const [yaw, pitch] = [to.yaw / RAD4, to.pitch / RAD4];
    if (Math.abs(yaw - view.yaw) > 1e-6 || Math.abs(pitch - view.pitch) > 1e-6) look({ yaw, pitch });
  };
  let coasting = null;
  const fling = (now) => {
    if (!grabbed) return;
    const v = grabbed.finger.flung(now);
    if (v[0] === 0 && v[1] === 0) return;
    const from = lookNow();
    const [x, y] = grabbed.finger.at(0);
    const a = turnedTo(grabbed.what, spotOf([x, y]), from);
    const b = turnedTo(grabbed.what, spotOf([x + 8 * v[0], y + 8 * v[1]]), from);
    coasting = { yaw: (b.yaw - a.yaw) / RAD4 / 8, pitch: (b.pitch - a.pitch) / RAD4 / 8, at: view };
  };
  const coast = (ms) => {
    if (!coasting) return;
    if (view !== coasting.at) {
      coasting = null;
      return;
    }
    const dt = Math.min(50, ms);
    const fall = Math.exp(-dt / COAST_MS);
    const gone = COAST_MS * (1 - fall);
    const at = look({ yaw: view.yaw + coasting.yaw * gone, pitch: view.pitch + coasting.pitch * gone });
    const next = { yaw: coasting.yaw * fall, pitch: coasting.pitch * fall, at };
    const aPixel = 360 / Math.PI / canvas.clientHeight * tanHalf(fovAt(view.zoom));
    coasting = Math.hypot(next.yaw, next.pitch) > 6e-3 * aPixel ? next : null;
  };
  const pointerAt = (e) => {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  canvas.addEventListener("pointerdown", (e) => {
    if (benchMask !== null) return;
    coasting = null;
    canvas.setPointerCapture(e.pointerId);
    wake();
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 1) grab(pointerAt(e), e.timeStamp);
    else grabbed = null;
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!touches.has(e.pointerId)) return;
    const was = [...touches.values()];
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    const now = [...touches.values()];
    if (now.length === 2) {
      const d = (q) => Math.hypot((q[0]?.[0] ?? 0) - (q[1]?.[0] ?? 0), (q[0]?.[1] ?? 0) - (q[1]?.[1] ?? 0));
      if (d(now) > 0 && d(was) > 0) magnify(d(now) / d(was));
    } else grabbed?.finger.move(pointerAt(e), e.timeStamp);
  });
  for (const t of ["pointerup", "pointercancel"])
    canvas.addEventListener(t, (e) => {
      touches.delete(e.pointerId);
      if (t === "pointerup" && touches.size === 0) fling(e.timeStamp);
      const [left] = touches.values();
      grabbed = null;
      if (touches.size === 1 && left) {
        const box = canvas.getBoundingClientRect();
        grab([left[0] - box.left, left[1] - box.top], e.timeStamp);
      }
    });
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      if (benchMask !== null) return;
      if (e.ctrlKey) magnify(Math.exp(-0.01 * Math.max(-25, Math.min(25, e.deltaY))));
      else {
        const px = SCROLL_TURNS * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
        carry(-e.deltaX * px, -e.deltaY * px);
      }
    },
    { passive: false }
  );
  let pinched = 1;
  canvas.addEventListener("gesturestart", () => {
    pinched = 1;
  });
  canvas.addEventListener("gesturechange", (e) => {
    const { scale } = e;
    if (benchMask !== null || touches.size > 0 || !(scale > 0)) return;
    magnify(scale / pinched);
    pinched = scale;
  });
  addEventListener("keydown", (e) => {
    if (benchMask !== null) return;
    const k = e.key;
    if (k === "ArrowLeft") look({ yaw: view.yaw - 3 });
    else if (k === "ArrowRight") look({ yaw: view.yaw + 3 });
    else if (k === "ArrowUp") look({ pitch: view.pitch + 3 });
    else if (k === "ArrowDown") look({ pitch: view.pitch - 3 });
    else if (k === "+" || k === "=") magnify(1.1);
    else if (k === "-") magnify(1 / 1.1);
  });
  addEventListener("resize", () => {
    sizeChanged = true;
    look({});
  });
  window.bedrockView = () => ({ ...view });
  let lastT = 0;
  let onFrame = null;
  let driveFrames = true;
  let benchHour = null;
  let benchRate = 0;
  let benchStarted;
  let sampledMs = 0;
  let benchSampledMs = 0;
  let clockTimer;
  const bench = {
    onFrame: (cb, drive = true) => {
      onFrame = cb;
      driveFrames = drive;
      if (cb && drive) wake();
    },
    yaw: () => view.yaw,
    zoom: () => view.zoom,
    aim: (yaw, hour, zoom2) => {
      look({ yaw, zoom: zoom2 ?? view.zoom });
      benchHour = hour;
    },
    clock: (rate) => {
      benchRate = rate;
      benchStarted = void 0;
      benchSampledMs = 0;
      wake();
    },
    clearCache: () => bedrock.clear_cache(),
    cpu: () => {
      const out = { frame: cpuFrame.slice(), draw: cpuDraw.slice() };
      cpuFrame.length = 0;
      cpuDraw.length = 0;
      return out;
    },
    skip: (mask) => {
      if (benchMask === null && mask !== null) {
        grabbed = null;
        coasting = null;
        touches.clear();
        sunPaused = performance.now();
      } else if (mask === null && sunPaused !== void 0) {
        if (sunStarted !== void 0) sunStarted += performance.now() - sunPaused;
        sunPaused = void 0;
      }
      benchMask = mask;
      wake();
    },
    view: () => `zoom ${view.zoom.toFixed(1)} yaw ${view.yaw.toFixed(1)} pitch ${view.pitch.toFixed(1)} fov ${fovAt(view.zoom).toFixed(1)} deg, ${address.when.date} at ${address.when.time.toFixed(2)} h, latitude ${address.when.lat} deg`,
    gpu: () => ({
      timer: bedrock.has_gpu_timer(),
      skipped: bedrock.skipped(),
      drawn: bedrock.drawn(),
      sample: bedrock.gpu_sample(),
      times: pairs(bedrock.gpu_times())
    }),
    cache: () => ({
      response: bedrock.response_tiles(),
      resolved: bedrock.resolved_tiles(),
      allocated: bedrock.cache_bytes(),
      stats: bedrock.cache_stats()
    }),
    force: (force) => {
      bedrock.set_bench(force, benchMask !== null);
      if (force) wake();
    },
    standardView: () => {
      look({ zoom: 40, yaw: 9, pitch: 8 });
    },
    lowView: () => {
      look({ zoom: 29.2, yaw: 9, pitch: 1.2 });
    },
    saveView: () => {
      const saved = view;
      return () => look(saved);
    },
    canvas
  };
  window.bedrockBench = () => runBench(bench, void 0);
  window.bedrockTurnTest = (frames, stepDeg) => new Promise((resolve) => {
    let n = 0;
    bedrock.set_bench(true, true);
    wake();
    driveFrames = true;
    onFrame = () => {
      if (n++ >= frames) {
        onFrame = null;
        bedrock.set_bench(false, false);
        resolve();
      } else look({ yaw: view.yaw + stepDeg });
    };
  });
  wireBenchButton(bench, show);
  const frameGaps = [];
  const gpuMs = [];
  const cpuFrame = [];
  const cpuDraw = [];
  let shown = 0;
  let queued = false;
  const draw = (ms) => {
    const t0 = performance.now();
    if (addressChanged) {
      addressChanged = false;
      address = readAddress();
      sunStarted = void 0;
      sampledMs = 0;
    }
    if (sizeChanged) {
      sizeChanged = false;
      footprint = size();
      if (footprint.w !== canvas.width || footprint.h !== canvas.height) look({});
    }
    if (lastT) gaps.push(ms - lastT);
    if (gaps.length > 240) gaps.shift();
    coast(lastT ? ms - lastT : 16);
    onFrame?.(ms);
    if (lastT) frameGaps.push(ms - lastT);
    lastT = ms;
    keepUnder();
    if (frameGaps.length > 60) frameGaps.shift();
    if (++shown % 15 === 0) {
      if (bedrock.has_gpu_timer()) {
        const land = pairs(bedrock.gpu_times()).find(([pass]) => pass.startsWith("land"));
        if (land) gpuMs.push(land[1]);
        if (gpuMs.length > 8) gpuMs.shift();
      }
      if (frameGaps.length) {
        const sorted = [...frameGaps].sort((a, b) => a - b);
        const g = [...gpuMs].sort((a, b) => a - b);
        const gpu = g.length ? `, GPU ${(g[g.length >> 1] ?? 0).toFixed(1)} ms` : "";
        frameMs.textContent = `${(sorted[sorted.length >> 1] ?? 0).toFixed(1)} ms${gpu}`;
      }
    }
    const t1 = performance.now();
    const loopSun = address.sun && benchMask === null;
    let when = address.when;
    const rate = benchMask === null ? address.rate : benchRate;
    if (clockTimer !== void 0) {
      clearTimeout(clockTimer);
      clockTimer = void 0;
    }
    if (benchHour !== null) {
      when = summerLight(benchHour % 24);
      if (benchHour >= 24) when.date = "2026-06-22";
    } else if (loopSun) {
      sunStarted ??= ms;
      when = summerLight(12 - 6 * Math.cos((ms - sunStarted) * Math.PI / 12e3));
    }
    const fov = fovAt(view.zoom) * RAD4;
    if (rate && !loopSun) {
      const atPage = benchMask === null;
      const started = (atPage ? sunStarted : benchStarted) ?? ms;
      const clock = clockLight(when, ms - started, atPage ? sampledMs : benchSampledMs, rate, fov, footprint);
      if (atPage) {
        sunStarted = started;
        sampledMs = clock.sampledMs;
      } else {
        benchStarted = started;
        benchSampledMs = clock.sampledMs;
      }
      when = clock.when;
      clockTimer = window.setTimeout(schedule, Math.max(1, started + clock.nextMs - performance.now()));
    }
    const pending = evaluate({ view: { ...lookNow(), fov }, footprint, when }, benchMask ?? address.mask);
    const t2 = performance.now();
    cpuFrame.push(t2 - t1);
    if (cpuFrame.length > 600) cpuFrame.shift();
    cpuDraw.push(performance.now() - t0);
    if (cpuDraw.length > 600) cpuDraw.shift();
    queued = false;
    if (coasting || grabbed || touches.size > 0 || onFrame && driveFrames || loopSun || pending) schedule();
    else {
      lastT = 0;
      gaps.length = 0;
      frameGaps.length = 0;
    }
  };
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  };
  wake = schedule;
  document.addEventListener("visibilitychange", schedule);
  schedule();
}
start().catch((e) => {
  show(e instanceof Error ? `${e.message}
${e.stack ?? ""}` : String(e));
});
//# sourceMappingURL=main.js.map
