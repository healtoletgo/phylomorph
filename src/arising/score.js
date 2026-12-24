// @ts-check
// A score's clock: which of its parts are on at a time, what begins between two times, and when it ends
// (meta/design/processes.md, A score). It keeps nothing and reads no clock: times are seconds since the score began.

/**
 * A leaf as the scene's data has it. One that is a score holds others; a passing goes on beside what comes after it; every
 * other has a length of its own or none.
 * @typedef {{name?: string, score?: {contents: readonly Leaf[], repeat?: number}, passing?: unknown, [kind: string]: unknown}} Leaf
 * A part that is on, or begins: the leaf, where it is written (its place in each `contents` on the way), and when it began and
 * ends, both from the score's own beginning; none: it ends with what it began. A passing ends then at the latest, and
 * sooner if another begins.
 * @typedef {{leaf: Leaf, path: readonly number[], began: number, ends: number | null}} Part
 * A leaf laid out: when each of `parts` begins in a round, how long a round is, and how many there are. A leaf that is no score has
 * no parts, and one round.
 * @typedef {{leaf: Leaf, path: readonly number[], parts: Laid[], starts: number[], round: number, repeat: number, length: number}} Laid
 */

/** Inside, times are whole millionths of a second, whose sums are exact: a part ends just when the next begins, in the millionth
 * round as in the first. */
const FINE = 1e6;

const called = (/** @type {Leaf} */ leaf, /** @type {readonly number[]} */ path) =>
  leaf?.name ? `"${leaf.name}"` : path.length ? `part ${path.map((i) => i + 1).join('.')}` : 'a score';

/** A time asked about, in whole millionths. @param {number} time @param {string} name */
function fine(time, name) {
  if (!Number.isFinite(time))
    throw new Error(`Score: the time "${name}" is ${time}. Give seconds since the score began.`);
  return Math.round(time * FINE);
}

/** @param {Leaf} leaf @param {readonly number[]} path @param {(leaf: Leaf) => number} lengthOf @returns {Laid} */
function layOut(leaf, path, lengthOf) {
  const who = called(leaf, path);
  if (leaf === null || typeof leaf !== 'object')
    throw new Error(`Score: ${who} is ${leaf}. Write a leaf there: bell {}.`);
  if (leaf['leaves'])
    throw new Error(`Score: ${who} is a shoot, a menu, which cannot be played. Write what is on it instead.`);
  if (!leaf.score) {
    const length = leaf.passing ? 0 : lengthOf(leaf);
    if (typeof length !== 'number' || !(length === 0 || (length >= 1 / FINE && length < Infinity)))
      throw new Error(
        `Score: ${who} is ${length} seconds long. A part's length is a number of seconds: 0, or a millionth or more.`,
      );
    const whole = Math.round(length * FINE);
    return { leaf, path, parts: [], starts: [], round: whole, repeat: 1, length: whole };
  }
  const { contents, repeat = 1 } = leaf.score;
  if (!Array.isArray(contents) || !contents.length)
    throw new Error(`Score: ${who} has no contents. Write at least one leaf: contents = [bell {}].`);
  if (repeat !== Infinity && !(Number.isInteger(repeat) && repeat >= 1))
    throw new Error(`Score: ${who} has repeat = ${repeat}. Write a whole number, 1 or more, or forever.`);
  const parts = contents.map((part, i) => layOut(part, [...path, i], lengthOf));
  const starts = [];
  let round = 0;
  for (const part of parts) {
    if (round === Infinity)
      throw new Error(
        `Score: ${called(part.leaf, part.path)} comes after a part that goes on forever, so it never begins.`,
      );
    starts.push(round);
    round += part.length;
  }
  if (round === Infinity && repeat > 1)
    throw new Error(`Score: ${who} repeats, but one of its parts goes on forever, so it never comes round again.`);
  if (round === 0 && repeat > 1)
    throw new Error(`Score: ${who} repeats, but takes no time. Put a silence in it: silence { duration = 30s }.`);
  return { leaf, path, parts, starts, round, repeat, length: repeat === 1 ? round : round * repeat };
}

/** Which round of a score that began at `base` a time is in, the last if it is over. @param {Laid} of */
function roundAt({ round, repeat }, /** @type {number} */ base, /** @type {number} */ time) {
  if (repeat === 1) return 0;
  const k = Math.max(0, Math.floor((time - base) / round));
  return Math.min(k, repeat - 1);
}
/** When a round of it begins (a first round that never ends is not multiplied). @param {Laid} of */
const roundFrom = ({ round }, /** @type {number} */ base, /** @type {number} */ k) => (k ? base + k * round : base);
/** When a passing in part `i` ends at the latest: with the score, or, with nothing of any length after it there, with what the
 * score is in. */
