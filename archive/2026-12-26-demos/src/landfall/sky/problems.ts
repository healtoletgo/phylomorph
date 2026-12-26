// Written for Landfall: the few names Terrain's sky modules take from Terrain's problems.ts,
// said into Landfall's own messages log (../log.ts).
import { note, problem as record } from '../log.ts';

/** an error: recorded in the page's messages log */
export function problem(text: string, stack?: string): void {
  record('sky', new Error(stack ?? text));
}

/** a limit of this browser or device, noted (the sky goes on without it) */
export function limit(text: string): void {
  note(text);
}

/** a note for the messages log */
export { note };

/** reports a framebuffer that is not complete (named by what it draws) */
export function complete(gl: WebGL2RenderingContext, name: string): void {
  const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (s !== gl.FRAMEBUFFER_COMPLETE) problem(`framebuffer ${name} incomplete (0x${s.toString(16)})`);
}
