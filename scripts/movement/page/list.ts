// The lists of takes, by source, and of poses, as far as they match what is sought.
import type { Entry } from '../library.ts';

export interface Listed {
  source: string;
  file: string;
  name: string;
  says: string;
  seconds: number;
}

/** fill `list`, and return how many are shown, in words */
export function showList(
  list: HTMLElement,
  takes: readonly Listed[],
  search: string,
  passes: (take: Listed) => boolean,
  chosen: Listed | null,
  pick: (take: Listed) => void,
): string {
  const sought = search.trim().toLowerCase().split(/\s+/);
  const found = takes.filter((t) => passes(t) && sought.every((w) => `${t.name} ${t.says}`.toLowerCase().includes(w)));
  let source = '';
  list.replaceChildren(
    ...found.flatMap((t) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `${t.name}${t.says && !t.name.endsWith(t.says) ? ` · ${t.says}` : ''}`;
      button.setAttribute('aria-current', String(chosen?.source === t.source && chosen.file === t.file));
      button.onclick = () => pick(t);
      item.append(button);
      if (t.source === source) return [item];
      source = t.source;
      const head = document.createElement('li');
      head.append(Object.assign(document.createElement('h2'), { textContent: source }));
      return [head, item];
    }),
  );
  return `${found.length} of ${takes.length} takes`;
}

/** the library's poses, those that more people hold first, and which of them were found, in words */
export function showPoses(
  list: HTMLElement,
  poses: readonly Entry[],
  search: string,
  passes: (pose: Entry) => boolean,
  chosen: Entry | null,
  pick: (pose: Entry) => void,
): string {
  const sought = search.trim().toLowerCase().split(/\s+/);
  const found = poses.filter((pose) => {
    const words = `${pose.name} ${pose.seen.join(' ')} ${pose.sources.join(' ')}`.toLowerCase();
    return passes(pose) && sought.every((word) => words.includes(word));
  });
  list.replaceChildren(
    ...found.map((pose) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-current', String(chosen === pose));
      const from = document.createElement('small');
      from.textContent = ` ${pose.people === 0 ? 'made by hand' : pose.people === 1 ? 'one person' : `${pose.people} people`} · ${pose.people ? (pose.seen[0] ?? '') : pose.seen.join(', ')}`;
      button.append(pose.name, document.createElement('br'), from);
      button.onclick = () => pick(pose);
      item.append(button);
      return item;
    }),
  );
  return `${found.length} of ${poses.length} poses`;
}
