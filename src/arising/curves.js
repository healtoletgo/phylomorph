// @ts-check
// How things ease from one state to another, wherever the page does it (WGSL has its own smoothstep).

/** 0 before `from`, 1 past `to`, and between them slow at both ends @param {number} from @param {number} to @param {number} x */
export const smooth = (from, to, x) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** the same from 0 to 1 @param {number} x */
export const ease = (x) => smooth(0, 1, x);
