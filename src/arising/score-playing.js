// @ts-check
// A score being played: its parts begun when they are due, each by what plays its kind, as one process (meta/design/processes.md, A
// score). A part whose thing has been taken, or that is out of sight, passes as silence.
import { kindOf, lengthOf } from './lengths.js';
import { happened } from './messages.js';
import { poseThing } from './owners.js';
import { clockOf } from './score.js';
import { createTime } from './time.js';

/** @typedef {import('./owners.js').Thing} Thing
 * @typedef {import('./score.js').Leaf} Leaf
 * @typedef {import('./processes.js').Playing} Playing
 * @typedef {import('./score.js').Part} Part */

/** seconds ahead that a part which sounds ahead is begun, so that a page out of sight, whose timers are slow, still rings on time */
const AHEAD = 90;
/** seconds a part with no length may be late and still begin: past that its moment has gone */
const LATE = 2;
/** The most old changes one step can apply before giving the page a chance to draw. */
const CATCH_UP = 512;
/** What a leaf takes of what there is one of, when it only gives values. @param {any} change @returns {Thing[]} */
const takenBy = ({ hour, date, poses = {} }) => [
  ...(hour === undefined && !date ? [] : [/** @type {Thing} */ ('hour')]),
  ...Object.keys(poses).map((who) => poseThing(Number(who))),
];

/** The leaves of a score that are no score. @param {Leaf} leaf @returns {Leaf[]} */
const leavesOf = (leaf) => (leaf.score ? leaf.score.contents.flatMap(leavesOf) : [leaf]);

const silent = (/** @type {Leaf} */ leaf) => kindOf(leaf) === 'silence';

/** a seed for one playing: none is as another was */
const anew = () => Math.floor(Math.random() * 2 ** 32);
/** How far it is, in a few words: the pose given last, while nothing else is on; or the last part that has something to say, and a
 * silence only when no other has. @param {{part: Part, playing: Playing}[]} on @param {string} given */
function progressOf(on, given) {
  const last = on.at(-1);
  if (given && (!last || silent(last.part.leaf))) return given;
  const quiet = on.filter(({ part }) => silent(part.leaf));
  const told = (/** @type {{part: Part, playing: Playing}} */ { part, playing }) =>
    [part.leaf.name, playing.progress?.()].filter(Boolean).join(', ');
  return [...quiet, ...on.filter((one) => !quiet.includes(one))].map(told).findLast(Boolean) ?? '';
}
/** Seconds a change has still to come in, begun so late; nothing when it says no duration. @param {any} leaf @param {number} late */
const stillTo = ({ duration }, late) => (duration === undefined ? undefined : Math.max(0.001, duration - late));

/** @param {Leaf[]} leaves @param {(leaf: Leaf) => boolean} can */
function validateParts(leaves, can) {
  for (const leaf of leaves)
    if (!can(leaf)) throw new Error(`Nothing here plays "${leaf.name ?? kindOf(leaf)}", a part of a score.`);
}

/** End them all, though one fails; what failed is told after. @param {{playing: Playing}[]} ending */
function endAll(ending) {
  const errors = [];
  for (const { playing } of ending)
    try {
      playing.end();
    } catch (error) {
      errors.push(error); // (the rest end too; all are told below)
    }
  if (errors.length)
    throw errors.length === 1 ? errors[0] : new AggregateError(errors, 'Parts of a score failed to end');
}

/** Read a clock stream in batches. Only the iterator and its time range survive an update.
 * @param {ReturnType<ReturnType<typeof clockOf>['select']>} read */
function createCursor(read) {
  let told = 0;
  /** @type {ReturnType<typeof read> | null} */
  let pending = null;
  return {
    pending: () => pending !== null,
    /** @param {number} until @param {number} before @param {number} budget
     * @param {(part: Part) => 'missed' | undefined} begin */
    step(until, before, budget, begin) {
      let missed = 0;
      let work = 0;
      while (work < budget) {
        if (!pending) {
          if (until <= told) break;
          pending = read(told, until, before);
          told = until;
        }
        const next = pending.next();
        if (next.done) {
          pending = null;
          continue;
        }
        work++;
        if (typeof next.value === 'number') missed += next.value;
        else if (begin(next.value) === 'missed') missed++;
      }
      return { missed, work };
    },
  };
}

