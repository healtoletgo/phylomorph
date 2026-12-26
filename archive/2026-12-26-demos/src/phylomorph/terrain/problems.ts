// Where errors come in: `problem` says one as a notice (notice.ts, which records it in the log, log.ts); the browser's own errors,
// the console, failed loads and bad numbers are taken here and said the same way.

import { limit, limits, line, log, note, onProblem, previous, problems, span } from './log.ts';
import { notice } from './notice.ts';

export type { Entry } from './log.ts';
export { limit, limits, line, log, note, onProblem, previous, problems, span };

/** an error: recorded, and said as a notice */
export function problem(text: string, stack?: string): void {
  notice('error', text, { stack, buttons: [] });
}

/** an error the page cannot go on after: `problem`, with Reload as its way out */
export function fatal(text: string): void {
  notice('error', text, { buttons: [['Reload', () => location.reload()]] });
}

/** reports a framebuffer that is not complete (named by what it draws) */
export function complete(gl: WebGL2RenderingContext, name: string): void {
  const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (s !== gl.FRAMEBUFFER_COMPLETE) problem(`framebuffer ${name} incomplete (0x${s.toString(16)})`);
}

/** the page takes the browser's own errors, the console, failed loads and long tasks into the log: called once, by the page (nothing here acts at import) */
export function install(): void {
  // the browser names the bundle's line in an error event and uses the source map only in DevTools, so the stack is kept too:
  // the copied report resolves its frames to src/…ts:line through main.js.map (sourcemap.ts)
  addEventListener('error', (e) =>
    problem(
      `${e.message.replace(/^Uncaught (Error: )?/, '')} (${(e.filename ?? '').split('/').pop()}:${e.lineno})`,
      e.error instanceof Error ? e.error.stack : undefined,
    ),
  );
  addEventListener('unhandledrejection', (e) =>
    problem(
      e.reason instanceof Error ? e.reason.message : String(e.reason),
      e.reason instanceof Error ? e.reason.stack : undefined,
    ),
  );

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
        if (k === 'error') problem(`console: ${text}`, a.find((x): x is Error => x instanceof Error)?.stack);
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
        if (e.duration > 100)
          note(`a task blocked the page for over 100 ms (first seen: ${Math.round(e.duration)} ms)`);
    }).observe({ entryTypes: ['longtask'] });
  } catch (e) {
    note(`long tasks cannot be watched in this browser: ${e}`);
  }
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