const endOf = (
  /** @type {Laid} */ of,
  /** @type {number} */ i,
  /** @type {number} */ base,
  /** @type {number | null} */ outer,
) => (of.parts.slice(i + 1).some((part) => part.length > 0) ? base + of.length : outer);

/** @returns {Generator<Part>} */
function* begun(/** @type {Laid} */ of, /** @type {number} */ base, /** @type {number | null} */ outer, from, to) {
  if (!of.leaf.score) {
    const ends = of.length > 0 ? base + of.length : of.leaf.passing ? outer : null;
    if (base >= from && base < to) yield { leaf: of.leaf, path: of.path, began: base, ends };
    return;
  }
  const first = roundAt(of, base, from);
  for (let k = first; k < of.repeat; k++) {
    // (a part of no length at the very end of a round begins as the next round does: the round before is looked at too)
    if (k > 0 && k === first && roundFrom(of, base, k) === from) yield* inRound(of, base, outer, k - 1, from, to);
    if (roundFrom(of, base, k) >= to) return;
    yield* inRound(of, base, outer, k, from, to);
  }
}
/** @returns {Generator<Part>} */
function* inRound(/** @type {Laid} */ of, base, outer, k, from, to) {
  const start = roundFrom(of, base, k);
  for (const [i, part] of of.parts.entries())
    yield* begun(part, start + /** @type {number} */ (of.starts[i]), endOf(of, i, base, outer), from, to);
}

/** The part with a length that is on at a time, if there is one. @returns {Part | null} */
function lasting(/** @type {Laid} */ of, /** @type {number} */ base, /** @type {number} */ time) {
  if (!(time >= base && time < base + of.length)) return null;
  if (!of.leaf.score) return { leaf: of.leaf, path: of.path, began: base, ends: base + of.length };
  const start = roundFrom(of, base, roundAt(of, base, time));
  for (const [i, part] of of.parts.entries()) {
    const found = lasting(part, start + /** @type {number} */ (of.starts[i]), time);
    if (found) return found;
  }
  return null;
}
/** The last passing to have begun by a time, whether or not it is still on. @returns {Part | null} */
function lastPassing(/** @type {Laid} */ of, /** @type {number} */ base, /** @type {number | null} */ outer, time) {
  if (base > time) return null;
  if (of.leaf.passing) return { leaf: of.leaf, path: of.path, began: base, ends: outer };
  // (each round begins the same ones, so one before this says all)
  for (let k = roundAt(of, base, time), least = Math.max(0, k - 1); k >= least; k--) {
    const start = roundFrom(of, base, k);
    for (let i = of.parts.length - 1; i >= 0; i--) {
      const part = /** @type {Laid} */ (of.parts[i]);
      const found = lastPassing(part, start + /** @type {number} */ (of.starts[i]), endOf(of, i, base, outer), time);
      if (found) return found;
    }
  }
  return null;
}

/**
 * The clock of a score, or of one leaf played by itself. `lengthOf` gives the seconds a leaf that is no score lasts, by what is
 * written: 0 for what has no length. What can never be played is refused, by name.
 * @param {Leaf} leaf @param {(leaf: Leaf) => number} lengthOf
 */
export function clockOf(leaf, lengthOf) {
  const laid = layOut(leaf, [], lengthOf);
  const told = (/** @type {Part} */ part) => ({
    ...part,
    began: part.began / FINE,
    ends: part.ends === null ? null : part.ends / FINE,
  });
  return {
    /** When its last part with a length ends: 0 with none, Infinity for never. It ends then, or when what began after that part
     * has ended too: a bell when its ring dies, a passing when it is stopped. */
    length: laid.length / FINE,
    /** The parts on at a time: the one with a length, and the passing beside it. What has no length only begins. @returns {Part[]} */
    at(/** @type {number} */ time) {
      const now = fine(time, 'at');
      return [lasting(laid, 0, now), lastPassing(laid, 0, null, now)].flatMap((part) =>
        part && (part.ends === null || now < part.ends) ? [told(part)] : [],
      );
    },
    /** What begins from a time up to, and not at, another: in order, and each once however the time is cut. It is asked one by
     * one, as a score that goes on forever begins without end. @returns {Generator<Part>} */
    between(/** @type {number} */ from, /** @type {number} */ to) {
      const [first, last] = [fine(from, 'from'), to === Infinity ? to : fine(to, 'to')];
      if (last < first)
        throw new Error(`Score: asked what begins from ${from} s to ${to} s. The first must come before.`);
      return (function* () {
        for (const part of begun(laid, 0, null, first, last)) yield told(part);
      })();
    },
  };
}
