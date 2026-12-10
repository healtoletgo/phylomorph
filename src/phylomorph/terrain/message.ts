// The message bar: one bar at the top for what is happening now ("Building...") and what can be answered ("Graphics lost - Reload").
import { el } from './ui.ts';

let bar: HTMLDivElement | null = null;
let timer = 0;
let waiting: [string, [string, () => void][], number] | null = null; // the last said before the page had a body: shown when it has

/** shows `text` with its answers (each a word and what it does); `ms` makes it go by itself */
export function say(text: string, actions: [string, () => void][] = [], ms = 0): void {
  if (typeof document === 'undefined') return;
  if (!document.body) {
    // said before the body exists (a fatal error in a script in the head): kept, and shown as soon as there is a body
    if (!waiting) addEventListener('DOMContentLoaded', () => waiting && say(...waiting), { once: true });
    waiting = [text, actions, ms];
    return;
  }
  waiting = null;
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
