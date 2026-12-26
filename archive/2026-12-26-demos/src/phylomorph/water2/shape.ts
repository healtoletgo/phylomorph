// The one shape kernel: every placed thing is a point with a radius, or a curve with a width. A course (a river bed), a line wavemaker (a curve of two places) and every disc
// of the water (a point) are read the same way here: their places, their width, a centre line and edges to draw, and the grips that move them. The pick, the handles and the outlines
// of the page all read this and nothing else; a course's edges come from course.ts's polyline (what the land shader measures), so what is drawn is what is cut.

import { coastOf, inSea } from '../terrain/coast.ts';
import { bedsOf, type BedCourse as Course, SNAP, xzOf } from '../terrain/course.ts';
import type { Point } from '../terrain/language.ts';
import { isVortex, VORTEX_DISC, type WaterItemR as WaterItem } from '../water/features.ts';
import { EDGE, placeAt, type Scene, type Sea, WORLD_R } from './scene.ts';

export type Place = [number, number];
/** a grip: where it is, and what a drag to (x, z) does; `round` is a grip that sets a size or a turn, not a place */
export type Grip = { x: number; z: number; round?: boolean; drag: (x: number, z: number) => void };
export type Thing = {
  /** the course, the sea or the water item itself */
  of: Course | Sea | WaterItem;
  name: string;
  /** the places: one is a point, two or more a curve */
  places: () => Place[];
  /** m across: a point's diameter, a curve's bed (0: a line with no breadth) */
  width: () => number;
  setWidth?: (w: number) => void;
  /** the centre line to draw and pick along (a point has none) */
  line: () => Place[];
  /** the edges of a curve with breadth, from the polyline the land is cut by; a point's ring is its circle */
  edges: () => Place[][];
  grips: () => Grip[];
};
const ring = (cx: number, cz: number, r: number): Place[] =>
  Array.from(
    { length: 49 },
    (_, i): Place => [cx + r * Math.cos((i / 48) * 2 * Math.PI), cz + r * Math.sin((i / 48) * 2 * Math.PI)],
  );
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const at = (distance: number, angle: number): Place => [
  distance * Math.cos(rad(angle)),
  distance * Math.sin(rad(angle)),
];

/** the edges of a polyline of vertices with their widths: the left and the right, offset by half the width along the normal */
export function edgesOf(verts: readonly { x: number; z: number; w: number }[]): Place[][] {
  const left: Place[] = [];
  const right: Place[] = [];
  verts.forEach((v, i) => {
    const a = verts[Math.max(0, i - 1)] as { x: number; z: number };
    const b = verts[Math.min(verts.length - 1, i + 1)] as { x: number; z: number };
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / l;
    const nz = (b.x - a.x) / l;
    left.push([v.x + (nx * v.w) / 2, v.z + (nz * v.w) / 2]);
    right.push([v.x - (nx * v.w) / 2, v.z - (nz * v.w) / 2]);
  });
  return [left, right];
}

/** whether (x, z) is inside the sea of a scene (false when it has none, or its coast is still being drawn) */
export function inTheSea(s: Scene, x: number, z: number): boolean {
  const coast = s.sea ? coastOf(s.sea) : undefined;
  return !!coast && inSea(coast, x, z);
}
/** what an end of a course is, by precedence: on the world's edge ('edge': it runs off the world), else inside the sea ('outlet': its flow leaves there), else at a place of another course ('join'), else 'open' */
export function endKind(s: Scene, course: Course, i: number): 'edge' | 'outlet' | 'join' | 'open' {
  const [x, z] = xzOf(course.points[i] as Point);
  if (Math.hypot(x, z) > WORLD_R) return 'edge';
  if (inTheSea(s, x, z)) return 'outlet';
  for (const o of s.courses) {
    if (o === course) continue;
    if (o.points.some((p) => Math.hypot(xzOf(p)[0] - x, xzOf(p)[1] - z) <= SNAP)) return 'join';
  }
  return 'open';
}

