// @ts-check
// What a leaf that plays nothing does: it says how things are to be, and they come to it (meta/design/processes.md, a state).
import { kindOf } from './lengths.js';

/** seconds a turn to a view takes */
const TURN = 2.5;
/** seconds the day takes to run to another hour */
const RUN = 5;

/** @typedef {import('./motion.js').Hand} Hand */

/** whose pose there is one of @param {number} person @returns {import('./owners.js').Thing} */
export const poseThing = (person) => (person ? `pose of person ${person + 1}` : 'pose');

/** @param {ReturnType<typeof import('./motion.js').createMotion>} motion @param {(patch: any) => unknown} change
 * @param {() => any} current @param {(thing: import('./owners.js').Thing) => void} act what a person takes by it */
export function createStates({ glide, run, grow, weather }, change, current, act) {
  /** by the kind of leaf @type {Record<string, (of: any, hand?: Hand) => void>} */
  const states = {
    view: ({ pan, tilt, fov }) => glide({ pan, tilt, fov }, TURN),
    moment: (of, hand) => run(of, RUN, hand),
    growth: ({ grown }) => grow(grown),
    weather: (of) => weather(of),
    look: ({ style }) => void change({ look: style }),
    sky: ({ moons }) => void change({ moons }),
    change({ person, pose }, hand) {
      if (!hand) act(poseThing(person));
      const poses = [...current().poses];
      poses[person] = pose;
      (hand?.change ?? change)({ poses });
    },
    body: ({ layers }) => void change({ layers }),
  };
  return {
    /** Whether a leaf only says how things are. */
    sets: (/** @type {import('./score.js').Leaf} */ leaf) => kindOf(leaf) in states,
    /** Make them so; `hand` is whose act it is, when it is not a person's. @param {any} leaf @param {Hand} [hand] */
    set: (leaf, hand) => states[kindOf(leaf)]?.(leaf[kindOf(leaf)], hand),
  };
}
