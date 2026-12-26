// Selection (S1 and S2): what is selected is a part, by its path; what is drawn is read from the part's own values,
// never from its kind. A place is a pin (or, with a
// `radius`, a fence round it; with a `width`, a rock's outline; with an `across` and an `along`, an ellipse),
// a course is a band with posts at its knots, a range is
// the two edges of its sector. The gold is drawn over the picture on a 2D canvas, from the camera's own numbers,
// so the renderer is not asked for anything but heights.
import { type Course, lookup, type Obj, type Place, read } from './form/eval.ts';

type XZ = [number, number];
type XYZ = [number, number, number];
const AT = { start: 0, end: 0, line: 1, col: 1 };
/** the ground's height under a place */
export type Ground = (x: number, z: number) => number;

/** a drawn thing in the world: a polyline (closed or not), posts standing at some of its points, a pin's height */
export interface Placed {
  pts: XYZ[];
  closed: boolean;
  /** posts, as the base of each (the page draws them a fixed height on the screen) */
  posts: XYZ[];
  /** a pin: its summit's height above the datum; a post is drawn from the ground to it */
  pin?: { base: XYZ; top: number };
}

const num = (o: Obj, name: string): number | undefined => {
  if (!lookup(o, name)) return undefined;
  const v = read(o, name, AT);
  return v.t === 'num' ? v.v : undefined;
};

/** the centripetal Catmull-Rom curve through places (Terrain's path.glsl), as a polyline */
function splineThrough(pts: readonly XZ[], pieces = 12): XZ[] {
  const at = (i: number): XZ => pts[i] as XZ;
  const out: XZ[] = [at(0)];
  const mix = (a: XZ, b: XZ, t: number): XZ => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p1 = at(i);
    const p2 = at(i + 1);
    const p0: XZ = i > 0 ? at(i - 1) : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
    const p3: XZ = i + 2 < pts.length ? at(i + 2) : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
    const t1 = Math.sqrt(Math.max(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), 1e-3));
    const t2 = t1 + Math.sqrt(Math.max(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), 1e-3));
    const t3 = t2 + Math.sqrt(Math.max(Math.hypot(p3[0] - p2[0], p3[1] - p2[1]), 1e-3));
    for (let j = 1; j <= pieces; j++) {
      const t = t1 + (t2 - t1) * (j / pieces);
      const a1 = mix(p0, p1, t / t1);
      const a2 = mix(p1, p2, (t - t1) / (t2 - t1));
      const a3 = mix(p2, p3, (t - t2) / (t3 - t2));
      out.push(mix(mix(a1, a2, t / t2), mix(a2, a3, (t - t1) / (t3 - t1)), (t - t1) / (t2 - t1)));
    }
  }
  return out;
}
const ellipse = (c: XZ, rx: number, rz: number, n = 96): XZ[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return [c[0] + rx * Math.cos(a), c[1] + rz * Math.sin(a)];
  });

