// @ts-check
// A score's clock: which of its parts are on at a time, what begins between two times, and when it ends
// (meta/design/processes.md, A score). It keeps nothing and reads no clock: times are seconds since the score began.

import { hash3 } from '../language/hash.ts';
import { circled } from './circled.js';
import { kindOf } from './lengths.js';

/**
 * A leaf as the scene's data has it. One that is a score holds others; one with no end of its own, such as a passing, goes on beside
 * what comes after it; every other has a length of its own or none.
 * @typedef {{name?: string, score?: {contents: readonly Leaf[], repeat?: number | 'forever' | 'fill', duration?: number | readonly [number, number], together?: true}, [kind: string]: unknown}} Leaf
 * A part that is on, or begins: the leaf, where it is written (its place in each `contents` on the way), and when it began and
 * ends, both from the score's own beginning; none: it ends with what it began. One that goes on beside others
 * ends then at the latest, and sooner if another of its kind begins.
 * @typedef {{leaf: Leaf, path: readonly number[], began: number, ends: number | null}} Part
 * A leaf laid out: when each of `parts` begins in a round, how long a round is, and how many there are. A leaf that is no score has
 * no parts, and one round. `timed`: it was given a time, which may leave some quiet after its last round.
 * `rounds`: where a silence's length is drawn, each round is its own; `parts`, `starts` and `round` are then the first's.
 * @typedef {{parts: Laid[], starts: number[], round: number}} Round
 * @typedef {Round & {leaf: Leaf, path: readonly number[], beside: boolean, together: boolean, timed: boolean, repeat: number, length: number,
 *   used: number, rounds?: Rounds}} Laid
 * @typedef {{of: (k: number) => Round, from: (k: number) => number, at: (time: number) => number}} Rounds
 * How long a part is: seconds, two between which it is drawn, `beside` or `fill` (lengths.js).
 * @typedef {(leaf: Leaf) => number | readonly [number, number] | 'beside' | 'fill'} LengthOf
 */

/** Inside, times are whole millionths of a second, whose sums are exact: a part ends just when the next begins, in the millionth
 * round as in the first. */
const FINE = 1e6;
/** seconds a round takes at least, of a score that repeats */
const LEAST = 0.1;
/** the most rounds laid out one by one, where each is its own */
const MOST = 100_000;

const called = (/** @type {Leaf} */ leaf, /** @type {readonly number[]} */ path) =>
  leaf?.name ? `"${leaf.name}"` : path.length ? `part ${path.map((i) => i + 1).join('.')}` : 'a score';

/** A time asked about, in whole millionths. @param {number} time @param {string} name */
function fine(time, name) {
  if (!Number.isFinite(time))
    throw new Error(`Score: the time "${name}" is ${time}. Give seconds since the score began.`);
  return Math.round(time * FINE);
}

/** a length as a person reads it @param {number} whole millionths */
function said(whole) {
  const seconds = +(whole / FINE).toFixed(2);
  if (seconds < 120) return `${seconds} s`;
  const over = +(seconds % 60).toFixed(2);
  return `${Math.floor(seconds / 60)} min${over ? ` ${over} s` : ''}`;
}

/**
 * What a leaf needs, before any time is handed out. `once`: one round of it, with what is drawn by chance at its longest; `need`: all of it;
 * `low`: one round with that at its shortest. `fills`: something in it
 * takes the time that is left; `stretches`: so does it, in what it is in (one with a duration of its own does not). `told`: what plays it must be told its
 * length, for what is written is not one.
 * @typedef {{leaf: Leaf, path: readonly number[], who: string, parts: Need[], beside: boolean, once: number, need: number, low: number,
 *   own: readonly [number, number] | null, fills: boolean, stretches: boolean, told?: boolean}} Need
 * @param {Leaf} leaf @param {readonly number[]} path @param {LengthOf} lengthOf @returns {Need}
 */
