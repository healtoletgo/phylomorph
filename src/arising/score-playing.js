// @ts-check
// A score being played: its parts begun when they are due, each by what plays its kind, as one process (meta/design/processes.md, A
// score). A part whose thing has been taken, or that is out of sight, passes as silence.
import { kindOf, lengthOf } from './lengths.js';
import { clockOf } from './score.js';
import { createTime } from './time.js';

/** @typedef {import('./owners.js').Thing} Thing
 * @typedef {import('./score.js').Leaf} Leaf
 * @typedef {import('./processes.js').Playing} Playing */

/** seconds ahead that a part which sounds ahead is begun, so that a page out of sight, whose timers are slow, still rings on time */
const AHEAD = 90;
/** seconds a part with no length may be late and still begin: past that its moment has gone */
const LATE = 2;
/** a moment, whose hour another may take; the rest of what a leaf sets has no owner */
const MOMENT = 'moment';

/** The leaves of a score that are no score. @param {Leaf} leaf @returns {Leaf[]} */
const leavesOf = (leaf) => (leaf.score ? leaf.score.contents.flatMap(leavesOf) : [leaf]);

/**
 * What plays a `score`.
 * @param {{kinds: Record<string, import('./processes.js').Kind>, clock: () => number, current: () => any,
 *   set: (leaf: any, another: (thing: Thing) => boolean) => void, sets: (leaf: Leaf) => boolean, aim: () => {aim?: number}}} given
 *   `clock` is the page's, seconds; `set` makes things as a leaf says that only says how they are, and `sets` says whether one does; `aim` is the hour the picture is still on
 *   its way to, if any
 * @returns {import('./processes.js').Kind}
 */
