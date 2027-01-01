// The body keeps to a pack (packs.ts): it goes only by the pack's links, and what is picked on the way comes after.
import type { Pose } from '../../../src/arising/body.ts';
import type { Choice, Entry, traveller, Way } from '../library.ts';
import { type Packed, packing } from '../packs.ts';
import { named } from '../take.ts';
import { onward } from './clocking.ts';
import { published } from './files.ts';
import { element, say } from './messages.ts';

type Traveller = ReturnType<typeof traveller>;
/** a way in a pack, and what it is called */
export interface Made {
  name: string;
  more: string;
  way: Way;
}

/** how the body goes there, by which links, and how far it is */
export interface Trip {
  to: Way;
  gone: number;
  /** in a pack, the links that it goes by */
  choice?: Choice;
  /** where it was picked while the body was on another way: that one first */
  lead?: Lead;
}
/** The end of the way before, and on through its last pose without a stop: the way itself has gone nowhere until then. */
interface Lead {
  /** both ways as one, and how far the body is on it */
  way: Way;
  gone: number;
  /** when that is through the pose that the next begins in */
  until: number;
  /** the way before, alone */
  before: UnderWay;
}
/** a way that the body has not finished */
interface UnderWay {
  choice: Choice;
  start: Pose;
  from: Placed | null;
  to: Placed;
}
/** a body that turns to another pose midway is looked for within so many seconds of where it is, in so many looks either way */
const [NEARBY, LOOKS] = [0.4, 8];

/** When on one move of a way the body is most as it is now: a move that is gone on from is not as fast at its end as one that stops. */
function likest(pose: Pose, way: Way, gone: number): number {
  const leg = way.ends.findIndex((end) => end > gone);
  if (leg < 0) return gone;
  const [first, last] = [way.ends[leg - 1] ?? 0, way.ends[leg] as number];
  let [best, least] = [gone, Infinity];
  for (let k = -LOOKS; k <= LOOKS; k++) {
    const time = Math.max(first, Math.min(last, gone + (k * NEARBY) / LOOKS));
    const { q } = way.at(time);
    let off = 0;
    for (let i = 0; i < q.length; i += 4)
      off += 1 - Math.abs([0, 1, 2, 3].reduce((sum, n) => sum + (q[i + n] as number) * (pose.q[i + n] as number), 0));
    if (off < least) [best, least] = [time, off];
  }
  return best;
}
/** the way that the body has not finished, how far it is on it, and how it will be at its end; null if it stands */
function underWay({ at, before, start, trip }: Was): { is: UnderWay; gone: number; ends: Pose } | null {
  if (!start || !trip?.choice) return null;
  const { lead, to, choice, gone } = trip;
  if (lead && lead.gone < lead.until) return { is: lead.before, gone: lead.gone, ends: start.pose };
  if (gone >= to.seconds) return null;
  return { is: { choice, start: start.pose, from: before, to: at }, gone, ends: to.at(to.seconds) };
}
/** poses that are all to be seen, and what stays the same as long as they do */
export interface Around {
  key: object;
  poses: () => Pose[];
}
/** so many looks at a way from its beginning to its end */
const SEEN = 12;
export const seenOn = (way: Pick<Way, 'seconds' | 'at'>, from = 0): Pose[] =>
  Array.from({ length: SEEN + 1 }, (_, i) => way.at(from + ((way.seconds - from) * i) / SEEN));