function measure(leaf, path, lengthOf) {
  const who = called(leaf, path);
  if (leaf === null || typeof leaf !== 'object')
    throw new Error(`Score: ${who} is ${leaf}. Write a leaf there: bell {}.`);
  if (leaf['plant'])
    throw new Error(`Score: ${who} is a plant that opens, which cannot be played. Write what is on it instead.`);
  if (!leaf.score) {
    const lasts = lengthOf(leaf);
    const [beside, fills] = [lasts === 'beside', lasts === 'fill'];
    const ends = beside || fills ? [0, 0] : Array.isArray(lasts) ? lasts : [lasts, lasts];
    for (const length of ends)
      if (typeof length !== 'number' || !(length === 0 || (length >= 1 / FINE && length < Infinity)))
        throw new Error(
          `Score: ${who} is ${length} seconds long. A part's length is a number of seconds: 0, or a millionth or more.`,
        );
    const [low, high] = ends.map((length) => Math.round(length * FINE));
    return {
      ...{ leaf, path, who, parts: [], beside, low, once: high, need: high },
      ...{ own: null, fills, stretches: fills, told: fills || Array.isArray(lasts) },
    };
  }
  return measureScore(leaf, leaf.score, path, lengthOf);
}
/** Whether what goes on beside others comes last in it, with nothing of any length after it: told by what is written, whatever is
 * drawn. @param {Pick<Need, 'leaf' | 'beside' | 'parts'>} of @returns {boolean} */
function tooLate({ leaf, beside, parts }) {
  if (beside || !leaf.score || leaf.score.together || (leaf.score.repeat ?? 1) !== 1) return beside;
  // (the last with a length may hold one at its own end)
  const last = parts.findLastIndex(({ need, stretches }) => need > 0 || stretches);
  return parts.slice(Math.max(0, last)).some(tooLate);
}
/** The least it can take, in what it is in. @param {Need} of */
function lowOf({ leaf, low, own }) {
  if (own) return own[0];
  const repeat = leaf.score?.repeat ?? 1;
  return repeat === 'forever' ? Infinity : low * (repeat === 'fill' ? 1 : repeat);
}
/** Whether anything in it is drawn by chance. @param {Need} of @returns {boolean} */
const varies = (of) =>
  of.leaf.score ? of.parts.some(varies) || Boolean(of.own && of.own[0] < of.own[1]) : of.low < of.need;
/** @param {Leaf} leaf @param {NonNullable<Leaf['score']>} score @param {readonly number[]} path
 * @param {LengthOf} lengthOf @returns {Need} */
function measureScore(leaf, score, path, lengthOf) {
  const who = called(leaf, path);
  const { contents, repeat = 1, together = false, duration } = score;
  if (!Array.isArray(contents) || !contents.length)
    throw new Error(`Score: ${who} has no contents. Write at least one leaf: contents = [bell {}].`);
  if (typeof repeat === 'string' ? !['forever', 'fill'].includes(repeat) : !(Number.isInteger(repeat) && repeat >= 1))
    throw new Error(`Score: ${who} has repeat = ${repeat}. Write a whole number, 1 or more, forever or fill.`);
  const [shortest, longest] = Array.isArray(duration) ? duration : [duration, duration];
  if (duration !== undefined && !(shortest >= 1 / FINE && longest >= shortest && longest < Infinity))
    throw new Error(`Score: ${who} has duration = ${duration}. Write a time over 0 s: duration = 10min.`);
  const own =
    duration === undefined ? null : /** @type {const} */ ([Math.round(shortest * FINE), Math.round(longest * FINE)]);
  const parts = contents.map((part, i) => measure(part, [...path, i], lengthOf));
  let [once, low] = [0, 0];
  for (const part of parts) {
    if (!together && once === Infinity)
      throw new Error(`Score: ${part.who} comes after a part that goes on forever, so it never begins.`);
    once = together ? Math.max(once, part.need) : once + part.need;
    const its = lowOf(part);
    low = together ? Math.max(low, its) : low + its;
  }
  const inside = parts.some(({ stretches }) => stretches);
  if (once === Infinity && repeat !== 1)
    throw new Error(`Score: ${who} repeats, but one of its parts goes on forever, so it never comes round again.`);
  if (repeat === 'forever' && (inside || own !== null))
    throw new Error(
      own === null
        ? `Score: ${who} repeats forever, so there is no time left for a part of it to fill. Write how long that part is.`
        : `Score: ${who} repeats forever, so it can have no duration. Write repeat = fill, for as many times as fit.`,
    );
  if (repeat === 'fill' && inside)
    throw new Error(
      `Score: ${who} repeats as many times as fit, so how long one time is must be known, and a part of it fills. Write how long that part is.`,
    );
  if (low < LEAST * FINE && repeat !== 1 && !inside)
    throw new Error(
      `Score: ${who} repeats, but ${low ? 'in less than a tenth of a second' : 'takes no time'}. Put a silence in it: silence { duration = 30s }.`,
    );
  // (a round that is filled has some time to fill)
  if (inside && repeat !== 1) [once, low] = [Math.max(once, LEAST * FINE), Math.max(low, LEAST * FINE)];
  const times = typeof repeat === 'number' ? repeat : 1;
  const least = once * times;
  const fills = inside || repeat === 'fill';
  if (own !== null && least > own[0])
    throw new Error(
      least === Infinity
        ? `Score: ${who} is given ${said(own[0])}, but one of its parts goes on forever. Write repeat = fill in that part.`
        : `Score: ${who} is given ${said(own[0])}, and needs at least ${said(least)}. Give it that, or take something out.`,
    );
  if (own !== null && !fills && low * times < own[1])
    throw new Error(
      `Score: ${who} is given ${said(own[0])}, and its parts take ${said(low * times)}. Say where the rest goes, with silence { duration = fill }.`,
    );
  if (own !== null && tooLate({ leaf, beside: false, parts }))
    throw new Error(
      `Score: ${who} has a duration, and what goes on beside its parts begins just as it ends. Write that before the last silence.`,
    );
  const need = own?.[1] ?? (repeat === 'forever' ? Infinity : least);
  return {
    ...{ leaf, path, who, parts, beside: false, once, low, need, own, fills },
    stretches: own === null && fills,
  };
}

