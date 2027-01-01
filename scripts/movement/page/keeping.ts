// The body keeps to a pack (packs.ts): it goes only by the pack's links, and on the way to one pose it can turn to another.
import type { Pose } from '../../../src/arising/body.ts';
import type { Choice, Entry, traveller, Way } from '../library.ts';
import { type Packed, packing } from '../packs.ts';
import { named } from '../take.ts';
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
}
/** a body that turns to another pose midway is looked for within so many seconds of where it is, in so many looks either way */
const [NEARBY, LOOKS] = [0.4, 8];

/** When on one move of a way the body is most as it is now: a move that is gone on from is not as fast at its end as one that stops. */
function likest(pose: Pose, way: Way, leg: number, gone: number): number {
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
/** The way to another pose of a body that is in the middle of one: on to the next pose, and from there; null if it is in none.
 * @param start how it was as that way began */
function turnedTo(
  entry: number,
  pack: ReturnType<typeof packing>,
  travel: Pick<Traveller, 'by'>,
  start: Pose,
  trip: Trip | null,
): Trip | null {
  if (!trip?.choice?.each || trip.gone <= 0 || trip.gone >= trip.to.seconds) return null;
  const { by, each } = trip.choice;
  const leg = trip.to.ends.findIndex((end) => end > trip.gone);
  const on = pack.choose((by[leg] as number) >> 1, entry);
  const choice = {
    by: [...by.slice(0, leg + 1), ...on.by],
    each: [...(each ?? []).slice(0, leg + 1), ...(on.each ?? [])],
  };
  const to = travel.by(start, choice);
  return { to, choice, gone: likest(trip.to.at(trip.gone), to, leg, trip.gone) };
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
      const turned = start && turnedTo(entry, pack, travel, start.pose, trip);
      if (turned) return { at: to, before, start, trip: turned };
      const from = trip?.gone === 0 && before ? before : at;
      const choice = pack.choose(from.entry, entry);
      const set = { pose: now, midway: false };
      return { at: to, before: from, start: set, trip: { to: travel.by(now, choice), choice, gone: 0 } };
    },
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
    option('', 'All poses'),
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
