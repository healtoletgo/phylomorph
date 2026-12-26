// Vendored from Terrain's sky/lights.ts (Terrain's sky, ported unchanged so Landfall owns its sky; since 2026-12-15 the only copy: Terrain's pages import it).
// the sun and moon as lights (colour, intensity) by elevation.
// From takustaqu/atmosphere (MIT, see LICENSE): the model verbatim, only moved into a module. Left untyped on purpose (it is the library's own arithmetic).
// @ts-nocheck


export var MOON_RELATIVE = 0.15;
export var clamp017 = (v) => Math.min(1, Math.max(0, v));
export var smoothstep = (e0, e1, x) => {
  const t = clamp017((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
export var decode = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
export var encode = (c) => c <= 31308e-7 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
export var luminance = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
export function dirFromAngles(elevation, azimuth) {
  const ce = Math.cos(elevation);
  return [ce * Math.sin(azimuth), Math.sin(elevation), ce * Math.cos(azimuth)];
}
export function normalizedColor(display) {
  const lin = [decode(display[0]), decode(display[1]), decode(display[2])];
  const m = Math.max(lin[0], lin[1], lin[2], 1e-6);
  return [lin[0] / m, lin[1] / m, lin[2] / m];
}
export function toView(d, cam) {
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
  const x = d[0] * cy - d[2] * sy, z0 = d[0] * sy + d[2] * cy;
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  return [x, d[1] * cp - z0 * sp, d[1] * sp + z0 * cp];
}
export function celestial(elevation, azimuth, cam, aspect, color, visibility, scale) {
  const direction = dirFromAngles(elevation, azimuth);
  const view = toView(direction, cam);
  const t = Math.tan(cam.fov / 2);
  const z = Math.max(view[2], 1e-4);
  return {
    direction,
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
export function celestialLights(s, camera, aspect) {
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
export function median(a) {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