export function createScorePlayer({ kinds, clock: page, current, set, sets, aim }) {
  const needsOf = (/** @type {Leaf} */ leaf) =>
    kindOf(leaf) === MOMENT ? [/** @type {Thing} */ ('hour')] : (kinds[kindOf(leaf)]?.needs ?? []);
  return {
    needs: [],
    uses: [],
    begin(of, _view, gaze, with_) {
      const { time, say, another } = with_;
      const score = /** @type {Leaf} */ ({ score: of });
      const clock = clockOf(score, lengthOf);
      const leaves = leavesOf(score);
      const silent = (/** @type {Leaf} */ leaf) => kindOf(leaf) === 'silence';
      for (const leaf of leaves)
        if (!sets(leaf) && !kinds[kindOf(leaf)])
          throw new Error(`Nothing here plays "${leaf.name ?? kindOf(leaf)}", a part of a score.`);
      const needs = [...new Set(leaves.flatMap(needsOf))];
      const uses = [...new Set(leaves.flatMap((leaf) => kinds[kindOf(leaf)]?.uses ?? []))].filter(
        (thing) => !needs.includes(thing),
      );
      /** things another has taken, and leaves out of sight */
      const lost = new Set();
      const unseen = new Set();
      const free = (/** @type {Leaf} */ leaf) => !needsOf(leaf).some((thing) => lost.has(thing));
      /** Whether a leaf may still come to something. */
      const plays = (/** @type {Leaf} */ leaf) => !silent(leaf) && !unseen.has(leaf) && free(leaf);
      /** One going on: `until`, by its own time, is when what goes on beside others is to end; it keeps that hour, however late the page
       * comes to it. `gaze`: where it would look, till it has.
       * @typedef {{part: import('./score.js').Part, kind: string, playing: Playing, let: boolean, time: ReturnType<typeof createTime>, until: number,
       *   gaze: import('./processes.js').Gaze | null}} On */
      let on = /** @type {On[]} */ ([]);
      let coming = /** @type {import('./score.js').Part[]} */ ([]);
      let told = 0; // the score's time up to which its clock has been asked
      let stopped = false;
      /** where one looks as the parts of a step begin: at first as the score was begun from */
      let looks = gaze;
      let looked = false;
      let reached = 0; // the time all that was due by has begun
      /** Let one go: what is still to go of it goes on, though the score is paused. */
      const let_ = (/** @type {On} */ one) => {
        if (one.let) return;
        one.let = true;
        one.time.resume();
        one.playing.stop();
      };
      /** when the last written view began: what begins with it does not turn the gaze from it */
      let viewed = -1;
      /** @param {import('./processes.js').Gaze} to */
      function look(to) {
        with_.lead(to, !looked);
        looked = true;
        looks = to;
      }
      /** Begin a part, unless its time has gone. @param {import('./score.js').Part} part @returns {'missed' | undefined} */
      function begin(part) {
        const { leaf, began, ends } = part;
        const now = time.now();
        const kind = kindOf(leaf);
        if (!free(leaf)) return undefined;
        if (sets(leaf)) {
          const { view } = /** @type {any} */ (leaf);
          if (!view) {
            set(leaf, another);
            return undefined;
          }
          look({ yaw: view.pan, pitch: view.tilt, fov: view.fov });
          viewed = began;
          return undefined;
        }
        const beside = lengthOf(leaf) === 'beside';
        // (a passing whose time went by unseen has still moved the hour)
        if (!beside && (ends === null ? now - began > LATE : ends <= now)) {
          return silent(leaf) ? undefined : 'missed';
        }
        for (const one of on)
          if (beside && one.kind === kind && !one.let) {
            one.until = Math.min(one.until, began - one.part.began);
            let_(one);
          }
        const own = createTime(page);
        const one = /** @type {On} */ ({
          ...{ part, kind, let: false, time: own, gaze: null },
          until: beside && ends !== null ? ends - began : Infinity,
        });
        const since = now - began;
        const playing = /** @type {import('./processes.js').Kind} */ (kinds[kind]).begin(
          leaf[kind],
          { ...current(), ...aim() },
          { yaw: looks.yaw, pitch: looks.pitch, fov: looks.fov },
          { ...with_, time: { ...own, now: () => Math.min(one.until, own.now() + since) } },
        );
        if ('hidden' in playing) {
          say(playing.hidden);
          unseen.add(leaf);
          return undefined;
        }
        unseen.delete(leaf);
        if (playing.passed) say(playing.passed);
        one.playing = playing;
        one.gaze = playing.gaze ?? null;
        on.push(one);
        return undefined;
      }
      function step() {
        const now = time.now();
        if (stopped || time.paused()) return;
        const until = now + AHEAD;
        if (until > told) coming.push(...clock.between(told, until));
        told = Math.max(told, until);
        const due = coming.filter(({ leaf, began }) => began <= now || kinds[kindOf(leaf)]?.ahead);
        coming = coming.filter((part) => !due.includes(part));
        const old = [...on];
        if (reached > 0) looks = current();
        const missed = due.filter((part) => begin(part) === 'missed').length;
        for (const one of on) if (one.until <= now - one.part.began) let_(one);
        for (const one of old) one.playing.step?.();
        // (one begun ahead is looked at when it comes)
        for (const one of on) {
          if (!one.gaze || one.part.began > now) continue;
          if (one.part.began !== viewed) look(one.gaze);
          one.gaze = null;
        }
        if (missed) say(`${missed} of a score's parts went by unplayed while the page was out of sight.`);
        reached = now;
      }
      const goesOn = () => clock.left(reached).some(plays) || coming.some(({ leaf }) => plays(leaf));
      /** whether it is over: its length is, or nothing is left of it but what passes as silence */
      const over = () => stopped || reached >= clock.length || ((lost.size > 0 || unseen.size > 0) && !goesOn());
      const shown = () => on.findLast(({ part, let: gone }) => !gone && part.began <= time.now());
      return {
        ...{ needs, uses, step },
        controls: [...new Set(leaves.flatMap((leaf) => kinds[kindOf(leaf)]?.controls ?? []))],
        moving() {
          on = on.filter(({ playing }) => playing.moving());
          return on.length > 0 || !over();
        },
        stop() {
          stopped = true;
          coming = [];
          for (const one of on) let_(one);
        },
        end() {
          stopped = true;
          coming = [];
          const ending = on;
          on = [];
          const errors = [];
          for (const { playing } of ending)
            try {
              playing.end();
            } catch (error) {
              errors.push(error); // (the rest end too; all are told below)
            }
          if (errors.length)
            throw errors.length === 1 ? errors[0] : new AggregateError(errors, 'Parts of a score failed to end');
        },
        pause() {
          for (const one of on)
            if (!one.let) {
              one.time.pause();
              one.playing.pause?.();
            }
        },
        resume() {
          for (const one of on)
            if (!one.let) {
              one.time.resume();
              one.playing.resume?.();
            }
        },
        lost(thing) {
          lost.add(thing);
          for (const one of on) if (needsOf(one.part.leaf).includes(thing)) let_(one);
          return goesOn() || on.some((one) => !one.let);
        },
        stage: () => on.map(({ playing }) => playing.stage?.()).findLast(Boolean) ?? null,
        find: (...at) => on.some(({ playing }) => playing.find?.(...at)),
        progress() {
          const one = shown();
          if (!one) return '';
          return [one.part.leaf.name, one.playing.progress?.()].filter(Boolean).join(', ');
        },
      };
    },
  };
}
