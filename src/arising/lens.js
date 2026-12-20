// The field spans the longer edge, as in Landfall. Radii are in focal lengths.
const rad = Math.PI / 180;
export const lenses = ['perspective', 'stereographic', 'equidistant', 'canvas'];
function radius(lens, angle) {
  if (lens === 'perspective') return Math.tan(angle);
  return lens === 'stereographic' ? 2 * Math.tan(angle / 2) : angle;
}
function angleAt(lens, r) {
  return lens === 'perspective' ? Math.atan(r) : lens === 'stereographic' ? 2 * Math.atan(r / 2) : r;
}
export function zoom(view, scale) {
  const r = radius(view.lens, (view.fov * rad) / 2);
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
  if (z <= 0) return null;
  const d = Math.hypot(x, y);
  const k = d ? (focal(view, width, height) * radius(view.lens, Math.atan2(d, z))) / d : 0;
  return [width / 2 + x * k, height / 2 - y * k];
}
