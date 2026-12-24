// @ts-check

/** @typedef {ReturnType<typeof createTime>} Time */

/**
 * A time of something's own, in seconds, which can be paused: it goes on with `clock` (seconds), and never back, as when a
 * measurement holds the clock at an earlier time.
 * @param {() => number} clock
 */
export function createTime(clock) {
  let elapsed = 0;
  let last = clock();
  let paused = false;
  const now = () => {
    const at = clock();
    if (!paused) elapsed += Math.max(0, at - last);
    last = at;
    return elapsed;
  };
  return {
    now,
    pause() {
      now();
      paused = true;
    },
    resume() {
      now();
      paused = false;
    },
    paused: () => paused,
  };
}
