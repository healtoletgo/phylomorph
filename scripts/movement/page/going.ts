// The body goes to any pose of the library, from wherever it is.
import type { Body, Pose } from '../../../src/arising/body.ts';
import { type Entry, type Links, poseOf, traveller } from '../library.ts';
import { IN_BETWEEN } from '../names.ts';
import { breathAt, resting } from '../rest.ts';
import type { Rules } from '../route.ts';
import { type Between, named, type Posed } from '../take.ts';
import type { Ends } from './ends.ts';
import { element, say } from './messages.ts';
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
  const [pace, wander, back, other] = [
    element<HTMLSelectElement>('pace'),
    element<HTMLInputElement>('wander'),
    element<HTMLButtonElement>('back'),
    element<HTMLButtonElement>('other'),
  ];
  // (it begins in the pose that most people hold standing)
  const first = poses.findIndex((pose) => pose.description === 'standing, both hands down');
  if (first < 0)
    throw new Error('No pose of the library stands with both hands down, and the body begins in that one.');
  /** those it goes on to by itself: poses, not their variants, nor those it would only pass through */
  const own = poses.flatMap((pose, i) => (pose.variantOf || IN_BETWEEN.has(pose.name) ? [] : [i]));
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
  /** how the body was as it set off, and whether that was in the middle of another way */
  let start: { pose: Pose; midway: boolean } | null = null;
  const posed = ({ entry, mirrored }: typeof at): Posed => ({
    pose: (poses[entry] as Entry).name,
    otherSide: mirrored,
  });

  function go(entry: number, mirrored: boolean): void {
    playing = true;
    if (entry === at.entry && mirrored === at.mirrored) {
      // (it is there, or on its way)
      chosen();
      return;
    }
    // (back at the beginning of its way, it is in the pose that it came from)
    const unmoved = trip?.gone === 0 && before && !start?.midway;
    start = { pose: now, midway: !unmoved && !!trip && trip.gone < trip.to.seconds };
    const again = before?.entry === entry && before.mirrored === mirrored;
    before = unmoved && !again ? before : at;
    at = { entry, mirrored };
    trip = { to: travel.to(now, entry, mirrored), gone: 0 };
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
  back.onclick = () => {
    if (before) go(before.entry, before.mirrored);
  };
  const whole = ({ entry, mirrored }: typeof at): Pose => poseOf(body, poses[entry] as Entry, mirrored);
  return {
    posed: (): Posed => posed(at),
    /** whether that way began in the middle of another */
    midway: (): boolean => start?.midway ?? false,
    /** stand in the one pose and go to the other, or without one before it just stand there */
    open(to: Posed, from?: Posed): void {
      const placeOf = (one: Posed): typeof at | null => {
        const entry = poses.findIndex(({ name }) => name === one.pose);
        if (entry < 0) say(`The library has no pose called "${one.pose}", which the address asks for.`);
        return entry < 0 ? null : { entry, mirrored: one.otherSide };
      };
      const [last, begins] = [placeOf(to), from && placeOf(from)];
      if (!last) return;
      [at, before, start, trip] = [begins ?? last, null, null, null];
      now = whole(at);
      showVariants(poses[at.entry] as Entry);
      go(last.entry, last.mirrored);
    },
    entry: (): Entry => poses[at.entry] as Entry,
    go: (pose: Entry): void => go(poses.indexOf(pose), false),
    /** the body after so many seconds more: it breathes all the while, and once it is there it comes to sway as it stands */
    after(seconds: number): Pose {
      clock += seconds;
      const arrived = !trip || trip.gone >= trip.to.seconds;
      sways = Math.max(0, Math.min(1, sways + (arrived ? seconds / SETTLES : -seconds / SETS_OFF)));
      if (trip && !arrived) {
        still = 0;
        if (playing) trip.gone = Math.min(trip.to.seconds, trip.gone + seconds * Number(pace.value));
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
    /** the first end of that way: how the body was, or for ways that are compared the whole pose; and the last; and what is between */
    ends(): Ends {
      const last = { name: named(posed(at)), pose: whole(at) };
      if (!before || !start || !trip) return { first: null, last, by: [] };
      const name = named(posed(before));
      const set =
        start.midway && !compared()
          ? { name: `On the way to ${name}`, pose: start.pose }
          : { name, pose: whole(before) };
      return { first: set, last, by: trip.to.by.slice(0, -1) };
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
      ...(trip && { by: trip.to.by, generatedBy: trip.to.models, seconds: trip.gone, of: trip.to.seconds }),
      cameFrom: before && posed(before),
    }),
  };
}
