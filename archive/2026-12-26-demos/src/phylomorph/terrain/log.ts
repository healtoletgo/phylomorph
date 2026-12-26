// The log behind Messages: one log of errors and notes, kept on the device. A repeat is the same entry, counted. The log is capped (100 entries,
// 64 KB): when full the oldest go, notes before errors. It is saved as it changes, so after a crash or a reload the last session's
// messages are still there (`previous`). Every notice shown (notice.ts) is recorded here: errors as errors, hints and questions as notes.
import { stamp } from './math.ts';

export type Entry = { t: number; last: number; n: number; lv: 'err' | 'note'; msg: string; stack?: string };

const KEY = 'terrain-log';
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

/** adds a message, or counts a repeat; true if it is new. A repeat of an error is counted; of a note (read again from state) it is not */
function record(lv: Entry['lv'], text: string, stack?: string): boolean {
  const count = lv === 'err';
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

/** records an error; true if it is new (a repeat is only counted). Called by `notice`: say an error with `problem` */
export function recordError(text: string, stack?: string): boolean {
  if (!problems.includes(text)) problems.push(text);
  return record('err', text, stack);
}

/** records a note, once (a repeat is not counted) */
export const note = (text: string): void => {
  record('note', text);
};

/** a limit that is not a failure (a filter or an extension the device lacks, and what is done instead): a note */
export const limits: string[] = [];
export const limit = (text: string): void => {
  if (!limits.includes(text)) limits.push(text);
  note(text);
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
