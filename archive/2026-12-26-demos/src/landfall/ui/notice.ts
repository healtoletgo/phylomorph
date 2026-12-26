// The notice: the one way the page speaks to a person, in one place near the top, in one look.
// One toast holds every open line:
//   error    a red line with a warning sign; pins the toast open until the toast's ×
//   hint     a calm line; goes with the toast after `ms` (default 8 s; 0 pins the toast)
//   question a calm line carrying its buttons (Keep or Cancel, Undo, Reload);
//   pressing one answers it and removes the line (ms 0 pins)
// A new message never removes another: it adds a line at the top (the same words again only bump the line's "+n").
// The toast has one
// copy button (the page's report with every open line first) and one ×, at its top; it scrolls when long.
// It closes when the longest
// timeout among its lines has run out, counted from the latest message; a line with no timeout pins it.
// A line that stands for a running
// process is withdrawn by its source with `withdraw(handle)`, the handle `notice` returns;
// no other way removes one line.
// Every notice shown is also recorded in Messages (log.ts): an error as an error, a hint or question as a note.
// Ported from Terrain's notice.ts unchanged but for the log it records in (Landfall's)
// and its say of a failure (`problem` in log.ts says and shows one).
import { note, recordError } from '../log.ts';
import { COPY_ICON, copyButton, DONE_ICON, el } from './ui.ts';

export type Variant = 'error' | 'hint' | 'question';
export type Buttons = [string, () => void][];
export type Options = { buttons?: Buttons; ms?: number; stack?: string | undefined };
/** what `notice` returns: give it to `withdraw` when the process the line stands for ends */
export type Handle = { readonly variant: Variant; readonly text: string };

const WARN =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 ' +
  '10v5M12 18v.5"/></svg>';
const HINT_MS = 8000;

type Line = {
  variant: Variant;
  text: string;
  ms: number; // 0: no timeout
  n: number; // how many times said
  gone: boolean;
  box?: HTMLElement;
  more?: HTMLElement;
  row?: HTMLElement;
};
let toast: HTMLElement | null = null;
let list: HTMLElement | null = null; // the toast's scrolling lines, newest first
let lines: Line[] = []; // the open lines, newest first
let latest = 0; // when the latest message came
let timer = 0;
let waiting: [Line, Options][] = []; // said before the page had a body: shown when it has

let copier: ((copy: HTMLButtonElement, head: string) => Promise<void>) | null = null;
/** the sheet gives the one function that copies the report: `head` is the toast's lines */
export function onCopy(f: (copy: HTMLButtonElement, head?: string) => Promise<void>): void {
  copier = f;
}

function buttons(into: HTMLElement, line: Line, items: Buttons): void {
  into.replaceChildren();
  for (const [word, run] of items) {
    const b = el('button', 'btn', word);
    b.type = 'button';
    b.onclick = () => {
      run();
      if (line.variant === 'question') withdraw(line); // answered: the line goes
    };
    into.append(b);
  }
}

function close(): void {
  clearTimeout(timer);
  for (const l of lines) l.gone = true;
  lines = [];
  toast?.remove();
  toast = null;
  list = null;
}

/**
 * the toast closes when the longest timeout of its lines has run out, counted from the latest message;
 * a line with none pins it
 */
function schedule(): void {
  clearTimeout(timer);
  if (!lines.length) {
    close();
    return;
  }
  if (lines.some((l) => l.ms === 0)) return;
  const end = latest + Math.max(...lines.map((l) => l.ms));
  timer = window.setTimeout(close, Math.max(0, end - Date.now()));
}

function build(stack: HTMLElement): void {
  toast = el('div', 'toast glass'); // one panel: its copy and × at the top, its lines below
  const head = el('div', 'toasthead');
  const copy = copyButton('ico');
  copy.onclick = () => {
    const words = lines.map((l) => `${l.variant}: ${l.text}${l.n > 1 ? ` (+${l.n - 1})` : ''}`).join('\n');
    if (copier) void copier(copy, words);
    else {
      // no sheet yet (the page failed before it was built): copy the notice's own lines, the address and the browser,
      // so a start-up failure can still be reported
      const report =
        `${words}\n\naddress: ${location.href}\nbrowser: ${navigator.userAgent}\nwhen: ` +
        `${new Date().toISOString()}`;
      navigator.clipboard.writeText(report).then(
        () => {
          copy.innerHTML = DONE_ICON;
          window.setTimeout(() => (copy.innerHTML = COPY_ICON), 1500);
        },
        (e: unknown) =>
          recordError(
            `the notice could not be copied (no settings sheet yet, and the clipboard refused): ${String(e)}`,
          ),
      );
    }
  };
  const x = el('button', 'ico', '×');
  x.type = 'button';
  x.setAttribute('aria-label', 'dismiss');
  x.onclick = close;
  head.append(copy, x);
  list = el('div', 'lines');
  toast.append(head, list);
  stack.append(toast);
}

/**
 * says `text` as a `variant`, records it, and returns its line's handle.
 * An error stays until the toast's ×; say one with `problem` in problems.ts
 */
export function notice(variant: Variant, text: string, o: Options = {}): Handle {
  if (variant === 'error') recordError(text, o.stack);
  else note(text);
  const same = lines.find((l) => l.variant === variant && l.text === text);
  const ms = variant === 'error' ? 0 : (o.ms ?? (variant === 'hint' ? HINT_MS : 0));
  const line: Line = same ?? { variant, text, ms, n: 1, gone: false };
  if (typeof document === 'undefined') return line;
  if (!document.body) {
    if (!waiting.length) addEventListener('DOMContentLoaded', flush, { once: true });
    waiting.push([line, o]);
    return line;
  }
  show(line, o);
  return line;
}

const flush = () => {
  const w = waiting;
  waiting = [];
  for (const [l, o] of w) if (!l.gone) show(l, o);
};

function show(line: Line, o: Options): void {
  let stack = document.getElementById('notices');
  if (!stack) {
    stack = el('div');
    stack.id = 'notices';
    document.body.append(stack);
  }
  if (!toast || !list) build(stack);
  if (!list) return;
  latest = Date.now();
  const items = o.buttons ?? [];
  if (lines.includes(line)) {
    line.n++;
    if (line.more) {
      line.more.textContent = `+${line.n - 1}`;
      line.more.title = `${line.n - 1} more: see Messages`;
    }
    if (line.row) buttons(line.row, line, items);
    schedule();
    return;
  }
  const box = el('div', line.variant === 'error' ? 'notice error' : `notice ${line.variant}`);
  box.setAttribute('role', line.variant === 'error' ? 'alert' : 'status');
  const more = el('span', 'more');
  const row = el('span', 'row');
  buttons(row, line, items);
  if (line.variant === 'error') {
    const icon = el('span', 'warn');
    icon.innerHTML = WARN;
    box.append(icon);
  }
  box.append(el('span', 'tx', line.text), more, row);
  line.box = box;
  line.more = more;
  line.row = row;
  list.prepend(box);
  lines.unshift(line);
  list.scrollTop = 0;
  schedule();
}

/**
 * takes away the one line the handle stands for (the process it stood for has ended);
 * the toast closes if it was the last
 */
export function withdraw(h: Handle): void {
  const line = h as Line;
  if (line.gone || !lines.includes(line)) return;
  line.gone = true;
  line.box?.remove();
  lines = lines.filter((l) => l !== line);
  schedule();
}
