// A pack: a few poses, and the links that the body goes by between them, each by a way that was made or recorded for just those two. Nothing
// is borrowed there and nothing made up: a pose that no link leads to is gone to by way of others (meta/design/movement-library.md).
import type { Choice, Entry } from './library.ts';
import type { Went } from './went.ts';

export interface Pack {
  format: 'pack 1';
  name: string;
  /** the packs whose poses its links may go to or from as well as its own. The body can go by their links too, and by those of the packs
   * that they require. */
  requires?: string[];
  /** by their names in the library, and in no other pack; the body begins in the first, or in the first of what it requires */
  poses: string[];
  /** each goes one way, and has one of its own poses at an end */
  links: [from: string, to: string][];
}
/** A pack as the body goes by it, with the poses and links of those it requires before its own, and the ways there are for each link: the
 * first is the one that is gone. */
export interface Packed {
  name: string;
  /** those it requires, and all that they do */
  requires: string[];
  poses: string[];
  links: { from: string; to: string; ways: Went[] }[];
}
/** what a file of a pack has in it, if it has the shape of one: asked of every file before any pack is held against the others */
export function shapedPack(read: unknown, file: string): Pack {
  const one = (read ?? {}) as Partial<Record<keyof Pack, unknown>>;
  const wrong = (why: string): never => {
    throw new Error(`${file}: ${why}`);
  };
  const areNames = (list: unknown): boolean =>
    Array.isArray(list) && list.every((name) => typeof name === 'string' && name !== '');
  if (one.format !== 'pack 1') wrong(`its format is ${JSON.stringify(one.format)}, not "pack 1".`);
  if (typeof one.name !== 'string' || !one.name) wrong(`its name is ${JSON.stringify(one.name)}, not a word or more.`);
  if (one.requires !== undefined && !areNames(one.requires))
    wrong(`its "requires" is ${JSON.stringify(one.requires)}, not a list of the names of packs, as ["Core"].`);
  if (!areNames(one.poses)) wrong('its "poses" are not a list of the names of poses.');
  if (!Array.isArray(one.links) || !one.links.every((link) => areNames(link) && (link as string[]).length === 2))
    wrong('its "links" are not a list of pairs of poses, as ["Staff", "Lotus"].');
  return read as Pack;
}
/** a pack after all that it requires, and they after what they require, each once */
export function withRequired(pack: Pack, all: readonly Pack[], within: readonly string[] = []): Pack[] {
  if (within.includes(pack.name)) throw new Error(`Packs require one another: ${[...within, pack.name].join(' → ')}.`);
  const required = (pack.requires ?? []).flatMap((name) => {
    const one = all.find((other) => other.name === name);
    if (!one)
      throw new Error(`The pack ${pack.name} requires "${name}". There are only ${all.map((p) => p.name).join(', ')}.`);
    return withRequired(one, all, [...within, pack.name]);
  });
  return [...new Set([...required, pack])];
}
/** @param all every pack there is, for those that it requires */
export function checkedPack(pack: Pack, entries: readonly Entry[], file: string, all: readonly Pack[] = [pack]): Pack {
  const wrong = (why: string): never => {
    throw new Error(`${file}: ${why}`);
  };
  shapedPack(pack, file);
  if (!pack.poses.length || !pack.links.length) wrong('it needs poses and links.');
  const known = new Set(entries.map(({ name }) => name));
  for (const pose of pack.poses) if (!known.has(pose)) wrong(`the library has no pose "${pose}".`);
  if (new Set(pack.poses).size < pack.poses.length) wrong('it has a pose twice.');
  for (const other of all)
    for (const pose of pack.poses)
      if (other !== pack && other.poses.includes(pose)) wrong(`"${pose}" is in the pack ${other.name} already.`);
  const said = pack.links.map((link) => link.join(' → '));
  if (new Set(said).size < said.length) wrong('it has a link twice.');
  const itself = pack.links.find(([from, to]) => from === to);
  if (itself) wrong(`it has a link from ${itself[0]} to itself.`);
  if (new Set(pack.requires).size < (pack.requires ?? []).length) wrong('it requires a pack twice.');
  const whole = withRequired(pack, all);
  const named = whole.filter(({ name }) => pack.requires?.includes(name));
  for (const [from, to] of pack.links) {
    for (const pose of [from, to])
      if (![pack, ...named].some((one) => one.poses.includes(pose)))
        wrong(
          `the link ${from} → ${to} is of "${pose}", which is not one of its poses, nor of a pack that it requires.`,
        );
    if (!pack.poses.includes(from) && !pack.poses.includes(to))
      wrong(`the link ${from} → ${to} has none of its own poses at either end.`);
  }
  for (const { name, poses } of named)
    if (!pack.links.flat().some((pose) => poses.includes(pose)))
      wrong(`it requires ${name}, and none of its links goes to one of that pack’s poses or from one.`);
  const [every, links] = [whole.flatMap((one) => one.poses), whole.flatMap((one) => one.links)];
  for (const from of every) {
    const reached = new Set([from]);
    for (const pose of reached) for (const [a, b] of links) if (a === pose) reached.add(b);
    const not = every.filter((pose) => !reached.has(pose));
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
