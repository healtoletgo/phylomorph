// @ts-check
// How the scene and the view come to the values they are given (values.js), by whoever gives them. What can lie between two values goes
// there in its own time, all of a kind together: the view turns, the day runs on, the air changes, what lives grows. The rest is so at
// once. With nothing allowed to move by itself, all of it is.
import { wrap } from './lens.js';
import { poseThing } from './owners.js';
import { AIR } from './values.js';

/** @typedef {import('./owners.js').Thing} Thing */
const smooth = (/** @type {number} */ t) => t * t * t * (t * (6 * t - 15) + 10);
const shorter = (/** @type {number} */ from, /** @type {number} */ to) => wrap(to - from + 180, 360) - 180;

/** What goes together: `seconds` it takes, or what they are for each unit of the way; `thing`, which someone or a process has; and what else, if it
 * changes meanwhile, ends it.
 * @type {Record<string, {fields: readonly string[], seconds: number, even?: boolean, thing?: Thing, also?: readonly string[]}>} */
const TOGETHER = {
  view: { fields: ['pan', 'tilt', 'fov'], seconds: 2.5, thing: 'view' },
  day: { fields: ['hour'], seconds: 5, thing: 'hour', also: ['date', 'sun'] },
  air: { fields: AIR, seconds: 6 },
  growth: { fields: ['grown'], seconds: 16, even: true },
};
/** the way from one value to another, for those that don't go straight @type {Record<string, (from: number, to: number, t: number) => number>} */
const WAYS = {
  pan: (from, to, t) => from + shorter(from, to) * t,
  fov: (from, to, t) => from * (to / from) ** t,
  // (always onward through the day)
  hour: (from, to, t) => wrap(from + wrap(to - from, 24) * t, 24),
  windFrom: (from, to, t) => wrap(from + shorter(from, to) * t, 360),
  // (how far one sees goes by how much the air takes)
  visibility: (from, to, t) => 1 / (1 / from + (1 / to - 1 / from) * t),
};
/** @param {string} field @param {number} from @param {number} to @param {number} t */
const between = (field, from, to, t) => {
  if (t === 1 && field !== 'pan') return field === 'hour' ? wrap(to, 24) : to;
  return WAYS[field]?.(from, to, t) ?? from + (to - from) * t;
};

/** Whose act a motion is: `change` moves things in their name, `take` ends what else moves the thing, and `taken` says that something
 * else does. @typedef {{change: (patch: any) => unknown, take: (thing: Thing) => void, taken: (thing: Thing) => boolean}} Hand */

/** @param {{current: () => any, change: (patch: any) => unknown, owners: Pick<ReturnType<typeof import('./owners.js').createOwners>, 'act' | 'taken'>,
 *   still: () => boolean, busy: () => boolean}} given `change` is a person's act; `still` says that nothing may move by itself */
export function createMotion({ current, change, owners, still, busy }) {
  const person = { change, take: owners.act, taken: owners.taken };
  /** what is on its way, by what goes together @type {Record<string, {frame: number, to: any, expected: any, hand: Hand}>} */
  const going = {};
  function stop(/** @type {string} */ name) {
    cancelAnimationFrame(going[name]?.frame ?? 0);
    delete going[name];
  }
  /** Whether another hand has been on it since it last moved. */
  function lost(/** @type {string} */ name) {
    const [{ fields, also = [], thing }, one, now] = [TOGETHER[name], going[name], current()];
    return [...fields, ...also].some((f) => now[f] !== one.expected[f]) || (thing ? one.hand.taken(thing) : false);
  }
  /** @param {string} name @param {any} given @param {Hand} hand @param {number} [whole] seconds for all of the way */
  function bring(name, given, hand, whole) {
    const { thing, even } = TOGETHER[name];
    // (what was on its way still is, beside what is new)
    const to = going[name] && !lost(name) ? { ...going[name].to, ...given } : given;
    stop(name);
    if (thing) hand.take(thing);
    const from = current();
    const fields = Object.keys(to).filter((f) => to[f] !== undefined && to[f] !== from[f]);
    if (!fields.length) return;
    const at = (/** @type {number} */ t) => Object.fromEntries(fields.map((f) => [f, between(f, from[f], to[f], t)]));
    if (still()) return void hand.change(at(1));
    const units = even ? Math.max(...fields.map((f) => Math.abs(to[f] - from[f]))) : 1;
    const long = 1000 * (whole ?? TOGETHER[name].seconds * units);
    let began = performance.now();
    let before = began;
    const one = { frame: 0, to, expected: from, hand };
    going[name] = one;
    const step = (/** @type {number} */ now) => {
      if (lost(name)) return stop(name);
      // (it waits while the page is busy, and goes on from where it was)
      if (busy()) began += now - before;
      before = now;
      if (!busy()) {
        const t = still() ? 1 : Math.min(1, Math.max(0, now - began) / long);
        hand.change(at(even ? t : smooth(t)));
        if (going[name] !== one) return;
        if (t === 1) return stop(name);
        one.expected = current();
      }
      one.frame = requestAnimationFrame(step);
    };
    one.frame = requestAnimationFrame(step);
  }
  return {
    /** Give the scene and the view other values. @param {any} to @param {Hand} [hand] @param {number} [seconds] all of the way takes, if not its
     *   own time */
    come({ date, poses, ...to }, hand = person, seconds = undefined) {
      if (date || to.hour !== undefined) {
        // (before the first step, for a passing hour would be moved by then)
        stop('day');
        hand.take('hour');
        if (date && date !== current().date) hand.change({ date });
        // (an hour given frees a Sun that was held, though it is that hour)
        if (to.hour === current().hour) hand.change({ hour: to.hour });
      }
      for (const who of Object.keys(poses ?? {})) hand.take(poseThing(Number(who)));
      if (poses) hand.change({ poses: Object.assign([...current().poses], poses) });
      for (const [name, { fields }] of Object.entries(TOGETHER)) {
        const own = Object.entries(to).filter(([f]) => fields.includes(f));
        for (const [f] of own) delete to[f];
        if (own.length) bring(name, Object.fromEntries(own), hand, seconds);
      }
      if (Object.keys(to).length) hand.change(to);
    },
    /** Turn to a view in so many seconds. @param {{pan?: number, tilt?: number, fov?: number}} to @param {number} seconds @param {Hand} [hand] */
    glide: (to, seconds, hand = person) => bring('view', to, hand, seconds),
    /** a hand on the picture ends the turn, and whatever leads the view leads it no more; the rest goes on */
    halt() {
      stop('view');
      owners.act('view');
    },
    holdDay: () => stop('day'),
    /** What is given and not there yet, but for the view: the scene as it is meant to be. */
    coming() {
      const names = Object.keys(going).filter((name) => name !== 'view' && !lost(name));
      return Object.assign({}, ...names.map((name) => going[name].to), names.includes('day') && { sun: null });
    },
  };
}
