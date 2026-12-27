// @ts-check
// How a score is laid out in time: Bell & Silence's own layout (its src/score/time.ts, `seq` and `runs`), whose meaning Shawn worked out
// there in use, and with it what Arising has beside: parts played together, and what goes on beside others
// (meta/design/leaves-made-of-less.md). What is left out or cut short is told in `notes`.
import { hash3 } from '../language/hash.ts';
import { circled } from './circled.js';
import { kindOf } from './lengths.js';

/** @typedef {import('./score.js').Leaf} Leaf
 * @typedef {import('./score.js').Laid} Laid
 * @typedef {import('./score.js').Round} Round
 * @typedef {import('./score.js').LengthOf} LengthOf */

/** Inside, times are whole millionths of a second, whose sums are exact: a part ends just when the next begins, in the millionth
 * round as in the first. */
export const FINE = 1e6;
/** the least time between two bells struck one after the other */
const STRIKES = FINE;
/** seconds a round takes at least, of a score that repeats without end */
const LEAST = 0.1;
/** the most rounds that are laid out one by one */
const MOST = 100_000;

const called = (/** @type {Leaf} */ leaf, /** @type {readonly number[]} */ path) =>
  leaf?.name ? `"${leaf.name}"` : path.length ? `part ${path.map((i) => i + 1).join('.')}` : 'a score';

/** a length as a person reads it @param {number} whole millionths */
function said(whole) {
  const seconds = +(whole / FINE).toFixed(2);
  if (seconds < 120) return `${seconds} s`;
  const over = +(seconds % 60).toFixed(2);
  return `${Math.floor(seconds / 60)} min${over ? ` ${over} s` : ''}`;
}

/**
 * What is known of a leaf before any time is handed out. `low` and `high`: its length, or one round's, by what is drawn; in a round what
 * fills takes none, and a repeat runs to its limit, or once without one. `required`: what it must have, where a repeat and what fills need none.
 * `most`: the longest it can be. `limit`: how many times it may play, null for one that does not repeat. `elastic`: it takes the time it is given.
 * `begins`, `ends`: whether with a bell's stroke, null when it is no time and no stroke. `waits`: after each part, between two bells; `wrap`: after
 * a round, before the next.
 * @typedef {{leaf: Leaf, path: readonly number[], who: string, parts: Need[], beside: boolean, told: boolean, fills: boolean,
 *   limit: number | null, together: boolean, own: readonly [number, number] | null, low: number, high: number, required: number, most: number,
 *   elastic: boolean, varies: boolean, begins: boolean | null, ends: boolean | null, waits: number[], wrap: number}} Need
 */

