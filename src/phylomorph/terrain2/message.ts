// The message bar: one bar at the top for what is happening now ("Building...") and what can be answered ("Graphics lost - Reload").
import { el } from './ui.ts';

let bar: HTMLDivElement | null = null;
let timer = 0;

/** shows `text` with its answers (each a word and what it does); `ms` makes it go by itself */
export function say(text: string, actions: [string, () => void][] = [], ms = 0): void {
  if (typeof document === 'undefined' || !document.body) return;
  if (!bar) {
    bar = el('div', 'glass');
    bar.id = 'message';
    bar.setAttribute('role', 'status');
    document.body.append(bar);
  }
  clearTimeout(timer);
  bar.replaceChildren(el('span', 'words', text));
  for (const [word, run] of actions) {
    const b = el('button', 'btn', word);
    b.type = 'button';
    b.onclick = run;
    bar.append(b);
  }
  bar.hidden = false;
  if (ms) timer = window.setTimeout(clear, ms);
}

export function clear(): void {
  clearTimeout(timer);
  if (bar) bar.hidden = true;
}
