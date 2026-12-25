// @ts-check
// The lines that added something to a scene, kept on this device for the next time it opens. They are apart from the messages,
// of which only the latest are kept.
import { message } from './messages.js';

/** @typedef {{name: string, line: string, time: number}} Part a part a line added: its name, the whole line, when it was said */
/** @typedef {{next: number, parts: Part[]}} Kept `next`: the number of the next name that is worked out, so none is used twice */

const isPart = (/** @type {any} */ one) =>
  typeof one?.name === 'string' && typeof one.line === 'string' && Number.isFinite(one.time);

/** @param {string} id the scene's */
export function createKept(id) {
  const key = `arising-parts:${id}`;
  return {
    /** @returns {Kept} */
    read() {
      const none = { next: 1, parts: [] };
      try {
        const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
        if (saved === null) return none;
        if (!Number.isInteger(saved.next) || !Array.isArray(saved.parts))
          throw new Error(`"${key}" is not a list of parts.`);
        const parts = saved.parts.filter(isPart);
        if (parts.length < saved.parts.length)
          message(
            `${saved.parts.length - parts.length} of what you added to this scene could not be read, and is left out.`,
          );
        return { next: saved.next, parts };
      } catch (error) {
        message(`What you added to this scene before could not be read, so it opens without it. ${error}`);
        return none;
      }
    },
    /** @param {Kept} kept @returns {string} why it could not be kept, or nothing */
    write(kept) {
      try {
        localStorage.setItem(key, JSON.stringify(kept));
        return '';
      } catch (error) {
        return `It could not be kept on this device, so it goes when the page is opened again. ${error}`;
      }
    },
  };
}
