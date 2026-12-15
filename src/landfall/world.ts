// The world: a scene (scenes/*.form) evaluated on the prelude (prelude.form) by the kernel (form/eval.ts).
// The page reads a world: the
// ground's height as a field, its matter, the sea, the sky. A page hook edits the scene's text and evaluates again,
// as an author would.

import { DiagError, formatDiagnostic } from './form/diagnostics.ts';
import { evaluate, type Obj, type World, worldOf } from './form/eval.ts';

/**
 * `source` is the scene's text and `prelude` the catalog's (the page imports both; node tests read the files).
 * The evaluated scene, a form.
 */
export function sceneOf(source: string, prelude: string, file = 'scene.form'): Obj {
  try {
    return evaluate(source, {}, prelude);
  } catch (e) {
    // an error in the author's text is shown where it was made, with what to write instead
    if (e instanceof DiagError) throw new Error(`${file} ${formatDiagnostic(e.diag)}`, { cause: e });
    throw e;
  }
}
/** what the page draws, read from a scene */
export const world = (source: string, prelude: string, file = 'scene.form'): World =>
  worldOf(sceneOf(source, prelude, file));
