// The world: a Form document (scenes/round2.form) evaluated by the kernel (form/eval.ts) to round 1's field DAG. The settings are the
// page hook's: each is an input of the scene, set by extending the scene with an override, so a change is a new value hash and the same
// shape (a re-bake, no recompile).

import type { Node } from './field.ts';
import { DiagError, formatDiagnostic } from './form/diagnostics.ts';
import { evaluate, groundOf } from './form/eval.ts';

export interface Settings {
  hillAmp: number; // metres
  hillScale: number; // metres: wavelength of the first octave
  peak: number; // metres: the tallest cone
}
export const defaults: Settings = { hillAmp: 60, hillScale: 5000, peak: 900 };

/** `source` is the scene's text (the page imports scenes/round2.form; node tests read the file). */
export function world(source: string, s: Settings): Node {
  const length = (v: number) => ({ v, dim: 'length' as const });
  try {
    return groundOf(
      evaluate(source, { hillAmp: length(s.hillAmp), hillScale: length(s.hillScale), peak: length(s.peak) }),
    );
  } catch (e) {
    // an error in the author's text is shown where it was made, with what to write instead
    if (e instanceof DiagError) throw new Error(`round2.form ${formatDiagnostic(e.diag)}`, { cause: e });
    throw e;
  }
}