export function aroundTrip(trip: Trip | null, at: object, now: Pose): Around {
  if (!trip) return { key: at, poses: () => [now] };
  // (what is left of the way before is to be seen too)
  return { key: trip.to, poses: () => (trip.lead ? seenOn(trip.lead.way, trip.lead.gone) : seenOn(trip.to)) };
}
/** the body so many seconds further on its way */
export function further(trip: Trip, seconds: number): Pose {
  const { to, lead } = trip;
  if (!lead) {
    trip.gone = onward(trip.gone, seconds, to.seconds);
    return to.at(Math.min(trip.gone, to.seconds));
  }
  lead.gone += seconds;
  if (lead.gone >= lead.way.seconds) return arrived(trip);
  // (gone on to without a stop, it is not quite as long as alone)
  trip.gone = (Math.max(0, lead.gone - lead.until) / (lead.way.seconds - lead.until)) * to.seconds;
  return lead.way.at(lead.gone);
}
/** the body at the end of its way */
export function arrived(trip: Trip): Pose {
  delete trip.lead;
  trip.gone = trip.to.seconds;
  return trip.to.at(trip.gone);
}
/** a pose, by its place in the library */
export interface Placed {
  entry: number;
  mirrored: boolean;
}
/** where the body is, or goes, where it came from, how it set off, and the way */
export interface Was {
  at: Placed;
  before: Placed | null;
  start: { pose: Pose; midway: boolean } | null;
  trip: Trip | null;
}
/** The packs, and the one that the body keeps to, if it does to any. */
export function keeping(packs: readonly Packed[], entries: readonly Entry[], travel: Pick<Traveller, 'by'>) {
  const all = packs.map((one) => packing(one, entries));
  let pack: (typeof all)[number] | null = null;
  const nameOf = ({ entry, mirrored }: Placed): string =>
    named({ pose: (entries[entry] as Entry).name, otherSide: mirrored });
  /** whether it has a pose, which is said if not */
  const has = (one: Placed): boolean => {
    const is = !pack || (!one.mirrored && pack.has(one.entry));
    if (!is) say(`${nameOf(one)} is not in the pack ${pack?.name}. Pick All poses to go there.`);
    return is;
  };
  return {
    has,
    name: (): string | null => pack?.name ?? null,
    /** the places of its poses; null without a pack */
    places: (): readonly number[] | null => pack?.poses ?? null,
    /** @returns the pose that the body is to stand in: the one it is in if the pack has that, or its first; null without a pack */
    pick(name: string | null, entry: number): number | null {
      pack = all.find((one) => one.name === name) ?? null;
      if (name && !pack) throw new Error(`No pack is called "${name}". They are ${all.map((p) => p.name).join(', ')}.`);
      return pack && (pack.has(entry) ? entry : (pack.poses[0] as number));
    },
    /** how the body sets off to another of its poses, from where it is now; null if it has none such */
    go(entry: number, { at, before, start, trip }: Was, now: Pose): Was | null {
      const to = { entry, mirrored: false };
      if (!pack || !has(to)) return null;
      if (entry === at.entry) return { at, before, start, trip };
      const midst = underWay({ at, before, start, trip });
      const set = (from: Placed | null, pose: Pose, next: Trip): Was => ({
        ...{ at: to, before: from, trip: next },
        start: { pose, midway: false },
      });
      if (!midst) {
        const choice = pack.choose(at.entry, entry);
        return set(at, now, { to: travel.by(now, choice), choice, gone: 0 });
      }
      const { is, gone, ends } = midst;
      // (the next had not begun, and the body is on its way to this one already)
      if (entry === is.to.entry) {
        const way = travel.by(is.start, is.choice);
        return set(is.from, is.start, { to: way, choice: is.choice, gone: likest(now, way, gone) });
      }
      const choice = pack.choose(is.to.entry, entry);
      const both = { by: [...is.choice.by, ...choice.by], each: [...(is.choice.each ?? []), ...(choice.each ?? [])] };
      const way = travel.by(is.start, both);
      const until = way.ends[is.choice.by.length - 1] as number;
      const lead = { way, gone: likest(now, way, gone), until, before: is };
      return set(is.to, ends, { to: travel.by(ends, choice), choice, gone: 0, lead });
    },
    /** how many there are of them */
    several: (from: Placed | null, to: Placed): boolean =>
      !pack || (!!from && pack.compared(from.entry, to.entry).length > 1),
    /** the ways there are between two of its poses, by who made them; null without a pack */
    ways(from: Placed | null, to: Placed, whole: (one: Placed) => Pose): Made[] | null {
      if (!pack || !from) return pack && [];
      const start = whole(from);
      return pack
        .compared(from.entry, to.entry)
        .map(({ choice, ...one }) => ({ ...one, way: travel.by(start, choice) }));
    },
  };
}
/** the pack that is picked above the list, or none
 * @returns picks one by its name, as the address does, and says if there is none */
export function packsOn(
  packs: readonly Pick<Packed, 'name' | 'requires' | 'poses'>[],
  keepTo: (name: string | null) => void,
): (name: string) => void {
  const select = element<HTMLSelectElement>('pack');
  const option = (value: string, textContent: string): HTMLOptionElement =>
    Object.assign(document.createElement('option'), { value, textContent });
  select.replaceChildren(
    ...(published() ? [] : [option('', 'All poses')]),
    ...packs.map(({ name, requires, poses }) =>
      option(name, `${[name, ...requires].join(' with ')}, ${poses.length} poses`),
    ),
  );
  select.onchange = () => {
    document.querySelector('main')?.toggleAttribute('data-pack', select.value !== '');
    keepTo(select.value || null);
  };
  return (name) => {
    if (!packs.some((one) => one.name === name))
      return say(`The address asks for the pack ${name}. There are only ${packs.map((one) => one.name).join(', ')}.`);
    select.value = name;
    select.dispatchEvent(new Event('change'));
  };
}