/** When a part ends, seconds after it begins, and what of its kind comes next. @param {Part} part @param {Part | null} next */
const lasting = ({ began, ends }, next) => ({
  until: Math.min(ends ?? Infinity, next?.began ?? Infinity) - began,
  ...(next && { next: next.leaf }),
});
/** What the leaves of a score take, by their kinds. @param {Record<string, import('./processes.js').Kind>} kinds */
function takingBy(kinds) {
  const needsOf = (/** @type {any} */ leaf) =>
    leaf.change ? takenBy(leaf.change) : (kinds[kindOf(leaf)]?.needs ?? []);
  const usesOf = (/** @type {any} */ leaf) =>
    ['pan', 'tilt', 'fov'].some((one) => one in (leaf.change ?? {}))
      ? [/** @type {Thing} */ ('view')]
      : (kinds[kindOf(leaf)]?.uses ?? []);
  return {
    ...{ needsOf, usesOf },
    ahead: (/** @type {Leaf} */ leaf) => Boolean(kinds[kindOf(leaf)]?.ahead),
    /** Whether another part that is on needs the light, which this one only uses: then it neither lights nor turns the view (a bell,
     * while attention rests). @param {{part: Part}} one @param {{part: Part, let: boolean}[]} on @param {number} now */
    outshone: ({ part: { leaf } }, on, now) =>
      usesOf(leaf).includes('light') &&
      on.some((other) => !other.let && other.part.began <= now && needsOf(other.part.leaf).includes('light')),
  };
}

/**
 * What plays a `score`.
 * @param {{kinds: Record<string, import('./processes.js').Kind>, clock: () => number, current: () => any,
 *   seed?: () => number, set: (values: any, another: (thing: Thing) => boolean, seconds?: number) => void}} given
 *   `clock` is the page's, seconds; `current` gives the authored state; `set` gives the scene other values; `seed` is one
 *   playing's own, which what it draws by chance comes from
 * @returns {import('./processes.js').Kind}
 */
