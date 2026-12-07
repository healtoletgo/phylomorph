// The camera (docs/phylomorph/design.html, section 12). A camera is a place and where it looks, and a fov instead of drops:
// the vertical field of view, 0 for orthographic. A camera is a thing (ThingSpec.camera); a scene draws through one, named in its inputs
// (`camera`). Every mesh's vertices are projected by it, one by one: the page position, and a depth that only
// orders (nearer larger). Perspective size comes from the camera alone. With no camera, nothing is projected: today's pictures.
import type { Frame } from './frame.ts';
import type { Eye } from './space.ts';

export type Vec3 = [number, number, number];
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
  lens: Vec3;
  /** how many CSS px a world unit is across at this point (perspective: nearer is larger; orthographic: the same everywhere) */
  size(p: Vec3): number;
}

export function projection(c: Camera, f: Frame): Projection {
  const out = unit([c.at[0] - c.to[0], c.at[1] - c.to[1], c.at[2] - c.to[2]]);
  const right = unit(cross([0, 1, 0], out));
  const up = cross(out, right);
  const [cx, cy] = [(c.centre?.[0] ?? 0.5) * f.w, (c.centre?.[1] ?? 0.5) * f.h];
  const range = Math.hypot(c.at[0] - c.to[0], c.at[1] - c.to[1], c.at[2] - c.to[2]) || 1;
  const near = c.near ?? 0.05;
  const focal = c.fov > 0 ? f.h / 2 / Math.tan(c.fov / 2) : 0;
  const scale = c.scale ?? 1;
  return {
    key: `${[...c.at, ...c.to, c.fov, scale, cx, cy, near, f.w, f.h].join(',')}`,
    out,
    right,
    up,
    lens: [focal, cx, cy],
    size: (p) => {
      if (c.fov <= 0) return scale;
      const d = -((p[0] - c.at[0]) * out[0] + (p[1] - c.at[1]) * out[1] + (p[2] - c.at[2]) * out[2]);
      return d < near ? 0 : focal / d;
    },
    project: (p) => {
      if (c.fov <= 0) {
        const q: Vec3 = [p[0] - c.to[0], p[1] - c.to[1], p[2] - c.to[2]];
        return [cx + scale * dot(q, right), cy - scale * dot(q, up), scale * dot(q, out)];
      }
      const q: Vec3 = [p[0] - c.at[0], p[1] - c.at[1], p[2] - c.at[2]];
      const d = -dot(q, out);
      if (d < near) return null;
      return [cx + (focal * dot(q, right)) / d, cy - (focal * dot(q, up)) / d, (-(d - range) * focal) / range];
    },
  };
}

const NOWHERE = -1e6;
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
  const all = ok.every((v) => v === 1);
  if (!all) {
    for (let t = 0; t < tri.length; t += 3) {
      const [a, b, d] = [tri[t] ?? 0, tri[t + 1] ?? 0, tri[t + 2] ?? 0];
      if (ok[a] && ok[b] && ok[d]) keep.push(a, b, d);
    }
  }
  const out = all ? tri : new Uint32Array(keep);
  return n ? { pos: p, nrm: n, tri: out } : { pos: p, tri: out };
}
