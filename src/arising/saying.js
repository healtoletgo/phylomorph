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
import { readLine } from '../landfall/form/eval.ts';
import { createAdded } from './added.js';
import { kindOf, lengthOf } from './lengths.js';
import { answered, happened, message, recalled, said, storyOf, told as toldAgain } from './messages.js';
import { Mistake } from './mistake.ts';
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
/** a mistake in a line that the language itself does not see @param {string} problem @param {string} help */
const mistaken = (problem, help) =>
  new DiagError(diag('type-mismatch', { start: 0, end: 0, line: 1, col: 1 }, problem, help));
const UNITS = { windSpeed: ' m/s', windFrom: '°', visibility: ' km' };
const short = (/** @type {number} */ x) => String(Number(x.toPrecision(3)));
const told = (/** @type {unknown} */ x) => (typeof x === 'number' ? short(x) : String(x ?? 'not set'));
/** the greater of two turns, right and up, in degrees @param {number[]} off */
const turn = ([right, up]) =>
  Math.abs(right) > Math.abs(up)
    ? `${Math.round(Math.abs(right))}° to the ${right > 0 ? 'right' : 'left'}`
    : `${Math.round(Math.abs(up))}° ${up > 0 ? 'up' : 'down'}`;
const NAMES = /** @type {const} */ (['cumulus', 'windSpeed', 'windFrom', 'windGust', 'visibility', 'aurora', 'mist']);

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
 * @param {{written: {read: () => Promise<string>, library: () => Promise<string>}, current: () => any,
 *   room: ReturnType<typeof import('./room.js').createRoom>, kept: ReturnType<typeof import('./kept.js').createKept>,
 *   show: (added: import('./added.js').Added) => Promise<void>,
 *   motion: Pick<ReturnType<typeof import('./motion.js').createMotion>, 'weather' | 'coming'>,
 *   play: {can: (leaf: any) => boolean, sets: (leaf: any) => boolean, begin: (leaf: any) => string}}} page
 *   `show`: gives the layers what lines have added; `play.sets`: that a leaf only says how things are; `play.begin`: why it
 *   did not begin, or nothing
 */
