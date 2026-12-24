// @ts-check
// How a seed's plant stands at a moment: its stems, one over another, and each leaf's place, how far it has unrolled, and
// what is written on it. seed.js draws what is worked out here, and a press is tried against the same leaves.
// Leaves stand to the two sides of the stem and face the Eye, so that they can be read. Metres; the plant's own axes are
// the Eye's right (`right`), up, and toward the Eye.

/** a stem's first leaf over its foot, and one leaf over the next; the stone's top, where the first stem starts */
const FIRST = 0.3;
const STEP = 0.19;
export const TOP = 0.1;
export const LEAF = { length: 0.54, width: 0.27, lift: 0.36 };
/** seconds a stem takes to grow, and to draw back */
const GROWS = 2.6;
const BACK = 1.1;
/** the share of a stem's time by which its last leaf starts to unroll, and what one leaf takes */
const LAST = 0.5;
const UNROLLS = 0.42;

const tallOf = (list) => FIRST + STEP * (list.length - 1) + 0.06;

const smooth = (from, to, x) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** a number to a share in [0, 1): each leaf's own small differences */
const own = (a, b) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** where the stem runs at a height: a little to the right, a little toward the Eye (seed.js has the same in WGSL) */
export const bendAt = (y) => [0.05 * Math.sin(2.3 * y + 0.4) - 0.0195, 0.03 * Math.sin(1.7 * y)];

/**
 * @typedef {{name: string, view?: {pan: number, tilt: number, fov: number}, moment?: {date?: string, hour?: number}, growth?: {grown: number}, weather?: Record<string, number>, body?: {layers: string[]}, becoming?: {from: any, to: any}, sky?: {moons: number}, look?: {style: string}, walking?: {count: number, interval: number}, bell?: {count: number, interval: number}, attending?: {on: any[], breaths: number, inhale: number, exhale: number},
 *   breathing?: import('./breathing.js').Breathing,
 *   leaves?: Leaf[]}} Leaf
 * @typedef {{leaves: Leaf[], foot: number, tall: number, grown: number, wanted: boolean, open: number}} Stem `open` is
 *   the leaf the next stem grows from (-1: none), `grown` 0 to 1
 * @typedef {{leaf: Leaf, stem: number, index: number, row: number, at: number[], side: number, lift: number, turn: number,
 *   unrolled: number, fold: number, length: number, width: number, own: number, open: boolean, wanted: boolean}} Shown
 */

