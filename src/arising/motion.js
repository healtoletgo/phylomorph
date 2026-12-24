// @ts-check
// How the view comes to something by itself: a turn of the gaze, the run to another hour, a change of weather, the
// growth of everything living.
// With nothing allowed to move by itself, each is simply there.
import { wrap } from './lens.js';

/** seconds the weather takes to change */
const CHANGE = 6;
/** seconds for everything living to grow, from nothing to all its growth */
const GROW = 16;

const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);

/** Whose act a motion is: `change` moves things in their name, `take` ends what else moves the hour, and `taken` says that something
 * else does. @typedef {{change: (patch: any) => unknown, take: () => void, taken: () => boolean}} Hand */

/** @param {{current: () => any, change: (patch: any) => unknown, hour: Pick<Hand, 'take' | 'taken'>, still: () => boolean, busy: () => boolean}} given
 *   `hour.take` ends what moves the hour, and `hour.taken` says that something new does; `still` says that nothing may move by itself */
export function createMotion({ current, change, hour: day, still, busy }) {
  let frame = 0;
  let turning = 0;
  let running = 0;
  /** the gaze as a practice's last turn left it, or null once another hand has moved it */
  let turned = /** @type {{yaw: number, pitch: number, fov: number}|null} */ (null);
  let growing = 0;
  let changing = 0;
  /** the hour a run is on its way to */
  let toward = /** @type {number|null} */ (null);
  /** End the turn of the gaze; the day's run, the weather and what grows go on. */
  function halt() {
    cancelAnimationFrame(frame);
    cancelAnimationFrame(turning);
    turned = null;
  }
  const person = { change, ...day };
  /** Bring some fields to where they go in so many seconds: any other hand on them ends it, as does `ended`. `keep` is given each
   * frame asked for, to end it by. */
  function bring(fields, at, seconds, move, keep, ended = () => false, over = () => {}) {
    const began = performance.now();
    // (what else changes meanwhile, such as the growth, is not its business)
    let expected = current();
    const step = (now) => {
      if (fields.some((field) => current()[field] !== expected[field]) || busy() || ended()) return over();
      const t = Math.min(1, (now - began) / 1000 / seconds);
      move(at(ease(Math.max(0, t))));
      expected = current();
      if (t < 1) keep(requestAnimationFrame(step));
      else over();
    };
    keep(requestAnimationFrame(step));
  }
  /** Run to a date and an hour, always onward through the day. @param {{date?: string, hour?: number}} to @param {number} seconds */
  function run(to, seconds, hand = person) {
    cancelAnimationFrame(running);
    toward = null;
    // (before the first step, for a passing hour would be moved by then)
    hand.take();
    if (to.date && to.date !== current().date) hand.change({ date: to.date });
    if (to.hour === undefined) return;
    const { hour } = current();
    const onward = wrap(to.hour - hour, 24);
    const at = (t) => ({ hour: wrap(hour + onward * t, 24) });
    if (still()) return void hand.change(at(1));
    toward = to.hour;
    const keep = (id) => {
      running = id;
    };
    bring(['hour'], at, seconds, hand.change, keep, hand.taken, () => {
      toward = null;
    });
  }
  /** Turn to a view, the shorter way round. @param {{yaw?: number, pitch?: number, fov?: number}} to @param {number} seconds */
  function glide(to, seconds) {
    halt();
    const start = current();
    const { yaw, pitch, fov } = { ...start, ...to };
    const round = wrap(yaw - start.yaw + 180, 360) - 180;
    const at = (t) => ({
      yaw: start.yaw + round * t,
      pitch: start.pitch + (pitch - start.pitch) * t,
      fov: start.fov * (fov / start.fov) ** t,
    });
    if (still()) return void change(at(1));
    bring(['yaw', 'pitch', 'fov'], at, seconds, change, (id) => {
      frame = id;
    });
  }
  /** Turn the gaze for a practice, beside whatever else goes on, the day's passing too: at once for its `first` turn, and
   * then only while the gaze is as the last one left it, so whoever looks elsewhere keeps their own. */
  function turn(gaze, seconds, first) {
    cancelAnimationFrame(turning);
    if (first) cancelAnimationFrame(frame);
    const start = current();
    if (!first && !(turned && start.yaw === turned.yaw && start.pitch === turned.pitch && start.fov === turned.fov)) {
      turned = null;
      return;
    }
    const round = wrap(gaze.yaw - start.yaw + 180, 360) - 180;
    const began = performance.now();
    const go = (t) => {
      change({
        yaw: start.yaw + round * t,
        pitch: start.pitch + (gaze.pitch - start.pitch) * t,
        fov: start.fov * (gaze.fov / start.fov) ** t,
      });
      // (as it was taken: a lens may bound it)
      const { yaw, pitch, fov } = current();
      turned = { yaw, pitch, fov };
    };
    if (still()) return go(1);
    const { yaw, pitch, fov } = start;
    turned = { yaw, pitch, fov };
    const step = (now) => {
      const at = current();
      if (!turned || at.yaw !== turned.yaw || at.pitch !== turned.pitch || at.fov !== turned.fov) {
        turned = null;
        return;
      }
      const t = still() ? 1 : Math.min(1, Math.max(0, (now - began) / 1000 / seconds));
      const waits = busy();
      if (!waits) go(ease(t));
      if (t < 1 || waits) turning = requestAnimationFrame(step);
    };
    turning = requestAnimationFrame(step);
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
    const step = (now) => {
      // (a hand on one of its sliders ends it)
      if (Object.keys(patch).some((name) => current()[name] !== expected[name])) return;
      const t = still() ? 1 : Math.min(1, Math.max(0, (now - began) / 1000 / CHANGE));
      const waits = busy();
      if (!waits) change(t < 1 ? at(ease(t)) : patch);
      expected = current();
      if (t < 1 || waits) changing = requestAnimationFrame(step);
    };
    changing = requestAnimationFrame(step);
  }
  return {
    glide,
    run,
    /** the hour that a run is still on its way to, as `aim` */
    aim: () => /** @type {{aim?: number}} */ (toward === null ? {} : { aim: toward }),
    turn,
    grow,
    weather,
    halt,
  };
}
