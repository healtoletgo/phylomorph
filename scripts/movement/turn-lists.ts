// The turns of all of a body's bones, one after the other in a list, four numbers to each.
import { type Q, slerp } from '../../src/arising/turns.ts';

/** one turn of a list of them, four numbers to each */
export const turnAt = (q: Float32Array, i: number): Q => [
  q[4 * i] as number,
  q[4 * i + 1] as number,
  q[4 * i + 2] as number,
  q[4 * i + 3] as number,
];
/** part of the way from a turn in one list to that in another; most bones of a body are turned alike in both, and stay so */
export function turnBetween(q: Float32Array, r: Float32Array, i: number, share: number): Q {
  const [a, b] = [turnAt(q, i), turnAt(r, i)];
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3] ? a : slerp(a, b, share);
}
