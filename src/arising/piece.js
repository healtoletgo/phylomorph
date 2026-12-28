// @ts-check
// What a picture drawn apart gives the chip at a time (draw.js, drawing). A piece holds the work of as many labels as it has
// room for by what each is known to take (turning.js, createCosts), and ends only when the next one has none. A pass goes on
// until then, or until what is drawn on or its depth changes.

/**
 * @typedef {{labels: string[], passes: number}} Piece what was given to the chip, and the passes begun for it
 * @typedef {{cut: (label: string, most?: number) => number,
 *   fits: (labels: string[], passes: number, next: string) => boolean}} Cutting
 * @typedef {(label: string, work: () => void, passes?: number, drawn?: boolean) => Generator<Piece>} Step `passes`: those the
 *   work begins by itself. `drawn`: it counts only if something was drawn
 */

/** @param {Cutting | null} how none: all is one piece, and no step ends it @param {() => number} draws how often anything was
 * drawn so far */
export function createPiece(how, draws) {
  let labels = /** @type {string[]} */ ([]);
  let passes = 0;
  /** the pass that is open, to end it and to go on with it */
  let open = /** @type {{end: () => void, again: () => void} | null} */ (null);
  function take() {
    const piece = { labels, passes };
    [labels, passes] = [[], 0];
    return piece;
  }
  /** @type {Step} */
  function* step(label, work, begun = 0, drawn = false) {
    if (!how) return work();
    if (labels.length && !how.fits(labels, passes + begun, label)) {
      const on = open;
      on?.end();
      yield take();
      on?.again();
    }
    const before = draws();
    work();
    if (drawn && draws() === before) return;
    labels.push(label);
    passes += begun;
  }
  return {
    step,
    /** A pass is begun, or with nothing the open one has ended. @param {(() => void) | null} end @param {(() => void) | null} again */
    passed(end, again) {
      open = end && again ? { end, again } : null;
      if (open) passes++;
    },
    /** what is still held when the picture is done */
    *left() {
      if (labels.length) yield take();
    },
  };
}
