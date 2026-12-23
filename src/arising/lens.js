// The field spans the longer edge, as in Landfall. Radii are in focal lengths.
const rad = Math.PI / 180;
/** A rectilinear lens shows a point only where z > this: the same near limit as `lens_project` in crates/arising/src/sky.rs. */
const RECTILINEAR_MIN_Z = 0.05;
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const wrap = (value, period) => ((value % period) + period) % period;
export const lenses = ['perspective', 'stereographic', 'equidistant', 'canvas'];
export const detailField = 5;
export const windowField = globalThis.matchMedia?.('(pointer: coarse)').matches ? 23 : 32;
export const comfortable = 57;
export const expansive = 90;
// Keep the singular endpoint off each projection. For a fisheye, the
// corner reaches the antipode first. Canvas can span exactly one map.
export function maxField(lens, width, height) {
  if (lens === 'perspective') return 179;
  if (lens === 'stereographic') return 359;
  const long = Math.max(width, height, 1);
  if (lens === 'canvas') return Math.floor(Math.min(360, (180 * long) / Math.max(1, height)));
  return Math.floor((359 * long) / Math.max(1, Math.hypot(width, height)));
}
function radius(lens, angle) {
  if (lens === 'perspective') return Math.tan(angle);
  return lens === 'stereographic' ? 2 * Math.tan(angle / 2) : angle;
}
function angleAt(lens, r) {
  return lens === 'perspective' ? Math.atan(r) : lens === 'stereographic' ? 2 * Math.atan(r / 2) : r;
}
export function zoom(view, scale) {
  const r = radius(view.lens, (Math.max(0.1, view.fov) * rad) / 2);
  return (2 * angleAt(view.lens, r / scale)) / rad;
}
export function focal({ lens, fov }, width, height) {
  return Math.max(width, height) / (2 * radius(lens, (fov * rad) / 2));
}
// Keep the whole window on one copy of the map. Longitude wraps freely.
export function boundedPitch(view, width, height) {
  const limit = view.lens === 'canvas' ? 90 - (view.fov * 0.5 * height) / Math.max(1, width, height) : 89;
  return Math.max(-limit, Math.min(limit, view.pitch));
}
export function direction(view, x, y, width, height) {
  const dx = x - width / 2,
    dy = height / 2 - y;
  if (view.lens === 'canvas') {
    const f = focal(view, width, height);
    const az = view.yaw * rad + dx / f,
      alt = view.pitch * rad + dy / f;
    return [Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt)];
  }
  const distance = Math.hypot(dx, dy);
  const r = distance / focal(view, width, height);
  const angle = angleAt(view.lens, r);
  const scale = distance ? Math.sin(angle) / distance : 0;
  const pitch = view.pitch * rad,
    yaw = view.yaw * rad;
  const up = dy * scale,
    right = dx * scale,
    forward = Math.cos(angle);
  const horizontal = forward * Math.cos(pitch) - up * Math.sin(pitch);
  return [
    right * Math.cos(yaw) + horizontal * Math.sin(yaw),
    forward * Math.sin(pitch) + up * Math.cos(pitch),
    horizontal * Math.cos(yaw) - right * Math.sin(yaw),
  ];
}
export function project(view, [east, up, north], width, height) {
  if (!view.fov) return null;
  const pitch = view.pitch * rad,
    yaw = view.yaw * rad;
  if (view.lens === 'canvas') {
    const f = focal(view, width, height);
    const delta = Math.atan2(east, north) - yaw;
    return [
      width / 2 + f * Math.atan2(Math.sin(delta), Math.cos(delta)),
      height / 2 + f * (pitch - Math.atan2(up, Math.hypot(east, north))),
    ];
  }
  const x = east * Math.cos(yaw) - north * Math.sin(yaw);
  const h = east * Math.sin(yaw) + north * Math.cos(yaw);
  const y = up * Math.cos(pitch) - h * Math.sin(pitch);
  const z = up * Math.sin(pitch) + h * Math.cos(pitch);
  if (
    z <= (view.lens === 'perspective' ? RECTILINEAR_MIN_Z : 0) &&
    (view.lens === 'perspective' || (x === 0 && y === 0))
  )
    return null;
  const d = Math.hypot(x, y);
  const k = d ? (focal(view, width, height) * radius(view.lens, Math.atan2(d, z))) / d : 0;
  return [width / 2 + x * k, height / 2 - y * k];
}

/**
 * Whether every ray of the view points above `ceiling` (radians of elevation): the view then holds no land and no sea, so
 * nothing in it can move with the wind. The frame's whole border is sampled (the lowest ray of any lens is on it).
 */
export function aboveGround(view, width, height, ceiling) {
  if (!view.fov || !(width > 0) || !(height > 0)) return false;
  const steps = 16;
  for (let n = 0; n <= steps; n++) {
    const t = n / steps;
    for (const [x, y] of [
      [t * width, 0],
      [t * width, height],
      [0, t * height],
      [width, t * height],
    ]) {
      const [, up] = direction(view, x, y, width, height);
      if (!(Math.asin(Math.max(-1, Math.min(1, up))) > ceiling)) return false;
    }
  }
  return true;
}
