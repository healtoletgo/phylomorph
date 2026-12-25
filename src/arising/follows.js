// @ts-check
// How a body comes to the pose it is given (meta/design/changes.md): on round its solved moves, at their own pace, to the next
// place with that pose, and stays there till it is given another. It never jumps, and never goes back.

/** seconds the solver rests in each pose: what a hand needs to settle, and a little more to stay in */
export const REST = 1.5;
/** how long before the end of that rest it stays */
const INSIDE = 0.1;

/**
 * @param {readonly string[]} round the poses in turn, the first the one it opens in
 * @param {readonly {long: number, from: number, route: boolean}[]} stretches the solved round's (playback.ts)
 */
export function createFollowing(round, stretches) {
  const long = stretches.reduce((sum, one) => sum + one.long, 0);
  /** when, in the round, it stays in each */
  const stays = /** @type {number[]} */ ([]);
  let ends = 0;
  for (const one of stretches) {
    ends += one.long;
    if (!one.route) stays[one.from] = ends - INSIDE;
  }
  if (stays.length !== round.length)
    throw new Error(`The solved round has ${stays.length} poses, and the person ${round.length}. Run npm run arising.`);
  const when = (/** @type {number} */ k) => Math.floor(k / round.length) * long + (stays[k % round.length] ?? 0);
  /** the place in the round it goes to, counted on from round to round, and how far it has come, seconds */
  let to = 0;
  let come = 0;
  return {
    /** Give it a pose. @param {string} pose */
    take(pose) {
      if (!round.includes(pose))
        throw new Error(`They have no way to the pose "${pose}". Theirs are ${[...new Set(round)].join(', ')}.`);
      while (round[to % round.length] !== pose) to++;
      // (whole rounds it is behind by are not gone through)
      while (to >= round.length && when(to - round.length) >= come) to -= round.length;
    },
    /** Go on for some seconds. @param {number} seconds */
    go(seconds) {
      come = Math.max(come, Math.min(come + seconds, when(to)));
    },
    /** seconds till it is there */
    behind: () => Math.max(0, when(to) - come),
    /** where it is in the round, seconds */
    at: () => come % long,
  };
}
