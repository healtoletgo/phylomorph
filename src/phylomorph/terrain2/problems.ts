// Problems: anything that would leave the page black and silent is shown as a line of text (top-left) and kept for __state().notes.
export const problems: string[] = [];
let box: HTMLDivElement | null = null;

/** records a problem and shows it on the page */
export function problem(text: string): void {
  if (problems.includes(text)) return;
  problems.push(text);
  if (!box && typeof document !== 'undefined' && document.body) {
    box = document.createElement('div');
    box.style.cssText =
      'position:fixed;left:8px;top:6px;right:8px;font:12px system-ui,sans-serif;color:#ffb4a8;text-shadow:0 0 3px #000;pointer-events:none;white-space:pre-wrap;z-index:9';
    document.body.append(box);
  }
  if (box) box.textContent = problems.join('\n');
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