/** @param {Leaf} leaf @param {readonly number[]} path @param {LengthOf} lengthOf @returns {Need} */
function measure(leaf, path, lengthOf) {
  const who = called(leaf, path);
  if (leaf === null || typeof leaf !== 'object')
    throw new Error(`Score: ${who} is ${leaf}. Write a leaf there: bell {}.`);
  if (leaf['plant'])
    throw new Error(`Score: ${who} is a plant that opens, which cannot be played. Write what is on it instead.`);
  if (leaf.score) return measureScore(leaf, leaf.score, path, lengthOf);
  const lasts = lengthOf(leaf);
  const [beside, fills] = [lasts === 'beside', lasts === 'fill'];
  const between = beside || fills ? [0, 0] : Array.isArray(lasts) ? lasts : [lasts, lasts];
  for (const length of between)
    if (typeof length !== 'number' || !(length === 0 || (length >= 1 / FINE && length < Infinity)))
      throw new Error(
        `Score: ${who} is ${length} seconds long. A part's length is a number of seconds: 0, or a millionth or more.`,
      );
  const [low, high] = /** @type {[number, number]} */ (between.map((length) => Math.round(length * FINE)));
  const strikes = kindOf(leaf) === 'bell' ? true : fills || high > 0 ? false : null;
  return {
    ...{ leaf, path, who, parts: [], beside, fills, told: fills || Array.isArray(lasts), limit: null, together: false },
    ...{ own: null, low, high, required: high, most: fills ? Infinity : high, elastic: fills, varies: low < high },
    ...{ begins: strikes, ends: strikes, waits: [], wrap: 0 },
  };
}
const sum = (/** @type {number[]} */ all) => all.reduce((a, x) => a + x, 0);
const firstOf = (/** @type {(boolean | null)[]} */ all) => all.find((one) => one !== null) ?? null;
/** @param {Leaf} leaf @param {NonNullable<Leaf['score']>} score @param {readonly number[]} path @param {LengthOf} lengthOf @returns {Need} */
function measureScore(leaf, score, path, lengthOf) {
  const who = called(leaf, path);
  const { contents, repeat = 1, together = false, duration } = score;
  if (!Array.isArray(contents) || !contents.length)
    throw new Error(`Score: ${who} has no contents. Write at least one leaf: contents = [bell {}].`);
  if (repeat !== 'fill' && !(Number.isInteger(repeat) && repeat >= 1))
    throw new Error(`Score: ${who} has repeat = ${repeat}. Write a whole number, 1 or more, or fill.`);
  const [shortest, longest] = Array.isArray(duration) ? duration : [duration, duration];
  if (duration !== undefined && !(shortest >= 1 / FINE && longest >= shortest && longest < Infinity))
    throw new Error(`Score: ${who} has duration = ${duration}. Write a time over 0 s: duration = 10min.`);
  const parts = contents.map((part, i) => measure(part, [...path, i], lengthOf));
  const limit = repeat === 'fill' ? Infinity : repeat === 1 ? null : repeat;
  // (a bell waits after a bell; those played together are struck at once)
  const waits = parts.map(({ ends }, i) =>
    !together && ends && firstOf(parts.slice(i + 1).map((part) => part.begins)) ? STRIKES : 0,
  );
  const all = (/** @type {number[]} */ each) => (together ? Math.max(...each) : sum(each) + sum(waits));
  const most = all(parts.map((part) => part.most));
  const [begins, last] = together
    ? [
        parts.some((part) => part.begins) || (most > 0 ? false : null),
        most === 0 && parts.some((part) => part.ends) ? true : most > 0 ? false : null,
      ]
    : [firstOf(parts.map((part) => part.begins)), firstOf(parts.map((part) => part.ends).reverse())];
  const wraps = limit !== null && begins === true && last === true;
  const wrap = wraps ? STRIKES : 0;
  const round = (/** @type {'low' | 'high'} */ end) =>
    all(parts.map((part) => part[end] * (part.limit === null || part.limit === Infinity ? 1 : part.limit))) + wrap;
  const [low, high] = [round('low'), round('high')];
  if (limit === Infinity && high > 0 && low < LEAST * FINE)
    throw new Error(
      `Score: ${who} repeats without end, but in less than a tenth of a second. Put a silence in it: silence { duration = 30s }.`,
    );
  if (limit !== null && limit < Infinity && limit > MOST)
    throw new Error(
      `Score: ${who} has repeat = ${limit}, and ${MOST} is the most. Write fill for as many times as fit.`,
    );
  return {
    ...{
      leaf,
      path,
      who,
      parts,
      beside: false,
      fills: false,
      told: false,
      limit,
      together,
      low,
      high,
      waits,
      wrap,
      begins,
    },
    own: duration === undefined ? null : [Math.round(shortest * FINE), Math.round(longest * FINE)],
    required: limit === null ? all(parts.map((part) => part.required)) : 0,
    most: limit === null ? most : high > 0 ? high * limit : 0,
    elastic: limit !== null || parts.some((part) => part.elastic),
    varies: parts.some((part) => part.varies),
    ends: wraps ? false : last,
  };
}

/** How one layout goes: a share from 0 to 1 for a salt, by which what is between two lengths is drawn; whether each round is as the first;
 * and where what is left out is told. @typedef {{u: (salt: number) => number, same: boolean, notes: Set<string>}} How */
/** Which draw is whose: from what it is in, by its place there or by its round. */
const salted = { part: 1, round: 2, whole: 3 };
const drawn = (/** @type {number} */ low, /** @type {number} */ high, /** @type {number} */ u) =>
  low + Math.round((high - low) * u);

/** Lay out one. `time`: what it is given, null for what takes its own. `inside`: it is in a round of a repeat, where nothing is handed out.
 * @param {Need} of @param {number | null} time @param {boolean} inside @param {How} how @param {number} salt @returns {Laid} */
