// A pack: a few poses, and the links that the body goes by between them, each by a way that was made or recorded for just those two. Nothing
// is borrowed there and nothing made up: a pose that no link leads to is gone to by way of others (meta/design/movement-library.md).
import type { Choice, Entry } from './library.ts';
import type { Went } from './went.ts';

export interface Pack {
  format: 'pack 1';
  name: string;
  /** by their names in the library; the body begins in the first */
  poses: string[];
  /** each goes one way */
  links: [from: string, to: string][];
}
/** a pack with the ways there are for each of its links: the first is the one that is gone */
export interface Packed {
  name: string;
  poses: string[];
  links: { from: string; to: string; ways: Went[] }[];
}
export function checkedPack(pack: Pack, entries: readonly Entry[], file: string): Pack {
  const wrong = (why: string): never => {
    throw new Error(`${file}: ${why}`);
  };
  if (pack.format !== 'pack 1') wrong(`its format is "${pack.format}", not "pack 1".`);
  if (!pack.name || !pack.poses.length || !pack.links.length) wrong('it needs a name, poses and links.');
  const known = new Set(entries.map(({ name }) => name));
  for (const pose of pack.poses) if (!known.has(pose)) wrong(`the library has no pose "${pose}".`);
  if (new Set(pack.poses).size < pack.poses.length) wrong('it has a pose twice.');
  const said = pack.links.map((link) => link.join(' → '));
  if (new Set(said).size < said.length) wrong('it has a link twice.');
  for (const [from, to] of pack.links)
    for (const pose of [from, to])
      if (!pack.poses.includes(pose)) wrong(`the link ${from} → ${to} is of "${pose}", which is not one of its poses.`);
  for (const from of pack.poses) {
    const reached = new Set([from]);
    for (const pose of reached) for (const [a, b] of pack.links) if (a === pose) reached.add(b);
    const not = pack.poses.filter((pose) => !reached.has(pose));
    if (not.length) wrong(`no links lead from ${from} to ${not.join(', ')}.`);
  }
  return pack;
}
/** what a way is called by who made it */
const madeBy = (way: Went): string =>
  'model' in way ? 'Kimodo' : `Recorded, ${way.people} ${way.people === 1 ? 'person' : 'people'}`;

/** the quickest way by a pack's links from one of its poses to another */
export function packing({ name, poses, links }: Packed, entries: readonly Entry[]) {
  const places = new Map(entries.map((entry, i) => [entry.name, i]));
  const placed = (pose: string): number => {
    const i = places.get(pose);
    if (i === undefined) throw new Error(`The pack ${name} has the pose "${pose}", which the library has not.`);
    return i;
  };
  const all = links.map(({ from, to, ways }) => ({ from: placed(from), to: placed(to), ways }));
  const first = (ways: readonly Went[]): Went => {
    if (!ways[0]) throw new Error(`The pack ${name} has a link with no way.`);
    return ways[0];
  };
  function path(from: number, to: number): typeof all {
    // (nobody goes round by another pose to save a moment)
    const straight = all.find((link) => link.from === from && link.to === to);
    if (straight) return [straight];
    const least = new Map([[from, 0]]);
    const came = new Map<number, (typeof all)[number]>();
    // (a pack is small: each link is asked as often as there are poses)
    for (let n = 0; n < poses.length; n++)
      for (const link of all) {
        const through = (least.get(link.from) ?? Infinity) + first(link.ways).seconds;
        if (through >= (least.get(link.to) ?? Infinity)) continue;
        least.set(link.to, through);
        came.set(link.to, link);
      }
    const way: typeof all = [];
    for (let at = to; at !== from; ) {
      const link = came.get(at);
      if (!link) throw new Error(`The pack ${name} has no way from ${entries[from]?.name} to ${entries[to]?.name}.`);
      way.unshift(link);
      at = link.from;
    }
    return way;
  }
  const choiceOf = (way: typeof all, which = first): Choice => ({
    by: way.map(({ to }) => 2 * to),
    each: way.map(({ ways }) => which(ways)),
  });
  return {
    name,
    poses: poses.map(placed),
    has: (entry: number): boolean => poses.includes((entries[entry] as Entry).name),
    /** the way that is gone */
    choose: (from: number, to: number): Choice => choiceOf(path(from, to)),
    /** that way, and beside it the one that people were recorded going, wherever on it there is one */
    compared(from: number, to: number): { name: string; more: string; choice: Choice }[] {
      const way = path(from, to);
      if (!way.length) return [];
      const isPeoples = (one: Went): boolean => 'people' in one;
      const seen = way.filter(({ ways }) => ways.some(isPeoples));
      const names = [...new Set(seen.map(({ ways }) => madeBy(ways.find(isPeoples) as Went)))];
      return [
        { name: madeBy(first((way[0] as (typeof way)[number]).ways)), more: '', choice: choiceOf(way) },
        ...(seen.length
          ? [
              {
                name: names.join(' and '),
                more: seen.length < way.length ? `${seen.length} of its ${way.length} moves, the rest Kimodo` : '',
                choice: choiceOf(way, (ways) => ways.find(isPeoples) ?? first(ways)),
              },
            ]
          : []),
      ];
    },
  };
}
