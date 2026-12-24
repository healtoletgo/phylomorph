// @ts-check
// The day passing: the hour runs on by itself, at so many seconds for each second, or back (meta/design/processes.md).

import { ease } from './curves.js';
import { wrap } from './lens.js';

/** the rates the page offers: 1,440 is a day in a minute */
export const RATES = [-1000, 1, 60, 1000, 1440];
const DAY = 86400000; // ms

/** The date and the hour, so many seconds on at a rate. @param {{date: string, hour: number}} from @param {number} seconds @param {number} rate */
export function advance({ date, hour }, seconds, rate) {
  const total = hour + (seconds * rate) / 3600;
  const days = Math.floor(total / 24);
  return { date: new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10), hour: total - days * 24 };
}
export const rateName = (/** @type {number} */ rate) =>
  rate === 1440 ? 'A day in a minute' : `${rate < 0 ? '−' : ''}${Math.abs(rate).toLocaleString('en')}×`;

/** Its rate, to change as it goes. @param {number} rate @param {(rate: number) => void} set */
function rateControl(rate, set) {
  const label = document.createElement('label');
  const select = document.createElement('select');
  for (const one of new Set([...RATES, rate])) select.add(new Option(rateName(one), String(one)));
  select.value = String(rate);
  select.oninput = () => set(Number(select.value));
  label.append('Speed', select);
  return select;
}

/** seconds the picture takes to catch up with an hour it was still on its way to */
const CATCH = 5;

/** @typedef {{date: string, hour: number}} Day */
/** What plays a `passing`. `leave` is told the hour one ends at, for no picture may have been drawn since it was due to.
 * The page asks `at` before each picture what the day and the hour now are. */
export function createPassing(
  /** @type {() => boolean} */ still = () => false,
  leave = (/** @type {Day} */ _at) => {},
  /** @type {(() => Day) | undefined} */ picture = undefined,
) {
  /** the one there is: where it last set out from, and when by its own time
   * @type {{from: {date: string, hour: number}, since: number, rate: number, behind: number, caught: number, with_: import('./processes.js').With}|null} */
  let now = null;
  let last = 1000;
  const reached = (/** @type {NonNullable<typeof now>} */ { from, since, rate, with_ }) =>
    advance(from, with_.time.now() - since, rate);
  /** what the picture shows: where the day has reached, less what is still to be caught up */
  const shown = (/** @type {NonNullable<typeof now>} */ one) => {
    const left = still() ? 0 : one.behind * (1 - ease((one.with_.time.now() - one.caught) / CATCH));
    return left > 0 ? advance(reached(one), -3600 * left, 1) : reached(one);
  };
  return {
    needs: /** @type {import('./owners.js').Thing[]} */ (['hour']),
    uses: /** @type {import('./owners.js').Thing[]} */ ([]),
    /** @param {{rate: number}} of @param {Day} from the scene's authored day, as it begins
     * @param {unknown} _view
     * @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing} */
    begin({ rate }, from, _view, with_) {
      if (!Number.isFinite(rate) || rate === 0)
        throw new RangeError(`The day passes at a rate that is not 0, as passing { rate = 1000 }, and not at ${rate}.`);
      const { date, hour } = from;
      const mine = {
        from: { date, hour },
        since: 0,
        rate,
        behind: wrap(hour - (picture?.().hour ?? hour), 24),
        caught: 0,
        with_,
      };
      now = mine;
      last = rate;
      const end = (finished = false) => {
        if (now !== mine) return;
        now = null;
        leave(finished ? reached(mine) : shown(mine));
      };
      const set = (/** @type {number} */ to) => {
        Object.assign(mine, { from: reached(mine), since: with_.time.now(), rate: to });
        last = to;
      };
      return {
        moving: () => now === mine,
        stop: end,
        end,
        finish: () => end(true),
        controls: [rateControl(rate, set)],
      };
    },
    /** whether it changes the picture now */
    moves: () => now !== null && !now.with_.time.paused(),
    /** The scene's authored day, before display easing. */
    reached: () => (now ? reached(now) : null),
    /** the date and the hour now, or null when none goes on @returns {{date: string, hour: number}|null} */
    at() {
      let is = /** @type {{date: string, hour: number}|null} */ (null);
      const one = now;
      one?.with_.alone(() => {
        is = shown(one);
      });
      return is;
    },
    /** Set the one going on to another date or hour, to pass from there. @param {Partial<Day>} to */
    set(to) {
      if (!now) return;
      const at = picture?.() ?? shown(now);
      const from = { ...reached(now), ...to };
      Object.assign(now, {
        from,
        since: now.with_.time.now(),
        behind: wrap(from.hour - at.hour, 24),
        caught: now.with_.time.now(),
      });
    },
    /** the last rate asked for, to begin at again */
    last: () => last,
  };
}