function lay(of, time, inside, how, salt) {
  const { leaf, path, who, beside, low, high, limit, together } = of;
  if (!leaf.score) {
    const length = of.fills ? (time ?? 0) : low < high ? drawn(low, high, how.u(salt)) : high;
    if (of.fills && inside) how.notes.add(`${who} takes no time: in a part that repeats, nothing is left to fill.`);
    const kind = kindOf(leaf);
    // (whatever plays it is told how long it is)
    const its = of.told ? { ...leaf, [kind]: { .../** @type {any} */ (leaf[kind]), duration: length / FINE } } : leaf;
    return {
      ...{ leaf: its, path, parts: [], starts: [], beside, together: false, timed: false },
      ...{ round: length, repeat: 1, length },
    };
  }
  if (of.own && path.length)
    how.notes.add(
      `${who} takes the time its place gives it, not ${said(/** @type {number} */ (of.own[1]))} of its own.`,
    );
  const timed = time !== null && time < Infinity;
  const base = { leaf, path, beside: false, together, timed };
  if (limit === null) {
    const one = layRound(of, time, inside, how, salt);
    return { ...base, ...one, repeat: 1, length: one.round };
  }
  if (inside && limit === Infinity) how.notes.add(`${who} plays once in each round of the repeat it is in.`);
  const its = layRuns(of, time === null && limit === Infinity ? 1 : limit, time ?? Infinity, how, salt);
  if (its.repeat === 0) how.notes.add(`${who} is left out: it takes ${said(high)}, and there is less.`);
  else if (limit < Infinity && its.repeat < limit)
    how.notes.add(`${who} plays ${its.repeat} of its ${limit} times: no more fit.`);
  return { ...base, ...its };
}
/** Whole rounds, while they fit in a time, up to a number of them: the same one over again, or, where something in it is drawn, each its own.
 * @param {Need} of @param {number} limit @param {number} time @param {How} how @param {number} salt */
function layRuns(of, limit, time, how, salt) {
  const one = (/** @type {number} */ k) => layRound(of, null, true, how, hash3(salt, k, salted.round));
  const first = one(0);
  if (first.round > time) return { ...first, repeat: 0, length: 0 };
  if (how.same || !of.varies || limit === 1) {
    // (one that takes no time plays once, where nothing says how many times)
    const repeat = first.round ? Math.min(limit, Math.floor(time / first.round)) : limit === Infinity ? 1 : limit;
    return { ...first, repeat, length: first.round && first.round * repeat };
  }
  const own = eachItsOwn(one, limit, time);
  const { repeat, used } = limit === Infinity && time === Infinity ? { repeat: Infinity, used: Infinity } : own.all();
  return { ...first, repeat, length: used, rounds: own };
}
/** Lay out what is in one, once. What must be there comes first; then the repeats take whole rounds of what is left, in turn; then what
 * fills shares the rest, the odd millionths to the first; and with nothing that fills, the rest goes before what closes it, so the last of it
 * ends at its end. @param {Need} of @param {number | null} time @param {boolean} inside @param {How} how @param {number} salt @returns {Round} */
function layRound(of, time, inside, how, salt) {
  const { parts: needs, together, waits, wrap } = of;
  const one = (/** @type {number} */ i, /** @type {number | null} */ its) =>
    lay(/** @type {Need} */ (needs[i]), its, inside, how, hash3(salt, i, salted.part));
  const given = !inside && time !== null;
  const each = needs.map((need, i) => ({ i, need, laid: given && need.elastic ? null : one(i, null) }));
  const open = each.filter(({ laid }) => !laid);
  if (together) for (const its of open) its.laid = one(its.i, time);
  /** what is left with nothing to fill it */
  let rest = 0;
  if (!together && open.length && time !== null) {
    rest = Math.max(
      0,
      time - sum(waits) - wrap - sum(each.map(({ laid, need }) => (laid ? laid.length : need.required))),
    );
    const fill = open.filter(({ need }) => need.limit === null);
    for (const its of open.filter(({ need }) => need.limit !== null)) {
      its.laid = one(its.i, rest);
      // (what never ends leaves nothing)
      rest = its.laid.length === Infinity ? 0 : rest - its.laid.length;
    }
    const share = Math.floor(rest / fill.length);
    for (const [k, its] of fill.entries())
      its.laid = one(its.i, its.need.required + share + Number(k < rest - share * fill.length));
    if (fill.length) rest = 0;
  }
  const parts = each.flatMap(({ laid }) => (laid ? [laid] : []));
  const closing = open.length ? /** @type {{i: number}} */ (open.at(-1)).i : -1;
  let round = 0;
  const starts = parts.map(({ length }, i) => {
    const from = together ? 0 : round;
    round = together ? Math.max(round, length) : round + length + (waits[i] ?? 0) + (i === closing ? rest : 0);
    if (from === Infinity)
      how.notes.add(`${/** @type {Need} */ (needs[i]).who} never comes: what is before it has no end.`);
    return from;
  });
  if (together && open.length && time !== null) round = Math.max(round, time);
  return circled({ parts, starts, round: round + wrap }, FINE, how.same);
}
/** Rounds that are each their own, laid out as far as they are asked about: `repeat` of them, or while they fit in a time.
 * @param {(k: number) => Round} layOne @param {number} repeat @param {number} time */
