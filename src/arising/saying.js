// @ts-check
// A line of the language, said to the scene while it runs: `weather { mist = 0.6 }`, `moment { hour = 21 }`, or
// `becoming { from = river; to = words { text = "home" } }`. It is any leaf a menu may have, and does what pressing that leaf
// does. Whoever says it is told what changes or begins, or what was wrong with it; and the answer is the
// next line of the conversation (messages.js), after the line itself.
//
// The line is read in the world as it is now, or as it is coming to be, so what it leaves out stays as it was going to be. The
// language itself reads it (reader.js), so its ranges, units and errors are the scene's own. This file, the language and
// its library come only when a first line is said. Lines are taken one at a time, in the order they were said.
import { DiagError, diag, formatDiagnostic } from '../language/diagnostics.ts';
import { kindOf, lengthOf } from './lengths.js';
import { answered, said, storyOf } from './messages.js';
import { Mistake } from './mistake.ts';
import { createParts, mistaken, short } from './saying-parts.js';
import { clockOf } from './score.js';
import { AIR, VALUES } from './values.js';

/** What a leaf leaves out when it is played. One that can't be played is the line's mistake, as it is the scene's when the page is built.
 * @param {any} leaf @returns {string[]} */
function playable(leaf) {
  try {
    return clockOf(leaf, lengthOf).notes;
  } catch (error) {
    const start = { start: 0, end: 0, line: 1, col: 1 };
    const words = /** @type {Error} */ (error).message;
    throw new DiagError(diag('type-mismatch', start, words, 'Mend the score, and say it again.'));
  }
}
const told = (/** @type {unknown} */ x, /** @type {string} */ name) =>
  typeof x === 'number' ? short(x) + (VALUES[name]?.unit ?? '') : String(x ?? 'not set') || 'none';
/** (a number is not always the same, there and back) @param {any} a @param {any} b */
const same = (a, b) =>
  typeof a === 'number' ? Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)) : JSON.stringify(a) === JSON.stringify(b);