/** A length between two, drawn. `u` gives a share from 0 to 1 for a salt; `same`: the same whichever round it is.
 * @typedef {{u: (salt: number) => number, whole: (salt: number) => number, same: boolean}} Draw
 * @param {number} low @param {number} high @param {number} u */
const between = (low, high, u) => low + Math.round((high - low) * u);
/** Which draw is whose: from what it is in, by its place there or by its round. */
const salted = { part: 1, round: 2, whole: 3 };

/** Lay out one round. Of parts in turn, those with a length of their own come first; then those that repeat as often as fit take whole
 * rounds, in order; then those that fill share what is left, the odd millionths to the first. With none that fill, the last of the repeats has
 * the rest, as quiet at its end, so what closes the score ends at its end.
 * @param {Need} of @param {boolean} together @param {number | null} time @param {Draw} draw @param {number} salt @returns {Round} */
function layRound(of, together, time, draw, salt) {
  const lay = (/** @type {number} */ i, /** @type {number | null} */ given) =>
    layOut(/** @type {Need} */ (of.parts[i]), given, draw, hash3(salt, i, salted.part));
  const each = of.parts.map((part, i) => ({ i, part, laid: part.stretches ? null : lay(i, null) }));
  const open = each.filter(({ laid }) => !laid);
  if (together) for (const one of open) one.laid = lay(one.i, time);
  else if (open.length && time !== null) {
    let rest = time - each.reduce((sum, { part, laid }) => sum + (laid ? laid.length : part.need), 0);
    const repeats = open.filter(({ part }) => part.leaf.score?.repeat === 'fill');
    const fill = open.filter((one) => !repeats.includes(one));
    for (const one of repeats) {
      const laid = lay(one.i, one.part.need + rest);
      one.laid = fill.length || one !== repeats.at(-1) ? { ...laid, length: laid.used } : laid;
      rest -= one.laid.length - one.part.need;
    }
    const share = Math.floor(rest / fill.length);
    for (const [k, one] of fill.entries())
      one.laid = lay(one.i, one.part.need + share + Number(k < rest - share * fill.length));
  }
  const parts = each.flatMap(({ laid }) => (laid ? [laid] : []));
  let round = 0;
  const starts = parts.map(({ length }) => {
    const from = together ? 0 : round;
    round = together ? Math.max(round, length) : round + length;
    return from;
  });
  return circled({ parts, starts, round }, FINE, draw.same);
}
/** Rounds that are each their own, laid out as far as they are asked about: `repeat` of them, or while they fit in a time.
 * @param {(k: number) => Round} lay @param {number} repeat @param {number} time */
function eachItsOwn(lay, repeat, time) {
  const all = [{ from: 0, its: lay(0) }];
  let count = repeat;
  const last = () => /** @type {(typeof all)[number]} */ (all.at(-1));
  const ends = () => last().from + last().its.round;
  /** Whether there is one more. */
  const more = () => {
    if (all.length >= count) return false;
    const from = ends();
    const its = lay(all.length);
    if (from + its.round > time) count = all.length;
    else all.push({ from, its });
    return all.length < count || from + its.round <= time;
  };
  const known = (/** @type {number} */ k) => {
    while (all.length <= k && more());
    return /** @type {(typeof all)[number]} */ (all[Math.min(k, all.length - 1)]);
  };
  return {
    /** all of them, when they have an end: how many, and how long they are together */
    all() {
      while (more())
        if (all.length > MOST)
          throw new Error(
            `Score: it repeats more than ${MOST} times, each with lengths of its own. Repeat it fewer times, or forever.`,
          );
      return { repeat: all.length, used: ends() };
    },
    of: (/** @type {number} */ k) => known(k).its,
    from: (/** @type {number} */ k) => (k < all.length || known(k) === all[k] ? known(k).from : ends()),
    /** which one a time is in, the last if it is over */
    at(/** @type {number} */ when) {
      while (ends() <= when && more());
      let [low, high] = [0, all.length - 1];
      while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if (/** @type {(typeof all)[number]} */ (all[middle]).from <= when) low = middle;
        else high = middle - 1;
      }
      return low;
    },
  };
}
/** Lay out what was measured. `time`: what it is given by what it is in, if it stretches. @param {Need} of @param {number | null} time
 * @param {Draw} draw @param {number} salt @returns {Laid} */
