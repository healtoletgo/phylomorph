// How the whole picture may be drawn: the scene's language checks these words (src/language/eval.ts), the page checks
// its view by them (validation.js), and look.js draws each. Each but the first is a word of the ink core (archive/2026-12-26-demos/src/ink/material.ts, styles).
export const LOOKS = /** @type {const} */ (['none', 'ink', 'outline', 'glow']);
