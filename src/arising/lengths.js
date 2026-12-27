// @ts-check
// How long each thing a score plays lasts, by what is written of it (meta/design/processes.md, Time). The layers that show them
// take their own times from here, and the build plays every score of a scene against it, so one that cannot be played is
// refused there.

/** a breathing's drop: seconds it takes to come, and to go home */
export const DROP = { comes: 3, home: 2.6 };
/** a becoming's drops: to go out, and again to come home; to stay; for words to be read, or a thing to be seen, before they leave; and to grow where they
 * start, when nothing in the world gives them */
export const DROPS = { out: 4, stay: 8, read: 2.6, grows: 0.6 };
const GROWN = ['stars', 'flowers', 'circle'];

/** @typedef {import('./score.js').Leaf} Leaf */
/** by its kind: seconds, `beside` for what has no end of its own and goes on beside what comes after it, two seconds between which it is drawn, or `fill` for what takes the time
 * that is left @type {Record<string, 'beside' | ((of: any, leaf: any) => number | readonly [number, number] | 'fill')>} */
const LASTS = {
  passing: 'beside',
  breath: 'beside',
  heart: 'beside',
  silence: ({ duration }) => duration,
  words: ({ duration }) => duration,
  // (none, unless it is given one: what only sets how things are holds nothing up)
  change: (_, { duration = 0 }) => duration,
  // (the last breath's circle is whole for one more, and gathers on a breath out)
  breathing: ({ count, inhale, exhale }) => DROP.comes + (count + 1) * (inhale + exhale) + exhale + DROP.home,
  attending: ({ on, breaths, inhale, exhale }) => on.length * breaths * (inhale + exhale),
  walking: ({ count, interval }) => count * interval,
  becoming: (of) => of.duration ?? becomes(of),
};
/** seconds a becoming takes when nothing says how long @param {{from: any}} of */
export function becomes({ from }) {
  const grows = from.words !== undefined || from.shown !== undefined;
  // (a person is looked at first too, and leaves as their drops go)
  const waits = grows || from.person !== undefined;
  return 2 * DROPS.out + DROPS.stay + (waits ? DROPS.read : 0) + (grows || GROWN.includes(from) ? DROPS.grows : 0);
}

/** which kind a leaf is: the one word on it beside its name @param {Leaf} leaf */
export const kindOf = (leaf) => Object.keys(leaf).find((key) => key !== 'name') ?? '';
/** @param {Leaf} leaf @returns {number | readonly [number, number] | 'beside' | 'fill'} */
export function lengthOf(leaf) {
  const lasts = LASTS[kindOf(leaf)];
  // (a bell's stroke holds nothing up)
  if (lasts === undefined || lasts === 'beside') return lasts ?? 0;
  return lasts(leaf[kindOf(leaf)], leaf);
}
