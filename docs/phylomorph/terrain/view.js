// view.js: what the page and the renderer both know about the camera: the lens limits, the Earth's radius, the view matrix and (from above) the whole projection.
// The page owns the camera (a place, a heading, a lens); the renderer only draws what it is given.
export const DEG = Math.PI / 180;
export const R_EARTH = 6371000;
export const FOV0 = (50 * Math.PI) / 180, FOV_MIN = (24 * Math.PI) / 180, FOV_MAX = (85 * Math.PI) / 180; // vertical field of view (first person): narrower than before, so the edges stretch less
// from above, a long lens: a wide one stretches anything near the window's edge (a ball into an egg) by 1/cos of its angle off the middle
export const FOV_ORBIT = (20 * Math.PI) / 180;
export function lookAt(e, f) {
  const up = [0, 1, 0];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const s = norm(cross(f, up)), u = cross(s, f);
  return [s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, e), -dot(u, e), dot(f, e), 1];
}
// from above: the eye, the view and projection matrices for the orbit camera { yaw, pitch, dist, tx, ty, tz } at an aspect, with the far plane for a visible radius rVis
export function orbitView(orbit, asp, rVis) {
  const cp = Math.cos(orbit.pitch), f = [Math.sin(orbit.yaw) * cp, -Math.sin(orbit.pitch), -Math.cos(orbit.yaw) * cp];
  const e = f.map((x, k) => [orbit.tx, orbit.ty, orbit.tz][k] - x * orbit.dist);
  const ft = 1 / Math.tan(FOV_ORBIT / 2), nr = Math.max(1, orbit.dist * 0.002), fr = Math.max(2.2 * rVis + orbit.dist, 6e6);
  const P = [ft / asp, 0, 0, 0, 0, ft, 0, 0, 0, 0, (fr + nr) / (nr - fr), -1, 0, 0, (2 * fr * nr) / (nr - fr), 0];
  return { V: lookAt(e, f), P, e, f };
}
