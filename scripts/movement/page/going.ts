// The body goes to any pose of the library, from wherever it is.
import type { Body, Pose } from '../../../src/arising/body.ts';
import { type Entry, type Links, type Poses, poseOf, traveller } from '../library.ts';
import { IN_BETWEEN } from '../names.ts';
import { breathAt, resting } from '../rest.ts';
import type { Rules } from '../route.ts';
import { type Between, named, type Posed } from '../take.ts';
import { choosers } from './choosing.ts';
import type { Ends } from './ends.ts';
import { element, say, words } from './messages.ts';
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

/** a pose, by its place in the library */
interface Placed {
  entry: number;
  mirrored: boolean;
}
/** a way that the body goes, and how far it is on it */
interface Trip {
  to: ReturnType<ReturnType<typeof traveller>['by']>;
  gone: number;
}
/** where the body is, or goes, where it came from, how it set off, and the way */
interface Was {
  at: Placed;
  before: Placed | null;
  start: { pose: Pose; midway: boolean } | null;
  trip: Trip | null;
}
/** the poses, and what is known of the ways between them */
export interface Library extends Pick<Poses, 'poses' | 'from'> {
  rules: Rules;
  links: Links;
  /** the poses as they stand on the body (stood.ts) */
  stood: readonly Pose[];
  variantsOf: (pose: Entry) => readonly Entry[];
}

