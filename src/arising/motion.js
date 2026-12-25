// @ts-check
// How the view comes to something by itself: a turn, the run to another hour, a change of weather, the
// growth of everything living.
// With nothing allowed to move by itself, each is simply there.
import { wrap } from './lens.js';

/** seconds the weather takes to change */
const CHANGE = 6;
/** seconds for everything living to grow, from nothing to all its growth */
const GROW = 16;

const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);

/** Whose act a motion is: `change` moves things in their name, `take` ends what else moves the thing, and `taken` says that something
 * else does. @typedef {{change: (patch: any) => unknown, take: () => void, taken: () => boolean}} Hand */

/** @param {{current: () => any, change: (patch: any) => unknown, hour: Pick<Hand, 'take' | 'taken'>, view: Pick<Hand, 'take' | 'taken'>, still: () => boolean, busy: () => boolean}} given
 *   `hour` and `view` are how a person takes each, and whether something new has it; `still` says that nothing may move by itself */
export function createMotion({ current, change, hour: day, view, still, busy }) {
  let frame = 0;
  let running = 0;
  let growing = 0;
  let changing = 0;
  /** what of the weather is on its way, and where to @type {Record<string, number>} */
  let coming = {};
  /** The day a run sets, while the picture is on its way there. */
  let toward = /** @type {(() => {hour: number, sun: null} | {}) | null} */ (null);
  function holdDay() {
    cancelAnimationFrame(running);
    toward = null;
  }
  /** End the turn to a view; the day's run, the weather and what grows go on. */
  function halt() {
    cancelAnimationFrame(frame);
  }
  /** Bring some fields to where they go in so many seconds: any other hand on them ends it, as does `ended`. `keep` is given each
   * frame asked for, to end it by. */
  function bring(fields, at, seconds, move, keep, ended = () => false, over = () => {}) {
    let began = performance.now();
    let before = began;
    // (what else changes meanwhile, such as the growth, is not its business)
    let expected = current();
    const step = (now) => {
      if (fields.some((field) => current()[field] !== expected[field]) || ended()) return over();
      // (it waits while the page is busy, and goes on from where it was)
      if (busy()) began += now - before;
      before = now;
      if (busy()) return keep(requestAnimationFrame(step));
      const t = still() ? 1 : Math.min(1, (now - began) / 1000 / seconds);
      move(at(ease(Math.max(0, t))));
      expected = current();
      if (t < 1) keep(requestAnimationFrame(step));
      else over();
    };
    keep(requestAnimationFrame(step));
  }
  /** Run to a date and an hour, always onward through the day. @param {{date?: string, hour?: number}} to @param {number} seconds */
  function run(to, seconds, hand = { change, ...day }) {
    holdDay();
    // (before the first step, for a passing hour would be moved by then)
    hand.take();
    if (to.date && to.date !== current().date) hand.change({ date: to.date });
    const { hour: target } = to;
    if (target === undefined) return;
    const { hour: start } = current();
    const onward = wrap(target - start, 24);
    const at = (t) => ({ hour: wrap(start + onward * t, 24) });
    if (still()) return void hand.change(at(1));
    let expected = current();
    const interrupted = () => {
      const { date, hour, sun } = current();
      return hand.taken() || date !== expected.date || hour !== expected.hour || sun !== expected.sun;
    };
    toward = () => (interrupted() ? {} : { hour: wrap(target, 24), sun: null });
    const keep = (id) => {
      running = id;
    };
    const move = (patch) => {
      hand.change(patch);
      expected = current();
    };
    bring(['hour'], at, seconds, move, keep, interrupted, holdDay);
  }
  /** Turn to a view, the shorter way round: a person's act, or another `hand`'s.
   * @param {{pan?: number, tilt?: number, fov?: number}} to @param {number} seconds */
  function glide(to, seconds, hand = { change, ...view }) {
    halt();
    hand.take();
    const start = current();
    const { pan, tilt, fov } = { ...start, ...to };
    const round = wrap(pan - start.pan + 180, 360) - 180;
    const at = (t) => ({
      pan: start.pan + round * t,
      tilt: start.tilt + (tilt - start.tilt) * t,
      fov: start.fov * (fov / start.fov) ** t,
    });
    if (still()) return void hand.change(at(1));
    const keep = (id) => {
      frame = id;
    };
    bring(['pan', 'tilt', 'fov'], at, seconds, hand.change, keep, hand.taken);
  }
  /** Let everything living grow, or draw back, to a share of its growth; one may look about meanwhile. */
  function grow(to) {
    cancelAnimationFrame(growing);
    if (still()) return void change({ grown: to });
    let then = performance.now();
    let expected = current().grown;
    const step = (now) => {
      const { grown } = current();
      if (grown !== expected || grown === to) return;
      if (still()) return void change({ grown: to });
      const by = Math.min(0.1, Math.max(0, now - then) / 1000) / GROW;
      then = now;
      if (!busy()) change({ grown: grown < to ? Math.min(to, grown + by) : Math.max(to, grown - by) });
      expected = current().grown;
      growing = requestAnimationFrame(step);
    };
    growing = requestAnimationFrame(step);
  }
  /** Let the weather come to another. One may look about meanwhile. */
  function weather(patch) {
    cancelAnimationFrame(changing);
    coming = {};
    if (still()) return void change(patch);
    const start = current();
    const began = performance.now();
    const at = (t) =>
      Object.fromEntries(
        Object.entries(patch).map(([name, to]) => {
          const from = start[name];
          // (the wind veers the shorter way; and how far one sees goes by how much the air takes)
          if (name === 'windFrom') return [name, wrap(from + (wrap(to - from + 180, 360) - 180) * t, 360)];
          if (name === 'visibility') return [name, 1 / (1 / from + (1 / to - 1 / from) * t)];
          return [name, from + (to - from) * t];
        }),
      );
    let expected = start;
    coming = patch;
    const step = (now) => {
      // (a hand on one of its sliders ends it)
      if (Object.keys(patch).some((name) => current()[name] !== expected[name])) {
        coming = {};
        return;
      }
      const t = still() ? 1 : Math.min(1, Math.max(0, (now - began) / 1000 / CHANGE));
      const waits = busy();
      if (!waits) change(t < 1 ? at(ease(t)) : patch);
      expected = current();
      if (t < 1 || waits) changing = requestAnimationFrame(step);
      else coming = {};
    };
    changing = requestAnimationFrame(step);
  }
  return {
    glide,
    /** a hand on the picture ends the turn, and whatever leads the view leads it no more */
    halt() {
      halt();
      view.take();
    },
    run,
    holdDay,
    /** Authored values while the picture is catching up. */
    day: () => toward?.() ?? {},
    grow,
    weather,
    /** Where the weather is going, for what is still on its way. */
    coming: () => coming,
  };
}