/** where an end or a place that is dragged to (x, z) lands: the end of a course or of the coast past the world's edge runs off it; then (a course's end) inside the sea it stays where it is, an outlet; then near a place of another course it is that place (a confluence); else where it is. A coast snaps only to the edge. */
export function snapPoint(
  s: Scene,
  course: { points: readonly Point[] },
  i: number,
  x: number,
  z: number,
  reach = 1,
): Point {
  const last = course.points.length - 1;
  const r = Math.hypot(x, z);
  const coast = course === s.sea;
  if ((i === 0 || i === last) && r > WORLD_R - (coast ? 2 : reach)) {
    const a = Math.atan2(z, x);
    return placeAt(EDGE * Math.cos(a), EDGE * Math.sin(a));
  }
  if (coast || ((i === 0 || i === last) && inTheSea(s, x, z))) return placeAt(x, z);
  let best: Point | undefined;
  let bd = reach;
  for (const o of s.courses) {
    if (o === course) continue;
    for (const p of o.points) {
      const [px, pz] = xzOf(p);
      const d = Math.hypot(px - x, pz - z);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
  }
  return best ? { distance: best.distance, angle: best.angle } : placeAt(x, z);
}

/** a course as a thing: its places are its points, its width the mean of its two ends' */
export function courseThing(s: Scene, c: Course, name: string): Thing {
  const ends = (): [number, number] =>
    c.width === undefined ? [6, 6] : typeof c.width === 'number' ? [c.width, c.width] : [c.width[0], c.width[1]];
  const verts = () => bedsOf([c])[0]?.verts ?? [];
  return {
    of: c,
    name,
    places: () => c.points.map(xzOf),
    width: () => (ends()[0] + ends()[1]) / 2,
    line: () => (c.points.length > 1 ? verts().map((v): Place => [v.x, v.z]) : []),
    edges: () => {
      const p = c.points.map(xzOf);
      if (c.points.length === 1) return [ring(p[0]?.[0] ?? 0, p[0]?.[1] ?? 0, ends()[0] / 2)];
      return edgesOf(verts());
    },
    grips: () =>
      c.points.map((p, i): Grip => {
        const [x, z] = xzOf(p);
        return {
          x,
          z,
          drag: (nx, nz) => {
            const old = xzOf(c.points[i] as Point);
            const to = snapPoint(s, c, i, nx, nz);
            // the ends of other courses that stand at this place go with it, so a confluence stays joined
            for (const o of s.courses)
              if (o !== c)
                o.points.forEach((q, k) => {
                  const [qx, qz] = xzOf(q);
                  if (Math.hypot(qx - old[0], qz - old[1]) <= 0.25 && (k === 0 || k === o.points.length - 1))
                    (o.points as Point[])[k] = { ...to };
                });
            (c.points as Point[])[i] = to;
          },
        };
      }),
  };
}

/** the sea as a thing: its places are its coast's, drawn as a curve; a line a little way to the sea's side (the right of the coast's direction) shows which side the sea is on */
export function seaThing(s: Scene, sea: Sea, name: string): Thing {
  const line = (): Place[] => (coastOf(sea)?.verts ?? []).map((v): Place => [v.x, v.z]);
  return {
    of: sea,
    name,
    places: () => sea.points.map(xzOf),
    width: () => 0,
    line,
    edges: () => {
      const v = coastOf(sea)?.verts ?? [];
      return v.length < 2
        ? []
        : [
            v.map((p, i): Place => {
              const a = v[Math.max(0, i - 1)] as { x: number; z: number };
              const b = v[Math.min(v.length - 1, i + 1)] as { x: number; z: number };
              const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
              return [p.x + (1.2 * (b.z - a.z)) / l, p.z - (1.2 * (b.x - a.x)) / l];
            }),
          ];
    },
    grips: () =>
      sea.points.map((p, i): Grip => {
        const [x, z] = xzOf(p);
        return {
          x,
          z,
          drag: (nx, nz) => {
            (sea.points as Point[])[i] = snapPoint(s, sea, i, nx, nz);
          },
        };
      }),
  };
}

/** a water item as a thing: a disc (its radius), or a line wavemaker as a curve of two places */
export function itemThing(w: WaterItem, name: string): Thing {
  const centre = (): Place => at(w.distance, w.angle);
  const setCentre = (x: number, z: number) => {
    w.distance = Math.round(Math.hypot(x, z) * 100) / 100;
    w.angle = Math.round((((deg(Math.atan2(z, x)) % 360) + 360) % 360) * 10) / 10;
  };
  if (w.kind === 'wavemaker' && w.length) {
    const line = w;
    const ends = (): [Place, Place] => {
      const [x, z] = centre();
      const hx = (Math.cos(rad(line.along)) * line.length) / 2;
      const hz = (Math.sin(rad(line.along)) * line.length) / 2;
      return [
        [x - hx, z - hz],
        [x + hx, z + hz],
      ];
    };
    const setEnds = (a: Place, b: Place) => {
      line.length = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2) / 2);
      line.along = Math.round(((deg(Math.atan2(b[1] - a[1], b[0] - a[0])) + 360) % 360) * 10) / 10;
      setCentre((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    };
    return {
      of: w,
      name,
      places: () => ends(),
      width: () => 0,
      line: () => ends(),
      edges: () => [],
      grips: () => {
        const e = ends();
        return [0, 1].map((i): Grip => {
          const p = e[i] as Place;
          return {
            x: p[0],
            z: p[1],
            drag: (x, z) => {
              const cur = ends();
              const other = cur[1 - i] as Place;
              if (i === 0) setEnds([x, z], other);
              else setEnds(other, [x, z]);
            },
          };
        });
      },
    };
  }
  const radius = (): number => ('radius' in w ? (isVortex(w) ? VORTEX_DISC * w.radius : w.radius) : 0.4);
  return {
    of: w,
    name,
    places: () => [centre()],
    width: () => 2 * radius(),
    ...('radius' in w
      ? {
          setWidth: (d: number) => {
            const r = d / 2;
            (w as { radius: number }).radius = isVortex(w) ? r / VORTEX_DISC : r;
          },
        }
      : {}),
    line: () => [],
    edges: () => {
      const [x, z] = centre();
      return [ring(x, z, radius())];
    },
    grips: () => {
      const [x, z] = centre();
      const g: Grip[] = [{ x, z, drag: (nx, nz) => setCentre(nx, nz) }];
      if ('radius' in w)
        g.push({
          x: x + radius(),
          z,
          round: true,
          drag: (nx, nz) => {
            const r = Math.max(0.5, Math.hypot(nx - x, nz - z));
            (w as { radius: number }).radius = Math.round((isVortex(w) ? r / VORTEX_DISC : r) * 20) / 20;
          },
        });
      return g;
    },
  };
}

/** every thing of a scene: courses (a breakwater is a course that raises the land), then the sea, then the water, named by their place in the list */
export function thingsOf(s: Scene, label: (w: WaterItem) => string): Thing[] {
  return [
    ...s.courses.map((co, i) =>
      courseThing(
        s,
        co,
        isBreakwater(co) ? `Breakwater ${i + 1}` : co.points.length === 1 ? `Pool ${i + 1}` : `Course ${i + 1}`,
      ),
    ),
    ...(s.sea ? [seaThing(s, s.sea, 'Sea')] : []),
    ...s.water.map((w, i) => itemThing(w, `${label(w)} ${i + 1}`)),
  ];
}
/** a breakwater: a course that raises the land (a negative depth), with a width */
export const isBreakwater = (c: Course): boolean => {
  const d = c.depth;
  return d !== undefined && (typeof d === 'number' ? d < 0 : d[0] < 0 && d[1] < 0);
};
