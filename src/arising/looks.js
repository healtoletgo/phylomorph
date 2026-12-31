// How the whole picture may be drawn: the scene's language checks these words (src/language/eval.ts), the page checks
// its view by them (validation.js), and look.js draws each but `paper`,
// which paper.js draws from the scene's forms in place of the picture. The three between are each a word of the ink core (archive/2026-12-26-demos/src/ink/material.ts, styles).
export const LOOKS = /** @type {const} */ (['none', 'ink', 'outline', 'glow', 'paper']);
