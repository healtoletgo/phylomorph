// @ts-check
// All that goes on in a scene: the processes, what they say, and their rows in Messages; and the motions of the view that a press
// begins. Every scene has them; what may be begun grows as what stands in it is made (choices.js).
import { createWords } from './breathing-words.js';
import { createMotion } from './motion.js';
import { createPassing } from './passing.js';
import { createRows } from './process-rows.js';
import { createProcesses } from './processes.js';

/** seconds a turn of the gaze takes for something that begins */
const TURN = 2.5;

/**
 * @param {{owners: ReturnType<typeof import('./owners.js').createOwners>, clock: () => number, rows: HTMLElement,
 *   current: () => any, change: (patch: any) => unknown, still: () => boolean, busy: () => boolean, unpin: () => void,
 *   fail: (error: unknown, action: string) => void, told: () => void}} given `still` says that nothing may move by itself; `told` is
 *   called again and again, as what goes on is shown
 */
export function createPlay({ owners, clock, rows, current, change, still, busy, unpin, fail, told }) {
  const motion = createMotion({
    current,
    change,
    hour: { take: () => owners.act('hour'), taken: () => owners.taken('hour') },
    still,
    busy,
  });
  const words = createWords(() => processes);
  const passing = createPassing();
  /** @type {Record<string, import('./processes.js').Kind>} */
  const kinds = { passing };
  const processes = createProcesses({
    ...{ kinds, clock, owners, current, unpin, fail, say: words.say, speak: words.speak },
    turn: (gaze) => motion.glide(gaze, TURN),
    lead: (gaze, first) => motion.turn(gaze, TURN, first),
  });
  const shown = createRows(rows, processes);
  /** the day's passing, unless it is ending */
  const day = () => processes.going().findLast(({ kind, stopped }) => kind === 'passing' && !stopped) ?? null;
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
  window.setInterval(update, 120);
  return {
    ...{ motion, words, processes, passing, pass, update },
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
