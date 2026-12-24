// @ts-check
// The opening picture: what the Eye sees as Bellstone Estuary opens, drawn beforehand (npm run opening) and shown at once,
// while the browser builds the programs that draw it. It fills the canvas's own box and is measured along the longer side
// as the field of view is, so it lies in register with the live picture at any shape of screen.
import { message, status } from './messages.js';
import { kept } from './reconnect.js';

/** @type {HTMLImageElement|null} */
let picture = null;
/** whether it shows something else than the view asked for now */
let turned = false;

/** Show it, if the scene opens as it was drawn. @param {{id: string}} scene @param {URLSearchParams} query
 * @param {HTMLCanvasElement} canvas @param {HTMLElement} line where the page says how far it is */
export function showOpening(scene, query, canvas, line) {
  if (scene.id !== 'eye' || query.has('canvas') || query.has('benchmark') || location.hash || kept()) return;
  picture = new Image();
  picture.alt = '';
  picture.className = 'opening';
  picture.onload = () => {
    if (picture) line.textContent = '';
  };
  picture.onerror = () => {
    removeOpening();
    message('The opening picture did not load, so the page shows how far the scene is instead.');
  };
  picture.src = 'bellstone-estuary-opening.webp?v=BUILD_ID';
  // (a press would act on what is not drawn yet)
  canvas.addEventListener('pointerdown', leaveOpening, { once: true });
  canvas.after(picture);
}

/** Say how far the scene is: over the opening picture, only in Messages.
 * @param {HTMLElement} line @param {string} words */
export function progress(line, words) {
  if (picture?.complete && picture.naturalWidth) message(words);
  else status(line, words);
}

/** The view is no longer the one the picture shows: the next live picture takes its place. */
export function leaveOpening() {
  turned = true;
}

/** A live picture has been drawn; `whole` when it held all that shows. @param {boolean} whole */
export function drawnOver(whole) {
  if (whole || turned) removeOpening();
}

export function removeOpening() {
  picture?.remove();
  picture = null;
}
