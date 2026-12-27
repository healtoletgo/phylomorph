// @ts-check
// A score's clock: which of its parts are on at a time, what begins between two times, and when it ends
// (meta/design/processes.md, A score). It keeps nothing and reads no clock: times are seconds since the score began.

import { kindOf } from './lengths.js';

/**
 * A leaf as the scene's data has it. One that is a score holds others; one with no end of its own, such as a passing, goes on beside
 * what comes after it; every other has a length of its own or none.
 * @typedef {{name?: string, score?: {contents: readonly Leaf[], repeat?: number | 'forever', together?: true}, [kind: string]: unknown}} Leaf
 * A part that is on, or begins: the leaf, where it is written (its place in each `contents` on the way), and when it began and
 * ends, both from the score's own beginning; none: it ends with what it began. One that goes on beside others
 * ends then at the latest, and sooner if another of its kind begins.
 * @typedef {{leaf: Leaf, path: readonly number[], began: number, ends: number | null}} Part
 * A leaf laid out: when each of `parts` begins in a round, how long a round is, and how many there are. A leaf that is no score has
 * no parts, and one round.
 * @typedef {{leaf: Leaf, path: readonly number[], parts: Laid[], starts: number[], beside: boolean, together: boolean, round: number, repeat: number, length: number}} Laid
 */

/** Inside, times are whole millionths of a second, whose sums are exact: a part ends just when the next begins, in the millionth
 * round as in the first. */
const FINE = 1e6;
/** seconds a round takes at least, of a score that repeats */
const LEAST = 0.1;

const called = (/** @type {Leaf} */ leaf, /** @type {readonly number[]} */ path) =>
  leaf?.name ? `"${leaf.name}"` : path.length ? `part ${path.map((i) => i + 1).join('.')}` : 'a score';

/** A time asked about, in whole millionths. @param {number} time @param {string} name */
function fine(time, name) {
  if (!Number.isFinite(time))
    throw new Error(`Score: the time "${name}" is ${time}. Give seconds since the score began.`);
  return Math.round(time * FINE);
}

/** @param {Leaf} leaf @param {readonly number[]} path @param {(leaf: Leaf) => number | 'beside'} lengthOf @returns {Laid} */
function layOut(leaf, path, lengthOf) {
  const who = called(leaf, path);
  if (leaf === null || typeof leaf !== 'object')
    throw new Error(`Score: ${who} is ${leaf}. Write a leaf there: bell {}.`);
  if (leaf['plant'])
    throw new Error(`Score: ${who} is a plant that opens, which cannot be played. Write what is on it instead.`);
  if (!leaf.score) {
    const lasts = lengthOf(leaf);
    const beside = lasts === 'beside';
    const length = beside ? 0 : lasts;
    if (typeof length !== 'number' || !(length === 0 || (length >= 1 / FINE && length < Infinity)))
      throw new Error(
        `Score: ${who} is ${length} seconds long. A part's length is a number of seconds: 0, or a millionth or more.`,
      );
    const whole = Math.round(length * FINE);
    return { leaf, path, parts: [], starts: [], beside, together: false, round: whole, repeat: 1, length: whole };
  }
  const { contents, repeat: times = 1, together = false } = leaf.score;
  const repeat = times === 'forever' ? Infinity : times;
  if (!Array.isArray(contents) || !contents.length)
    throw new Error(`Score: ${who} has no contents. Write at least one leaf: contents = [bell {}].`);
  if (times !== 'forever' && !(Number.isInteger(times) && times >= 1))
    throw new Error(`Score: ${who} has repeat = ${times}. Write a whole number, 1 or more, or forever.`);
  const parts = contents.map((part, i) => layOut(part, [...path, i], lengthOf));
  const starts = [];
  let round = 0;
  for (const part of parts) {
    if (together) {
      starts.push(0);
      round = Math.max(round, part.length);
      continue;
    }
    if (round === Infinity)
      throw new Error(
        `Score: ${called(part.leaf, part.path)} comes after a part that goes on forever, so it never begins.`,
      );
    starts.push(round);
    round += part.length;
  }
  if (round === Infinity && repeat > 1)
    throw new Error(`Score: ${who} repeats, but one of its parts goes on forever, so it never comes round again.`);
  if (round < LEAST * FINE && repeat > 1)
    throw new Error(
      `Score: ${who} repeats, but ${round ? 'in less than a tenth of a second' : 'takes no time'}. Put a silence in it: silence { duration = 30s }.`,
    );
  return {
    leaf,
    path,
    parts,
    starts,
    beside: false,
    together,
    round,
    repeat,
    length: repeat === 1 ? round : round * repeat,
  };
}

