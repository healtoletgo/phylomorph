// The shape of a body, whichever way it faces and wherever it is: which way each part goes. Two shapes are as far apart as
// their parts' ways are, in degrees.
import type { Body, Skeleton } from '../../src/arising/body.ts';
import { less, type Q, turned, unit, type V } from '../../src/arising/turns.ts';

/** the parts, each from one bone to another, and how much each counts: the limbs near the trunk most */
export const PARTS: readonly (readonly [from: string, to: string, counts: number])[] = [
  ['root', 'neck01', 2],
  ['upperarm01.R', 'upperarm01.L', 1.5],
  ['upperleg01.R', 'upperleg01.L', 1.5],
  ['neck01', 'head', 0.5],
  ...(['L', 'R'] as const).flatMap((side) => [
    [`upperleg01.${side}`, `lowerleg01.${side}`, 1.5] as const,
    [`lowerleg01.${side}`, `foot.${side}`, 1.5] as const,
    [`foot.${side}`, `toe2-1.${side}`, 0.4] as const,
    [`upperarm01.${side}`, `lowerarm01.${side}`, 1.2] as const,
    [`lowerarm01.${side}`, `wrist.${side}`, 1.2] as const,
    [`wrist.${side}`, `finger3-1.${side}`, 0.4] as const,
  ]),
];
const ALL = PARTS.reduce((sum, [, , counts]) => sum + counts, 0);
export type Shape = Float32Array;

/** the turn about the vertical that has a body face forward: by its hips, or by its trunk where they are on their side */
export function facing(body: Pick<Body, 'h'>, sk: Pick<Skeleton, 'wp' | 'wq'>): number {
  const root = sk.wq[body.h.bones.indexOf('root')] as Q;
  const [ahead, left] = [turned(root, [0, 0, 1]), turned(root, [1, 0, 0])];
  // (of one that lies, the way its head points says it, or its feet if it hangs)
  if (Math.hypot(ahead[0], ahead[2]) > 0.35) return Math.atan2(ahead[0], ahead[2]);
  return Math.atan2(-left[2], left[0]);
}
export function shaper(body: Pick<Body, 'h'>): (sk: Pick<Skeleton, 'wp' | 'wq'>) => Shape {
  const at = (name: string): number => {
    const i = body.h.bones.indexOf(name);
    if (i < 0) throw new Error(`The body has no bone "${name}", which its shape is told by.`);
    return i;
  };
  const parts = PARTS.map(([from, to]) => [at(from), at(to)] as const);
  return (sk) => {
    const yaw = facing(body, sk);
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const out = new Float32Array(3 * parts.length);
    parts.forEach(([from, to], k) => {
      const [x, y, z] = unit(less(sk.wp[to] as V, sk.wp[from] as V));
      out.set([x * c - z * s, y, x * s + z * c], 3 * k);
    });
    return out;
  };
}
/** how far apart two shapes are, degrees: the root of the mean square of their parts' angles */
export function between(a: Shape, b: Shape): number {
  let sum = 0;
  for (let k = 0; k < PARTS.length; k++) {
    const i = 3 * k;
    const near =
      (a[i] as number) * (b[i] as number) +
      (a[i + 1] as number) * (b[i + 1] as number) +
      (a[i + 2] as number) * (b[i + 2] as number);
    const angle = Math.acos(Math.min(1, Math.max(-1, near)));
    sum += (PARTS[k] as (typeof PARTS)[number])[2] * angle * angle;
  }
  return (Math.sqrt(sum / ALL) * 180) / Math.PI;
}
/** how far apart the large parts of two shapes are where they are furthest, degrees */
export function furthest(a: Shape, b: Shape): number {
  let least = 1;
  PARTS.forEach(([, , counts], k) => {
    if (counts < 1) return;
    const [i, j, l] = [3 * k, 3 * k + 1, 3 * k + 2];
    const near =
      (a[i] as number) * (b[i] as number) + (a[j] as number) * (b[j] as number) + (a[l] as number) * (b[l] as number);
    least = Math.min(least, near);
  });
  return (Math.acos(Math.max(-1, least)) * 180) / Math.PI;
}