/** where a part is, drawn: [] when it has no place of its own (a field, a form made of others) */
export function placedOf(o: Obj, ground: Ground): Placed[] {
  const up = (p: XZ): XYZ => [p[0], ground(p[0], p[1]), p[1]];
  const line = (xz: XZ[], closed: boolean, posts: XZ[] = []): Placed => ({
    pts: xz.map(up),
    closed,
    posts: posts.map(up),
  });
  const out: Placed[] = [];
  const where = lookup(o, 'where') ? read(o, 'where', AT) : undefined;
  if (where?.t === 'place') out.push(...ofPlace(o, where, up, line));
  const course = lookup(o, 'course') ? read(o, 'course', AT) : undefined;
  if (course?.t === 'course') {
    const c = course as Course;
    out.push(line(splineThrough(c.knots), c.closed, c.knots));
  }
  const from = num(o, 'from');
  const to = num(o, 'to');
  if (from !== undefined && to !== undefined) {
    // a range: the edges of its sector (bearings, degrees clockwise from north),
    // out to the farthest of its summits' reach
    const edge = (deg: number): XZ[] =>
      Array.from({ length: 41 }, (_, i) => {
        const r = (12000 * i) / 40;
        const b = (deg * Math.PI) / 180;
        return [r * Math.sin(b), -r * Math.cos(b)];
      });
    out.push(line(edge(from), false), line(edge(to), false));
  }
  return out;
}
function ofPlace(
  o: Obj,
  where: Place,
  up: (p: XZ) => XYZ,
  line: (xz: XZ[], closed: boolean, posts?: XZ[]) => Placed,
): Placed[] {
  const c: XZ = [where.x, where.z];
  const radius = num(o, 'radius');
  const width = num(o, 'width');
  const across = num(o, 'across');
  const along = num(o, 'along');
  const out: Placed[] = [];
  if (across !== undefined && along !== undefined) out.push(line(ellipse(c, across / 2, along / 2), true, [c]));
  else if (width !== undefined)
    out.push(line(ellipse(c, width / 2, width / 2, 32), true)); // a rock's outline
  else if (radius !== undefined && radius <= 20000) out.push(line(ellipse(c, radius, radius), true, [c]));
  const base = up(c);
  const height = num(o, 'height');
  // a pin has its height written (`@bearing/distance/height`); a thing standing on the ground rises by its own height
  if (where.h !== undefined) out.push({ pts: [base], closed: false, posts: [], pin: { base, top: where.h } });
  // a thing standing on the ground rises by its own height; the ring marks the place at any distance
  else out.push({ pts: [base], closed: false, posts: [], pin: { base, top: base[1] + (height ?? 0) } });
  return out;
}

export type Cam = { eye: XYZ; yaw: number; pitch: number; fov: number; w: number; h: number };
/** a world point in CSS pixels on the picture, or null behind the eye */
export function project(c: Cam, p: XYZ): XZ | null {
  const cp = Math.cos(c.pitch);
  const fwd = [cp * Math.cos(c.yaw), Math.sin(c.pitch), cp * Math.sin(c.yaw)] as const;
  const right = [-Math.sin(c.yaw), 0, Math.cos(c.yaw)] as const;
  const up = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ] as const;
  const v = [p[0] - c.eye[0], p[1] - c.eye[1], p[2] - c.eye[2]] as const;
  const d = v[0] * fwd[0] + v[1] * fwd[1] + v[2] * fwd[2];
  if (d < 0.05) return null;
  const tn = Math.tan(c.fov / 2);
  const x = (v[0] * right[0] + v[1] * right[1] + v[2] * right[2]) / d / (tn * (c.w / c.h));
  const y = (v[0] * up[0] + v[1] * up[1] + v[2] * up[2]) / d / tn;
  return [((x + 1) / 2) * c.w, ((1 - y) / 2) * c.h];
}

/**
 * the place on the level plane at height `y` under a point of the picture (CSS pixels),
 * or null where the ray never meets it (a handle is dragged over the plane it stands in)
 */
export function planeAt(c: Cam, y: number, px: number, py: number): XZ | null {
  const cp = Math.cos(c.pitch);
  const fwd = [cp * Math.cos(c.yaw), Math.sin(c.pitch), cp * Math.sin(c.yaw)] as const;
  const right = [-Math.sin(c.yaw), 0, Math.cos(c.yaw)] as const;
  const up = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ] as const;
  const tn = Math.tan(c.fov / 2);
  const nx = ((px / c.w) * 2 - 1) * tn * (c.w / c.h);
  const ny = (1 - (py / c.h) * 2) * tn;
  const dir = [0, 1, 2].map((i) => (fwd[i] as number) + (right[i] as number) * nx + (up[i] as number) * ny) as XYZ;
  if (Math.abs(dir[1]) < 1e-6) return null;
  const t = (y - c.eye[1]) / dir[1];
  return t > 0 && t < 1e6 ? [c.eye[0] + dir[0] * t, c.eye[2] + dir[2] * t] : null;
}

