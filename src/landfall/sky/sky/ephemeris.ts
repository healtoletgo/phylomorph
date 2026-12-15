// Vendored from Terrain's sky/ephemeris.ts (Terrain's sky, ported unchanged so Landfall owns its sky; since 2026-12-15 the only copy: Terrain's pages import it).
// sun, moon, phase and eclipse from the date and the place (Meeus).
// From takustaqu/atmosphere (MIT, see LICENSE): the model verbatim, only moved into a module. Left untyped on purpose (it is the library's own arithmetic).
// @ts-nocheck


export var RAD = Math.PI / 180;
export var DAY_MS = 864e5;
export var J1970 = 2440588;
export var J2000 = 2451545;
export var OBLIQUITY = 23.4397 * RAD;
export function solarPosition(date, loc) {
  const d = date.getTime() / DAY_MS - 0.5 + J1970 - J2000;
  const M = RAD * (357.5291 + 0.98560028 * d);
  const C2 = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 3e-4 * Math.sin(3 * M));
  const L = M + C2 + RAD * 102.9372 + Math.PI;
  const dec = Math.asin(Math.sin(OBLIQUITY) * Math.sin(L));
  const ra = Math.atan2(Math.sin(L) * Math.cos(OBLIQUITY), Math.cos(L));
  return toHorizontal(ra, dec, d, loc);
}
export function toHorizontal(ra, dec, d, loc) {
  const lw = RAD * -loc.longitude;
  const phi = RAD * loc.latitude;
  const H = RAD * (280.16 + 360.9856235 * d) - lw - ra;
  const elevation = Math.asin(
    Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)
  );
  const azimuth = Math.atan2(
    Math.sin(H),
    Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)
  ) + Math.PI;
  return { elevation, azimuth: (azimuth % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) };
}
export function daysSinceJ2000(date) {
  return date.getTime() / DAY_MS - 0.5 + J1970 - J2000;
}
export function deltaT(date) {
  const y = Math.min(Math.max(date.getUTCFullYear(), 1950), 2050);
  return y < 2e3 ? 29 + (y - 1950) * 0.68 : 64 + (y - 2e3) * 0.2;
}
export function centuriesTT(date) {
  return (daysSinceJ2000(date) + deltaT(date) / 86400) / 36525;
}
export var norm360 = (x) => (x % 360 + 360) % 360;
export var LR_TERMS = [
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
export var B_TERMS = [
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
export function lunarEcliptic(date) {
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
export function solarEcliptic(date) {
  const T = centuriesTT(date);
  const L0 = 280.46646 + 36000.76983 * T + 3032e-7 * T * T;
  const M = RAD * norm360(357.52911 + 35999.05029 * T - 1537e-7 * T * T);
  const C2 = (1.914602 - 4817e-6 * T - 14e-6 * T * T) * Math.sin(M) + (0.019993 - 101e-6 * T) * Math.sin(2 * M) + 289e-6 * Math.sin(3 * M);
  const e = 0.016708634 - 42037e-9 * T;
  const R = 1.000001018 * (1 - e * e) / (1 + e * Math.cos(M + RAD * C2));
  return { longitude: RAD * norm360(L0 + C2 - 5691611e-9 / R), distance: R };
}
export function obliquityOfDate(date) {
  return RAD * (23.4392911 - 0.0130042 * centuriesTT(date));
}
export function lunarPosition(date, loc) {
  const d = daysSinceJ2000(date);
  const { longitude: l, latitude: b } = lunarEcliptic(date);
  const eps = obliquityOfDate(date);
  const dec = Math.asin(
    Math.sin(b) * Math.cos(eps) + Math.cos(b) * Math.sin(eps) * Math.sin(l)
  );
  const ra = Math.atan2(
    Math.sin(l) * Math.cos(eps) - Math.tan(b) * Math.sin(eps),
    Math.cos(l)
  );
  const { elevation, azimuth } = toHorizontal(ra, dec, d, loc);
  const sun = solarPosition(date, loc);
  return { elevation, azimuth, phase: illuminatedFraction(sun, { elevation, azimuth }) };
}
export function lunarEclipse(date) {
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
export function discCovered(r, R, d) {
  if (d >= r + R) return 0;
  if (d <= R - r) return 1;
  if (d <= r - R) return R * R / (r * r);
  const acos = (x) => Math.acos(Math.min(Math.max(x, -1), 1));
  const a = acos((d * d + r * r - R * R) / (2 * d * r));
  const b = acos((d * d + R * R - r * r) / (2 * d * R));
  const lens = r * r * a + R * R * b - 0.5 * Math.sqrt(Math.max((-d + r + R) * (d + r - R) * (d - r + R) * (d + r + R), 0));
  return Math.min(Math.max(lens / (Math.PI * r * r), 0), 1);
}
export function illuminatedFraction(sun, moon) {
  const a = toVec(sun), b = toVec(moon);
  const cosE = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return (1 - cosE) / 2;
}
export function toVec(p) {
  const ce = Math.cos(p.elevation);
  return [ce * Math.sin(p.azimuth), Math.sin(p.elevation), ce * Math.cos(p.azimuth)];
}
export function nominalSolarPosition(timeOfDay) {
  const phase = (timeOfDay - 6) / 12;
  return {
    elevation: Math.asin(Math.sin(phase * Math.PI) * 0.72),
    azimuth: Math.PI / 2 + phase * Math.PI
    // east → south → west
  };
}
export function nominalLunarPosition(timeOfDay) {
  return { ...nominalSolarPosition(timeOfDay + 12), phase: 1 };
}

// ../../../../../../private/tmp/claude-501/s/331944597911/scratchpad/atmo/atmosphere/src/time.ts
export function toDate(t) {
  if (t instanceof Date) return Number.isNaN(t.getTime()) ? null : t;
  if (typeof t === "string" && /\d{4}-\d{2}-\d{2}/.test(t)) {
    const d = new Date(t);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}
export function toTimeOfDay(t) {
  if (typeof t === "number") return (t % 24 + 24) % 24;
  const d = toDate(t);
  if (d) return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  if (typeof t === "string") {
    const m = /^(\d{1,2})(?::(\d{2}))?/.exec(t.trim());
    if (m) return ((Number(m[1]) + Number(m[2] ?? 0) / 60) % 24 + 24) % 24;
  }
  return 12;
}
