// The camera (docs/phylomorph/design.html, section 12). A camera is a place and where it looks, and a fov instead of drops:
// the vertical field of view, 0 for orthographic. A camera is a thing (ThingSpec.camera); a scene draws through one, named in its inputs
// (`camera`). Every mesh's vertices are projected by it, one by one: the page position, and a depth that only
// orders (nearer larger). Perspective size comes from the camera alone. With no camera, nothing is projected: today's pictures.
import type { Frame } from './frame.ts';
import type { Eye } from './space.ts';

export type Vec3 = [number, number, number];
export type Vec4 = [number, number, number, number];
export interface Camera {
  /** where it is, in the world */
  at: Vec3;
  /** the point it looks at; it faces the page's up along the world's y */
  to: Vec3;
  /** vertical field of view, in radians; 0 is orthographic */
  fov: number;
  /** orthographic only: pixels to the world's unit */
  scale?: number;
  /** where the middle of the view falls on the canvas, as shares of its width and height (default the middle) */
  centre?: [number, number];
  /** how a direction becomes a screen point (default perspective). Equirectangular: x is the bearing about the world's up, y the elevation from the horizon, each times one scale (px per radian), so turning is a sideways shift of the picture and tilting a vertical one. Needs a fov (it sets the scale) */
  lens?: 'perspective' | 'equirectangular';
  /** perspective only: how far ahead a point must be to be drawn; a triangle with a point nearer than this is dropped */
  near?: number;
}
/** the camera that stands at the eye, looking along `look` (a direction): the one way a view is from the eye */
export function cameraAtEye(eye: Eye, look: Vec3, rest: Pick<Camera, 'fov'> & Partial<Camera>): Camera {
  return { ...rest, at: eye.at, to: [eye.at[0] + look[0], eye.at[1] + look[1], eye.at[2] + look[2]] };
}
/** a camera, or one that reads the frame (its projection follows the canvas) */
export type CameraSpec = Camera | ((f: Frame) => Camera);

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** a camera fitted to a canvas: its axes (the world's x, y, z are `right`, `up`, `out` on the page) and its two maps */
export interface Projection {
  key: string;
  /** from what it looks at, back to the camera */
  out: Vec3;
  right: Vec3;
  up: Vec3;
  /** a world point on the page: x, y in CSS px, and depth (nearer larger); null if it is not ahead */
  project(p: Vec3): Vec3 | null;
  /** the lens as the page sees it: focal length and the view's centre, in CSS px (focal 0: orthographic, every view ray straight in) */
  lens: Vec4;
  /** the screen point a direction (any length; world axes) falls on: x, y in CSS px; null when the lens cannot show it (perspective: not ahead) */
  toScreen(dir: Vec3): [number, number] | null;
  /** the unit direction (world axes) a screen point looks along */
  toDir(x: number, y: number): Vec3;
  /** CSS px per radian of arc at a screen point, along x and along y (equirectangular stretches x by 1/cos(elevation) off the horizon) */
  pxPerRad(x: number, y: number): [number, number];
  /** how many CSS px a world unit is across at this point (perspective: nearer is larger; orthographic: the same everywhere) */
  size(p: Vec3): number;
}

const TAU = Math.PI * 2;
/** an angle wrapped to (-pi, pi] */
const wrap = (a: number): number => a - TAU * Math.round(a / TAU);

export function projection(c: Camera, f: Frame): Projection {
  const out = unit([c.at[0] - c.to[0], c.at[1] - c.to[1], c.at[2] - c.to[2]]);
  const right = unit(cross([0, 1, 0], out));
  const up = cross(out, right);
  const [cx, cy] = [(c.centre?.[0] ?? 0.5) * f.w, (c.centre?.[1] ?? 0.5) * f.h];
  const range = Math.hypot(c.at[0] - c.to[0], c.at[1] - c.to[1], c.at[2] - c.to[2]) || 1;
  const near = c.near ?? 0.05;
  const focal = c.fov > 0 ? f.h / 2 / Math.tan(c.fov / 2) : 0;
  const scale = c.scale ?? 1;
  const eq = c.fov > 0 && c.lens === 'equirectangular';
  // equirectangular angles are pinned to the world: bearing about its up (0 toward -z, growing toward +x), elevation from the horizon
  const az0 = Math.atan2(-out[0], out[2]);
  const el0 = Math.asin(Math.max(-1, Math.min(1, -out[1])));
  const toScreen = (q: Vec3): [number, number] | null => {
    if (eq) {
      const r = Math.hypot(...q);
      if (r <= 0) return null;
      return [
        cx + focal * wrap(Math.atan2(q[0], -q[2]) - az0),
        cy - focal * (Math.asin(Math.max(-1, Math.min(1, q[1] / r))) - el0),
      ];
    }
    const d = -dot(q, out);
    if (c.fov <= 0 || d <= 0) return null;
    return [cx + (focal * dot(q, right)) / d, cy - (focal * dot(q, up)) / d];
  };
  const toDir = (x: number, y: number): Vec3 => {
    if (eq) {
      const az = az0 + (x - cx) / focal;
      const el = el0 - (y - cy) / focal;
      return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
    }
    if (c.fov <= 0) return [-out[0], -out[1], -out[2]];
    const [u, v] = [(x - cx) / focal, -(y - cy) / focal];
    return unit([
      right[0] * u + up[0] * v - out[0],
      right[1] * u + up[1] * v - out[1],
      right[2] * u + up[2] * v - out[2],
    ]);
  };
  return {
    key: `${[...c.at, ...c.to, c.fov, scale, cx, cy, near, f.w, f.h, eq ? 1 : 0].join(',')}`,
    out,
    right,
    up,
    lens: [focal, cx, cy, eq ? 1 : 0],
    toScreen,
    toDir,
    pxPerRad: (_x, y) => (eq ? [focal / Math.max(Math.cos(el0 - (y - cy) / focal), 1e-3), focal] : [focal, focal]),
    size: (p) => {
      if (c.fov <= 0) return scale;
      if (eq) {
        const r = Math.hypot(p[0] - c.at[0], p[1] - c.at[1], p[2] - c.at[2]);
        return r < near ? 0 : focal / r;
      }
      const d = -((p[0] - c.at[0]) * out[0] + (p[1] - c.at[1]) * out[1] + (p[2] - c.at[2]) * out[2]);
      return d < near ? 0 : focal / d;
    },
    project: (p) => {
      if (c.fov <= 0) {
        const q: Vec3 = [p[0] - c.to[0], p[1] - c.to[1], p[2] - c.to[2]];
        return [cx + scale * dot(q, right), cy - scale * dot(q, up), scale * dot(q, out)];
      }
      const q: Vec3 = [p[0] - c.at[0], p[1] - c.at[1], p[2] - c.at[2]];
      if (eq) {
        // the depth is the ray's own length (nearer larger), not the distance along the axis
        const r = Math.hypot(...q);
        const s = r < near || Math.abs(q[1]) > 0.9995 * r ? null : toScreen(q); // a pole has no bearing
        return s ? [s[0], s[1], (-(r - range) * focal) / range] : null;
      }
      const d = -dot(q, out);
      if (d < near) return null;
      return [cx + (focal * dot(q, right)) / d, cy - (focal * dot(q, up)) / d, (-(d - range) * focal) / range];
    },
  };
}

const NOWHERE = -1e6;
/** an equirectangular triangle that crosses the seam (its corners are more than a half turn apart across) or reaches a pole */
function crosses(p: Float32Array, a: number, b: number, d: number, focal: number): boolean {
  const xs = [p[a * 3] ?? 0, p[b * 3] ?? 0, p[d * 3] ?? 0];
  return Math.max(...xs) - Math.min(...xs) > Math.PI * focal;
}
/** a mesh through a projection: positions on the page, normals on the camera's axes, and triangles with a point not ahead of it dropped */
export function projectMesh(
  l: Projection,
  pos: Float32Array,
  nrm: Float32Array | undefined,
  tri: Uint16Array | Uint32Array | undefined,
): { pos: Float32Array; nrm?: Float32Array; tri?: Uint16Array | Uint32Array } {
  const p = new Float32Array(pos.length);
  const n = nrm ? new Float32Array(nrm.length) : undefined;
  const ok = new Uint8Array(pos.length / 3);
  for (let i = 0; i < pos.length; i += 3) {
    const q = l.project([pos[i] ?? 0, pos[i + 1] ?? 0, pos[i + 2] ?? 0]);
    if (q) {
      p.set(q, i);
      ok[i / 3] = 1;
    } else p.set([0, 0, NOWHERE], i);
    if (n && nrm) {
      const v: Vec3 = [nrm[i] ?? 0, nrm[i + 1] ?? 0, nrm[i + 2] ?? 0];
      n.set([dot(v, l.right), dot(v, l.up), dot(v, l.out)], i);
    }
  }
  if (!tri) return n ? { pos: p, nrm: n } : { pos: p };
  const keep: number[] = [];
  // equirectangular: a triangle across the seam (behind the eye) or at a pole would span the picture: drop it
  const all = ok.every((v) => v === 1) && l.lens[3] <= 0;
  if (!all) {
    for (let t = 0; t < tri.length; t += 3) {
      const [a, b, d] = [tri[t] ?? 0, tri[t + 1] ?? 0, tri[t + 2] ?? 0];
      if (ok[a] && ok[b] && ok[d] && !(l.lens[3] > 0 && crosses(p, a, b, d, l.lens[0]))) keep.push(a, b, d);
    }
  }
  const out = all ? tri : new Uint32Array(keep);
  return n ? { pos: p, nrm: n, tri: out } : { pos: p, tri: out };
}