/** Which round of a score that began at `base` a time is in, the last if it is over. @param {Laid} of */
function roundAt({ round, repeat }, /** @type {number} */ base, /** @type {number} */ time) {
  if (repeat === 1) return 0;
  const k = Math.max(0, Math.floor((time - base) / round));
  return Math.min(k, repeat - 1);
}
/** When a round of it begins (a first round that never ends is not multiplied). @param {Laid} of */
const roundFrom = ({ round }, /** @type {number} */ base, /** @type {number} */ k) => (k ? base + k * round : base);
/** When what goes on beside others, in part `i` ends at the latest: with the score, or, with nothing of any length after it there, with what the
 * score is in. */
const endOf = (
  /** @type {Laid} */ of,
  /** @type {number} */ i,
  /** @type {number} */ base,
  /** @type {number | null} */ outer,
) => (of.starts[i] + of.parts[i].length < of.round ? base + of.length : outer);

/** Select leaves without changing where they begin or end.
 * @param {Laid} of @param {(leaf: Leaf) => boolean} use @returns {Laid | null} */
function select(of, use) {
  if (!of.leaf.score) return use(of.leaf) ? of : null;
  const parts = [];
  const starts = [];
  for (const [i, part] of of.parts.entries()) {
    const kept = select(part, use);
    if (kept) {
      parts.push(kept);
      starts.push(of.starts[i]);
    }
  }
  return parts.length ? { ...of, parts, starts } : null;
}

/** Counts of missed parts in a complete old round, with no entry for a round that must be played.
 * @param {Laid} of @param {(leaf: Leaf) => number | undefined} count @param {Map<Laid, number>} rounds */
function countRounds(of, count, rounds) {
  const parts = of.leaf.score ? of.parts.map((part) => countRounds(part, count, rounds)) : [count(of.leaf)];
  if (parts.some((part) => part === undefined)) return undefined;
  const total = parts.reduce((sum, part) => (sum ?? 0) + (part ?? 0), 0) ?? 0;
  rounds.set(of, total);
  return of.repeat === Infinity ? undefined : total * of.repeat;
}

/** @typedef {{before: number, rounds: Map<Laid, number>}} Skip
 * @returns {Generator<Part | number>} */
function* begun(
  /** @type {Laid} */ of,
  /** @type {number} */ base,
  /** @type {number | null} */ outer,
  from,
  to,
  /** @type {Skip} */ skip = { before: 0, rounds: new Map() },
) {
  if (!of.leaf.score) {
    const ends = of.length > 0 ? base + of.length : of.beside ? outer : null;
    if (base >= from && base < to) yield { leaf: of.leaf, path: of.path, began: base, ends };
    return;
  }
  if (from > base + of.length || base >= to) return;
  const first = roundAt(of, base, from);
  for (let k = first; k < of.repeat; k++) {
    // (a part of no length at the very end of a round begins as the next round does: the round before is looked at too)
    const start = roundFrom(of, base, k);
    if (k > 0 && k === first && start === from) yield* inRound(of, base, outer, k - 1, from, to, skip);
    if (start >= to) return;
    const count = skip.rounds.get(of);
    const end = Math.min(skip.before, to);
    if (count !== undefined && of.round > 0 && start >= from && start + of.round < end) {
      // A trailing instant belongs to this round, including when it shares the next round's start.
      const rounds = Math.min(of.repeat - k, Math.floor((end - 1 - start) / of.round));
      yield count * rounds;
      k += rounds - 1;
    } else yield* inRound(of, base, outer, k, from, to, skip);
  }
}
/** @returns {Generator<Part | number>} */
function* inRound(/** @type {Laid} */ of, base, outer, k, from, to, /** @type {Skip} */ skip) {
  const start = roundFrom(of, base, k);
  const each = of.parts.map((part, i) =>
    begun(part, start + /** @type {number} */ (of.starts[i]), endOf(of, i, base, outer), from, to, skip),
  );
  if (of.together) yield* inTurn(each);
  else for (const one of each) yield* one;
}
/** What parts played at once begin, the earliest first; of those that begin at once, as they are written.
 * @param {Generator<Part | number>[]} each @returns {Generator<Part | number>} */
function* inTurn(each) {
  const heads = each.map((from) => ({ from, next: from.next() })).filter(({ next }) => !next.done);
  while (heads.length) {
    const when = heads.map(({ next }) => (typeof next.value === 'object' ? next.value.began : -1));
    const i = when.indexOf(Math.min(...when));
    const head = /** @type {(typeof heads)[number]} */ (heads[i]);
    yield/** @type {Part | number} */ (head.next.value);
    head.next = head.from.next();
    if (head.next.done) heads.splice(i, 1);
  }
}

