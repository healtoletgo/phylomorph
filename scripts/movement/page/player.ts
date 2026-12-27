// A take played on our body, with what touched touching (contacts.ts), and its source's points on the same floor.
import { type Body, fk, type Skeleton } from '../../../src/arising/body.ts';
import type { V } from '../../../src/arising/turns.ts';
import { moving } from '../contacts.ts';
import type { Points } from '../points.ts';
import { believable, checked, pointsAt, type Take } from '../take.ts';

export function player(body: Body, given: Take) {
  const { take } = believable(checked(given));
  const { poses } = moving(body, take);
  // (the take's floor: the height that all but one frame in fifty stay over)
  const lows = take.frames
    .map((frame) => Math.min(...frame.map((at) => at?.[1] ?? Infinity)))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const floor = lows[Math.floor(lows.length / 50)] ?? 0;
  const start = take.times[0] ?? 0;
  let done = -1;
  let sk: Skeleton | null = null;
  return {
    seconds: (take.times.at(-1) ?? 0) - start,
    /** the body `seconds` into the take, and the source's points then */
    at(seconds: number): { sk: Skeleton; figure: Points; changed: boolean } {
      let [from, to] = [0, take.times.length - 1];
      while (from < to) {
        const mid = Math.ceil((from + to) / 2);
        if ((take.times[mid] as number) <= start + seconds) from = mid;
        else to = mid - 1;
      }
      const changed = from !== done || !sk;
      if (changed) sk = fk(body, poses[from] as (typeof poses)[number]);
      done = from;
      const figure: Points = {};
      for (const [name, p] of Object.entries(pointsAt(take, from)))
        figure[name as keyof Points] = [p[0], p[1] - floor, p[2]] as V;
      return { sk: sk as Skeleton, figure, changed };
    },
  };
}