function layOut(of, time, draw, salt) {
  const { leaf, path, who, beside, own, low, need, stretches } = of;
  if (stretches && time === null)
    throw new Error(
      `Score: ${who} fills the time that is left, but nothing it is in has a time. Give the score a duration: duration = 10min.`,
    );
  if (!leaf.score) {
    const kind = kindOf(leaf);
    const length = time ?? (low < need ? between(low, need, draw.u(salt)) : need);
    // (whatever plays it is told how long it is)
    const told = !of.told ? leaf : { ...leaf, [kind]: { .../** @type {any} */ (leaf[kind]), duration: length / FINE } };
    return {
      ...{ leaf: told, path, parts: [], starts: [], beside, together: false, timed: false },
      ...{ round: length, repeat: 1, length, used: length },
    };
  }
  const { together = false } = leaf.score;
  const total = time ?? (own && between(...own, draw.whole(hash3(salt, 0, salted.whole))));
  const timed = total !== null;
  return { ...{ leaf, path, beside: false, together, timed }, ...layRounds(of, total, draw, salt) };
}
/** The rounds of a score: the same ones over again, or, where something in them is drawn, each its own.
 * @param {Need} of @param {number | null} total @param {Draw} draw @param {number} salt */
function layRounds(of, total, draw, salt) {
  const { repeat: times = 1, together = false } = /** @type {NonNullable<Leaf['score']>} */ (of.leaf.score);
  const inside = of.parts.some(({ stretches }) => stretches);
  const each = inside && total !== null ? Math.floor(total / /** @type {number} */ (times)) : null;
  const lay = (/** @type {number} */ k) =>
    layRound(of, together, each, draw, times === 1 ? salt : hash3(salt, k, salted.round));
  if (times === 1 || draw.same || !of.parts.some(varies)) {
    const one = lay(0);
    const repeat = times === 'forever' ? Infinity : times === 'fill' ? Math.floor((total ?? 0) / one.round) : times;
    // (a round that never ends is not multiplied)
    const used = repeat === 1 ? one.round : one.round * repeat;
    return { ...one, repeat, used, length: total ?? used };
  }
  const own = eachItsOwn(lay, typeof times === 'number' ? times : Infinity, times === 'fill' ? (total ?? 0) : Infinity);
  const { repeat, used } = times === 'forever' ? { repeat: Infinity, used: Infinity } : own.all();
  return { ...own.of(0), repeat, used, length: total ?? used, rounds: own };
}

/** The same leaf with every length known: what fills has its seconds, and a score that repeats as often as fits has its times. For
 * whoever counts through it (language/rounds.ts). What is drawn by chance is so much of the way from its shortest to its longest, and
 * a score's own time its shortest. @param {Leaf} leaf @param {LengthOf} lengthOf @param {number} chance @returns {Leaf} */
export function settled(leaf, lengthOf, chance) {
  const known = (/** @type {Laid} */ of) => {
    if (!of.leaf.score) return of.leaf;
    const { duration: _, ...score } = of.leaf.score;
    const repeat = of.repeat === Infinity ? 'forever' : of.repeat;
    const its = { ...of.leaf, score: { ...score, repeat, contents: of.parts.map(known) } };
    const quiet = of.repeat === Infinity ? 0 : of.length - of.used;
    return quiet > 0 ? { score: { contents: [its, { silence: { duration: quiet / FINE } }] } } : its;
  };
  return known(layOut(measure(leaf, [], lengthOf), null, { u: () => chance, whole: () => 0, same: true }, 0));
}
/** What a playing draws by, from the one seed it has. @param {number} seed @returns {{draw: Draw, salt: number}} */
const drawing = (seed) => {
  const u = (/** @type {number} */ salt) => salt / 0xffffffff;
  return { draw: { u, whole: u, same: false }, salt: hash3(seed, 0, 0) };
};

