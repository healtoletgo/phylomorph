// @ts-check
// A line of the language, said to the scene while it runs: `weather { mist = 0.6 }`. Whoever says it is told what changes, or
// what was wrong with it; and the conversation (messages.js) keeps the line and its answer. Only weather can be said so far.
//
// The line is read in the world as it is now, or as it is coming to be, so what it leaves out stays as it was going to be. The
// language itself reads it (form/eval.ts), so its ranges, units and errors are the scene's own. This file, the language and
// its library come only when a first line is said.
import { DiagError, formatDiagnostic } from '../landfall/form/diagnostics.ts';
import { evaluate, weatherSaid } from '../landfall/form/eval.ts';
import { happened } from './messages.js';

/** The page says how far one sees in kilometres, the language in metres. @param {any} weather */
const inMetres = (weather) => ({ ...weather, visibility: weather.visibility * 1000 });
const inKilometres = (/** @type {any} */ weather) => ({ ...weather, visibility: weather.visibility / 1000 });

const UNITS = { windSpeed: ' m/s', windFrom: '°', visibility: ' km' };
const short = (/** @type {number} */ x) => String(Number(x.toPrecision(3)));
const NAMES = /** @type {const} */ (['cumulus', 'windSpeed', 'windFrom', 'windGust', 'visibility', 'aurora', 'mist']);

/** @typedef {{name: string, from: number, to: number}} Change how it is now, and how it will be, in the page's units */

/**
 * @param {{written: {read: () => Promise<string>, library: () => Promise<string>}, current: () => any,
 *   motion: Pick<ReturnType<typeof import('./motion.js').createMotion>, 'weather' | 'coming'>}} page
 */
export async function createSaying({ written, current, motion }) {
  const [source, library] = await Promise.all([written.read(), written.library()]);
  const scene = evaluate(source, {}, library);
  /** Say a line. A mistake in it changes nothing. @param {string} line @returns {{changed: Change[]}} */
  function say(line) {
    const seen = Object.fromEntries(NAMES.map((name) => [name, current()[name]]));
    const going = { ...seen, ...motion.coming() };
    const to = inKilometres(weatherSaid(scene, inMetres(going), line));
    // (metres and back is not always the same number)
    const same = (/** @type {number} */ a, /** @type {number} */ b) =>
      Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
    const changed = NAMES.filter((name) => !same(to[name], going[name])).map((name) => ({
      ...{ name, from: seen[name], to: to[name] },
    }));
    if (changed.length) {
      // (only what has a way to go: a hand on any other slider then leaves this change alone)
      motion.weather(Object.fromEntries(NAMES.filter((n) => !same(to[n], seen[n])).map((n) => [n, to[n]])));
      const each = changed.map((one) => `${one.name} ${short(one.from)} to ${short(one.to)}${UNITS[one.name] ?? ''}`);
      happened(`${line}\nThe weather is changing: ${each.join(', ')}.`);
    } else happened(`${line}\nNothing changes: the weather is so already.`);
    return { changed };
  }
  return (/** @type {unknown} */ line) => {
    if (typeof line !== 'string')
      throw new TypeError(`say needs a line of the language, not ${typeof line}. Write 'weather { mist = 0.6 }'.`);
    try {
      return say(line);
    } catch (error) {
      const mistake = error instanceof DiagError;
      const words = mistake ? formatDiagnostic(error.diag) : String(error);
      happened(`${line}\n${mistake ? 'Nothing changes. ' : 'This is a fault in the page. '}${words}`);
      if (!mistake) throw error;
      const { message, help, span } = error.diag;
      throw Object.assign(new Error(words, { cause: error }), {
        problem: message,
        help,
        line: span.line,
        col: span.col,
      });
    }
  };
}
