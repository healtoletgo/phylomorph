// The practices: what has a length and is taken part in, the breathing, the walking and one thing becoming another. One
// goes on at a time, so to start one lets the others go.
import { createWords } from './breathing-words.js';

/** `turn` turns the gaze to { yaw, pitch, fov }; `seeds` are the layers whose leaves start a practice. */
export function createPractices({ breathing, becoming, walking, seeds, current, turn }) {
  const all = [breathing, becoming, walking];
  const others = (/** @type {unknown} */ one) => {
    for (const other of all) if (other !== one) other.letGo();
  };
  /** The drop hangs over the land where one looks, so the gaze comes level, and wide enough for the circle. */
  function breathe(of, { yaw, pitch, fov }, seed) {
    const gaze = { yaw, pitch: Math.min(12, Math.max(4, pitch)), fov: Math.max(45, fov) };
    others(breathing);
    breathing.start(of, gaze, seed.home());
    turn(gaze);
  }
  const { tell, say } = createWords({
    ...{ breathing, leaves: seeds.flatMap((seed) => seed.leaves.map((leaf) => ({ leaf, seed }))) },
    begin: (of, seed) => breathe(of, current(), seed),
  });
  return {
    breathe,
    /** Whether it began: what is out of sight cannot, and the page says so. */
    become(of, gaze) {
      const begun = becoming.start(of, current(), gaze);
      if ('hidden' in begun) {
        say(begun.hidden);
        return false;
      }
      others(becoming);
      turn(begun.gaze);
      return true;
    },
    /** Whether it began, as `become`. */
    walk(of, gaze) {
      const begun = walking.start(of, gaze);
      if ('hidden' in begun) {
        say(begun.hidden);
        return false;
      }
      others(walking);
      turn(begun.gaze);
      return true;
    },
    /** Let the one going on go early. Whether there was one. */
    letGo: () => all.map((one) => one.letGo()).includes(true),
    /** A press at a place of the picture (pixels): whether it was on one, and let it go. */
    press(width, height, x, y, finger) {
      const on = all.find((one) => one.find(current(), width, height, x, y, finger));
      return on?.letGo() ?? false;
    },
    tell,
    say,
  };
}
