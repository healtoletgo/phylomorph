// @ts-check
// Where there is room for a thing a line adds to the scene, before whoever says it, and how a thing that stands there is seen:
// what it stands in, what hides it, and which way to look for it.
import { project, wrap } from './lens.js';
import { widthOf } from './words.js';

/** @typedef {{x: number, z: number, width: number, height: number, is: string, of: any}} Body something that stands on
 *   the land; `is`: what it is called; `of`: itself, as its layer has it */
/** @typedef {{x: number, z: number, height: number}} Spot */

/** how many metres high it is asked to look, for each metre it is away: a metre at 15 */
const LOOKS = 1 / 15;
const far = (/** @type {{x: number, z: number}} */ { x, z }) => Math.hypot(x, z);
/** how wide a thing is, metres: a line's letters, or about as wide as it is high @param {string | null} text @param {number} height */
export const wideOf = (text, height) => (text === null ? 1 : widthOf(text)) * height;

/**
 * @param {{canvas: HTMLCanvasElement, land: () => import('./ground.js').Ground | null, leafAlong: (way: number[]) => number,
 *   bodies: () => Body[]}} scene
 */
export function createRoom({ canvas, land: landNow, leafAlong, bodies }) {
  function land() {
    const ground = landNow();
    if (!ground) throw new Error('Room: the land is not there yet. Ask ready() first.');
    return ground;
  }
  /** the ways from the Eye to its middle, its left and its right, metres @param {Spot} one @param {number} wide */
  function ends(one, wide) {
    const { x, z, height } = one;
    const ground = land();
    const up = ground.height(x, -z) - ground.eye + height / 2;
    const [rx, rz] = [-z / far(one), x / far(one)];
    return [0, -wide / 2, wide / 2].map(
      (side) => /** @type {[number, number, number]} */ ([x + rx * side, up, -(z + rz * side)]),
    );
  }
  /** Whether one would be seen across another. @param {Spot} one @param {number} wide @param {Body} other */
  function across(one, wide, other) {
    const [[a], [b]] = [ends(one, wide), ends(other, other.width)];
    const [m, n] = [far(one), far(other)];
    const turned = Math.acos(Math.min(1, (a[0] * b[0] + a[2] * b[2]) / (m * n)));
    const up = Math.abs(a[1] / m - b[1] / n);
    return turned < (wide / m + other.width / n) / 2 && up < (one.height / m + other.height / n) / 2;
  }
  /** Whether it stands in another: a line as wide as it is, across the way one looks, meets the other's round.
   * @param {Spot} one @param {number} wide @param {Body} other */
  function within(one, wide, other) {
    const [rx, rz] = [-one.z / far(one), one.x / far(one)];
    const [dx, dz] = [other.x - one.x, other.z - one.z];
    const along = Math.max(-wide / 2, Math.min(wide / 2, dx * rx + dz * rz));
    return Math.hypot(dx - along * rx, dz - along * rz) < 0.45 * other.width;
  }
  /** (what is much lower than it is no matter) @param {Spot} one */
  const standing = (one) => bodies().filter((other) => other.height > 0.3 * one.height && !own.has(other.of));
  /** what is asked about, which is not in its own way @type {Set<any>} */
  let own = new Set();
  /** What nearer hides it from the Eye: the land, another thing, or leaves over a third of it or more.
   * @param {Spot} one @param {number} wide */
  function hiddenBy(one, wide) {
    const ground = land();
    const [foot] = [ground.height(one.x, -one.z) - ground.eye];
    if (ground.hides(one.x, -one.z, 0.5, foot + one.height)) return 'the land';
    // (what covers next to nothing of it hides nothing: a trunk before a far tree)
    const nearer = standing(one).find(
      (other) =>
        far(other) < far(one) && other.width / far(other) > (0.08 * wide) / far(one) && across(one, 0.6 * wide, other),
    );
    if (nearer) return nearer.is;
    const [middle, , right] = ends(one, wide);
    const covered = [-0.9, -0.5, 0, 0.5, 0.9].flatMap((side) =>
      [0.3, 0.8].map((up) => {
        const way = middle.map((v, i) => (i === 1 ? foot + one.height * up : v + side * (right[i] - v)));
        const away = Math.hypot(...way);
        return leafAlong(way.map((v) => v / away)) < away;
      }),
    );
    return covered.filter(Boolean).length * 3 >= covered.length ? 'leaves' : null;
  }
  const wet = (/** @type {Spot} */ { x, z }) => land().water(x, -z) > land().height(x, -z);
  /** where it is in the picture, in its width and height; null: behind one @param {any} view @param {[number, number, number]} way */
  function shareOf(view, way) {
    const at = project(view, way, canvas.width, canvas.height);
    return at && [at[0] / canvas.width, at[1] / canvas.height];
  }
  return {
    /** whether all that stands there is there, so that it can be told */
    ready: () => landNow() !== null,
    /** how high words are that leave it to the scene, so far away @param {Spot | {x: number, z: number}} one */
    highAt: (one) => far(one) * LOOKS,
    /** Where a thing with no place of its own stands before who looks so: whole in the picture, on dry land, with nothing in
     * the way; straight ahead and at a distance that suits its height, or as near to that as may be. Words with no height look
     * as high wherever that is, and lower only if they are too many to fit.
     * @param {{text: string | null, height: number | null}} thing @param {any} view @returns {Spot} */
    find({ text, height }, view) {
      own = new Set();
      const shape = wideOf(text, 1);
      const first = height === null ? 15 : Math.max(3, Math.min(15, height / LOOKS));
      /** @param {number} away @param {number} aside @param {number} share @returns {Spot} */
      const at = (away, aside, share) => {
        const way = ((view.pan + aside) * Math.PI) / 180;
        return { x: Math.sin(way) * away, z: -Math.cos(way) * away, height: height ?? share * away * LOOKS };
      };
      // (at the foot of the picture is where one writes)
      const shown = (/** @type {[number, number, number]} */ way) => {
        const [x, y] = shareOf(view, way) ?? [0, 0];
        return x > 0.04 && x < 0.96 && y > 0.1 && y < 0.78;
      };
      for (const share of height === null ? [1, 0.7, 0.5, 0.35, 0.25] : [1])
        for (const times of [1, 0.8, 1.33, 0.6, 1.8, 2.4, 3.3, 5, 7.3])
          for (const aside of [0, 6, -6, 12, -12]) {
            const one = at(first * times, aside, share);
            const wide = shape * one.height;
            if (wet(one) || !ends(one, wide).every(shown)) continue;
            if (standing(one).some((other) => within(one, wide, other) || across(one, wide, other))) continue;
            if (!hiddenBy(one, wide)) return one;
          }
      return at(first, 0, 1);
    },
    /** How it is seen where it stands. `off`: how far to turn to see it, degrees right and up, if its middle is out of the
     * picture; `cut`: that an end of it is. @param {Spot} one @param {string | null} text @param {any} view
     * @param {any[]} things what it is, as its layers have it */
    seen(one, text, view, things) {
      const wide = text === null ? Math.max(...things.map((it) => it.width ?? one.height)) : wideOf(text, one.height);
      own = new Set(things);
      const ways = ends(one, wide);
      const [middle, ...sides] = ways.map((way) => {
        const [x, y] = shareOf(view, way) ?? [-1, -1];
        return x > 0 && x < 1 && y > 0 && y < 1;
      });
      const [east, up, north] = ways[0];
      const [bearing, rise] = [Math.atan2(east, north), Math.atan2(up, Math.hypot(east, north))].map(
        (a) => (a * 180) / Math.PI,
      );
      return {
        ...{ wet: wet(one), hidden: hiddenBy(one, wide), cut: !sides.every(Boolean) },
        inside: standing(one).find((other) => within(one, wide, other))?.is ?? null,
        off: middle ? null : [wrap(bearing - view.pan + 180, 360) - 180, rise - view.tilt],
      };
    },
  };
}
