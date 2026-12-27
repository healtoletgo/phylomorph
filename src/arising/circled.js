// @ts-check
// Which breaths lay a circle: those of the `breath` beside it in its score, from when it begins until its round ends or another circle
// comes (meta/design/leaves-made-of-less.md).
import { kindOf } from './lengths.js';

/** A round with each of its circles told its breaths: how many, their times, and seconds until the first. `sure`: with too short a time
 * for one breath it is refused; otherwise it has one.
 * @template {import('./score.js').Round} R @param {R} one @param {number} fine how many of its times make a second
 * @param {boolean} sure @returns {R} */
export function circled(one, fine, sure) {
  const { parts, starts, round } = one;
  const all = parts.map(({ leaf }, i) => ({ leaf, i, from: /** @type {number} */ (starts[i]), kind: kindOf(leaf) }));
  if (!all.some(({ kind }) => kind === 'circle')) return one;
  const told = all.map(({ leaf, i, from, kind }) => {
    if (kind !== 'circle') return parts[i];
    const breath = all.findLast((other) => other.kind === 'breath' && other.from <= from);
    if (!breath)
      throw new Error(
        'Score: a circle is laid by breaths, and none are led there. Write breath {} beside it, in the same score.',
      );
    const { inhale, exhale } = /** @type {{inhale: number, exhale: number}} */ (breath.leaf['breath']);
    const each = (inhale + exhale) * fine;
    const until = all.find((other) => other.i > i && other.kind === 'circle')?.from ?? round;
    const first = Math.ceil((from - breath.from) / each);
    const count = Math.floor((until - breath.from) / each) - first;
    if (sure && count < 1)
      throw new Error(
        `Score: a circle is laid by whole breaths, and may have ${(until - from) / fine} s, under one of ${inhale + exhale} s. Give it more time.`,
      );
    const its = { count: Math.max(1, count), inhale, exhale, from: (breath.from + first * each - from) / fine };
    return { ...parts[i], leaf: { ...leaf, circle: its } };
  });
  return { ...one, parts: told };
}
