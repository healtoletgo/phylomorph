// A take played on our body, with what touched touching (contacts.ts), and its source's points on the same floor.
import { type Body, fk, type Pose, type Skeleton } from '../../../src/arising/body.ts';
import type { V } from '../../../src/arising/turns.ts';
import { moving } from '../contacts.ts';
import type { Elbows } from '../elbow.ts';
import type { Face } from '../face.ts';
import { type Figure, figureOfFace, figureOfPoints } from '../figure.ts';
import { POINTS, type Points } from '../points.ts';
import { relaxing } from '../relax.ts';
import { believable, checked, pointsAt, type Take } from '../take.ts';

/** a take with what was not seen at ease, as the page showed it while it was recorded */
function atEase(body: Body, take: Take, stands: Pose, elbows: Elbows): Take {
  const relax = relaxing(body, stands, elbows);
  const frames = take.times.map((t, i) => {
    const { points } = relax(pointsAt(take, i), t);
    return POINTS.map((name) => points[name] ?? null);
  });
  return { ...take, points: [...POINTS], frames };
}
/** @param stands how the body stands at ease, for what the webcam did not see
 * @param faced the pose with a face */
export function player(body: Body, given: Take, stands: Pose, elbows: Elbows, faced: (pose: Pose, face: Face) => Pose) {
  const { take } = believable(checked(given));
  const whole = take.source.url === 'webcam' ? atEase(body, take, stands, elbows) : take;
  const { poses } = moving(body, whole);
  const faces = take.face;
  const faceAt = (i: number): Face =>
    Object.fromEntries(faces?.blendshapes.map((name, k) => [name, faces.frames[i]?.[k] ?? 0]) ?? []);
  // (the take's floor: the height that all but one frame in fifty stay over)
  const lows = whole.frames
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
    at(seconds: number): { sk: Skeleton; figure: Figure; changed: boolean } {
      let [from, to] = [0, take.times.length - 1];
      while (from < to) {
        const mid = Math.ceil((from + to) / 2);
        if ((take.times[mid] as number) <= start + seconds) from = mid;
        else to = mid - 1;
      }
      const changed = from !== done || !sk;
      if (changed) sk = fk(body, faced(poses[from] as Pose, faceAt(from)));
      done = from;
      const seen: Points = {};
      for (const [name, p] of Object.entries(pointsAt(take, from)))
        seen[name as keyof Points] = [p[0], p[1] - floor, p[2]] as V;
      const face = faces?.frames[from] ? figureOfFace(body, sk as Skeleton, seen) : [];
      return { sk: sk as Skeleton, figure: [...figureOfPoints(seen), ...face], changed };
    },
  };
}
