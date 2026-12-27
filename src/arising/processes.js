// @ts-check
// What is going on: each a leaf being played, that someone began and can pause, resume and stop. Several go on at once, with
// one owner for each thing they move (meta/design/processes.md).
import { kindOf as wordOf } from './lengths.js';
import { happened } from './messages.js';
import { createTime } from './time.js';

/** @typedef {import('./owners.js').Thing} Thing
 * @typedef {{pan: number, tilt: number, fov: number}} View
 * What a kind gives for one that begins: where to look, if anywhere; `stop`, gracefully, or `end` at once; and while it goes on, `moving`.
 * `step` is asked again and again, seen or not, to do what is due. `lost` is told what another took, and answers whether it goes on
 * without. `needs` and `uses` stand in place of its kind's, for one whose own say what they are. `progress` says how far it is, and `controls` are what changes it, each with its label.
 * @typedef {{view?: View, passed?: string, says?: string, moving: () => boolean, stop: () => void, end: () => void,
 *   finish?: () => void,
 *   step?: () => void, lost?: (thing: Thing) => boolean, needs?: Thing[], uses?: Thing[],
 *   pause?: () => void, resume?: () => void, stage?: () => any, progress?: () => string, controls?: (HTMLInputElement | HTMLSelectElement)[],
 *   find?: (v: any, w: number, h: number, x: number, y: number, finger: number) => boolean}} Playing
 * @typedef {{time: import('./time.js').Time, lit: () => boolean, another: (thing: Thing) => boolean, alone: (work: () => void) => void,
 *   lead: (view: View, seconds?: number) => void, say: (text: string) => void, home: () => number[],
 *   until?: number, next?: import('./score.js').Leaf, written?: View}} With what one that begins is given: its
 *   time, whether the light is its own, whether another has a thing, and `alone`, in which an error ends it and nothing else
 * `until`: seconds after it begins that its score ends it, or the next of its kind does, and `next`, that leaf; `written`: where the score last
 *   said to look, or where one looked as it began
 * `ahead`: it sounds ahead, so it may be begun before its time is 0. `controls` are those of every one of its kind.
 * `rings`: it goes on for a while past its end, as a bell does, by its own time.
 * @typedef {{needs: Thing[], uses: Thing[], ahead?: boolean, rings?: boolean, controls?: HTMLInputElement[],
 *   begin: (of: any, state: any, view: View, with_: With) => Playing | {hidden: string}}} Kind
 * @typedef {import('./owners.js').Owner & {kind: string, time: import('./time.js').Time, playing: Playing, stopped: boolean, unasked?: boolean}} Process
 */

/** what is of the one who looks, and not of the scene @type {readonly Thing[]} */
const YOURS = ['breath', 'light', 'view'];
export const isYours = (/** @type {Thing} */ thing) => YOURS.includes(thing);

/**
 * @param {{kinds: Record<string, Kind>, clock: () => number, owners: ReturnType<typeof import('./owners.js').createOwners>,
 *   current: () => any, turn: (view: View, taken: () => boolean, seconds?: number) => void, unpin: () => void,
 *   say: (text: string) => void, speak: (text: string) => void, fail: (error: unknown, action: string) => void}} given
 *   `turn` turns the view until it is `taken`, `unpin` clears the selection,
 *   whose light a process takes; `say` tells of something, and `speak` tells a screen reader
 */
