// @ts-check
// The day passing: the hour runs on by itself, at so many seconds for each second, or back (meta/design/processes.md).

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

/** What plays a `passing`. The page asks `at` before each picture what the day and the hour now are. */
export function createPassing() {
  /** the one there is: where it last set out from, and when by its own time
   * @type {{from: {date: string, hour: number}, since: number, rate: number, with_: import('./processes.js').With}|null} */
  let now = null;
  let last = 1000;
  const reached = (/** @type {NonNullable<typeof now>} */ { from, since, rate, with_ }) =>
    advance(from, with_.time.now() - since, rate);
  return {
    needs: /** @type {import('./owners.js').Thing[]} */ (['hour']),
    uses: /** @type {import('./owners.js').Thing[]} */ ([]),
    /** @param {{rate: number}} of @param {{date: string, hour: number}} state the scene's, as it begins @param {unknown} _gaze
     * @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing} */
    begin({ rate }, { date, hour }, _gaze, with_) {
      if (!Number.isFinite(rate) || rate === 0)
        throw new RangeError(`The day passes at a rate that is not 0, as passing { rate = 1000 }, and not at ${rate}.`);
      const mine = { from: { date, hour }, since: with_.time.now(), rate, with_ };
      now = mine;
      last = rate;
      const end = () => {
        if (now === mine) now = null;
      };
      const control = rateControl(rate, (to) => {
        Object.assign(mine, { from: reached(mine), since: with_.time.now(), rate: to });
        last = to;
      });
      return { moving: () => now === mine, stop: end, end, controls: [control] };
    },
    /** whether it changes the picture now */
    moves: () => now !== null && !now.with_.time.paused(),
    /** the date and the hour now, or null when none goes on @returns {{date: string, hour: number}|null} */
    at() {
      let is = /** @type {{date: string, hour: number}|null} */ (null);
      const one = now;
      one?.with_.alone(() => {
        is = reached(one);
      });
      return is;
    },
    /** its rate, or null when none goes on */
    rate: () => now?.rate ?? null,
    /** the last rate asked for, to begin at again */
    last: () => last,
  };
}