export function createScorePlayer({ kinds, clock: page, current, set, seed = anew }) {
  const { ahead, needsOf, usesOf, outshone } = takingBy(kinds);
  return {
    needs: [],
    uses: [],
    begin(of, _state, view, with_) {
      const { time, say, another } = with_;
      const score = /** @type {Leaf} */ ({ score: of });
      const clock = clockOf(score, lengthOf, seed());
      for (const note of clock.notes) happened(note);
      const leaves = leavesOf(score);
      validateParts(leaves, (leaf) => Boolean(leaf['change'] || kinds[kindOf(leaf)]));
      const needs = [...new Set(leaves.flatMap(needsOf))];
      const uses = [...new Set(leaves.flatMap(usesOf))].filter((thing) => !needs.includes(thing));
      /** things another has taken, and leaves out of sight */
      const lost = new Set();
      const unseen = new Set();
      const free = (/** @type {Leaf} */ leaf) => !needsOf(leaf).some((thing) => lost.has(thing));
      /** Whether a leaf may still come to something. */
      const plays = (/** @type {Leaf} */ leaf) => !silent(leaf) && !unseen.has(leaf) && free(leaf);
      /** One going on: `until`, by its own time, is when what goes on beside others is to end; it keeps that hour, however late the page
       * comes to it. `view`: where it would look, till it has.
       * @typedef {{part: import('./score.js').Part, kind: string, playing: Playing, let: boolean, time: ReturnType<typeof createTime>, until: number,
       *   view: import('./processes.js').View | null}} On */
      let on = /** @type {On[]} */ ([]);
      const count = (/** @type {Leaf} */ leaf) =>
        leaf['change'] || lengthOf(leaf) === 'beside' ? undefined : Number(free(leaf) && !silent(leaf));
      const due = createCursor(clock.select((leaf) => !ahead(leaf), count));
      const sounds = createCursor(clock.select(ahead, count));
      const dueLate = leaves.some((leaf) => !ahead(leaf) && lengthOf(leaf) === 0) ? LATE : 0;
      let stopped = false;
      /** the pose it gave someone last: what a silence after it is for */
      let given = '';
      /** where one looks as the parts of a step begin: at first as the score was begun from */
      let looks = view;
      /** where the score last said to look; at first, as it was begun from */
      let written = view;
      let reached = 0; // the time all that was due by has begun
      let boundary = Infinity; // while applying a leaf, a passing is read at that leaf's time
      /** Let one go: what is still to go of it goes on, though the score is paused. */
      const let_ = (/** @type {On} */ one, finished = false) => {
        if (one.let) return;
        one.let = true;
        one.time.resume();
        (finished ? (one.playing.finish ?? one.playing.stop) : one.playing.stop)();
      };
      const expire = (/** @type {number} */ at) => {
        for (const one of on) if (one.until <= at - one.part.began) let_(one, true);
      };
      /** when the last written view began: what begins with it does not turn the view from it */
      let viewed = -1;
      /** whether that view has a duration: from then on only the score's own views turn the eye */
      let held = false;
      /** @param {import('./processes.js').View} to @param {number} [seconds] */
      function look(to, seconds) {
        with_.lead(to, seconds);
        looks = to;
      }
      /** Begin a part, unless its time has gone. @param {import('./score.js').Part} part @returns {'missed' | undefined} */
      function begin(part) {
        const { leaf, began, ends } = part;
        const now = time.now();
        const kind = kindOf(leaf);
        if (!free(leaf)) return undefined;
        if (leaf['change']) {
          const { pan, tilt, fov, ...to } = /** @type {any} */ (leaf['change']);
          const seconds = stillTo(leaf, now - began);
          if (Object.keys(to).length) set(to, (thing) => lost.has(thing) || another(thing), seconds);
          given = Object.values(to.poses ?? {}).at(-1) ?? given;
          if (!usesOf(leaf).length) return undefined;
          look({ pan: pan ?? looks.pan, tilt: tilt ?? looks.tilt, fov: fov ?? looks.fov }, seconds);
          written = looks;
          viewed = began;
          held = seconds !== undefined;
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
            let_(one, true);
          }
        const own = createTime(page);
        const one = /** @type {On} */ ({
          ...{ part, kind, let: false, time: own, view: null },
          until: beside && ends !== null ? ends - began : Infinity,
        });
        const since = now - began;
        const state = current();
        boundary = Infinity;
        const playing = /** @type {import('./processes.js').Kind} */ (kinds[kind]).begin(
          leaf[kind],
          state,
          { pan: looks.pan, tilt: looks.tilt, fov: looks.fov },
          {
            ...{ ...with_, written, lit: () => with_.lit() && !outshone(one, on, time.now()) },
            ...lasting(part, beside ? clock.next(part) : null),
            time: {
              ...own,
              now: () => Math.min(kinds[kind]?.rings ? Infinity : one.until, own.now() + since, boundary - began),
            },
          },
        );
        if ('hidden' in playing) {
          say(playing.hidden);
          unseen.add(leaf);
          return undefined;
        }
        unseen.delete(leaf);
        if (playing.passed) say(playing.passed);
        one.playing = playing;
        one.view = playing.view ?? null;
        on.push(one);
        return undefined;
      }
      function step() {
        const now = time.now();
        if (stopped || time.paused()) return;
        const old = [...on];
        if (reached > 0 && !due.pending()) looks = current();
        const currentParts = due.step(clock.after(now), now - dueLate, CATCH_UP, (part) => {
          boundary = part.began;
          try {
            expire(boundary);
            return begin(part);
          } finally {
            boundary = Infinity;
          }
        });
        const missed =
          currentParts.missed + sounds.step(now + AHEAD, now - LATE, CATCH_UP - currentParts.work, begin).missed;
        if (missed) say(`${missed} of a score's parts went by unplayed while the page was out of sight.`);
        if (due.pending()) return;
        expire(now);
        for (const one of old) one.playing.step?.();
        // (one begun ahead is looked at when it comes)
        for (const one of on) {
          if (!one.view || one.part.began > now) continue;
          if (!held && one.part.began !== viewed && !outshone(one, on, time.now())) look(one.view);
          one.view = null;
        }
        reached = now;
      }
      const goesOn = () => due.pending() || sounds.pending() || clock.left(reached).some(plays);
      /** whether it is over: its length is, or nothing is left of it but what passes as silence */
      const over = () =>
        stopped ||
        (!due.pending() && !sounds.pending() && reached >= clock.length) ||
        ((lost.size > 0 || unseen.size > 0) && !goesOn());
      return {
        ...{ needs, uses, step },
        controls: [...new Set(leaves.flatMap((leaf) => kinds[kindOf(leaf)]?.controls ?? []))],
        moving() {
          on = on.filter(({ playing }) => playing.moving());
          return on.length > 0 || !over();
        },
        stop() {
          stopped = true;
          for (const one of on) let_(one);
        },
        end() {
          stopped = true;
          endAll(on.splice(0));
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
          return goesOn() || on.some((one) => !one.let && !silent(one.part.leaf));
        },
        stage: () => on.map(({ playing }) => playing.stage?.()).findLast(Boolean) ?? null,
        find: (...at) => on.some(({ playing }) => playing.find?.(...at)),
        progress: () =>
          progressOf(
            on.filter(({ part, let: gone }) => !gone && part.began <= time.now()),
            given,
          ),
      };
    },
  };
}
