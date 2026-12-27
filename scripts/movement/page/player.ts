// A take played on our body through the retargeter, which is given its frames in order.
import type { Body } from '../../../src/arising/body.ts';
import type { V } from '../../../src/arising/turns.ts';
import { type Points, pointsOf } from '../points.ts';
import { type Retargeted, retargeter } from '../retarget.ts';
import { checked, pointsAt, type Take } from '../take.ts';

/** what stands on the floor */
const STANDS = ['ankle', 'toe', 'wrist', 'knuckle.index', 'hip'].flatMap((n) => [
  `${n}.L`,
  `${n}.R`,
]) as (keyof Points)[];
/** the most frames gone through to reach one: past it the retargeter starts afresh this far before it */
const RUN_UP = 30;

const lowest = (points: Points, among: readonly (keyof Points)[]): number =>
  Math.min(...among.map((name) => points[name]?.[1] ?? Infinity));

export function player(body: Body, take: Take) {
  checked(take);
  // (the take's floor: the height that all but one frame in fifty stay over)
  const lows = take.frames.map((_, i) => lowest(pointsAt(take, i), STANDS)).filter(Number.isFinite);
  lows.sort((a, b) => a - b);
  const floor = lows[Math.floor(lows.length / 50)] ?? 0;
  const start = take.times[0] ?? 0;
  let retarget = retargeter(body);
  let done = -1;
  let last: Retargeted | null = null;

  return {
    seconds: (take.times.at(-1) ?? 0) - start,
    /** the body `seconds` into the take: the pose, how far to lift it, and the source's points on the same floor */
    at(seconds: number) {
      let [from, to] = [0, take.times.length - 1];
      while (from < to) {
        const mid = Math.ceil((from + to) / 2);
        if ((take.times[mid] as number) <= start + seconds) from = mid;
        else to = mid - 1;
      }
      const changed = from !== done;
      if (changed) {
        if (from < done || from - done > RUN_UP) {
          retarget = retargeter(body);
          done = Math.max(-1, from - RUN_UP);
        }
        while (done < from) last = retarget(pointsAt(take, ++done));
      }
      const made = last as Retargeted;
      const seen = pointsAt(take, from);
      const figure: Points = {};
      for (const [name, p] of Object.entries(seen)) figure[name as keyof Points] = [p[0], p[1] - floor, p[2]] as V;
      const ours = pointsOf(body, made.sk);
      const both = STANDS.filter((name) => ours[name] && figure[name]);
      const lift = both.length ? lowest(figure, both) - lowest(ours, both) : 0;
      return { made, lift, figure, changed };
    },
  };
}
