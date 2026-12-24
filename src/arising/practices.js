// The practices: what has a length and is taken part in, the breathing, the walking, the attending, the bell and
// one thing becoming another. One goes on at a time, so to start one lets the others go.
import { createWords } from './breathing-words.js';

/** `turn` turns the gaze to { yaw, pitch, fov }, and `lead` does it again and again, for as long as no one else moves it; `seeds` are the layers whose leaves start a practice. */
export function createPractices({ breathing, becoming, walking, attending, bell, seeds, current, turn, lead }) {
  const all = [breathing, becoming, walking, attending, bell];
  const others = (/** @type {unknown} */ one) => {
    for (const other of all) if (other !== one) letGo(other);
  };
  // (what is let go has a second or two still to go, so its time goes on)
  const letGo = (/** @type {typeof all[number]} */ one) => {
    one.resume();
    return one.letGo();
  };
  /** The drop hangs over the land where one looks, so the gaze comes level, and wide enough for the circle. */
  function breathe(of, { yaw, pitch, fov }, seed) {
    const gaze = { yaw, pitch: Math.min(12, Math.max(4, pitch)), fov: Math.max(45, fov) };
    others(breathing);
    breathing.resume();
    breathing.start(of, gaze, seed.home());
    turn(gaze);
  }
  const { tell, say, speak } = createWords({
    ...{ breathing, attending, leaves: seeds.flatMap((seed) => seed.leaves.map((leaf) => ({ leaf, seed }))) },
    begin: (of, seed) => breathe(of, current(), seed),
    letGo: () => letGo(breathing),
  });
  return {
    breathe,
    /** Begin the practice a leaf gives. Whether it began: what is out of sight cannot, and the page says so. `unpin` clears
     * the selection, whose light the attending and the bell take. */
    begin(leaf, gaze, unpin, seed) {
      const [one, of] = /** @type {[any, any]} */ (
        [
          [becoming, leaf.becoming],
          [walking, leaf.walking],
          [bell, leaf.bell],
          [attending, leaf.attending],
        ].find(([, given]) => given)
      );
      const begun = one.start(of, current(), gaze, { lead, say, home: seed.home });
      const note = 'hidden' in begun ? begun.hidden : begun.passed;
      if (note) say(note);
      if ('hidden' in begun) return false;
      one.resume();
      if (begun.says) speak(begun.says);
      others(one);
      // (one light: whichever of them had it lets it go)
      if (one === attending) bell.yield();
      if (one === bell) attending.yield();
      if (one === attending || one === bell) unpin();
      if (one === attending) lead(begun.gaze, true);
      else turn(begun.gaze);
      return true;
    },
    /** Let the one going on go early. Whether there was one. */
    letGo: () => all.map(letGo).includes(true),
    /** Hold what goes on where it is, and let it go on again. */
    pause() {
      for (const one of all) one.pause();
    },
    resume() {
      for (const one of all) one.resume();
    },
    /** A press at a place of the picture (pixels): whether it was on one, and let it go. */
    press(width, height, x, y, finger) {
      const on = all.find((one) => one.find(current(), width, height, x, y, finger));
      return on ? letGo(on) : false;
    },
    tell,
    say,
  };
}