function eachItsOwn(layOne, repeat, time) {
  const all = [{ from: 0, its: layOne(0) }];
  let count = repeat;
  const last = () => /** @type {(typeof all)[number]} */ (all.at(-1));
  const ends = () => last().from + last().its.round;
  /** Whether there is one more. */
  const more = () => {
    if (all.length >= count) return false;
    const from = ends();
    const its = layOne(all.length);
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
            `Score: a part repeats more than ${MOST} times, each with lengths of its own. Repeat it fewer times, or forever.`,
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

/** Lay out one that is played as the whole: in the time it is given, if it says one and something in it can take it; without end, if it
 * says none and could go on so. @param {Need} of @param {How} how @param {number} salt */
function layWhole(of, how, salt) {
  const { own, who, elastic, required, most } = of;
  if (own && elastic && own[0] < required)
    throw new Error(
      `Score: ${who} is given ${said(own[0])}, and needs at least ${said(required)}. Give it that, or take something out.`,
    );
  const given = own && drawn(own[0], own[1], how.u(hash3(salt, 0, salted.whole)));
  const time = elastic ? (given ?? (most === Infinity ? Infinity : null)) : null;
  const laid = lay(of, time, false, how, salt);
  if (given !== null && laid.length !== given)
    how.notes.add(`${who} takes ${said(laid.length)}, not the ${said(given)} it is given.`);
  return laid;
}
const sentence = (/** @type {string} */ text) => text.charAt(0).toUpperCase() + text.slice(1);

/** Lay out a leaf to be played, by the seed of its playing. What can never be played is refused, by name, and told by how it is written, with
 * what is drawn by chance at its shortest and at its longest: never by what is drawn. `notes`: what it leaves out or cuts short.
 * @param {Leaf} leaf @param {LengthOf} lengthOf @param {number} seed */
export function layOut(leaf, lengthOf, seed) {
  const of = measure(leaf, [], lengthOf);
  for (const u of [0, 1]) layWhole(of, { u: () => u, same: true, notes: new Set() }, 0);
  const notes = /** @type {Set<string>} */ (new Set());
  const laid = layWhole(of, { u: (salt) => salt / 0xffffffff, same: false, notes }, hash3(seed, 0, 0));
  return { laid, notes: [...notes].map(sentence) };
}

/** the longest silence that is counted through, seconds: one without end is as long */
const COUNTED = 3600;
/** The same leaf with every length written out: each wait is a silence, and a score that repeats has its times. For whoever counts
 * through it (language/rounds.ts). What is drawn by chance is so much of the way from its shortest to its longest.
 * @param {Leaf} leaf @param {LengthOf} lengthOf @param {number} chance @returns {Leaf} */
export function settled(leaf, lengthOf, chance) {
  const quiet = (/** @type {number} */ whole) => ({ silence: { duration: Math.min(COUNTED, whole / FINE) } });
  const known = (/** @type {Laid} */ of) => {
    if (!of.leaf.score) return kindOf(of.leaf) === 'silence' ? quiet(of.length) : of.leaf;
    if (of.repeat === 0) return quiet(0);
    const contents = /** @type {Leaf[]} */ ([]);
    let at = 0;
    for (const [i, part] of of.parts.entries()) {
      const from = /** @type {number} */ (of.starts[i]);
      if (from === Infinity) break;
      if (!of.together && from > at) contents.push(quiet(from - at));
      contents.push(known(part));
      at = from + part.length;
    }
    if (of.round > at && at < Infinity) contents.push(quiet(of.round - (of.together ? 0 : at)));
    const repeat = of.repeat === Infinity ? /** @type {const} */ ('fill') : of.repeat;
    return { ...of.leaf, score: { contents, repeat, ...(of.together && { together: /** @type {const} */ (true) }) } };
  };
  return known(layWhole(measure(leaf, [], lengthOf), { u: () => chance, same: true, notes: new Set() }, 0));
}
