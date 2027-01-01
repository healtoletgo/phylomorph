// The lists of takes, by source, and of poses, as far as they match what is sought.

import type { Entry } from '../library.ts';
import type { Generated, Take } from '../take.ts';
import { POSITIONS, type Position } from '../traits.ts';
import { get, say } from './messages.ts';

export interface Listed {
  source: string;
  file: string;
  name: string;
  says: string;
  seconds: number;
  /** where a model generated it */
  generated?: Generated;
}

/** fill a list with a button for each, under headings in the order in which they first come, each with how many are under it */
function fill<T>(
  list: HTMLElement,
  found: readonly T[],
  headingOf: (one: T) => string,
  buttonOf: (one: T) => HTMLButtonElement,
): void {
  const under = new Map<string, T[]>();
  for (const one of found) {
    const heading = headingOf(one);
    const some = under.get(heading);
    if (some) some.push(one);
    else under.set(heading, [one]);
  }
  const row = (what: HTMLElement): HTMLLIElement => {
    const item = document.createElement('li');
    item.append(what);
    return item;
  };
  list.setAttribute('aria-busy', 'false');
  list.replaceChildren(
    ...[...under].flatMap(([heading, some]) => [
      row(Object.assign(document.createElement('h2'), { textContent: `${heading} · ${some.length}` })),
      ...some.map((one) => row(Object.assign(buttonOf(one), { type: 'button' }))),
    ]),
  );
}
export async function readTake({ source, file }: Listed): Promise<Take> {
  const url = `take/${encodeURIComponent(source)}/${encodeURIComponent(file)}`;
  return (await (await get(url)).json()) as Take;
}
/** nothing more is on its way to the list, as what it waited for failed */
export function endLoading(list: HTMLElement, count: HTMLElement): void {
  if (list.getAttribute('aria-busy') !== 'true') return;
  list.setAttribute('aria-busy', 'false');
  count.textContent = 'This list could not be loaded.';
}
/** pick one of those that a list now shows, by chance, and never the one that is already picked */
export function pickRandom(list: HTMLElement): void {
  if (list.getAttribute('aria-busy') === 'true') return;
  const others = [...list.querySelectorAll<HTMLButtonElement>('button:not([aria-current="true"])')];
  const one = others[Math.floor(Math.random() * others.length)];
  if (!one) {
    say('Nothing else in this list. Clear the search or the filter.', 'note');
    return;
  }
  one.scrollIntoView({ block: 'center' });
  one.click();
}
/** (where the list has all of them there is nothing to say) */
const countOf = (found: number, all: number, what: string): string =>
  found === all ? '' : `${found} of ${all} ${what}`;
/** fill `list`, and return how many are shown, in words; while the takes are on their way there are none, and a ring turns */
export function showList(
  list: HTMLElement,
  takes: readonly Listed[] | null,
  search: string,
  passes: (take: Listed) => boolean,
  chosen: Listed | null,
  pick: (take: Listed) => void,
): string {
  if (!takes) {
    list.replaceChildren();
    list.setAttribute('aria-busy', 'true');
    return 'Loading the takes…';
  }
  const sought = search.trim().toLowerCase().split(/\s+/);
  const found = takes.filter((t) => passes(t) && sought.every((w) => `${t.name} ${t.says}`.toLowerCase().includes(w)));
  fill(
    list,
    found,
    (t) => t.source,
    (t) => {
      const button = document.createElement('button');
      // (what it is first, and then which, without the source that is its heading)
      const which = t.name.replace(new RegExp(`^${t.source} `), '');
      const says = t.says && !t.name.endsWith(t.says) ? t.says : '';
      button.append(
        says || which,
        ...(says ? [Object.assign(document.createElement('small'), { textContent: which })] : []),
      );
      button.setAttribute('aria-current', String(chosen?.source === t.source && chosen.file === t.file));
      button.onclick = () => pick(t);
      return button;
    },
  );
  return countOf(found.length, takes.length, 'takes');
}

/** The library's poses by name, under their positions, and how many were found, in words. A pose and its variants are one row: the
 * pose, or if only variants of it are found, the first of those. What else there is to say of it is under the stage. */
export function showPoses(
  list: HTMLElement,
  poses: readonly Entry[],
  variantsOf: (pose: Entry) => readonly Entry[],
  search: string,
  filter: {
    passes: (pose: Entry) => boolean;
    /** whether it is one that is left out until it is asked for */
    leftOut: (pose: Entry) => boolean;
    isOf: (pose: Entry, group: string) => string;
    saysOf: (pose: Entry) => string;
  },
  chosen: Entry | null,
  pick: (pose: Entry) => void,
): string {
  const sought = search.trim().toLowerCase().split(/\s+/);
  const matches = (pose: Entry): boolean => {
    if (!filter.passes(pose)) return false;
    if (!sought[0]) return true;
    const { name, synonyms, description, seen, sources } = pose;
    const words = [name, ...synonyms, description, ...seen, ...sources, filter.saysOf(pose)].join(' ').toLowerCase();
    return sought.every((word) => words.includes(word));
  };
  const own = poses.filter((pose) => variantsOf(pose)[0] === pose);
  const position = (pose: Entry): string => filter.isOf(pose, 'Position');
  const place = (pose: Entry): number => POSITIONS.indexOf(position(pose) as Position);
  const all = own
    .flatMap((pose) => variantsOf(pose).find(matches) ?? [])
    .sort((a, b) => place(a) - place(b) || a.name.localeCompare(b.name, 'en', { numeric: true }));
  const found = all.filter((pose) => !filter.leftOut(pose));
  const here = chosen && variantsOf(chosen);
  fill(list, found, position, (pose) => {
    const button = Object.assign(document.createElement('button'), { textContent: pose.name });
    button.setAttribute('aria-current', String(variantsOf(pose) === here));
    button.onclick = () => pick(pose);
    return button;
  });
  const more = all.length - found.length;
  return more ? `${found.length} poses · ${more} in-between hidden` : countOf(found.length, own.length, 'poses');
}
