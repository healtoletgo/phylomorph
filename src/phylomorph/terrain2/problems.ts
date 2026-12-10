// Problems: anything that would leave the page black and silent is kept (for the badge, the report and __state().notes). A fatal one
// (no graphics) also shows in the message bar.
import { say } from './message.ts';
import { toast } from './toast.ts';

export const problems: string[] = [];
const listeners: (() => void)[] = [];

/** calls `f` whenever a problem is recorded */
export const onProblem = (f: () => void): void => {
  listeners.push(f);
};

/** records a problem; a fatal one is also said in the message bar, with its way out */
export function problem(text: string, fatal = false): void {
  if (problems.includes(text)) return;
  problems.push(text);
  if (fatal) say(text, [['Reload', () => location.reload()]]);
  else toast(text); // an error is said for a moment; all of them stay in Messages
  for (const f of listeners) f();
}

/** a limit that is not a failure (a filter or an extension the device lacks, and what is done instead): kept in the notes only */
export const limits: string[] = [];
export const limit = (text: string): void => {
  if (!limits.includes(text)) limits.push(text);
};

addEventListener('error', (e) => problem(`error: ${e.message} (${(e.filename ?? '').split('/').pop()}:${e.lineno})`));
addEventListener('unhandledrejection', (e) =>
  problem(`error: ${e.reason instanceof Error ? e.reason.message : String(e.reason)}`),
);

/** reports a framebuffer that is not complete (named by what it draws) */
export function complete(gl: WebGL2RenderingContext, name: string): void {
  const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (s !== gl.FRAMEBUFFER_COMPLETE) problem(`framebuffer ${name} incomplete (0x${s.toString(16)})`);
}
