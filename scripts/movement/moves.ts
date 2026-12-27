// The moves in a take: how a person went from one hold to the next (index-poses.ts), as they left the one and came to the other.
import type { Hold } from './index-poses.ts';
import { between, type Shape } from './shape.ts';

export interface Move {
  /** the frames it goes from and to */
  from: number;
  to: number;
  seconds: number;
  /** degrees between its ends */
  far: number;
  /** how much longer its way is than the shortest, 1 for the shortest */
  round: number;
}
/** how near an end, as a share of the way, a body is still in its hold */
const LEAVES = 0.06;

export function movesIn(
  holds: readonly Hold[],
  times: readonly number[],
  seen: readonly boolean[],
  shapes: readonly Shape[],
): Move[] {
  const out: Move[] = [];
  for (let k = 1; k < holds.length; k++) {
    const [a, b] = [(holds[k - 1] as Hold).frame, (holds[k] as Hold).frame];
    const [first, last] = [shapes[a] as Shape, shapes[b] as Shape];
    const far = between(first, last);
    if (far < 15) continue;
    let [from, to] = [a, b];
    for (let i = a; i <= b; i++) if (between(first, shapes[i] as Shape) < LEAVES * far) from = i;
    for (let i = b; i >= from; i--) if (between(last, shapes[i] as Shape) < LEAVES * far) to = i;
    const seconds = (times[to] as number) - (times[from] as number);
    if (seconds < 0.15 || seconds > 6 || to - from < 5) continue;
    if (seen.slice(from, to + 1).includes(false)) continue;
    // (in steps of a tenth of a second, so that trembling is not taken for way)
    let [way, was] = [0, from];
    for (let i = from + 1; i <= to; i++)
      if (i === to || (times[i] as number) - (times[was] as number) >= 0.1) {
        way += between(shapes[was] as Shape, shapes[i] as Shape);
        was = i;
      }
    out.push({ from, to, seconds, far, round: way / between(shapes[from] as Shape, last) });
  }
  return out;
}
