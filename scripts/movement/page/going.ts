// The body goes to any pose of the library, from wherever it is.
import type { Body, Pose } from '../../../src/arising/body.ts';
import { type Entry, type Links, poseOf, traveller } from '../library.ts';
import { breathAt, resting } from '../rest.ts';
import type { Rules } from '../route.ts';
import { element } from './messages.ts';

/** seconds a pose is held before going on by itself */
const HOLDS = 1.2;
/** and in which its sway comes, and goes as it sets off */
const [SETTLES, SETS_OFF] = [1.5, 0.3];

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
  const rest = resting(body, 1);
  let [clock, sways] = [0, 0];
  /** the pose it was in, or on its way to, before this one */
  let before: { pose: string; otherSide: boolean } | null = null;

  function go(entry: number, mirrored: boolean): void {
    before = { pose: (poses[at.entry] as Entry).name, otherSide: at.mirrored };
    at = { entry, mirrored };
    trip = { to: travel.to(now, entry, mirrored), gone: 0 };
    way.textContent = `${trip.to.by.join(' → ')} · ${trip.to.seconds.toFixed(1)} s at a usual pace`;
    chosen();
  }
  other.onclick = () => go(at.entry, !at.mirrored);
  return {
    entry: (): Entry => poses[at.entry] as Entry,
    go: (pose: Entry): void => go(poses.indexOf(pose), false),
    /** the body after so many seconds more: it breathes all the while, and once it is there it comes to sway as it stands */
    after(seconds: number): Pose {
      clock += seconds;
      sways = Math.max(0, Math.min(1, sways + (trip ? -seconds / SETS_OFF : seconds / SETTLES)));
      if (trip) {
        still = 0;
        trip.gone += seconds * 2 ** Number(pace.value);
        now = trip.to.at(Math.min(trip.gone, trip.to.seconds));
        if (trip.gone >= trip.to.seconds) trip = null;
      } else {
        still += seconds;
        if (wander.checked && still > HOLDS) go(Math.floor(Math.random() * poses.length), Math.random() < 0.5);
      }
      return rest(now, clock, breathAt(clock), sways);
    },
    now: (): Pose => now,
    /** where it goes and how far it has got, as a person would need to do it again */
    doing: () => ({
      pose: poses[at.entry]?.name,
      otherSide: at.mirrored,
      ...(trip && { by: trip.to.by, seconds: trip.gone, of: trip.to.seconds }),
      cameFrom: before,
    }),
  };
}
