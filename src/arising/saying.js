// @ts-check
// A line of the language, said to the scene while it runs: `weather { mist = 0.6 }`, `moment { hour = 21 }`, or
// `becoming { from = river; to = words { text = "home" } }`. It is any leaf a seed may have, and does what pressing that leaf
// does. Whoever says it is told what changes or begins, or what was wrong with it; and the conversation (messages.js) keeps the
// line and its answer.
//
// The line is read in the world as it is now, or as it is coming to be, so what it leaves out stays as it was going to be. The
// language itself reads it (form/eval.ts), so its ranges, units and errors are the scene's own. This file, the language and
// its library come only when a first line is said.
import { DiagError, diag, formatDiagnostic } from '../landfall/form/diagnostics.ts';
import { evaluate, leafSaid, worldOf } from '../landfall/form/eval.ts';
import { kindOf, lengthOf } from './lengths.js';
import { happened } from './messages.js';
import { clockOf } from './score.js';

/** The page says how far one sees in kilometres, the language in metres. @param {any} weather */
const inMetres = (weather) => ({ ...weather, visibility: weather.visibility * 1000 });
const inKilometres = (/** @type {any} */ weather) => ({ ...weather, visibility: weather.visibility / 1000 });

/** a leaf in the page's units, and the parts of a score too @param {any} leaf @returns {any} */
const forPage = (leaf) => {
  if (leaf.weather) return { ...leaf, weather: inKilometres(leaf.weather) };
  if (!leaf.score) return leaf;
  return { ...leaf, score: { ...leaf.score, contents: leaf.score.contents.map(forPage) } };
};

/** A score that can't be played is the line's mistake, as it is the scene's when the page is built. @param {any} leaf */
function playable(leaf) {
  try {
    clockOf(leaf, lengthOf);
  } catch (error) {
    const start = { start: 0, end: 0, line: 1, col: 1 };
    const said = /** @type {Error} */ (error).message;
    throw new DiagError(diag('type-mismatch', start, said, 'Mend the score, and say it again.'));
  }
}
const UNITS = { windSpeed: ' m/s', windFrom: '°', visibility: ' km' };
const short = (/** @type {number} */ x) => String(Number(x.toPrecision(3)));
const told = (/** @type {unknown} */ x) => (typeof x === 'number' ? short(x) : String(x ?? 'not set'));
const NAMES = /** @type {const} */ (['cumulus', 'windSpeed', 'windFrom', 'windGust', 'visibility', 'aurora', 'mist']);

/** @typedef {{name: string, from: any, to: any}} Change how it is now, and how it will be, in the page's units */

/**
 * @param {{written: {read: () => Promise<string>, library: () => Promise<string>}, current: () => any,
 *   motion: Pick<ReturnType<typeof import('./motion.js').createMotion>, 'weather' | 'coming'>,
 *   play: {can: (leaf: any) => boolean, sets: (leaf: any) => boolean, begin: (leaf: any) => string}}} page
 *   `play.sets`: that a leaf only says how things are; `play.begin`: why it did not begin, or nothing
 */
export async function createSaying({ written, current, motion, play }) {
  const [source, library] = await Promise.all([written.read(), written.library()]);
  const scene = evaluate(source, {}, library);
  worldOf(scene);
  /** Say a line. A mistake in it changes nothing. @param {string} line
   * @returns {{changed: Change[]} | {began: string} | {began: null, why: string}} */
  function say(line) {
    const seen = Object.fromEntries(NAMES.map((name) => [name, current()[name]]));
    const going = { ...seen, ...motion.coming() };
    const leaf = /** @type {any} */ (leafSaid(scene, inMetres(going), line));
    const its = forPage(leaf);
    return its.weather ? weather(line, seen, going, its.weather) : other(line, its);
  }
  /** A leaf that isn't weather: what the page does when it is pressed. @param {string} line @param {any} leaf */
  function other(line, leaf) {
    if (leaf.score) playable(leaf);
    if (!play.can(leaf)) {
      const why = `Nothing here plays a ${kindOf(leaf)} yet: the scene may still be loading.`;
      happened(`${line}\n${why}`);
      return { began: null, why };
    }
    if (play.sets(leaf)) {
      const now = current();
      // (the page keeps a look's style as its look)
      const wanted = leaf.look ? [['look', leaf.look.style]] : Object.entries(leaf[kindOf(leaf)]);
      const changed = wanted
        .map(([name, to]) => ({ name, from: now[name], to }))
        .filter(({ from, to }) => JSON.stringify(from) !== JSON.stringify(to));
      // (even if it is so now: it may be on its way elsewhere)
      play.begin(leaf);
      const each = changed.map((one) => `${one.name} ${told(one.from)} to ${told(one.to)}`);
      happened(`${line}\n${changed.length ? `Changing: ${each.join(', ')}.` : 'Nothing changes: it is so already.'}`);
      return { changed };
    }
    happened(line);
    const why = play.begin(leaf);
    return why ? { began: null, why } : { began: leaf.name };
  }
  /** @param {string} line @param {any} seen @param {any} going @param {any} to */
  function weather(line, seen, going, to) {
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
