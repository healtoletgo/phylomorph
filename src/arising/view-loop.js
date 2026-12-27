// @ts-check
// The views as one loop, for the slider that goes along them (eye.js): each next to those it is nearest to, so that going
// from one end to the other turns the eye once round and never to and fro.
import { wrap } from './lens.js';

/** @typedef {{pan: number, tilt: number, fov: number}} Look @typedef {Look & {name: string, body?: number}} Place */

const RAD = Math.PI / 180;
/** degrees of turning that a lens twice as wide counts for */
const WIDER = 6;
/** how far one bearing is round from another, by the shorter way, degrees */
const round = (/** @type {number} */ from, /** @type {number} */ to) => wrap(to - from + 180, 360) - 180;

/** How far one view is from another, degrees. @param {Look} a @param {Look} b */
export function apart(a, b) {
  const cos =
    Math.sin(a.tilt * RAD) * Math.sin(b.tilt * RAD) +
    Math.cos(a.tilt * RAD) * Math.cos(b.tilt * RAD) * Math.cos(round(a.pan, b.pan) * RAD);
  return Math.acos(Math.max(-1, Math.min(1, cos))) / RAD + WIDER * Math.abs(Math.log2(a.fov / b.fov));
}

/** The views in the order of the shortest loop through them: round by bearing, and then every stretch turned about, and every
 * view moved, that makes it shorter. It goes round to the right, from the first written. @param {readonly Place[]} views @returns {Place[]} */
export function looped(views) {
  let loop = [...views].sort((a, b) => a.pan - b.pan);
  const longOf = (/** @type {Place[]} */ of) =>
    of.reduce((sum, one, i) => sum + apart(one, /** @type {Place} */ (of[(i + 1) % of.length])), 0);
  let long = longOf(loop);
  const better = (/** @type {Place[]} */ other) => {
    const its = longOf(other);
    if (its > long - 1e-6) return false;
    [loop, long] = [other, its];
    return true;
  };
  for (let shorter = true; shorter; ) {
    shorter = false;
    for (let i = 0; i < loop.length; i++)
      for (let j = 0; j < loop.length; j++) {
        if (i < j)
          shorter = better([...loop.slice(0, i), ...loop.slice(i, j + 1).reverse(), ...loop.slice(j + 1)]) || shorter;
        const [one, rest] = [/** @type {Place} */ (loop[i]), loop.toSpliced(i, 1)];
        shorter = better(rest.toSpliced(j, 0, one)) || shorter;
      }
  }
  // (on along the slider is to the right, as on the compass)
  const turns = loop.reduce(
    (sum, one, i) => sum + round(one.pan, /** @type {Place} */ (loop[(i + 1) % loop.length]).pan),
    0,
  );
  if (turns < 0) loop.reverse();
  const first = loop.findIndex((one) => one === views[0]);
  return [...loop.slice(first), ...loop.slice(0, first)];
}
/** The loop with one more in it, where it lengthens it least. @param {Place[]} loop @param {Place} one */
export function withOne(loop, one) {
  const longer = loop.map((a, i) => {
    const b = /** @type {Place} */ (loop[(i + 1) % loop.length]);
    return apart(a, one) + apart(one, b) - apart(a, b);
  });
  return loop.toSpliced(longer.indexOf(Math.min(...longer)) + 1, 0, one);
}
/** the number of the view nearest to where one looks @param {readonly Place[]} loop @param {Look} view */
export function nearest(loop, view) {
  const far = loop.map((one) => apart(one, view));
  return far.indexOf(Math.min(...far));
}
/** a view part of the way to another @param {Look} a @param {Look} b @param {number} share @returns {Look} */
export const between = (a, b, share) => ({
  pan: wrap(a.pan + round(a.pan, b.pan) * share, 360),
  tilt: a.tilt + (b.tilt - a.tilt) * share,
  fov: a.fov * (b.fov / a.fov) ** share,
});
/** where one looks at a place along the loop, in views from its first @param {readonly Place[]} loop @param {number} at */
export function along(loop, at) {
  const low = Math.floor(at);
  const [a, b] = [low, low + 1].map((i) => loop[wrap(i, loop.length)]);
  return between(/** @type {Place} */ (a), /** @type {Place} */ (b), at - low);
}
