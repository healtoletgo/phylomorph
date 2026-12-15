// The page's messages log: the one place errors and notes go (global rule: nothing swallowed, nothing hidden).
// window.__messages is what the smoke reads; the About panel shows the same list and copies it as a report.
export interface Message {
  lv: 'err' | 'note' | 'info';
  msg: string;
  n: number; // how many times this exact message came in a row
  at: string;
  detail?: string;
}
export const messages: Message[] = [];
const listeners: (() => void)[] = [];
export const onMessage = (f: () => void): void => {
  listeners.push(f);
};

function push(lv: Message['lv'], msg: string, detail?: string): void {
  const last = messages[messages.length - 1];
  if (last && last.lv === lv && last.msg === msg) last.n++;
  else messages.push({ lv, msg, n: 1, at: new Date().toISOString(), ...(detail === undefined ? {} : { detail }) });
  for (const f of listeners) f();
}
const chain = (e: unknown): string => {
  const out: string[] = [];
  let cur: unknown = e;
  for (let i = 0; i < 6 && cur !== undefined; i++) {
    out.push(cur instanceof Error ? (cur.stack ?? `${cur.name}: ${cur.message}`) : String(cur));
    cur = cur instanceof Error ? cur.cause : undefined;
  }
  return out.join('\ncaused by: ');
};
/** A failure: what was being done, the error's words, the cause chain and stack. */
export function problem(doing: string, e: unknown): void {
  const words = e instanceof Error ? e.message : String(e);
  push('err', `${doing}: ${words}`, chain(e));
}
/** A failure already put in words (the notice's error line): recorded as one, with its stack when there is one. */
export const recordError = (msg: string, stack?: string): void => push('err', msg, stack);
/** A fallback or a quiet failure: said, with what was done instead. */
export const note = (msg: string): void => push('note', msg);
export const info = (msg: string): void => {
  if (held) held.n++;
  else push('info', msg);
};
/** While a drag rebuilds the world on every move, its routine info lines (bakes, counts) are counted,
  not listed: the drag's own line
 * says what they added up to. Notes and problems are never held. */
let held: { n: number } | null = null;
export const hold = (): void => {
  held = { n: 0 };
};
/** the count of info lines held since hold() */
export const release = (): number => {
  const n = held?.n ?? 0;
  held = null;
  return n;
};

export function report(): string {
  const head =
    `Landfall ${__COMMIT__}${__DIRTY__ ? ' (dirty)' : ''}, built ` +
    `${__BUILT__}\n${navigator.userAgent}\n${new Date().toISOString()}\n`;
  return (
    head +
    messages
      .map((m) => `[${m.lv}] ${m.at} ${m.msg}${m.n > 1 ? ` (x${m.n})` : ''}${m.detail ? `\n${m.detail}` : ''}`)
      .join('\n')
  );
}

// (cast, not a global declaration: Terrain's own declares window.__messages with another shape)
const page = window as unknown as { __messages: Message[]; __ready: string };
page.__messages = messages;
/** The smoke waits for 'ready'; 'error' says the page gave up (its messages say why). */
export const setReady = (v: 'ready' | 'error'): void => {
  page.__ready = v;
  const loading = document.getElementById('loading');
  if (!loading || v !== 'error') return;
  loading.textContent = `Loading stopped while ${messages.at(-1)?.msg ?? 'starting, with no message'}`;
};
window.addEventListener('error', (e) => problem('uncaught error', e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => problem('unhandled rejection', e.reason));