const GOLD = '#f2c46d';
const POST_PX = 12;
const STEM_PX = 22;
/** where a handle's glyph stands on the picture: above its place on the ground by a stem */
export function handleAt(c: Cam, ground: Ground, x: number, z: number): XZ | null {
  const q = project(c, [x, ground(x, z), z]);
  return q ? [q[0], q[1] - STEM_PX] : null;
}
/** a move handle (a diamond with a cross) or a knot (a ring), on a stem to the ground */
export function drawHandle(
  g: CanvasRenderingContext2D,
  c: Cam,
  ground: Ground,
  x: number,
  z: number,
  kind: 'move' | 'knot',
  live: boolean,
): void {
  const base = project(c, [x, ground(x, z), z]);
  const q = handleAt(c, ground, x, z);
  if (!base || !q) return;
  const r = kind === 'move' ? 9 : 6;
  for (const [w, col] of [
    [4.5, 'rgba(20,14,4,.7)'],
    [2, live ? '#fff4cc' : GOLD],
  ] as const) {
    g.lineWidth = w;
    g.strokeStyle = col;
    g.beginPath();
    g.moveTo(base[0], base[1]);
    g.lineTo(q[0], q[1] + r);
    if (kind === 'move') {
      g.moveTo(q[0], q[1] - r);
      g.lineTo(q[0] + r, q[1]);
      g.lineTo(q[0], q[1] + r);
      g.lineTo(q[0] - r, q[1]);
      g.closePath();
      g.moveTo(q[0] - r / 2, q[1]);
      g.lineTo(q[0] + r / 2, q[1]);
      g.moveTo(q[0], q[1] - r / 2);
      g.lineTo(q[0], q[1] + r / 2);
    } else {
      g.moveTo(q[0] + r, q[1]);
      g.arc(q[0], q[1], r, 0, 2 * Math.PI);
    }
    g.stroke();
  }
}
/** the selection, in gold with a dark edge so it reads on sky and on ground */
export function drawPlaced(g: CanvasRenderingContext2D, cam: Cam, shapes: Placed[]): void {
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const stroke = (path: () => void) => {
    for (const [w, col] of [
      [4.5, 'rgba(20,14,4,.7)'],
      [2, GOLD],
    ] as const) {
      g.lineWidth = w;
      g.strokeStyle = col;
      g.beginPath();
      path();
      g.stroke();
    }
  };
  for (const s of shapes) {
    stroke(() => {
      let pen = false;
      for (const p of s.closed ? [...s.pts, s.pts[0] as XYZ] : s.pts) {
        const q = project(cam, p);
        if (!q) pen = false;
        else {
          if (pen) g.lineTo(q[0], q[1]);
          else g.moveTo(q[0], q[1]);
          pen = true;
        }
      }
    });
    for (const b of s.posts) {
      const q = project(cam, b);
      if (q)
        stroke(() => {
          g.moveTo(q[0], q[1]);
          g.lineTo(q[0], q[1] - POST_PX);
        });
    }
    if (s.pin) {
      const a = project(cam, s.pin.base);
      const t = project(cam, [s.pin.base[0], s.pin.top, s.pin.base[2]]);
      if (a)
        stroke(() => {
          g.moveTo(a[0] + 6, a[1]);
          g.arc(a[0], a[1], 6, 0, 2 * Math.PI);
          if (t) {
            g.moveTo(a[0], a[1]);
            g.lineTo(t[0], t[1]);
          }
        });
    }
  }
}

const toSegment = (p: XZ, a: XZ, b: XZ): number => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = dx * dx + dy * dy;
  const t = l > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]);
};
/** the distance in pixels from a tap to the nearest drawn piece of these shapes (Infinity: none shows) */
export function pixelsFrom(cam: Cam, shapes: Placed[], at: XZ): number {
  let best = Number.POSITIVE_INFINITY;
  for (const s of shapes) {
    let prev: XZ | null = null;
    for (const p of s.closed ? [...s.pts, s.pts[0] as XYZ] : s.pts) {
      const q = project(cam, p);
      if (q) best = Math.min(best, prev ? toSegment(at, prev, q) : Math.hypot(q[0] - at[0], q[1] - at[1]));
      prev = q;
    }
    if (s.pin) {
      const a = project(cam, s.pin.base);
      const t = project(cam, [s.pin.base[0], s.pin.top, s.pin.base[2]]);
      if (a) best = Math.min(best, t ? toSegment(at, a, t) : Math.hypot(a[0] - at[0], a[1] - at[1]));
    }
  }
  return best;
}
