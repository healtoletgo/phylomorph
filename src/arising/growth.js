// @ts-check
import { smooth } from './curves.js';

// How a menu's plant stands at a moment: its stem, the shoots out of its side, and each leaf's place, how far it has
// unrolled, and how much of its name is written. menu.js draws what is worked out here, and knows none of it itself.
// Leaves stand to the two sides of the stem and face the Eye, so that they can be read. Metres; the plant's own axes are
// the Eye's right (`right`), up, and toward the Eye.

/** the first stem's first leaf over its foot, and one leaf over the next; where the first stem starts */
const FIRST = 0.3;
const STEP = 0.19;
export const TOP = 0.1;
/** how far under the ground that is, and what is low enough for its leaves to come out over it: it grows through that */
export const UNDER = 0.03;
export const LOW = FIRST - UNDER;
export const LEAF = { length: 0.54, width: 0.27, lift: 0.36 };
/**
 * A shoot runs out from the side of its stem, where its leaf was, and turns up clear of the leaves on both: how far out,
 * how far up by then, and about how long that is. `RISEN`: the share of its time by which a stem is at its full length.
 */
const SHOOT = { out: 1.14, up: 0.34, long: 1.3 };
export const RISEN = 0.62;
/** seconds the first stem takes to grow and to draw back, and a shoot */
const STEM_TIME = { grows: 2.6, back: 1.1 };
const SHOOT_TIME = { grows: 2.2, back: 0.9 };
/** the share of a stem's time a leaf takes to unroll */
const UNROLLS = 0.42;
/** the share of a leaf's unrolling by which its name begins to be written; it is whole when the leaf is */
const WRITES = 0.4;
/** how far the leaf stays unrolled that a shoot grows from: a curl at its foot, to press again */
const CURLED = 0.1;

/** the x at which smooth(0, 1, x) is y */
const unsmooth = (y) => 0.5 - Math.sin(Math.asin(1 - 2 * y) / 3);
/** a number to a share in [0, 1): each leaf's own small differences */
const own = (a, b) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** how far a stem strays at a height: a little to the right, a little toward the Eye */
const bendAt = (y) => [0.05 * Math.sin(2.3 * y + 0.4) - 0.0195, 0.03 * Math.sin(1.7 * y)];

/**
 * @typedef {{name: string, change?: Record<string, any>, becoming?: {from: any, to: any}, walking?: {count: number, interval: number}, bell?: {count: number, interval: number}, passing?: {rate: number}, heart?: {interval: number, variability: number, coherence: number}, attending?: {on: any[], breaths: number, inhale: number, exhale: number},
 *   breathing?: import('./breathing.js').Breathing,
 *   menu?: Leaf[]}} Leaf
 * @typedef {{leaves: Leaf[], under: Stem|null, from: Leaf|null, foot: [number, number], side: number, long: number, grown: number,
 *   wanted: boolean, open: number}} Stem `under` is the stem it grows from, and `from` the leaf there (null: what was touched);
 *   `foot` is where it starts, right and up, before it strays; `side` the way it runs out, 0 for straight up; `long` its
 *   length; `grown` 0 to 1; `open` the leaf a shoot has grown from (-1: none)
 * @typedef {{leaf: Leaf, stem: Stem, index: number, row: number, at: number[], side: number, lift: number, turn: number,
 *   unrolled: number, written: number, length: number, width: number, own: number, open: boolean, wanted: boolean}} Shown
 */

/** How far along a stem its leaf stands. @param {Stem} stem @param {number} index */
const nodeOf = (stem, index) => (stem.side ? SHOOT.long + 0.05 : FIRST) + STEP * index;
/** A place along a stem before it strays: right, and up.
 * @param {{foot: [number, number], side: number}} stem @param {number} s metres along it @returns {[number, number]} */
function along({ foot: [right, up], side }, s) {
  if (!side) return [right, up + s];
  const a = (Math.min(1, s / SHOOT.long) * Math.PI) / 2;
  return [right + side * SHOOT.out * Math.sin(a), up + SHOOT.up * (1 - Math.cos(a)) + Math.max(0, s - SHOOT.long)];
}

/** The places a stem is drawn through, `steps` + 1 from its foot to its end, evenly: right, up, toward the Eye, and half its
 * width there, thinner the farther along, a shoot thinner than the first stem.
 * @param {Stem} stem @param {number} steps @returns {number[]} four numbers a place */
export function lineOf(stem, steps) {
  const [foot, tip] = stem.side ? [0.0085, 0.005] : [0.0135, 0.0055];
  return Array.from({ length: steps + 1 }, (_, i) => {
    const [right, up] = along(stem, (stem.long * i) / steps);
    const [aside, toward] = /** @type {[number, number]} */ (bendAt(up));
    return [right + aside, up, toward, foot + ((tip - foot) * i) / steps];
  }).flat();
}

