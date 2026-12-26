// @ts-check
// The lines that added something to a scene, kept on this device for the next time it opens. They are apart from the messages,
// of which only the latest are kept.
import { message } from './messages.js';

/** @typedef {{line: string, time: number}} Said */
/** @typedef {Said & {name: string, before?: Said[]}} Part a part a line added: its name, the whole line, when it was said; and the
 * lines that said it before, the first of them first */
/** @typedef {{next: number, parts: Part[]}} Kept `next`: the number of the next name that is worked out, so none is used twice */

const isSaid = (/** @type {any} */ one) => typeof one?.line === 'string' && Number.isFinite(one.time);
const isPart = (/** @type {any} */ one) =>
  isSaid(one) &&
  typeof one.name === 'string' &&
  (one.before === undefined || (Array.isArray(one.before) && one.before.every(isSaid)));

/** @param {string} id the scene's */
export function createKept(id) {
  const key = `arising-parts:${id}`;
  /** What is on this device: nothing, or a list whose parts may not all be readable. It throws when it is no list at all. */
  const stored = () => {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved !== null && (!Number.isInteger(saved.next) || !Array.isArray(saved.parts)))
      throw new Error(`"${key}" is not a list of parts.`);
    return saved;
  };
  return {
    /** @returns {Kept} */
    read() {
      const none = { next: 1, parts: [] };
      try {
        const saved = stored();
        if (saved === null) return none;
        const parts = saved.parts.filter(isPart);
        if (parts.length < saved.parts.length)
          message(
            `${saved.parts.length - parts.length} of what you added to this scene could not be read, and is left out. It is still kept.`,
          );
        return { next: saved.next, parts };
      } catch (error) {
        message(
          `What you added to this scene before could not be read, so it opens without it. It is still kept. ${error}`,
        );
        return none;
      }
    },
    /** What can't be read is never written over: such parts stay beside these, and a list that is none stops the writing.
     * @param {Kept} kept @returns {string} why it could not be kept, or nothing */
    write(kept) {
      try {
        const unread = stored()?.parts.filter((/** @type {any} */ one) => !isPart(one)) ?? [];
        localStorage.setItem(key, JSON.stringify({ ...kept, parts: [...kept.parts, ...unread] }));
        return '';
      } catch (error) {
        return `It could not be kept on this device, so it goes when the page is opened again. ${error}`;
      }
    },
  };
}
