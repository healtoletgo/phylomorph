// The lists of takes, by source, and of poses, as far as they match what is sought.
import type { Entry } from '../library.ts';
import { say } from './messages.ts';

export interface Listed {
  source: string;
  file: string;
  name: string;
  says: string;
  seconds: number;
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
    say('There is no other in this list to pick. Search for less, or clear the filter.', 'note');
    return;
  }
  one.scrollIntoView({ block: 'center' });
  one.click();
}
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
      button.textContent = `${t.name}${t.says && !t.name.endsWith(t.says) ? ` · ${t.says}` : ''}`;
      button.setAttribute('aria-current', String(chosen?.source === t.source && chosen.file === t.file));
      button.onclick = () => pick(t);
      return button;
    },
  );
  return `${found.length} of ${takes.length} takes`;
}

/** The library's poses by their position, those that more people hold first, and how many were found, in words. A pose and its
 * variants are one row: the pose, or if only variants of it are found, the first of those. */
export function showPoses(
  list: HTMLElement,
  poses: readonly Entry[],
  variantsOf: (pose: Entry) => readonly Entry[],
  search: string,
  filter: { passes: (pose: Entry) => boolean; isOf: (pose: Entry, group: string) => string },
  chosen: Entry | null,
  pick: (pose: Entry) => void,
): string {
  const sought = search.trim().toLowerCase().split(/\s+/);
  const matches = (pose: Entry): boolean => {
    const words = `${pose.name} ${pose.seen.join(' ')} ${pose.sources.join(' ')}`.toLowerCase();
    return filter.passes(pose) && sought.every((word) => words.includes(word));
  };
  const own = poses.filter((pose) => !pose.variantOf);
  const found = own.flatMap((pose) => variantsOf(pose).find(matches) ?? []);
  const here = chosen && variantsOf(chosen);
  fill(
    list,
    found,
    (pose) => filter.isOf(pose, 'Position'),
    (pose) => {
      const all = variantsOf(pose);
      const button = document.createElement('button');
      button.setAttribute('aria-current', String(all === here));
      const variants = all.length - 1;
      const which = all.indexOf(pose);
      const from = document.createElement('small');
      from.textContent = ` ${pose.people === 0 ? 'made by hand' : pose.people === 1 ? 'one person' : `${pose.people} people`} · ${pose.people ? (pose.seen[0] ?? '') : pose.seen.join(', ')}${which ? ` · variant ${which} of ${all[0]?.name}` : variants ? ` · ${variants} variant${variants === 1 ? '' : 's'}` : ''}`;
      button.append(pose.name, document.createElement('br'), from);
      button.onclick = () => pick(pose);
      return button;
    },
  );
  return `${found.length} of ${own.length} poses`;
}