/** The answer to a line that was wrong. @param {any} error @param {import('./messages.js').Message} by */
function wrongWith(error, by) {
  if (error instanceof Mistake) return answered(by, error.message, { wrong: true });
  if (!(error instanceof DiagError))
    return answered(by, `This is a fault in the page. ${String(error)}`, { wrong: true, more: storyOf(error) });
  // (someone who writes to it as to a person is no help with a document's grammar)
  if (error.diag.code === 'syntax-error' && !/[{}=(]/.test(by.label))
    return answered(
      by,
      'The scene can’t read plain words yet, only its own language. Write weather { mist = 0.6 } or words { text = "hello" }, or keep this as a note.',
      { wrong: true, more: formatDiagnostic(error.diag) },
    );
  return answered(by, `${error.diag.message} ${error.diag.help}`, {
    wrong: true,
    more: formatDiagnostic(error.diag),
  });
}

/** One side of a becoming, as it was said: a word's own letters, or the name written. @param {any} thing
 * @param {'from' | 'to'} which @param {string} line */
const side = (thing, which, line) =>
  thing.words ? `“${thing.words.trim()}”` : (new RegExp(`\\b${which}\\s*=\\s*([\\w.]+)`).exec(line)?.[1] ?? 'it');

/** @typedef {{name: string, from: any, to: any}} Change how it is now, and how it will be, in the page's units */

/**
 * @param {{reader: import('./reader.js').Asks, current: () => any,
 *   room: ReturnType<typeof import('./room.js').createRoom>, kept: ReturnType<typeof import('./kept.js').createKept>,
 *   show: (added: import('./reader.js').Added) => Promise<void>,
 *   motion: Pick<ReturnType<typeof import('./motion.js').createMotion>, 'coming'>,
 *   play: {can: (leaf: any) => boolean, begin: (leaf: any) => string}}} page
 *   `show`: gives the layers what lines have added; `play.begin`: why it
 *   did not begin, or nothing
 */
export async function createSaying({ reader, current, room, kept, show, motion, play }) {
  const parts = createParts({ reader, current, room, kept, show, inTurn: (change) => inTurn(change) });
  /** the line being read @type {import('./messages.js').Message} */
  let reading;
  /** @param {string} label @param {{wrong?: boolean, more?: string}} [how] */
  const answer = (label, how) => answered(reading, label, how);
  /** Say a line. A mistake in it changes nothing. @param {string} line @param {typeof reading} by
   * @returns {Promise<{changed: Change[]} | {began: string} | {began: null, why: string} | {added: string}>} */
  async function say(line, by) {
    const going = { ...current(), ...motion.coming() };
    const air = /** @type {any} */ (Object.fromEntries(AIR.map((name) => [name, going[name]])));
    const part = /^\s*part\s+(\w+)\s*=\s*/.exec(line);
    const leaf = await reader.line(parts.now(), air, part ? line.slice(part[0].length) : line);
    if (leaf.adds) return parts.add(leaf, line, part, by);
    if (part)
      throw mistaken(
        `“${part[1]}” would be a ${leaf.name}, which happens and doesn’t stand anywhere.`,
        'Say it with no part.',
      );
    return leaf.change ? changing(leaf, going) : other(leaf, line);
  }
  /** the last line, or change to what is added: one at a time, for each begins from what the one before left */
  let last = Promise.resolve();
  /** @template T @param {() => Promise<T>} change @returns {Promise<T>} */
  function inTurn(change) {
    const done = last.then(change);
    last = done.then(
      () => {},
      () => {}, // (told by whoever asked for it: it is no fault of the next)
    );
    return done;
  }
  /** A leaf that gives other values: `going` is what they are, or are on their way to. @param {any} leaf @param {any} going */
  function changing(leaf, going) {
    const now = current();
    const all = Object.entries(leaf.change).flatMap(([name, to]) =>
      name === 'poses'
        ? Object.entries(to).map(([who, pose]) => ({
            name: 'pose',
            from: now.poses[who],
            to: pose,
            goes: going.poses[who],
          }))
        : [{ name, from: now[name], to, goes: going[name] }],
    );
    const changed = all.filter(({ to, goes }) => !same(to, goes)).map(({ name, from, to }) => ({ name, from, to }));
    // (even if it is so now: it may be on its way elsewhere)
    play.begin(leaf);
    const each = changed.map(({ name, from, to }) => `${name} ${told(from, '')} to ${told(to, name)}`);
    answer(changed.length ? `Changing: ${each.join(', ')}.` : 'Nothing changes: it is so already.');
    return { changed };
  }
  /** One that begins something: what the page does when it is pressed. @param {any} leaf @param {string} line */
  function other(leaf, line) {
    const notes = playable(leaf);
    if (!play.can(leaf)) {
      const why = `Nothing here plays a ${kindOf(leaf)} yet: the scene may still be loading.`;
      answer(why, { wrong: true });
      return { began: null, why };
    }
    const why = play.begin(leaf);
    const called = leaf.name ?? kindOf(leaf);
    const what = leaf.becoming
      ? `${called}: ${side(leaf.becoming.from, 'from', line)} becomes ${side(leaf.becoming.to, 'to', line)}.`
      : [`${called} began.`, ...notes].join(' ');
    answer(why || what, { wrong: Boolean(why) });
    return why ? { began: null, why } : { began: leaf.name };
  }
  /** `by`: the line of the conversation this is, if it is in it already
   * @param {unknown} line @param {import('./messages.js').Message} [by] */
  const read = (line, by) => {
    if (typeof line !== 'string')
      throw new TypeError(`say needs a line of the language, not ${typeof line}. Write 'weather { mist = 0.6 }'.`);
    const it = by ?? said(line);
    return inTurn(async () => {
      reading = it;
      try {
        return await say(line, it);
      } catch (error) {
        wrongWith(error, it);
        if (error instanceof Mistake) throw Object.assign(error, { problem: error.message, help: error.message });
        if (!(error instanceof DiagError)) throw error;
        const { message: problem, help, span } = error.diag;
        throw Object.assign(new Error(formatDiagnostic(error.diag), { cause: error }), {
          ...{ problem, help, line: span.line, col: span.col },
        });
      }
    });
  };
  // (before any line is read: it may use their names, and is kept beside them)
  await inTurn(parts.again);
  return read;
}
