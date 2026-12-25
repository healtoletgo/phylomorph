// @ts-check
// A line of the language, said to the scene while it runs: `weather { mist = 0.6 }`, `moment { hour = 21 }`, or
// `becoming { from = river; to = words { text = "home" } }`. It is any leaf a seed may have, and does what pressing that leaf
// does. Whoever says it is told what changes or begins, or what was wrong with it; and the answer is the
// next line of the conversation (messages.js), after the line itself.
//
// The line is read in the world as it is now, or as it is coming to be, so what it leaves out stays as it was going to be. The
// language itself reads it (form/eval.ts), so its ranges, units and errors are the scene's own. This file, the language and
// its library come only when a first line is said.
import { DiagError, diag, formatDiagnostic } from '../landfall/form/diagnostics.ts';
import { evaluate, readLine, worldOf } from '../landfall/form/eval.ts';
import { kindOf, lengthOf } from './lengths.js';
import { answered, said, storyOf } from './messages.js';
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
    const words = /** @type {Error} */ (error).message;
    throw new DiagError(diag('type-mismatch', start, words, 'Mend the score, and say it again.'));
  }
}
const UNITS = { windSpeed: ' m/s', windFrom: '°', visibility: ' km' };
const short = (/** @type {number} */ x) => String(Number(x.toPrecision(3)));
const told = (/** @type {unknown} */ x) => (typeof x === 'number' ? short(x) : String(x ?? 'not set'));
/** the greater of two turns, right and up, in degrees @param {number[]} off */
const turn = ([right, up]) =>
  Math.abs(right) > Math.abs(up)
    ? `${Math.round(Math.abs(right))}° to the ${right > 0 ? 'right' : 'left'}`
    : `${Math.round(Math.abs(up))}° ${up > 0 ? 'up' : 'down'}`;
const HIDES = { land: 'the land hides', leaves: 'leaves hide', words: 'other words hide' };
const NAMES = /** @type {const} */ (['cumulus', 'windSpeed', 'windFrom', 'windGust', 'visibility', 'aurora', 'mist']);

/** @typedef {{wet: boolean, hidden: 'land' | 'leaves' | 'words' | null, off: number[] | null, cut: boolean}} Placed how words
 *   stand there, as one sees them now (mountains.js) */
/** @typedef {{name: string, from: any, to: any}} Change how it is now, and how it will be, in the page's units */

/**
 * @param {{written: {read: () => Promise<string>, library: () => Promise<string>}, current: () => any,
 *   room: (words: {text: string, height: number | null}) => {x: number, z: number, height: number}, place: (one: import('./words.js').Said) => Promise<Placed>,
 *   motion: Pick<ReturnType<typeof import('./motion.js').createMotion>, 'weather' | 'coming'>,
 *   play: {can: (leaf: any) => boolean, sets: (leaf: any) => boolean, begin: (leaf: any) => string}}} page
 *   `room`: where words said with no place stand, `place`: stands them there (both: words.js);
 *   `play.sets`: that a leaf only says how things are; `play.begin`: why it did not begin, or nothing
 */
export async function createSaying({ written, current, room, place, motion, play }) {
  const [source, library] = await Promise.all([written.read(), written.library()]);
  const scene = evaluate(source, {}, library);
  worldOf(scene);
  /** the line being read @type {import('./messages.js').Message} */
  let reading;
  /** @param {string} label @param {{wrong?: boolean, more?: string}} [how] */
  const answer = (label, how) => answered(reading, label, how);
  /** Say a line. A mistake in it changes nothing. @param {string} line
   * @returns {{changed: Change[]} | {began: string} | {began: null, why: string} | Promise<{placed: string}>} */
  function say(line) {
    const seen = Object.fromEntries(NAMES.map((name) => [name, current()[name]]));
    const going = { ...seen, ...motion.coming() };
    const leaf = /** @type {any} */ (readLine(scene, inMetres(going), room, line));
    if (leaf.stand) return stand(leaf, reading);
    const its = forPage(leaf);
    return its.weather ? weather(seen, going, its.weather) : other(its);
  }
  /** Words that stand there from now on. @param {import('../landfall/form/eval.ts').Stood} words @param {typeof reading} line */
  async function stand({ stand: { matter, ...one }, worked }, line) {
    const looks = { colour: [...matter.color], roughness: matter.roughness };
    const { wet, hidden, off, cut } = await place({ ...one, ...looks }).catch((error) => {
      answered(line, `The words don’t stand there. ${error.message}`, { wrong: true, more: storyOf(error) });
      throw error;
    });
    const [away, way] = [Math.hypot(one.x, one.z), (Math.atan2(one.x, -one.z) * 180) / Math.PI];
    const where = `@${short((way + 360) % 360)}°/${short(away)}m`;
    const parts = [`“${one.text.trim()}” stands ${short(away)} m away`];
    if (wet) parts.push('in the water');
    if (off) parts.push(`out of the picture: look ${turn(off)}`);
    else if (cut) parts.push('partly out of the picture');
    // (first what one needs at once; then the whole line, to be said again or written in the scene)
    const lines = [`${parts.join(', ')}.${hidden ? ` From here ${HIDES[hidden]} it.` : ''}`];
    const own = line.label.replace(/[;\s]*\}\s*$/, '');
    if (worked.where)
      lines.push(`Whole: ${own}; where = ${where}${worked.height ? `; height = ${short(one.height)}m` : ''} }`);
    lines.push('It goes when the page is opened again.');
    answered(line, lines.join('\n'));
    return { placed: where };
  }
  /** A leaf that isn't weather: what the page does when it is pressed. @param {any} leaf */
  function other(leaf) {
    if (leaf.score) playable(leaf);
    if (!play.can(leaf)) {
      const why = `Nothing here plays a ${kindOf(leaf)} yet: the scene may still be loading.`;
      answer(why, { wrong: true });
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
      answer(changed.length ? `Changing: ${each.join(', ')}.` : 'Nothing changes: it is so already.');
      return { changed };
    }
    const why = play.begin(leaf);
    answer(why || `${leaf.name ?? kindOf(leaf)} began.`, { wrong: Boolean(why) });
    return why ? { began: null, why } : { began: leaf.name };
  }
  /** @param {any} seen @param {any} going @param {any} to */
  function weather(seen, going, to) {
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
      answer(`The weather is changing: ${each.join(', ')}.`);
    } else answer('Nothing changes: the weather is so already.');
    return { changed };
  }
  /** `by`: the line of the conversation this is, if it is in it already
   * @param {unknown} line @param {import('./messages.js').Message} [by] */
  return (line, by) => {
    if (typeof line !== 'string')
      throw new TypeError(`say needs a line of the language, not ${typeof line}. Write 'weather { mist = 0.6 }'.`);
    reading = by ?? said(line);
    try {
      return say(line);
    } catch (error) {
      const mistake = error instanceof DiagError;
      const words = mistake ? formatDiagnostic(error.diag) : String(error);
      if (!mistake) {
        answer(`This is a fault in the page. ${words}`, { wrong: true, more: storyOf(error) });
        throw error;
      }
      answer(`${error.diag.message} ${error.diag.help}`, { wrong: true, more: words });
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