export function going(
  body: Body,
  { rules, poses, links, stood, variantsOf }: Library,
  chosen: () => void,
  /** the way there is known, or could not be found */
  known: () => unknown,
  /** whether the ways are compared, and so nothing is gone on to */
  compared: () => boolean,
) {
  const travel = traveller(body, rules, poses, links, stood);
  const chooser = choosers(new Worker('worker.js', { type: 'module' }));
  const [choose, compare] = [chooser(), chooser()];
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
  let at: Placed = { entry: first, mirrored: false };
  /** the last way it went, which can be gone again, and how far it is on it; null until it goes anywhere */
  let trip: Trip | null = null;
  /** whether the way is still being chosen: the body stays as it is, and breathes */
  let choosing = false;
  let asks = 0;
  let playing = true;
  let still = 0;
  const rest = resting(body, 1);
  let [clock, sways] = [0, 0];
  /** the pose it was in, or on its way to, before this one */
  let before: Placed | null = null;
  /** how the body was as it set off, and whether that was in the middle of another way */
  let start: Was['start'] = null;
  /** all that before the way was chosen, to be there again if none can be */
  let was: Was = { at, before, start, trip };
  const posed = ({ entry, mirrored }: typeof at): Posed => ({
    pose: (poses[entry] as Entry).name,
    otherSide: mirrored,
  });

  /** @returns whether it has set off: not if it was sent elsewhere before the way was chosen */
  async function go(entry: number, mirrored: boolean): Promise<boolean> {
    playing = true;
    if (entry === at.entry && mirrored === at.mirrored) {
      // (it is there, or on its way)
      chosen();
      return !choosing;
    }
    if (choosing) {
      // (it never set off, so it is still where it was; and if that is what is asked for, it goes on there as it did)
      ({ at, before, start, trip } = was);
      [choosing, asks] = [false, asks + 1];
      if (entry === at.entry && mirrored === at.mirrored) {
        showVariants(poses[entry] as Entry);
        chosen();
        return true;
      }
    }
    was = { at, before, start, trip };
    // (back at the beginning of its way, it is in the pose that it came from)
    const unmoved = trip?.gone === 0 && before && !start?.midway;
    start = { pose: now, midway: !unmoved && !!trip && trip.gone < trip.to.seconds };
    const again = before?.entry === entry && before.mirrored === mirrored;
    before = unmoved && !again ? before : at;
    const [to, mine] = [{ entry, mirrored }, ++asks];
    at = to;
    [trip, choosing] = [null, true];
    const from = now;
    const choice = choose(from, entry, mirrored);
    showVariants(poses[entry] as Entry);
    chosen();
    try {
      const way = await choice;
      if (!way || mine !== asks) return false;
      trip = { to: travel.by(from, way), gone: 0 };
    } catch (error) {
      if (mine !== asks) return false;
      say(`The way to ${named(posed(at))} could not be chosen: ${words(error)}`);
      ({ at, before, start, trip } = was);
      showVariants(poses[at.entry] as Entry);
    } finally {
      // (what was asked for since is still being chosen)
      if (mine === asks) choosing = false;
    }
    known();
    return at === to;
  }
  /** to a variant of the pose it is in, on the side that is nearest to how it is now */
  function goVariant(pose: Entry): void {
    const turned = (one: Entry | undefined): boolean => one?.variantOf?.otherSide ?? false;
    void go(poses.indexOf(pose), at.mirrored !== (turned(poses[at.entry]) !== turned(pose)));
  }
  const showVariants = variants(variantsOf, goVariant);
  showVariants(poses[first] as Entry);
  other.onclick = () => void go(at.entry, !at.mirrored);
  back.onclick = () => {
    if (before) void go(before.entry, before.mirrored);
  };
  const whole = ({ entry, mirrored }: typeof at): Pose => poseOf(body, poses[entry] as Entry, mirrored);
  return {
    posed: (): Posed => posed(at),
    /** whether that way began in the middle of another */
    midway: (): boolean => Boolean(start?.midway),
    /** stand in the one pose and go to the other, or without one before it just stand there */
    open(to: Posed, from?: Posed): Promise<boolean> {
      const placeOf = (one: Posed): typeof at | null => {
        const entry = poses.findIndex(({ name }) => name === one.pose);
        if (entry < 0) say(`The library has no pose called "${one.pose}", which the address asks for.`);
        return entry < 0 ? null : { entry, mirrored: one.otherSide };
      };
      const [last, begins] = [placeOf(to), from && placeOf(from)];
      if (!last) return Promise.resolve(false);
      [at, before, start, trip] = [begins ?? last, null, null, null];
      choosing = false;
      now = whole(at);
      showVariants(poses[at.entry] as Entry);
      return go(last.entry, last.mirrored);
    },
    entry: (): Entry => poses[at.entry] as Entry,
    go: (pose: Entry): void => void go(poses.indexOf(pose), false),
    /** the body after so many seconds more: it breathes all the while, and once it is there it comes to sway as it stands */
    after(seconds: number): Pose {
      clock += seconds;
      const arrived = !trip || trip.gone >= trip.to.seconds;
      sways = Math.max(0, Math.min(1, sways + (arrived ? seconds / SETTLES : -seconds / SETS_OFF)));
      if (trip && !arrived) {
        still = 0;
        if (playing) trip.gone = Math.min(trip.to.seconds, trip.gone + seconds * Number(pace.value));
        now = trip.to.at(trip.gone);
      } else if (!choosing && !compared()) {
        still += seconds;
        if (wander.checked && playing && still > HOLDS)
          void go(own[Math.floor(Math.random() * own.length)] as number, Math.random() < 0.5);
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
      if (!before || !start) return { first: null, last, by: [] };
      const name = named(posed(before));
      const set =
        start.midway && !compared()
          ? { name: `On the way to ${name}`, pose: start.pose }
          : { name, pose: whole(before) };
      return { first: set, last, by: choosing ? null : (trip?.to.by.slice(0, -1) ?? []) };
    },
    /** the two poses of that way */
    between: (): Between | null => before && { from: posed(before), to: posed(at) },
    /** our ways from the first of them, as the library has it, to the second, by their seeds; null if others were asked for since */
    async waysOf(): Promise<((seed?: number) => Way) | null> {
      if (!before) throw new Error('The body has gone nowhere yet, so there is no way to show.');
      const from = whole(before);
      const choice = await compare(from, at.entry, at.mirrored);
      return choice && ((seed) => travel.by(from, choice, seed));
    },
    /** where it goes and how far it has got, as a person would need to do it again */
    doing: () => ({
      pose: poses[at.entry]?.name,
      variant: variantsOf(poses[at.entry] as Entry).indexOf(poses[at.entry] as Entry),
      otherSide: at.mirrored,
      ...(trip && { by: trip.to.by, models: trip.to.models, seconds: trip.gone, of: trip.to.seconds }),
      ...(choosing && { choosing }),
      cameFrom: before && posed(before),
    }),
  };
}
