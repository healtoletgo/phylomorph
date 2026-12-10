// The toast: a new error, said for a moment near the top; its × closes it, and a ring round the × runs down until it goes by itself.
import { el } from './ui.ts';

const SHOWN = 7000; // ms
let now: HTMLElement | null = null;

export function toast(text: string): void {
  now?.remove();
  const t = el('div', 'glass toast');
  t.setAttribute('role', 'alert');
  const x = el('button', 'ico');
  x.type = 'button';
  x.setAttribute('aria-label', 'dismiss');
  // the ring: a circle whose stroke runs out over SHOWN (a CSS animation), the × inside it
  x.innerHTML = `<svg viewBox="0 0 32 32" width="30" height="30"><circle cx="16" cy="16" r="13" class="ring" style="animation-duration:${SHOWN}ms"/><path d="M11 11l10 10M21 11l-10 10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
  t.append(el('span', 'tx', text), x);
  const go = () => {
    clearTimeout(timer);
    t.remove();
    if (now === t) now = null;
  };
  x.onclick = go;
  const timer = window.setTimeout(go, SHOWN);
  document.body.append(t);
  now = t;
}