/** @param {Leaf[]} leaves the first stem's */
export function createGrowth(leaves) {
  /** every name, in the order of its row in the picture of names */
  const names = /** @type {string[]} */ ([]);
  /** @type {Map<Leaf, number>} */
  const rows = new Map();
  (function read(list) {
    for (const leaf of list) {
      rows.set(leaf, names.push(leaf.name) - 1);
      if (leaf.leaves) read(leaf.leaves);
    }
  })(leaves);
  /** the most leaves and stems that ever stand at once: a shoot grows only when the one before it has gone */
  const mostOf = (list) => {
    const over = list.flatMap((leaf) => (leaf.leaves ? [mostOf(leaf.leaves)] : []));
    const most = (key) => Math.max(0, ...over.map((one) => one[key]));
    return { leaves: list.length + most('leaves'), stems: 1 + most('stems') };
  };
  /** @type {Stem[]} */
  const stems = [];
  /** the leaves to grow next, over a stem that is drawing back first: [the stem, its leaf]. */
  let next = /** @type {number|null} */ (null);
  let then = /** @type {number|null} */ (null);

  /** @param {Leaf[]} list */
  function add(list) {
    const under = stems.at(-1);
    const foot = under ? under.foot + under.tall : TOP;
    stems.push({ leaves: list, foot, tall: tallOf(list), grown: 0, wanted: true, open: -1 });
  }
  const isOpen = () => stems.length > 0 && /** @type {Stem} */ (stems[0]).wanted;
  function toggle() {
    next = null;
    for (const stem of stems) stem.open = -1;
    if (isOpen()) for (const stem of stems) stem.wanted = false;
    else if (stems[0]) stems[0].wanted = true;
    else add(leaves);
  }
  /** Grow a shoot's leaves over its stem, or draw them back when they are there. @param {Shown} shown */
  function shoot({ stem, index, leaf }) {
    const on = /** @type {Stem} */ (stems[stem]);
    const was = on.open;
    for (const over of stems.slice(stem + 1)) over.wanted = false;
    on.open = was === index ? -1 : index;
    next = was === index ? null : stem;
    if (next !== null && !stems[stem + 1] && leaf.leaves) {
      add(leaf.leaves);
      next = null;
    }
  }
  /** Move the growth on to now (ms). `still`: everything is where it is going at once. */
  function advance(now, still) {
    if (still) while (step(now, true));
    else step(now, false);
  }
  /** whether anything grew or drew back */
  function step(now, still) {
    const passed = then === null ? 0 : Math.min(0.1, (now - then) / 1000);
    then = now;
    let moved = false;
    for (let k = stems.length - 1; k >= 0; k--) {
      const stem = /** @type {Stem} */ (stems[k]);
      const under = stems[k - 1];
      const over = stems[k + 1];
      // a stem grows once the one under it is up, and draws back once nothing stands on it
      if (stem.wanted ? under && under.grown < 0.8 : over) continue;
      const to = stem.wanted ? 1 : 0;
      if (stem.grown === to) {
        if (to === 0) stems.pop();
        continue;
      }
      const share = still ? 1 : passed / (stem.wanted ? GROWS : BACK);
      stem.grown = to ? Math.min(1, stem.grown + share) : Math.max(0, stem.grown - share);
      if (stem.grown === 0) stems.pop();
      moved = true;
    }
    if (next !== null && stems.length === next + 1) {
      const stem = /** @type {Stem} */ (stems[next]);
      const list = stem.leaves[stem.open]?.leaves;
      if (list) add(list);
      next = null;
      moved = true;
    }
    return moved;
  }
  /** Every leaf there is now, the lowest first. @returns {Shown[]} */
  function shown() {
    return stems.flatMap((stem, k) => {
      const over = stems[k + 1];
      const fold = over ? smooth(0, 0.6, over.grown) : 0;
      return stem.leaves.map((leaf, index) => {
        const start = 0.22 + ((LAST - 0.08) * index) / Math.max(1, stem.leaves.length - 1);
        const y = stem.foot + FIRST + STEP * index;
        const [right, toward] = bendAt(y);
        const row = /** @type {number} */ (rows.get(leaf));
        const open = stem.open === index;
        const small = open ? 0 : fold;
        return {
          ...{ leaf, stem: k, index, row, open, wanted: stem.wanted, own: own(row, 3) },
          at: [right, y, toward],
          side: index % 2 ? -1 : 1,
          lift: LEAF.lift + 0.1 * (own(row, 1) - 0.5) - 0.3 * small,
          turn: 0.3 * (own(row, 2) - 0.35),
          unrolled: smooth(start, start + UNROLLS, stem.grown),
          fold: small,
          length: LEAF.length * (0.94 + 0.12 * own(row, 4)) * (1 - 0.16 * small),
          width: LEAF.width * (1 - 0.12 * small),
        };
      });
    });
  }
  return {
    names,
    most: mostOf(leaves),
    isOpen,
    toggle,
    shoot,
    advance,
    shown,
    stems: () => stems,
    /** how high the plant will stand when it is done growing */
    height() {
      const top = stems.filter((one) => one.wanted).reduce((most, one) => Math.max(most, one.foot + one.tall), TOP);
      const stem = next === null ? undefined : stems[next];
      const list = stem?.leaves[stem.open]?.leaves;
      return list ? top + tallOf(list) : top;
    },
  };
}
