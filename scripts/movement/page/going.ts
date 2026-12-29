// The body goes to any pose of the library, from wherever it is.
import type { Body, Pose } from '../../../src/arising/body.ts';
import { type Entry, type Links, poseOf, traveller } from '../library.ts';
import { breathAt, resting } from '../rest.ts';
import type { Rules } from '../route.ts';
import { element } from './messages.ts';
import { variants } from './variants.ts';

/** seconds a pose is held before going on by itself */
const HOLDS = 1.2;
/** and in which its sway comes, and goes as it sets off */
const [SETTLES, SETS_OFF] = [1.5, 0.3];

export function going(
  body: Body,
  rules: Rules,
  poses: readonly Entry[],
  links: Links,
  variantsOf: (pose: Entry) => readonly Entry[],
  chosen: () => void,
) {
  const travel = traveller(body, rules, poses, links);
  const [pace, wander, way, other] = [
    element<HTMLInputElement>('pace'),
    element<HTMLInputElement>('wander'),
    element('way'),
    element<HTMLButtonElement>('other'),
  ];
  // (it begins in the pose that most people hold standing)
  const first = poses.findIndex((pose) => pose.description === 'standing, both hands down');
  if (first < 0)
    throw new Error('No pose of the library stands with both hands down, and the body begins in that one.');
  /** those it goes on to by itself: poses, not their variants */
  const own = poses.flatMap((pose, i) => (pose.variantOf ? [] : [i]));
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
    showVariants(poses[entry] as Entry);
    chosen();
  }
  /** to a variant of the pose it is in, on the side that is nearest to how it is now */
  function goVariant(pose: Entry): void {
    const turned = (one: Entry | undefined): boolean => one?.variantOf?.otherSide ?? false;
    go(poses.indexOf(pose), at.mirrored !== (turned(poses[at.entry]) !== turned(pose)));
  }
  const showVariants = variants(variantsOf, goVariant);
  showVariants(poses[first] as Entry);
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
        if (wander.checked && still > HOLDS)
          go(own[Math.floor(Math.random() * own.length)] as number, Math.random() < 0.5);
      }
      return rest(now, clock, breathAt(clock), sways);
    },
    now: (): Pose => now,
    /** where it goes and how far it has got, as a person would need to do it again */
    doing: () => ({
      pose: poses[at.entry]?.name,
      variant: variantsOf(poses[at.entry] as Entry).indexOf(poses[at.entry] as Entry),
      otherSide: at.mirrored,
      ...(trip && { by: trip.to.by, seconds: trip.gone, of: trip.to.seconds }),
      cameFrom: before,
    }),
  };
}
