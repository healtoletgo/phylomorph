// The notice: the one way the page speaks to a person, in one place near the top, in one look. Three variants:
// Every notice has a copy button beside its ×: it copies the page's report with the notice's words first (the sheet's function, set by `onCopy`).
//   error    red, a warning sign; stays until its × is pressed; a later error takes its place and a count says how many came since
//   hint     calm; goes by itself after `ms` (0: stays until its ×)
//   question calm; carries its buttons (Keep or Cancel, Undo, Reload) and stays until answered or `dismiss`ed
// Every notice shown is also recorded in Messages (log.ts): an error as an error, a hint or question as a note.
import { note, recordError } from './log.ts';
import { copyButton, el } from './ui.ts';

export type Variant = 'error' | 'hint' | 'question';
export type Buttons = [string, () => void][];
export type Options = { buttons?: Buttons; ms?: number; stack?: string | undefined };

const WARN =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>';
const HINT_MS = 8000;

type Err = { box: HTMLElement; tx: HTMLElement; more: HTMLElement; row: HTMLElement; n: number };
let stack: HTMLElement | null = null;
let err: Err | null = null; // the open error
const calm: Record<'hint' | 'question', { box: HTMLElement; timer: number } | null> = { hint: null, question: null }; // the open hint and the open question (one of each)
let waiting: [Variant, string, Options] | null = null; // said before the page had a body: shown when it has

let copier: ((copy: HTMLButtonElement, head: string) => Promise<void>) | null = null;
/** the sheet gives the one function that copies the report: `head` is the notice's own text */
export function onCopy(f: (copy: HTMLButtonElement, head?: string) => Promise<void>): void {
  copier = f;
}
/** a notice's two buttons at its right: copy the report (with this notice's words first) and close */
function ends(box: HTMLElement, words: () => string, close: () => void): void {
  const copy = copyButton('ico');
  copy.onclick = () => {
    if (copier) void copier(copy, words());
    else note('the report cannot be copied yet: the settings sheet is not built');
  };
  const x = el('button', 'ico', '×');
  x.type = 'button';
  x.setAttribute('aria-label', 'dismiss');
  x.onclick = close;
  box.append(copy, x);
}

function buttons(into: HTMLElement, list: Buttons): void {
  into.replaceChildren();
  for (const [word, run] of list) {
    const b = el('button', 'btn', word);
    b.type = 'button';
    b.onclick = run;
    into.append(b);
  }
}

/** says `text` as a `variant`, and records it. Only a hint goes by itself (after `ms`, default 8 s); say an error with `problem` in problems.ts */
export function notice(variant: Variant, text: string, o: Options = {}): void {
  // an error is said once, when new; a repeat is only counted in the log
  if (variant !== 'error') note(text);
  else if (!recordError(text, o.stack)) return;
  if (typeof document === 'undefined') return;
  if (!document.body) {
    if (!waiting) addEventListener('DOMContentLoaded', () => waiting && show(...waiting), { once: true });
    waiting = [variant, text, o];
    return;
  }
  show(variant, text, o);
}

function show(variant: Variant, text: string, o: Options): void {
  waiting = null;
  if (!stack) {
    stack = el('div');
    stack.id = 'notices';
    document.body.append(stack);
  }
  const list = o.buttons ?? [];
  if (variant === 'error') {
    if (err) {
      err.n++;
      err.tx.textContent = text;
      err.more.textContent = `+${err.n - 1}`;
      err.more.title = `${err.n - 1} more: see Messages`;
      buttons(err.row, list);
      return;
    }
    const box = el('div', 'notice error');
    box.setAttribute('role', 'alert');
    const icon = el('span', 'warn');
    icon.innerHTML = WARN;
    const tx = el('span', 'tx', text);
    const more = el('span', 'more');
    const row = el('span', 'row');
    buttons(row, list);
    box.append(icon, tx, more, row);
    ends(
      box,
      () => tx.textContent ?? '',
      () => {
        box.remove();
        err = null;
      },
    );
    stack.prepend(box);
    err = { box, tx, more, row, n: 1 };
    return;
  }
  dismiss(variant);
  const box = el('div', `notice ${variant} glass`);
  box.setAttribute('role', 'status');
  box.append(el('span', 'tx', text));
  const row = el('span', 'row');
  buttons(row, list);
  box.append(row);
  ends(
    box,
    () => text,
    () => dismiss(variant),
  );
  if (variant === 'hint') stack.append(box);
  else stack.insertBefore(box, calm.hint?.box ?? null);
  const ms = o.ms ?? (variant === 'hint' ? HINT_MS : 0);
  calm[variant] = { box, timer: ms ? window.setTimeout(() => dismiss(variant), ms) : 0 };
}

/** takes away the open hint or the open question (an error stays until its ×) */
export function dismiss(variant: 'hint' | 'question'): void {
  const open = calm[variant];
  if (!open) return;
  clearTimeout(open.timer);
  open.box.remove();
  calm[variant] = null;
}