/** Which round of a score that began at `base` a time is in, the last if it is over. @param {Laid} of */
function roundAt({ round, repeat, rounds: own }, /** @type {number} */ base, /** @type {number} */ time) {
  if (repeat === 1) return 0;
  if (own) return own.at(Math.max(0, time - base));
  const k = Math.max(0, Math.floor((time - base) / round));
  return Math.min(k, repeat - 1);
}
/** When a round of it begins (a first round that never ends is not multiplied). @param {Laid} of */
const roundFrom = ({ round, rounds: own }, /** @type {number} */ base, /** @type {number} */ k) =>
  k ? base + (own ? own.from(k) : k * round) : base;
/** What is in one of its rounds. @param {Laid} of @param {number} k @returns {Round} */
const inOne = (of, k) => of.rounds?.of(k) ?? of;
/** When what goes on beside others, in part `i` ends at the latest: with the score, or, with nothing of any length after it there and no time given it,
 * with what the score is in. */
const endOf = (
  /** @type {Laid} */ of,
  /** @type {Round} */ { parts, starts, round },
  /** @type {number} */ i,
  /** @type {number} */ base,
  /** @type {number | null} */ outer,
) => (of.timed || starts[i] + parts[i].length < round ? base + of.length : outer);

/** Select leaves without changing where they begin or end.
 * @param {Laid} of @param {(leaf: Leaf) => boolean} use @returns {Laid | null} */
function select(of, use) {
  if (!of.leaf.score) return use(of.leaf) ? of : null;
  const kept = (/** @type {Round} */ one) => {
    const parts = [];
    const starts = [];
    for (const [i, part] of one.parts.entries()) {
      const its = select(part, use);
      if (its) {
        parts.push(its);
        starts.push(one.starts[i]);
      }
    }
    return { ...one, parts, starts };
  };
  const first = kept(of);
  const own = of.rounds;
  return first.parts.length
    ? { ...of, ...first, ...(own && { rounds: { ...own, of: (k) => kept(own.of(k)) } }) }
    : null;
}

/** Counts of missed parts in a complete old round, with no entry for a round that must be played.
 * @param {Laid} of @param {(leaf: Leaf) => number | undefined} count @param {Map<Laid, number>} rounds */
function countRounds(of, count, rounds) {
  const parts = of.leaf.score ? of.parts.map((part) => countRounds(part, count, rounds)) : [count(of.leaf)];
  // (rounds that are each their own are gone through one by one)
  if (of.rounds || parts.some((part) => part === undefined)) return undefined;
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
  const one = inOne(of, k);
  const each = one.parts.map((part, i) =>
    begun(part, start + /** @type {number} */ (one.starts[i]), endOf(of, one, i, base, outer), from, to, skip),
  );
  if (of.together) yield* inTurn(each);
  else for (const its of each) yield* its;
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
  const k = roundAt(of, base, time);
  const [start, one] = [roundFrom(of, base, k), inOne(of, k)];
  return one.parts.flatMap((part, i) => lasting(part, start + /** @type {number} */ (one.starts[i]), time));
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
    const [start, one] = [roundFrom(of, base, k), inOne(of, k)];
    let last = /** @type {Part | null} */ (null);
    for (let i = one.parts.length - 1; i >= 0; i--) {
      const part = /** @type {Laid} */ (one.parts[i]);
      const from = start + /** @type {number} */ (one.starts[i]);
      const found = lastOf(kind, part, from, endOf(of, one, i, base, outer), time);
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
  const one = inOne(of, k);
  return one.parts.flatMap((part, i) =>
    // (with a round to come after this one, all of it is)
    left(part, k + 1 < of.repeat ? time : roundFrom(of, base, k) + /** @type {number} */ (one.starts[i]), time),
  );
}

/**
 * The clock of a score, or of one leaf played by itself. `lengthOf` gives the seconds a leaf that is no score lasts, by what is
 * written: 0 for what has no length, `beside` for what goes on beside what comes after it, and `fill` for what takes the time that is
 * left. What can never be played is refused, by name. `seed`: what is drawn by chance is drawn from it, the same each time it is asked about.
 * @param {Leaf} leaf @param {LengthOf} lengthOf @param {number} [seed]
 */
export function clockOf(leaf, lengthOf, seed = 0) {
  const { draw, salt } = drawing(seed);
  const of = measure(leaf, [], lengthOf);
  // (what is only known once it is laid out is looked at with what is drawn at its shortest and at its longest, never by chance)
  for (const u of [0, 1]) layOut(of, null, { u: () => u, whole: () => 0, same: true }, 0);
  const laid = layOut(of, null, draw, salt);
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
