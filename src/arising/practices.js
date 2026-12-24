// The practices: what has a length and is taken part in, the breathing and one thing becoming another. One goes on at a
// time, so to start one lets the other go.
import { createWords } from './breathing-words.js';

/** `look` turns the gaze to { yaw, pitch, fov }; `seeds` are the layers whose leaves start a practice. */
export function createPractices({ breathing, becoming, seeds, current, look }) {
  const both = [breathing, becoming];
  /** The drop hangs over the land where one looks, so the gaze comes level, and wide enough for the circle. */
  function breathe(of, { yaw, pitch, fov }, seed) {
    const gaze = { yaw, pitch: Math.min(12, Math.max(4, pitch)), fov: Math.max(45, fov) };
    becoming.letGo();
    breathing.start(of, gaze, seed.home());
    look(gaze);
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
      breathing.letGo();
      look(begun.gaze);
      return true;
    },
    /** Let the one going on go early. Whether there was one. */
    letGo: () => both.map((one) => one.letGo()).includes(true),
    /** A press at a place of the picture (pixels): whether it was on one, and let it go. */
    press(width, height, x, y, finger) {
      const on = both.find((one) => one.find(current(), width, height, x, y, finger));
      return on?.letGo() ?? false;
    },
    tell,
  };
}
