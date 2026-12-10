// Messages: one log of errors and notes, kept on the device. A repeat is the same entry, counted. The log is capped (100 entries,
// 64 KB): when full the oldest go, notes before errors. It is saved as it changes, so after a crash or a reload the last session's
// messages are still there (`previous`). A fatal error (no graphics) is also said in the message bar; any other new error in a toast.
import { say } from './message.ts';
import { toast } from './toast.ts';

export type Entry = { t: number; last: number; n: number; lv: 'err' | 'note'; msg: string; stack?: string };

const KEY = 'terrain2-log';
const MAX = 100;
const BYTES = 65536;

/** this session's messages, oldest first */
export const log: Entry[] = [];
/** the last session's messages, as it left them */
export let previous: Entry[] = [];
try {
  previous = JSON.parse(localStorage.getItem(KEY) ?? '[]');
} catch (e) {
  const now = Date.now();
  log.push({ t: now, last: now, n: 1, lv: 'note', msg: `the last session's messages could not be read: ${e}` });
}
/** this session's errors, each once (the button's red dot counts them) */
export const problems: string[] = [];
const listeners: (() => void)[] = [];

/** calls `f` whenever the log changes */
export const onProblem = (f: () => void): void => {
  listeners.push(f);
};

/** adds a message, or counts a repeat; true if it is new. `count` false: a repeat is not counted (a note read again from state) */
function record(lv: Entry['lv'], text: string, count = true, stack?: string): boolean {
  const msg = text.slice(0, 300);
  const now = Date.now();
  const same = log.find((e) => e.lv === lv && e.msg === msg);
  if (same) {
    if (!count) return false;
    same.n++;
    same.last = now;
    log.splice(log.indexOf(same), 1);
    log.push(same);
  } else log.push({ t: now, last: now, n: 1, lv, msg, ...(stack ? { stack: stack.slice(0, 1500) } : {}) });
  let bytes = JSON.stringify(log).length;
  while (log.length > MAX || bytes > BYTES) {
    const i = Math.max(
      0,
      log.findIndex((e) => e.lv === 'note'),
    );
    bytes -= JSON.stringify(log[i]).length;
    log.splice(i, 1);
  }
  save();
  for (const f of listeners) f();
  return !same;
}
let unsaved = false; // the device refused to keep the log: said once, in the log itself (saving it again would only fail again)
function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(log));
  } catch (e) {
    if (unsaved) return;
    unsaved = true;
    const now = Date.now();
    log.push({
      t: now,
      last: now,
      n: 1,
      lv: 'note',
      msg: `messages cannot be kept on this device past a reload: ${e}`,
    });
  }
}
save(); // this session starts empty; the last is in `previous`

/** records an error; a new one is said: a fatal one in the message bar, with its way out, any other in a toast */
export function problem(text: string, fatal = false, stack?: string): void {
  if (!problems.includes(text)) problems.push(text);
  if (!record('err', text, true, stack)) return;
  if (fatal) say(text, [['Reload', () => location.reload()]]);
  else toast(text);
}

/** records a note, once (a repeat is not counted) */
export const note = (text: string): void => {
  record('note', text, false);
};

/** a limit that is not a failure (a filter or an extension the device lacks, and what is done instead): a note */
export const limits: string[] = [];
export const limit = (text: string): void => {
  if (!limits.includes(text)) limits.push(text);
  note(text);
};

const two = (n: number) => String(n).padStart(2, '0');
/** "Dec 10 4:23pm" */
export const stamp = (ms: number): string => {
  const d = new Date(ms);
  const h = d.getHours();
  return `${d.toLocaleString('en-US', { month: 'short' })} ${d.getDate()} ${h % 12 || 12}:${two(d.getMinutes())}${h < 12 ? 'am' : 'pm'}`;
};
/** when an entry was seen: "Dec 10 4:23pm", or for a repeat its first and last, "Dec 10 4:23–4:31pm" (the last in full on another day) */
export const span = (e: Entry): string => {
  const a = stamp(e.t);
  if (e.n < 2) return a;
  const b = stamp(e.last);
  const [am, ad] = a.split(' ');
  const [bm, bd, bt] = b.split(' ');
  return am === bm && ad === bd ? `${a}–${bt}` : `${a} – ${b}`;
};
/** one entry as a line of text: "Dec 10 4:23–4:31pm error: … ×20" */
export const line = (e: Entry): string =>
  `${span(e)} ${e.lv === 'err' ? 'error' : 'note'}: ${e.msg}${e.n > 1 ? ` ×${e.n}` : ''}${e.stack ? `\n${e.stack}` : ''}`;

// the browser names the bundle's line in an error event and uses the source map only in DevTools, so the stack is kept too:
// the copied report resolves its frames to src/…ts:line through main.js.map (sourcemap.ts)
addEventListener('error', (e) =>
  problem(
    `${e.message.replace(/^Uncaught (Error: )?/, '')} (${(e.filename ?? '').split('/').pop()}:${e.lineno})`,
    false,
    e.error instanceof Error ? e.error.stack : undefined,
  ),
);
addEventListener('unhandledrejection', (e) =>
  problem(
    e.reason instanceof Error ? e.reason.message : String(e.reason),
    false,
    e.reason instanceof Error ? e.reason.stack : undefined,
  ),
);

/** reports a framebuffer that is not complete (named by what it draws) */
export function complete(gl: WebGL2RenderingContext, name: string): void {
  const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (s !== gl.FRAMEBUFFER_COMPLETE) problem(`framebuffer ${name} incomplete (0x${s.toString(16)})`);
}

// Everything else the browser says goes into the log too, so the page's one place for trouble is complete.
let inConsole = false; // a message about a message must not loop
for (const k of ['error', 'warn'] as const) {
  // biome-ignore lint/suspicious/noConsole: this is where the console is taken over, to report what it is given
  const was = console[k].bind(console);
  console[k] = (...a: unknown[]) => {
    was(...a);
    if (inConsole) return;
    inConsole = true;
    try {
      const text = a.map((x) => (x instanceof Error ? x.message : String(x))).join(' ');
      if (k === 'error') problem(`console: ${text}`, false, a.find((x): x is Error => x instanceof Error)?.stack);
      else note(`console warning: ${text}`);
    } finally {
      inConsole = false;
    }
  };
}
// a script, style, image or stream that failed to load does not bubble: only the capture phase sees it
addEventListener(
  'error',
  (e) => {
    const t = e.target;
    if (t instanceof Element)
      problem(`could not load <${t.localName}> ${t.getAttribute('src') ?? t.getAttribute('href') ?? ''}`);
  },
  true,
);
// slowness is a note, never an error
try {
  new PerformanceObserver((list) => {
    for (const e of list.getEntries())
      if (e.duration > 100) note(`a task blocked the page for over 100 ms (first seen: ${Math.round(e.duration)} ms)`);
  }).observe({ entryTypes: ['longtask'] });
} catch (e) {
  note(`long tasks cannot be watched in this browser: ${e}`);
}

/** records a number that is not finite (NaN or infinite) anywhere in `v`, named `what`; true if there was one: the caller must not use `v` */
export function bad(v: unknown, what: string): boolean {
  const at = (x: unknown, path: string, depth: number): string | null => {
    if (typeof x === 'number') return Number.isFinite(x) ? null : `${path} is ${x}`;
    if (x && typeof x === 'object' && depth < 5)
      for (const [k, y] of Object.entries(x)) {
        const r = at(y, `${path}.${k}`, depth + 1);
        if (r) return r;
      }
    return null;
  };
  const r = at(v, what, 0);
  if (r) problem(`${r}: not used`);
  return r !== null;
}
