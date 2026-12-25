// @ts-check
// All that goes on in a scene: the processes, what they say, and their rows in Messages; and the motions of the view that a press
// begins. Every scene has them; what may be begun grows as what stands in it is made (choices.js).
import { createWords } from './breathing-words.js';
import { kindOf } from './lengths.js';
import { message } from './messages.js';
import { createMotion } from './motion.js';
import { createPassing } from './passing.js';
import { createRows } from './process-rows.js';
import { createProcesses, isYours } from './processes.js';
import { createScorePlayer } from './score-playing.js';
import { createSilence } from './silence.js';
import { createStates } from './states.js';

/** @typedef {import('./score.js').Leaf} Leaf */
/** The parts of a leaf that something must play. @param {Leaf} leaf @returns {Leaf[]} */
const playedIn = (leaf) => {
  return leaf.score ? leaf.score.contents.flatMap(playedIn) : [leaf];
};

/** seconds a turn to a view takes for something that goes on */
const TURN = 2.5;

/**
 * @param {{owners: ReturnType<typeof import('./owners.js').createOwners>, clock: () => number, rows: HTMLElement,
 *   current: () => any, change: (patch: any) => unknown, move: (patch: any) => unknown,
 *   outOfSight: (v: any, index: number) => string | null,
 *   arrive: (day: import('./passing.js').Day) => void, still: () => boolean, busy: () => boolean, unpin: () => void,
 *   fail: (error: unknown, action: string) => void, told: () => void}} given `change` is a person's act, `move` only moves, and `arrive` is told the hour a passing ended at; `still` says that nothing may move by itself; `told` is
 *   called again and again, as what goes on is shown
 */
export function createPlay({
  outOfSight,
  owners,
  clock,
  rows,
  current,
  change,
  move,
  arrive,
  still,
  busy,
  unpin,
  fail,
  told,
}) {
  const motion = createMotion({
    current,
    change,
    hour: { take: () => owners.act('hour'), taken: () => owners.taken('hour') },
    view: { take: () => owners.act('view'), taken: () => owners.taken('view') },
    still,
    busy,
  });
  const words = createWords(() => processes);
  const states = createStates(motion, change, current, owners.act);
  const passing = createPassing(still, arrive, current);
  const authored = () => {
    const day = passing.reached();
    return { ...current(), ...(day ? { ...day, sun: null } : motion.day()) };
  };
  /** @type {Record<string, import('./processes.js').Kind>} */
  const kinds = {
    passing: {
      ...passing,
      begin(...args) {
        const playing = passing.begin(...args);
        motion.holdDay();
        return playing;
      },
    },
    silence: createSilence(),
  };
  kinds['score'] = createScorePlayer({
    ...{ kinds, clock, current: authored, sets: states.sets },
    // (the hour is the score's own to move: a passing of its own goes on from there, and only another's takes it, though the score end)
    set(leaf, another) {
      if (leaf.moment && passing.reached()) passing.set(leaf.moment);
      else states.set(leaf, { change: move, take() {}, taken: () => another('hour') });
    },
  });
  const processes = createProcesses({
    ...{ kinds, clock, owners, current: authored, unpin, fail, say: words.say, speak: words.speak },
    turn: (view, taken) => motion.glide(view, TURN, { change: move, take() {}, taken }),
  });
  const shown = createRows(rows, processes);
  /** what the day passes by, unless it is ending: a passing, or a score with one */
  const day = () =>
    passing.at() ? (processes.going().findLast((one) => !one.stopped && owners.has('hour', one)) ?? null) : null;
  /** Let the day pass at a rate, in place of any that passes. */
  function pass(/** @type {number} */ rate) {
    processes.begin({ name: 'Time passing', passing: { rate } }, current(), () => [0, 0, 0]);
    update();
  }
  function update() {
    words.tell();
    shown.update();
    told();
  }
  /** A leaf that gives moons tells it when none can be seen. @param {any} leaf */
  function moonless({ sky }) {
    const why = sky?.moons > 0 && outOfSight({ ...current(), moons: sky.moons }, 1);
    if (why) words.say(why);
  }
  /** Whether everything a leaf plays has something here that plays it. @param {Leaf} leaf */
  const can = (leaf) => playedIn(leaf).every((part) => states.sets(part) || kindOf(part) in kinds);
  window.setInterval(update, 120);
  return {
    ...{ motion, words, processes, passing, states, update, moonless },
    /** Begin a leaf from the page's own menu: a bell and a breathing begin at the nearest seed. @param {any} leaf @param {() => number[]} home
     * @param {{told?: boolean}} [how] @returns {string} why it did not begin, or nothing */
    begin(leaf, home, how) {
      const sets = states.sets(leaf);
      if (sets) states.set(leaf);
      moonless(leaf);
      const why = sets ? '' : processes.begin(leaf, current(), home, how);
      update();
      return why;
    },
    /** What the scene opens with being played. One that needs what is yours (the breath, the light) doesn't begin when nothing may move
     * or you have begun something; nor in a measurement, which is of the scene. The rest is the scene's own life.
     * @param {any[]} leaves @param {() => number[]} home @param {boolean} measured */
    open(leaves, home, measured) {
      const begun = processes.going().length > 0;
      for (const leaf of leaves) {
        const yours = playedIn(leaf).some((part) => kinds[kindOf(part)]?.needs.some(isYours));
        if (yours && measured) continue;
        const stays = still() ? 'movement is off' : begun ? 'something is being played already' : '';
        const why = (yours && stays) || (can(leaf) ? '' : 'nothing on this page plays it');
        if (why) message(`${leaf.name} did not begin as the scene opened: ${why}.`);
        else processes.begin(leaf, current(), home, { unasked: true });
      }
      update();
    },
    can,
    /** Whether the day passes: `null` with none, or whether it is paused. */
    day: () => day()?.time.paused() ?? null,
    /** The play button: begin the day's passing, or pause it, or let it go on. */
    toggleDay() {
      const one = day();
      if (!one) return pass(passing.last());
      if (one.time.paused()) processes.resume(one);
      else processes.pause(one);
      update();
    },
    /** What else can be begun, once it is made. @param {Record<string, import('./processes.js').Kind>} more */
    add: (more) => void Object.assign(kinds, more),
  };
}
