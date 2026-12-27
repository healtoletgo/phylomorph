// The body goes to any pose of the library, from wherever it is.
import type { Body, Pose } from '../../../src/arising/body.ts';
import { type Entry, type Links, poseOf, traveller } from '../library.ts';
import type { Rules } from '../route.ts';
import { element } from './messages.ts';

/** seconds a pose is held before going on by itself */
const HOLDS = 1.2;

export function going(body: Body, rules: Rules, poses: readonly Entry[], links: Links, chosen: () => void) {
  const travel = traveller(body, rules, poses, links);
  const [pace, wander, way, other] = [
    element<HTMLInputElement>('pace'),
    element<HTMLInputElement>('wander'),
    element('way'),
    element<HTMLButtonElement>('other'),
  ];
  // (it begins in the pose that most people hold standing)
  const first = Math.max(
    0,
    poses.findIndex((pose) => pose.name.startsWith('standing, both hands down')),
  );
  let now: Pose = poseOf(body, poses[first] as Entry);
  let at = { entry: first, mirrored: false };
  let trip: { to: ReturnType<typeof travel.to>; gone: number } | null = null;
  let still = 0;
  // (every move has its own seed, so that none is like the last)
  let seed = Math.floor(Math.random() * 2 ** 31);

  function go(entry: number, mirrored: boolean): void {
    at = { entry, mirrored };
    trip = { to: travel.to(now, entry, mirrored, seed++), gone: 0 };
    way.textContent = `${trip.to.by.join(' → ')} · ${trip.to.seconds.toFixed(1)} s at a usual pace`;
    chosen();
  }
  other.onclick = () => go(at.entry, !at.mirrored);
  return {
    entry: (): Entry => poses[at.entry] as Entry,
    go: (pose: Entry): void => go(poses.indexOf(pose), false),
    /** the body after so many seconds more; none: it has not moved */
    after(seconds: number): Pose | null {
      if (!trip) {
        still += seconds;
        if (wander.checked && still > HOLDS) go(Math.floor(Math.random() * poses.length), Math.random() < 0.5);
        return null;
      }
      still = 0;
      trip.gone += seconds * 2 ** Number(pace.value);
      now = trip.to.at(Math.min(trip.gone, trip.to.seconds));
      if (trip.gone >= trip.to.seconds) trip = null;
      return now;
    },
    now: (): Pose => now,
  };
}