export async function createSaying({ written, current, room, kept, show, motion, play }) {
  const [source, library] = await Promise.all([written.read(), written.library()]);
  const added = await createAdded(source, library, show);
  /** the line being read @type {import('./messages.js').Message} */
  let reading;
  /** @param {string} label @param {{wrong?: boolean, more?: string}} [how] */
  const answer = (label, how) => answered(reading, label, how);
  /** Say a line. A mistake in it changes nothing. @param {string} line @param {typeof reading} by
   * @returns {{changed: Change[]} | {began: string} | {began: null, why: string} | Promise<{added: string}>} */
  function say(line, by) {
    const seen = Object.fromEntries(NAMES.map((name) => [name, current()[name]]));
    const going = { ...seen, ...motion.coming() };
    const part = /^\s*part\s+(\w+)\s*=\s*/.exec(line);
    const leaf = /** @type {any} */ (
      readLine(added.scene(), inMetres(going), part ? line.slice(part[0].length) : line)
    );
    if (leaf.adds) return inTurn(() => add(leaf, line, part, by));
    if (part)
      throw mistaken(
        `“${part[1]}” would be a ${leaf.name}, which happens and doesn’t stand anywhere.`,
        'Say it with no part.',
      );
    const its = forPage(leaf);
    return its.weather ? weather(seen, going, its.weather) : other(its, line);
  }
  /** the last change to what is added: one at a time, for each begins from what the one before left */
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
  /** Have these parts, then keep the change to what is kept: a line that no longer reads is kept too, and stands nowhere.
   * @param {import('./kept.js').Part[]} parts @param {(was: import('./kept.js').Kept) => import('./kept.js').Kept} change */
  async function have(parts, change) {
    const fresh = await added.set(parts);
    return { fresh, unkept: kept.write(change(kept.read())) };
  }
  /** Add a part to the scene. @param {import('../landfall/form/eval.ts').Addition} thing @param {string} line
   * @param {RegExpExecArray | null} part @param {typeof reading} by */
  async function add(thing, line, part, by) {
    try {
      if (!room.ready()) throw mistaken('The scene is still loading.', 'Say it again when it is there.');
      let { next, parts: known } = kept.read();
      const free = (/** @type {string} */ it) => added.free(it) && !known.some(({ name: old }) => old === it);
      let name = part?.[1] ?? `${thing.adds}${next}`;
      if (part && !free(name)) throw mistaken(`There is a “${name}” already.`, 'Write another name for it.');
      while (!part && !free(name)) name = `${thing.adds}${++next}`;
      let made = (part ? line.slice(part[0].length) : line).trim();
      if (!thing.placed) {
        const at = room.find(thing, current());
        const [away, way] = [Math.hypot(at.x, at.z), (Math.atan2(at.x, -at.z) * 180) / Math.PI];
        const worked = `where = @${short((way + 360) % 360)}°/${short(away)}m${thing.height === null ? `; height = ${short(at.height)}m` : ''}`;
        const open = /[;\s]*\}$/;
        made = /\{\s*\}$/.test(made) ? made.replace(/\{\s*\}$/, `{ ${worked} }`) : made.replace(open, `; ${worked} }`);
      }
      const whole = `part ${name} = ${made}`;
      const one = { name, line: whole, time: by.time };
      const { fresh, unkept } = await have([...added.parts(), one], (was) => ({
        ...{ next: part ? next : next + 1, parts: [...was.parts, one] },
      }));
      if (!fresh[0]) throw mistaken(`“${name}” adds nothing that shows.`, 'Write a thing with a place and a height.');
      by.part = { name, remove: () => inTurn(() => remove(name)) };
      const seen = seenThere(fresh, thing.text);
      answered(
        by,
        [`${thing.text === null ? name : `“${thing.text.trim()}”`} ${seen}`, whole, unkept].filter(Boolean).join('\n'),
      );
      return { added: name };
    } catch (error) {
      wrongWith(error, by);
      throw error;
    }
  }
  /** What one needs to know of how things stand there. @param {any[]} things @param {string | null} text */
  function seenThere(things, text) {
    const [{ x, z }] = things;
    const height = Math.max(...things.map((it) => it.height));
    const { wet, hidden, inside, off, cut } = room.seen({ x, z, height }, text, current(), things);
    const parts = [`stands ${short(Math.hypot(x, z))} m away`];
    if (inside) parts.push(`in ${inside}`);
    if (wet) parts.push('in the water');
    if (off) parts.push(`out of the picture: look ${turn(off)}`);
    else if (cut) parts.push('partly out of the picture');
    return `${parts.join(', ')}.${hidden && hidden !== inside ? ` It is behind ${hidden} from here.` : ''}`;
  }
  /** Take a part out of the scene; the line that added it stays where it was said. @param {string} name */
  async function remove(name) {
    try {
      const less = (/** @type {import('./kept.js').Part[]} */ all) => all.filter((it) => it.name !== name);
      const { unkept } = await have(less(added.parts()), (was) => ({ ...was, parts: less(was.parts) }));
      toldAgain((it) => {
        if (it.part?.name === name) delete it.part;
      });
      happened([`${name} is removed.`, unkept].filter(Boolean).join('\n'));
    } catch (error) {
      const why = error instanceof DiagError ? `Another line uses it: ${error.diag.message}` : String(error);
      message(`${name} can’t be removed. ${why}`, { wrong: true, more: storyOf(error) });
    }
  }
  /** What lines added before, when the page opens again: they stand as they did, and are in the history where they were. */
  async function again() {
    const { parts } = kept.read();
    if (parts.length === 0) return;
    const lines = new Map(parts.map((it) => [it.name, recalled(it.line, it.time)]));
    const stand = (/** @type {typeof parts} */ those) => {
      for (const { name } of those) {
        const line = lines.get(name);
        if (line) line.part = { name, remove: () => inTurn(() => remove(name)) };
      }
      toldAgain(() => {});
    };
    try {
      await added.set(parts);
      return stand(parts);
    } catch (error) {
      message(`Not all that was added to this scene can stand there now, so each is tried by itself. ${String(error)}`);
    }
    // (one that no longer reads doesn't take the others with it; it is kept, for the scene may have its name again)
    /** @type {typeof parts} */
    const good = [];
    for (const part of parts)
      try {
        await added.set([...good, part]);
        good.push(part);
      } catch (error) {
        const line = lines.get(part.name);
        const why = error instanceof DiagError ? `${error.diag.message} ${error.diag.help}` : String(error);
        if (line) answered(line, `This no longer stands in the scene. ${why}`, { wrong: true, more: storyOf(error) });
      }
    stand(parts); // (one that stands nowhere can be removed as well)
  }
  /** A leaf that isn't weather: what the page does when it is pressed. @param {any} leaf @param {string} line */
  function other(leaf, line) {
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
    const called = leaf.name ?? kindOf(leaf);
    const what = leaf.becoming
      ? `${called}: ${side(leaf.becoming.from, 'from', line)} becomes ${side(leaf.becoming.to, 'to', line)}.`
      : `${called} began.`;
    answer(why || what, { wrong: Boolean(why) });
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
  const read = (line, by) => {
    if (typeof line !== 'string')
      throw new TypeError(`say needs a line of the language, not ${typeof line}. Write 'weather { mist = 0.6 }'.`);
    reading = by ?? said(line);
    try {
      return say(line, reading);
    } catch (error) {
      wrongWith(error, reading);
      if (!(error instanceof DiagError)) throw error;
      const { message: problem, help, span } = error.diag;
      throw Object.assign(new Error(formatDiagnostic(error.diag), { cause: error }), {
        ...{ problem, help, line: span.line, col: span.col },
      });
    }
  };
  // (before any line is read: it may use their names, and is kept beside them)
  await inTurn(again);
  return read;
}
