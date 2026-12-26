// src/arising/lens.js
var rad = Math.PI / 180;
var RECTILINEAR_MIN_Z = 0.05;
var clamp = (value, min, max) => Math.max(min, Math.min(max, value));
var wrap = (value, period) => (value % period + period) % period;
var lenses = ["perspective", "stereographic", "equidistant", "canvas"];
var detailField = 5;
var windowField = globalThis.matchMedia?.("(pointer: coarse)").matches ? 23 : 32;
var comfortable = 57;
var expansive = 90;
function maxField(lens, width, height) {
  if (lens === "perspective") return 179;
  if (lens === "stereographic") return 359;
  const long = Math.max(width, height, 1);
  if (lens === "canvas") return Math.floor(Math.min(360, 180 * long / Math.max(1, height)));
  return Math.floor(359 * long / Math.max(1, Math.hypot(width, height)));
}
function radius(lens, angle) {
  if (lens === "perspective") return Math.tan(angle);
  return lens === "stereographic" ? 2 * Math.tan(angle / 2) : angle;
}
function angleAt(lens, r) {
  return lens === "perspective" ? Math.atan(r) : lens === "stereographic" ? 2 * Math.atan(r / 2) : r;
}
function zoom(view, scale) {
  const r = radius(view.lens, Math.max(0.1, view.fov) * rad / 2);
  return 2 * angleAt(view.lens, r / scale) / rad;
}
function focal({ lens, fov }, width, height) {
  return Math.max(width, height) / (2 * radius(lens, fov * rad / 2));
}
function boundedTilt(view, width, height) {
  const limit = view.lens === "canvas" ? 90 - view.fov * 0.5 * height / Math.max(1, width, height) : 89;
  return Math.max(-limit, Math.min(limit, view.tilt));
}
function direction(view, x, y, width, height) {
  const dx = x - width / 2, dy = height / 2 - y;
  if (view.lens === "canvas") {
    const f = focal(view, width, height);
    const az = view.pan * rad + dx / f, alt = view.tilt * rad + dy / f;
    return [Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt)];
  }
  const distance = Math.hypot(dx, dy);
  const r = distance / focal(view, width, height);
  const angle = angleAt(view.lens, r);
  const scale = distance ? Math.sin(angle) / distance : 0;
  const tilt = view.tilt * rad, pan = view.pan * rad;
  const up = dy * scale, right = dx * scale, forward = Math.cos(angle);
  const horizontal = forward * Math.cos(tilt) - up * Math.sin(tilt);
  return [
    right * Math.cos(pan) + horizontal * Math.sin(pan),
    forward * Math.sin(tilt) + up * Math.cos(tilt),
    horizontal * Math.cos(pan) - right * Math.sin(pan)
  ];
}
function project(view, [east, up, north], width, height) {
  if (!view.fov) return null;
  const tilt = view.tilt * rad, pan = view.pan * rad;
  if (view.lens === "canvas") {
    const f = focal(view, width, height);
    const delta = Math.atan2(east, north) - pan;
    return [
      width / 2 + f * Math.atan2(Math.sin(delta), Math.cos(delta)),
      height / 2 + f * (tilt - Math.atan2(up, Math.hypot(east, north)))
    ];
  }
  const x = east * Math.cos(pan) - north * Math.sin(pan);
  const h = east * Math.sin(pan) + north * Math.cos(pan);
  const y = up * Math.cos(tilt) - h * Math.sin(tilt);
  const z = up * Math.sin(tilt) + h * Math.cos(tilt);
  if (z <= (view.lens === "perspective" ? RECTILINEAR_MIN_Z : 0) && (view.lens === "perspective" || x === 0 && y === 0))
    return null;
  const d = Math.hypot(x, y);
  const k = d ? focal(view, width, height) * radius(view.lens, Math.atan2(d, z)) / d : 0;
  return [width / 2 + x * k, height / 2 - y * k];
}
function aboveGround(view, width, height, ceiling) {
  if (!view.fov || !(width > 0) || !(height > 0)) return false;
  const steps = 16;
  for (let n = 0; n <= steps; n++) {
    const t = n / steps;
    for (const [x, y] of [
      [t * width, 0],
      [t * width, height],
      [0, t * height],
      [width, t * height]
    ]) {
      const [, up] = direction(view, x, y, width, height);
      if (!(Math.asin(Math.max(-1, Math.min(1, up))) > ceiling)) return false;
    }
  }
  return true;
}
var VIEW = ["pan", "tilt", "fov", "lens"];
var OLD = /* @__PURE__ */ new Map([
  ["yaw", "pan"],
  ["pitch", "tilt"]
]);
var nameNow = (name) => OLD.get(name) ?? name;
var renamed = (saved) => Object.fromEntries(Object.entries(saved).map(([name, value]) => [nameNow(name), value]));
function viewOf(saved) {
  const { pan, tilt, fov, lens } = renamed(saved);
  return { pan, tilt, fov, lens };
}

export {
  clamp,
  wrap,
  lenses,
  detailField,
  windowField,
  comfortable,
  expansive,
  maxField,
  zoom,
  focal,
  boundedTilt,
  direction,
  project,
  aboveGround,
  VIEW,
  nameNow,
  renamed,
  viewOf
};