/** The parts with a length that are on at a time: one, or none, but for those played together. @returns {Part[]} */
function lasting(/** @type {Laid} */ of, /** @type {number} */ base, /** @type {number} */ time) {
  if (!(time >= base && time < base + of.length)) return [];
  if (!of.leaf.score) return [{ leaf: of.leaf, path: of.path, began: base, ends: base + of.length }];
  const start = roundFrom(of, base, roundAt(of, base, time));
  return of.parts.flatMap((part, i) => lasting(part, start + /** @type {number} */ (of.starts[i]), time));
}
/** The kinds in it that go on beside others. @returns {string[]} */
const besides = (/** @type {Laid} */ of) => (of.beside ? [kindOf(of.leaf)] : of.parts.flatMap(besides));
/** The last of such a kind to have begun by a time, whether or not it is still on. @returns {Part | null} */
function lastOf(
  /** @type {string} */ kind,
  /** @type {Laid} */ of,
  /** @type {number} */ base,
  /** @type {number | null} */ outer,
  time,
) {
  if (base > time) return null;
  if (of.beside && kindOf(of.leaf) === kind) return { leaf: of.leaf, path: of.path, began: base, ends: outer };
  // (each round begins the same ones, so one before this says all)
  for (let k = roundAt(of, base, time), least = Math.max(0, k - 1); k >= least; k--) {
    const start = roundFrom(of, base, k);
    let last = /** @type {Part | null} */ (null);
    for (let i = of.parts.length - 1; i >= 0; i--) {
      const part = /** @type {Laid} */ (of.parts[i]);
      const found = lastOf(kind, part, start + /** @type {number} */ (of.starts[i]), endOf(of, i, base, outer), time);
      if (found && !of.together) return found;
      if (found && (!last || found.began > last.began)) last = found;
    }
    if (last) return last;
  }
  return null;
}

/** @returns {Leaf[]} */
function left(/** @type {Laid} */ of, /** @type {number} */ base, /** @type {number} */ time) {
  if (!of.leaf.score) return base >= time ? [of.leaf] : [];
  const k = roundAt(of, base, time);
  return of.parts.flatMap((part, i) =>
    // (with a round to come after this one, all of it is)
    left(part, k + 1 < of.repeat ? time : roundFrom(of, base, k) + /** @type {number} */ (of.starts[i]), time),
  );
}

/**
 * The clock of a score, or of one leaf played by itself. `lengthOf` gives the seconds a leaf that is no score lasts, by what is
 * written: 0 for what has no length. What can never be played is refused, by name.
 * `beside` for what goes on beside what comes after it.
 * @param {Leaf} leaf @param {(leaf: Leaf) => number | 'beside'} lengthOf
 */
export function clockOf(leaf, lengthOf) {
  const laid = layOut(leaf, [], lengthOf);
  const kinds = [...new Set(besides(laid))];
  const told = (/** @type {Part} */ part) => ({
    ...part,
    began: part.began / FINE,
    ends: part.ends === null ? null : part.ends / FINE,
  });
  return {
    /** When its last part with a length ends: 0 with none, Infinity for never. It ends then, or when what began after that part
     * has ended too: a bell when its ring dies, a passing when it is stopped. */
    length: laid.length / FINE,
    /** The parts on at a time: the one with a length, and what goes on beside it. What has no length only begins. @returns {Part[]} */
    at(/** @type {number} */ time) {
      const now = fine(time, 'at');
      return [...lasting(laid, 0, now), ...kinds.map((kind) => lastOf(kind, laid, 0, null, now))].flatMap((part) =>
        part && (part.ends === null || now < part.ends) ? [told(part)] : [],
      );
    },
    /** The leaves that may still begin at a time or after it, each once. @returns {Leaf[]} */
    left: (/** @type {number} */ time) => [...new Set(left(laid, 0, fine(time, 'left')))],
    /** What begins from a time up to, and not at, another: in order, and each once however the time is cut. It is asked one by
     * one, as a score that goes on forever begins without end. @returns {Generator<Part>} */
    between(/** @type {number} */ from, /** @type {number} */ to) {
      const [first, last] = [fine(from, 'from'), to === Infinity ? to : fine(to, 'to')];
      if (last < first)
        throw new Error(`Score: asked what begins from ${from} s to ${to} s. The first must come before.`);
      return (function* () {
        for (const part of begun(laid, 0, null, first, last)) if (typeof part !== 'number') yield told(part);
      })();
    },
    /** The exclusive end of a range that includes leaves due at this time. */
    after: (/** @type {number} */ time) => (Math.floor(time * FINE) + 1) / FINE,
    /** A stream for selected parts. Reports complete expired rounds as counts where no part must act.
     * @param {(leaf: Leaf) => boolean} use @param {(leaf: Leaf) => number | undefined} count */
    select(use, count) {
      const selected = select(laid, use);
      return function* (/** @type {number} */ from, /** @type {number} */ to, /** @type {number} */ before) {
        if (!selected) return;
        const rounds = new Map();
        if (from < before) countRounds(selected, count, rounds);
        const skip = { rounds, before: fine(before, 'before') };
        for (const part of begun(selected, 0, null, fine(from, 'from'), fine(to, 'to'), skip))
          yield typeof part === 'number' ? part : told(part);
      };
    },
  };
}
