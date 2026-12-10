// The toast: a new error, said near the top in the colours of an error, until its × is pressed. It never goes by itself. A later
// error takes its place while it is open, and a count says how many came since it opened (all of them are in Messages).
import { el } from './ui.ts';

let now: { box: HTMLElement; tx: HTMLElement; more: HTMLElement; n: number } | null = null;

const WARN =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>';

export function toast(text: string): void {
  if (now) {
    now.n++;
    now.tx.textContent = text;
    now.more.textContent = `+${now.n - 1}`;
    now.more.title = `${now.n - 1} more: see Messages`;
    return;
  }
  const box = el('div', 'toast');
  box.setAttribute('role', 'alert');
  const icon = el('span', 'warn');
  icon.innerHTML = WARN;
  const tx = el('span', 'tx', text);
  const more = el('span', 'more');
  const x = el('button', 'ico', '×');
  x.type = 'button';
  x.setAttribute('aria-label', 'dismiss');
  x.onclick = () => {
    box.remove();
    now = null;
  };
  box.append(icon, tx, more, x);
  document.body.append(box);
  now = { box, tx, more, n: 1 };
}
