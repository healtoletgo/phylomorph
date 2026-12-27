// @ts-check
// What lines have added to the scene: the parts, and what they draw, given to the layers all of it each time, so that to add, to
// take away and to open the page again are one step. What they draw is read by reader.js.

/** @typedef {import('./kept.js').Part} Part */
/** @typedef {import('./reader.js').Added} Added */

/** A list with the very things of another that say the same: a layer knows them by themselves, and may be moving them.
 * @param {any[]} all @param {any[]} before */
function kept(all, before) {
  const had = new Map(before.map((one) => [JSON.stringify(one), one]));
  return all.map((one) => had.get(JSON.stringify(one)) ?? one);
}

/** @param {import('./reader.js').Asks} reader @param {(added: Added) => Promise<void>} show gives them to the layers */
export function createAdded(reader, show) {
  let now = {
    parts: /** @type {Part[]} */ ([]),
    added: /** @type {Added} */ ({ words: [], rocks: [], plants: [], beds: [], stirs: [], forms: [] }),
  };
  /** what of it is drawn @param {Added} added */
  const drawn = ({ words, rocks, plants, beds, stirs }) => [words, rocks, plants, beds, stirs].flat();
  return {
    parts: () => now.parts,
    /** the very things the layers have, of these that say the same @param {any[]} things */
    these: (things) => kept(things, drawn(now.added)),
    /** Have these parts and no others. A mistake in them, or a layer that can't draw them, changes nothing. It gives what is
     * there now and was not before. @param {Part[]} parts */
    async set(parts) {
      const { words, rocks, plants, beds, stirs, forms } = await reader.added(parts);
      const added = {
        words: kept(words, now.added.words),
        rocks: kept(rocks, now.added.rocks),
        plants: kept(plants, now.added.plants),
        beds: kept(beds, now.added.beds),
        stirs: kept(stirs, now.added.stirs),
        forms: kept(forms, now.added.forms),
      };
      try {
        await show(added);
      } catch (error) {
        await show(now.added).catch((again) => {
          throw new Error(`What was there could not be put back: ${again}`, { cause: error });
        });
        throw error;
      }
      const before = new Set(drawn(now.added));
      now = { parts, added };
      return drawn(added).filter((one) => !before.has(one));
    },
  };
}