/** @param {Leaf[]} leaves the first stem's */
export function createGrowth(leaves) {
  /** every name, in the order of its row in the picture of names */
  const names = /** @type {string[]} */ ([]);
  /** @type {Map<Leaf, number>} */
  const rows = new Map();
  let lists = 0;
  (function read(list) {
    lists++;
    for (const leaf of list) {
      rows.set(leaf, names.push(leaf.name) - 1);
      if (leaf.menu) read(leaf.menu);
    }
  })(leaves);
  /** what stands now, each after the stem it grows from. @type {Stem[]} */
  const stems = [];
  let then = /** @type {number|null} */ (null);

  /** @param {Leaf[]} list @param {Stem|null} under @param {number} index the leaf of `under` it grows from */
  function add(list, under, index) {
    /** @type {Stem} */
    const stem = {
      ...{ leaves: list, under, from: under?.leaves[index] ?? null, grown: 0, wanted: true, open: -1 },
      foot: under ? along(under, nodeOf(under, index)) : [0, TOP],
      // (what grows from a shoot goes on outward, never back over the first stem)
      side: under ? under.side || sideOf(index) : 0,
      long: 0,
    };
    stem.long = nodeOf(stem, list.length - 1) + 0.06;
    stems.push(stem);
  }
  const sideOf = (index) => (index % 2 ? -1 : 1);
  const isOpen = () => stems[0]?.wanted === true;
  /** Draw back all that grew from a stem. @param {Stem} stem */
  function close(stem) {
    stem.open = -1;
    for (const over of stems)
      if (over.under === stem) {
        over.wanted = false;
        close(over);
      }
  }
  /** Grow the plant, or draw all of it back in. */
  function toggle() {
    const [first] = stems;
    if (!first) return add(leaves, null, 0);
    first.wanted = !first.wanted;
    if (!first.wanted) close(first);
  }
  /** Grow a shoot from a leaf, while the one that was there draws back; or draw it back when it is there. @param {Shown} shown */
  function shoot({ stem, index, leaf }) {
    const was = stem.open;
    close(stem);
    if (was === index || !leaf.menu) return;
    stem.open = index;
    const back = stems.find((one) => one.under === stem && one.from === leaf);
    if (back) back.wanted = true;
    else add(leaf.menu, stem, index);
  }
  /** Move the growth on to now (ms). `still`: everything is where it is going at once. */
  function advance(now, still) {
    const passed = then === null ? 0 : Math.min(0.1, (now - then) / 1000);
    then = now;
    // from the ends in, so that a stem draws back once nothing stands on it
    for (let k = stems.length - 1; k >= 0; k--) {
      const stem = /** @type {Stem} */ (stems[k]);
      const time = stem.under ? SHOOT_TIME : STEM_TIME;
      if (stem.wanted) stem.grown = still ? 1 : Math.min(1, stem.grown + passed / time.grows);
      else if (!stems.some((over) => over.under === stem)) {
        stem.grown = still ? 0 : Math.max(0, stem.grown - passed / time.back);
        if (stem.grown === 0) stems.splice(k, 1);
      }
    }
  }
  /** Every leaf there is now, the lowest first. @returns {Shown[]} */
  function shown() {
    return stems.flatMap((stem) =>
      stem.leaves.map((leaf, index) => {
        const node = nodeOf(stem, index);
        const [right, up] = along(stem, node);
        const [aside, toward] = /** @type {[number, number]} */ (bendAt(up));
        const row = /** @type {number} */ (rows.get(leaf));
        // it unrolls once the stem's end has come by, and curls in while a shoot stands in its place
        const start = RISEN * unsmooth(node / stem.long);
        const over = stems.find((one) => one.under === stem && one.from === leaf);
        const end = Math.min(1, start + UNROLLS);
        const begun = start + WRITES * (end - start);
        const curl = over ? 1 - (1 - CURLED) * smooth(0, 0.35, over.grown) : 1;
        return {
          ...{ leaf, stem, index, row, open: stem.open === index, wanted: stem.wanted, own: own(row, 3) },
          at: [right + aside, up, toward],
          side: sideOf(index),
          lift: LEAF.lift + 0.1 * (own(row, 1) - 0.5),
          turn: 0.3 * (own(row, 2) - 0.35),
          unrolled: smooth(start, end, stem.grown) * curl,
          written: Math.min(1, Math.max(0, (stem.grown - begun) / (end - begun))) * smooth(0.5, 1, curl),
          length: LEAF.length * (0.94 + 0.12 * own(row, 4)),
          width: LEAF.width,
        };
      }),
    );
  }
  return {
    names,
    /** how it stands, as text: the same while nothing of it moves */
    key: () => stems.map((s) => [rows.get(s.leaves[0]), s.grown, s.wanted, s.open].join()).join(';'),
    /** the most leaves and stems that ever stand at once: one shoot may still be drawing back as others grow */
    most: { leaves: names.length, stems: lists },
    isOpen,
    toggle,
    shoot,
    advance,
    shown,
    stems: () => stems,
    /** the room the plant will take when it is done growing: its left, its right and its top */
    room() {
      const room = { left: 0, right: 0, top: TOP };
      for (const stem of stems) {
        if (!stem.wanted) continue;
        const [right, up] = along(stem, stem.long);
        room.left = Math.min(room.left, right - LEAF.length);
        room.right = Math.max(room.right, right + LEAF.length);
        room.top = Math.max(room.top, up);
      }
      return room;
    },
  };
}
