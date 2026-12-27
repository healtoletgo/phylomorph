// The list of takes, by source, as far as they match what is sought.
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
  chosen: Listed | null,
  pick: (take: Listed) => void,
): string {
  const sought = search.trim().toLowerCase().split(/\s+/);
  const found = takes.filter((t) => sought.every((w) => `${t.name} ${t.says}`.toLowerCase().includes(w)));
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
