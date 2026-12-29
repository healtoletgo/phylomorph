// The body goes to any pose of the library, from wherever it is.
import type { Body, Pose } from '../../../src/arising/body.ts';
import { type Entry, type Links, poseOf, traveller } from '../library.ts';
import { breathAt, resting } from '../rest.ts';
import type { Rules } from '../route.ts';
import type { Between, Posed } from '../take.ts';
import { element } from './messages.ts';
import { variants } from './variants.ts';

/** seconds a pose is held before going on by itself */
const HOLDS = 1.2;
/** and in which its sway comes, and goes as it sets off */
const [SETTLES, SETS_OFF] = [1.5, 0.3];

/** a way from one pose to another */
export interface Way {
  seconds: number;
  at: (seconds: number) => Pose;
}

export function going(
  body: Body,
  rules: Rules,
  poses: readonly Entry[],
  links: Links,
  variantsOf: (pose: Entry) => readonly Entry[],
  chosen: () => void,
  /** whether the ways are compared, and so nothing is gone on to */
  compared: () => boolean,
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
  /** the last way it went, which can be gone again, and how far it is on it; null until it goes anywhere */
  let trip: { to: ReturnType<typeof travel.to>; gone: number } | null = null;
  let playing = true;
  let still = 0;
  const rest = resting(body, 1);
  let [clock, sways] = [0, 0];
  /** the pose it was in, or on its way to, before this one */
  let before: { entry: number; mirrored: boolean } | null = null;
  const posed = ({ entry, mirrored }: typeof at): Posed => ({
    pose: (poses[entry] as Entry).name,
    otherSide: mirrored,
  });

  function go(entry: number, mirrored: boolean): void {
    before = at;
    at = { entry, mirrored };
    playing = true;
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
      const arrived = !trip || trip.gone >= trip.to.seconds;
      sways = Math.max(0, Math.min(1, sways + (arrived ? seconds / SETTLES : -seconds / SETS_OFF)));
      if (trip && !arrived) {
        still = 0;
        if (playing) trip.gone = Math.min(trip.to.seconds, trip.gone + seconds * 2 ** Number(pace.value));
        now = trip.to.at(trip.gone);
      } else if (!compared()) {
        still += seconds;
        if (wander.checked && playing && still > HOLDS)
          go(own[Math.floor(Math.random() * own.length)] as number, Math.random() < 0.5);
      }
      return rest(now, clock, breathAt(clock), sways);
    },
    now: (): Pose => now,
    /** the last way, from its beginning to its end: how long it is, and where on it the body is */
    seconds: (): number => trip?.to.seconds ?? 0,
    gone: (): number => trip?.gone ?? 0,
    playing: (): boolean => playing && !!trip && trip.gone < trip.to.seconds,
    /** go on, or stop where it is; from the end, go the way again */
    play(): void {
      if (!trip) return;
      if (trip.gone >= trip.to.seconds) [trip.gone, playing] = [0, true];
      else playing = !playing;
    },
    seek(to: number): void {
      if (!trip) return;
      [trip.gone, playing] = [Math.min(to, trip.to.seconds), false];
      now = trip.to.at(trip.gone);
    },
    /** the two poses of that way */
    between: (): Between | null => before && { from: posed(before), to: posed(at) },
    /** our way from the first of them, as the library has it, to the second */
    wayOf(seed?: number): Way {
      if (!before) throw new Error('The body has gone nowhere yet, so there is no way to show.');
      return travel.to(poseOf(body, poses[before.entry] as Entry, before.mirrored), at.entry, at.mirrored, seed);
    },
    /** where it goes and how far it has got, as a person would need to do it again */
    doing: () => ({
      pose: poses[at.entry]?.name,
      variant: variantsOf(poses[at.entry] as Entry).indexOf(poses[at.entry] as Entry),
      otherSide: at.mirrored,
      ...(trip && { by: trip.to.by, seconds: trip.gone, of: trip.to.seconds }),
      cameFrom: before && posed(before),
    }),
  };
}
