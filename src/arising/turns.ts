// Places and turns: the little of vectors and quaternions ([x, y, z, w]) that standing on the ground needs.

export type V = [number, number, number];
export type Q = [number, number, number, number];

export const UP: V = [0, 1, 0];
export const plus = (a: V, b: V, by = 1): V => [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by];
export const less = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (a: V, by: number): V => [a[0] * by, a[1] * by, a[2] * by];
export const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const long = (a: V): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V): V => times(a, 1 / (long(a) || 1));
export const mix = (a: V, b: V, share: number): V => plus(a, less(b, a), share);
export const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const qmul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const undo = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
/** (written out, as it is what a body's solving asks for most) */
export const turned = (q: Q, v: V): V => {
  const [x, y, z, w] = q;
  const [a, b, c] = v;
  const p = y * c - z * b;
  const r = z * a - x * c;
  const s = x * b - y * a;
  return [
    a + 2 * w * p + 2 * (y * s - z * r),
    b + 2 * w * r + 2 * (z * p - x * s),
    c + 2 * w * s + 2 * (x * r - y * p),
  ];
};
const whole = (q: Q): Q => {
  const size = Math.hypot(...q) || 1;
  return [q[0] / size, q[1] / size, q[2] / size, q[3] / size];
};
/** the least turn that takes one unit way to another */
export const turnTo = (a: V, b: V): Q => whole([...cross(a, b), 1 + dot(a, b)]);
/** a turn about the vertical */
export const about = (yaw: number): Q => [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
/** part of the way from one turn to another, by the shorter way */
export function slerp(a: Q, b: Q, share: number): Q {
  let near = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = near < 0 ? -1 : 1;
  near = Math.min(1, near * sign);
  const angle = Math.acos(near);
  const flat = Math.sin(angle);
  const from = flat < 1e-4 ? 1 - share : Math.sin((1 - share) * angle) / flat;
  const to = sign * (flat < 1e-4 ? share : Math.sin(share * angle) / flat);
  return whole([from * a[0] + to * b[0], from * a[1] + to * b[1], from * a[2] + to * b[2], from * a[3] + to * b[3]]);
}
/** the turn that takes one pair of ways (the first, and the second made square to it) to another pair */
export function frameTo(a: V, aside: V, b: V, bside: V): Q {
  const first = turnTo(unit(a), unit(b));
  const one = unit(b);
  const square = (v: V): V => unit(plus(v, one, -dot(v, one)));
  const [x, y] = [square(turned(first, aside)), square(bside)];
  const angle = Math.atan2(dot(cross(x, y), one), dot(x, y));
  const s = Math.sin(angle / 2);
  return qmul([one[0] * s, one[1] * s, one[2] * s, Math.cos(angle / 2)], first);
}
/** 0 below a, 1 above b, and smooth between */
export const ease = (a: number, b: number, x: number): number => {
  const v = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return v * v * (3 - 2 * v);
};
