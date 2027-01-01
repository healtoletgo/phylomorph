// @ts-check
// Where the ground or the water hides the foot of what stands there, as the Eye sees it: the curve of a hill before it, and what it is sunk in.
// (The land's sheets hide only what is behind a whole sheet: painting-cut.js.)

/** places across a rock at which it is asked how high the ground before it comes */
export const ACROSS = 32;
/** from one look outward to the next, times as far */
const FURTHER = 1.025;
/** ms of looking before the page has a turn */
const SLICE = 8;

/** How high the ground comes before a form, on the sheet that it is laid flat on: metres over its foot.
 * @param {import('./ground.js').Ground} ground @param {number[]} foot from the Eye: east, up, north
 * @param {number} aside metres to the right of its middle @param {number} ahead how far off the form is there, metres */
export function coveredTo(ground, [x, y, north], aside, ahead) {
  const far = Math.hypot(x, north);
  const [east, on] = [(x + (north * aside) / far) / far, (north - (x * aside) / far) / far];
  let most = -Infinity;
  const look = (/** @type {number} */ r) => {
    most = Math.max(most, (ground.surface(east * r, on * r) - ground.eye) / r);
  };
  for (let r = 0.4; r < ahead; r *= FURTHER) look(r);
  look(ahead);
  return most * far - y;
}

/** The line along which the ground covers a rock. Its picture says how far off the rock is at each pixel: the ground hides what is
 * farther than where one's look first meets it. @param {import('./ground.js').Ground} ground
 * @param {{foot: number[], half: number, tall: number}} card @param {Uint8Array} picture @param {number} side */
function lineBefore(ground, { foot, half, tall }, picture, side) {
  const far = Math.hypot(foot[0], foot[2]);
  const asideOf = (/** @type {number} */ i) => ((i + 0.5) / ACROSS - 0.5) * 2 * half;
  /** how far off the rock is where it comes out of the ground, or 0 where there is none of it */
  const meets = Array.from({ length: ACROSS }, (_, i) => {
    const column = Math.floor(((i + 0.5) / ACROSS) * side);
    let ahead = 0;
    for (let row = side - 1; row >= 0; row--) {
      const there = picture[4 * (row * side + column) + 3];
      if (there < 128) continue;
      ahead = far + ((there - 130) / 125 - 0.5) * 2 * half;
      if ((1 - (row + 0.5) / side) * tall > coveredTo(ground, foot, asideOf(i), ahead)) break;
    }
    return ahead;
  });
  return meets.map((own, i) => {
    let ahead = own;
    // (past its sides, as at the nearest place that has some of it)
    for (let o = 1; ahead === 0 && o < ACROSS; o++) ahead = Math.max(meets[i - o] ?? 0, meets[i + o] ?? 0);
    return coveredTo(ground, foot, asideOf(i), ahead > 0 ? ahead : far);
  });
}

/** The lines of all these rocks, a few milliseconds at a time; null: it went stale. @param {import('./ground.js').Ground} ground
 * @param {{foot: number[], half: number, tall: number}[]} cards @param {Uint8Array[]} pictures @param {number} side
 * @param {() => boolean} stale */
export async function linesBefore(ground, cards, pictures, side, stale) {
  const out = [];
  let began = performance.now();
  for (const [k, card] of cards.entries()) {
    out.push(lineBefore(ground, card, pictures[k], side));
    if (performance.now() - began < SLICE) continue;
    await new Promise((go) => setTimeout(go));
    if (stale()) return null;
    began = performance.now();
  }
  return out;
}