export function createProcesses({ kinds, clock, owners, current, turn, unpin, say, speak, fail }) {
  /** the newest last @type {Process[]} */
  let all = [];
  const over = (/** @type {Process} */ one) => {
    owners.release(one);
    all = all.filter((other) => other !== one);
  };
  /** Do some work of one's: an error in it ends that one, is shown with its name, and touches no other.
   * @template T @param {Process} one @param {() => T} work @returns {T | undefined} */
  function alone(one, work) {
    const broke = (/** @type {unknown} */ error) => fail(error, `Playing "${one.name}"`);
    try {
      return work();
    } catch (error) {
      all = all.filter((other) => other !== one);
      broke(error);
      try {
        one.playing.end();
      } catch (second) {
        broke(second);
      }
      owners.release(one);
    }
    return undefined;
  }
  /** those that go on: one that has come to its end is let out */
  const going = () => {
    for (const one of all) {
      if (one.playing.step) alone(one, one.playing.step);
      // (an error may have ended it)
      if (!all.includes(one)) continue;
      if (alone(one, one.playing.moving) === false) {
        over(one);
        if (!one.stopped) happened(`${one.name} ended.`);
      }
    }
    return all;
  };
  /** Stop one, gracefully: it has a second or two still to go, so its time goes on, and it needs nothing any more. Whether it was
   * not stopped already. @param {Process} one @param {string} why */
  function stop(one, why = `${one.name} stopped.`) {
    if (one.stopped) return false;
    happened(why);
    one.time.resume();
    one.stopped = true;
    one.needs = [];
    alone(one, one.playing.stop);
    return true;
  }
  /** @param {Process} one */
  function pause(one) {
    if (one.stopped) return;
    one.time.pause();
    alone(one, () => one.playing.pause?.());
  }
  /** @param {Process} one */
  function resume(one) {
    if (!one.time.paused()) return;
    one.time.resume();
    alone(one, () => one.playing.resume?.());
  }
  /** Turn to where one looks, while the view is its own to turn. */
  const lead = (
    /** @type {Process} */ one,
    /** @type {View} */ to,
    /** @type {number | undefined} */ seconds = undefined,
  ) => {
    if (owners.has('view', one)) turn(to, () => owners.taken('view') && !owners.has('view', one), seconds);
  };
  /** the kind of practice a leaf gives, or undefined */
  const kindOf = (/** @type {import('./score.js').Leaf} */ leaf) => {
    const kind = wordOf(leaf);
    return kind in kinds ? kind : undefined;
  };
  return {
    going,
    kindOf,
    /** How far one is, in a few words. */
    progress: (/** @type {Process} */ one) => alone(one, () => one.playing.progress?.()) ?? '',
    /** Which breath one is on, or null. @param {Process} one */
    stage: (/** @type {Process} */ one) => alone(one, () => one.playing.stage?.()) ?? null,
    stop,
    pause,
    resume,
    /** Begin what a leaf gives, looked at from a view; `home` is where it starts from. Why it did not begin (what is
     * out of sight cannot, and the page says so), or nothing when it did.
     * `unasked`: no one began it, so it never turns the view, nor does any part of it. `told`: whoever began it is told so
     * already, as the answer to their line.
     * @param {any} leaf @param {View} view @param {() => number[]} home @param {{unasked?: boolean, told?: boolean}} [how] */
    begin(leaf, view, home, { unasked = false, told = false } = {}) {
      going();
      const kind = kindOf(leaf);
      const layer = kind && kinds[kind];
      if (!kind || !layer) throw new Error(`Nothing here plays "${leaf.name}", a leaf of ${Object.keys(leaf)}.`);
      const time = createTime(clock);
      const name = leaf.name ?? kind;
      const playing = layer.begin(leaf[kind], current(), view, {
        ...{ time, say, home, lead: (to, seconds) => lead(one, to, seconds) },
        lit: () => owners.has('light', one),
        another: (thing) => owners.taken(thing) && !owners.has(thing, one),
        alone: (work) => void alone(one, work),
      });
      if ('hidden' in playing) {
        say(playing.hidden);
        return playing.hidden;
      }
      const has = (/** @type {readonly import('./owners.js').Thing[]} */ things) =>
        unasked ? things.filter((thing) => thing !== 'view') : things;
      /** @type {Process} */
      const one = {
        ...{ kind, name, time, playing, unasked, stopped: false, needs: has(playing.needs ?? layer.needs) },
        uses: has(playing.uses ?? layer.uses),
        lost(thing, to) {
          if (one.stopped) return;
          if (alone(one, () => one.playing.lost?.(thing)))
            happened(`${name} goes on without the ${thing}: ${to} took it.`);
          else stop(one, `${name} ended: ${to} took the ${thing}.`);
        },
      };
      playing.controls ??= layer.controls ?? [];
      if (playing.passed) say(playing.passed);
      if (playing.says) speak(playing.says);
      if (!told) happened(`${name} began.`);
      owners.take(one);
      all = [...all, one];
      if (owners.has('light', one)) unpin();
      if (playing.step) alone(one, playing.step);
      if (playing.view) lead(one, playing.view);
      return '';
    },
    /** Someone has said something: they take what is theirs from what no one began. What else goes on in the scene stays. */
    giveWay() {
      for (const one of going())
        if (one.unasked) for (const thing of YOURS) if (owners.has(thing, one)) owners.act(thing);
    },
    /** Stop the newest that is not stopped yet, and is yours: begun by you, or that needs what is yours. Whether there was one. */
    stopNewest() {
      const one = going().findLast(({ stopped, unasked, needs }) => !stopped && (!unasked || needs.some(isYours)));
      return one ? stop(one) : false;
    },
    /** A press at a place of the picture (pixels): whether it was on one, and stop it. */
    press(/** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ x, /** @type {number} */ y, finger) {
      const on = going().findLast((one) => alone(one, () => one.playing.find?.(current(), w, h, x, y, finger)));
      return on ? stop(on) : false;
    },
  };
}
