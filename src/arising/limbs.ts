// A limb laid from its root to where its end is to be. One thing decides where the knee or elbow points: the side of
// its hinge, given by the pose and the move. Nothing after this chooses again (meta/design/grounded.md).
import { cross, dot, less, long, plus, unit, type V } from './turns.ts';

/** a joint bends no straighter than this share of its two bones */
export const STRAIGHT = 0.9995;

export interface Laid {
  mid: V;
  end: V;
  /** the hinge's way, square to both bones */
  hinge: V;
}
/** the joint of two bones (`first`, `second` metres) from `root` to `end`, bent about `hinge` */
export function bend(root: V, end: V, first: number, second: number, hinge: V): Laid {
  const reach = less(end, root);
  const far = Math.min(Math.max(long(reach), Math.abs(first - second) + 1e-3), (first + second) * STRAIGHT);
  const way = unit(reach);
  const square = unit(plus(hinge, way, -dot(hinge, way)));
  const out = unit(cross(square, way));
  const along = (first * first - second * second + far * far) / (2 * far);
  const wide = Math.sqrt(Math.max(first * first - along * along, 0));
  const centre = plus(root, way, along);
  const mid = plus(centre, out, wide);
  const end_ = plus(root, way, far);
  const bent = cross(unit(less(end_, root)), unit(less(mid, root)));
  return { mid, end: end_, hinge: long(bent) > 0.02 ? unit(bent) : square };
}
/** how far to turn a knee about the line from root to end for it to be `radius` over the ground under it, or as near
 * as the turn allows: whichever way round is shorter, radians */
export function kneeling(root: V, mid: V, end: V, surface: (x: number, z: number) => number, radius: number): number {
  const axis = unit(less(end, root));
  const centre = plus(root, axis, dot(less(mid, root), axis));
  const out = less(mid, centre);
  const side = cross(axis, out);
  const wide = Math.hypot(out[1], side[1]) || 1e-9;
  const top = Math.atan2(side[1], out[1]);
  const rise = surface(mid[0], mid[2]) + radius - centre[1];
  const from = Math.acos(Math.min(Math.max(rise / wide, -1), 1));
  const [a, b] = [top + from, top - from].map((x) => Math.atan2(Math.sin(x), Math.cos(x))) as [number, number];
  return Math.abs(a) < Math.abs(b) ? a : b;
}
