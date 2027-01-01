// How the whole picture may be drawn: the scene's language checks these words (src/language/eval.ts), and the page its view by them
// (validation.js). `realistic` is the scene with all its detail, and `painted` is drawn with a brush, from the scene's own forms
// (painting.js).
export const LOOKS = /** @type {const} */ (['realistic', 'painted']);
