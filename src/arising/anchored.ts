// What bears a person's weight stays where it is on the ground (meta/design/brought-forward.md, What bears the weight): the
// body is moved, and its knees and elbows bent, by what scripts/arising-anchors.ts worked out for each moment of its moves.
import type { Body, Skeleton } from '../phylomorph/body.ts';

/** the limbs' joints: what turns, what bends, and what is set down */
export const LIMBS = [
  ['upperleg01.L', 'lowerleg01.L', 'foot.L'],
  ['upperleg01.R', 'lowerleg01.R', 'foot.R'],
  ['upperarm01.L', 'lowerarm01.L', 'wrist.L'],
  ['upperarm01.R', 'lowerarm01.R', 'wrist.R'],
] as const;
/** numbers for each moment: how far the body is moved, then each limb's end (across, up and out, metres to one: FINE) */
export const SHIFTS = 3 * (1 + LIMBS.length);
export const FINE = 2e-5;
/** a joint with less than this between it and straight can reach no further */
const STRAIGHT = 0.9998;

type V = [number, number, number];
type Q = [number, number, number, number];
const less = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a: V, b: V, by = 1): V => [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const times = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const turned = (q: Q, v: V): V => {
  const u: V = [q[0], q[1], q[2]];
  const c = cross(u, v);
  return plus(plus(v, c, 2 * q[3]), cross(u, c), 2);
};
/** the least turn that takes one way to another */
const turnTo = (a: V, b: V): Q => {
  const c = cross(a, b);
  const w = Math.sqrt(dot(a, a) * dot(b, b)) + dot(a, b);
  const long = Math.hypot(...c, w) || 1;
  return [c[0] / long, c[1] / long, c[2] / long, w / long];
};
/** each limb's joints, by number */
export const limbsOf = (bones: readonly string[]): number[][] =>
  LIMBS.map((names) =>
    names.map((name) => {
      const i = bones.indexOf(name);
      if (i < 0) throw new Error(`The body has no joint "${name}": a person's limbs cannot be set down.`);
      return i;
    }),
  );
/** which of a body's joints each limb carries, by what they hang from: the limb's own first two, and its end */
export type Chains = { at: [number, number, number]; upper: number[]; lower: number[]; end: number[] }[];
export function chainsOf(limbs: readonly (readonly number[])[], parents: readonly number[]): Chains {
  const hangs = (i: number, from: number): boolean => {
    for (let k = i; k >= 0; k = parents[k] as number) if (k === from) return true;
    return false;
  };
  return limbs.map((limb) => {
    const at = [...limb] as [number, number, number];
    const under = (from: number, but: number) =>
      parents.map((_, i) => i).filter((i) => hangs(i, from) && (but < 0 || !hangs(i, but)));
    return { at, upper: under(at[0], at[1]), lower: under(at[1], at[2]), end: under(at[2], -1) };
  });
}
/** The bones moved: the whole by the first of `by`, and each limb's end by its own, the joint between bent the way it was. */
export function anchored(body: Pick<Body, 'rest'>, chains: Chains, bones: Skeleton, by: ArrayLike<number>): Skeleton {
  const shift = (k: number): V => [by[3 * k] as number, by[3 * k + 1] as number, by[3 * k + 2] as number];
  const all = shift(0);
  const wp = bones.wp.map((p) => plus(p as V, all));
  const wq = bones.wq.map((q) => [...q] as Q);
  chains.forEach(({ at: [hip, knee, foot], upper, lower, end }, limb) => {
    const [h, k, f] = [wp[hip], wp[knee], wp[foot]] as [V, V, V];
    const wanted = plus(bones.wp[foot] as V, shift(limb + 1));
    const [thigh, shin] = [Math.hypot(...less(k, h)), Math.hypot(...less(f, k))];
    const most = (thigh + shin) * STRAIGHT;
    const reach = less(wanted, h);
    const far = Math.min(Math.hypot(...reach), Math.max(most, Math.hypot(...less(f, h))));
    const way = plus([0, 0, 0], reach, 1 / Math.hypot(...reach));
    // the way it bends: as it did, square to the new line to its end
    const old = less(f, h);
    const bend = turned(turnTo(old, way), less(less(k, h), plus([0, 0, 0], old, dot(less(k, h), old) / dot(old, old))));
    const along = (thigh * thigh - shin * shin + far * far) / (2 * far);
    const out = Math.sqrt(Math.max(thigh * thigh - along * along, 0));
    const wide = Math.hypot(...bend);
    const newKnee = plus(plus(h, way, along), bend, wide > 1e-9 ? out / wide : 0);
    const newFoot = plus(h, way, far);
    const [first, second] = [turnTo(less(k, h), less(newKnee, h)), turnTo(less(f, k), less(newFoot, newKnee))];
    for (const i of upper) {
      wp[i] = plus(h, turned(first, less(wp[i] as V, h)));
      wq[i] = times(first, wq[i] as Q);
    }
    for (const i of lower) {
      wp[i] = plus(newKnee, turned(second, less(wp[i] as V, k)));
      wq[i] = times(second, wq[i] as Q);
    }
    const moved = less(newFoot, f);
    for (const i of end) wp[i] = plus(wp[i] as V, moved);
  });
  const dq = new Float32Array(8 * wp.length);
  wp.forEach((p, i) => {
    const q = wq[i] as Q;
    const at: V = [body.rest[3 * i] as number, body.rest[3 * i + 1] as number, body.rest[3 * i + 2] as number];
    const by_ = less(p, turned(q, at));
    dq.set([...q, ...times([...by_, 0], q).map((x) => x / 2)], 8 * i);
  });
  return { wp, wq, dq };
}
