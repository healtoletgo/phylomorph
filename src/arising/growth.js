// @ts-check
import { smooth } from './curves.js';

// How a plant that a touch opens stands at a moment: the plants that have grown from its leaves, how far along itself each has
// grown, how far each leaf has unrolled, and how much of what is written on it is there. Where its strands run and
// its leaves stand is the plant's own, as its form lays it out (language/prelude.form, `menu`); menu.js draws it. Metres;
// a plant's own axes are the Eye's right (`right`), up, and toward the Eye.

/** the share of its time by which a plant is at its full length */
const RISEN = 0.62;
/** seconds the first plant takes to grow and to draw back, and one that grows from a leaf */
const FIRST_TIME = { grows: 2.6, back: 1.1 };
const NEXT_TIME = { grows: 2.2, back: 0.9 };
/** the share of a plant's time a leaf takes to unroll */
const UNROLLS = 0.42;
/** the share of a leaf's unrolling by which its text begins to be written; it is whole when the leaf is */
const WRITES = 0.4;
/** how far the leaf stays unrolled that a plant grows from: a curl at its foot, to press again */
const CURLED = 0.1;

/** the x at which smooth(0, 1, x) is y */
const unsmooth = (y) => 0.5 - Math.sin(Math.asin(1 - 2 * y) / 3);
/** a number to a share in [0, 1): each leaf's own small differences */
const own = (a, b) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * @typedef {import('../language/eval.ts').Opening} Opening
 * @typedef {import('../language/eval.ts').Shoot} Shoot
 * @typedef {{name: string, plant?: Opening, [does: string]: any}} Leaf what a touch does
 * @typedef {{plant: Opening, under: Grown|null, from: Shoot|null, foot: number[], grown: number, wanted: boolean,
 *   open: Shoot|null}} Grown `under` is the plant it grows from, and `from` the leaf there (null: what was touched); `foot`
 *   is where it starts; `grown` 0 to 1; `open` the leaf that one has grown from
 * @typedef {{shoot: Shoot, plant: Grown, row: number, at: number[], way: number[], unrolled: number, written: number,
 *   length: number, own: number, open: boolean, wanted: boolean}} Shown `row`: of its text in the picture of texts, -1 for none
 */

/** @param {number[]} a @param {readonly number[]} b */
const plus = (a, b) => a.map((x, i) => x + /** @type {number} */ (b[i]));

/** A strand's line at `steps` + 1 places, evenly along it: right, up, toward the Eye, and half its width there.
 * @param {readonly number[][]} line @param {number} steps @returns {{long: number, places: number[][]}} */
export function evenly(line, steps) {
  const knot = (k) => /** @type {number[]} */ (line[k]);
  const ends = [0];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [knot(i - 1), knot(i)];
    ends.push(/** @type {number} */ (ends[i - 1]) + Math.hypot(...[0, 1, 2].map((k) => b[k] - a[k])));
  }
  const long = /** @type {number} */ (ends.at(-1));
  let i = 1;
  const places = Array.from({ length: steps + 1 }, (_, step) => {
    const s = (long * step) / steps;
    while (i < line.length - 1 && s > ends[i]) i++;
    const share = Math.min(1, (s - ends[i - 1]) / (ends[i] - ends[i - 1] || 1));
    const [r, u, t, wide] = knot(i - 1).map((x, k) => x + share * (knot(i)[k] - x));
    return [r, u, t, wide / 2];
  });
  return { long, places };
}

/** @param {Opening} opening what a touch opens @param {number} steps the places each strand is drawn through */
export function createGrowth(opening, steps = 28) {
  /** every text, in the order of its row in the picture of texts */
  const texts = /** @type {string[]} */ ([]);
  /** @type {Map<Shoot, number>} */
  const rows = new Map();
  /** @type {Map<Opening, ReturnType<typeof evenly>[]>} */
  const lines = new Map();
  const most = { leaves: 0, strands: 0 };
  (function read(plant) {
    lines.set(
      plant,
      plant.strands.map(({ line }) => evenly(line, steps)),
    );
    most.strands += plant.strands.length;
    for (const shoot of plant.shoots) {
      most.leaves++;
      rows.set(shoot, shoot.text === undefined ? -1 : texts.push(shoot.text) - 1);
      if (shoot.touched && 'plant' in shoot.touched) read(shoot.touched.plant);
    }
  })(opening);
  /** what stands now, each after the one it grows from. @type {Grown[]} */
  const plants = [];
  let then = /** @type {number|null} */ (null);

  /** @param {Opening} plant @param {Grown|null} under @param {Shoot|null} from the leaf of `under` it grows from */
  function add(plant, under, from) {
    const foot = under && from ? plus(under.foot, from.at) : [0, 0, 0];
    plants.push({ plant, under, from, foot, grown: 0, wanted: true, open: null });
  }
  const isOpen = () => plants[0]?.wanted === true;
  /** Draw back all that grew from a plant. @param {Grown} plant */
  function close(plant) {
    plant.open = null;
    for (const over of plants)
      if (over.under === plant) {
        over.wanted = false;
        close(over);
      }
  }
  /** Grow the plant, or draw all of it back in. */
  function toggle() {
    const [first] = plants;
    if (!first) return add(opening, null, null);
    first.wanted = !first.wanted;
    if (!first.wanted) close(first);
  }
  /** Grow the plant a leaf opens, while the one that was there draws back; or draw it back when it is there. @param {Shown} shown */
  function openFrom({ plant, shoot }) {
    const was = plant.open;
    close(plant);
    if (was === shoot || !shoot.touched || !('plant' in shoot.touched)) return;
    plant.open = shoot;
    const back = plants.find((one) => one.under === plant && one.from === shoot);
    if (back) back.wanted = true;
    else add(shoot.touched.plant, plant, shoot);
  }
  /** Move the growth on to now (ms). `still`: everything is where it is going at once. */
  function advance(now, still) {
    const passed = then === null ? 0 : Math.min(0.1, (now - then) / 1000);
    then = now;
    // from the ends in, so that a plant draws back once nothing stands on it
    for (let k = plants.length - 1; k >= 0; k--) {
      const plant = /** @type {Grown} */ (plants[k]);
      const time = plant.under ? NEXT_TIME : FIRST_TIME;
      if (plant.wanted) plant.grown = still ? 1 : Math.min(1, plant.grown + passed / time.grows);
      else if (!plants.some((over) => over.under === plant)) {
        plant.grown = still ? 0 : Math.max(0, plant.grown - passed / time.back);
        if (plant.grown === 0) plants.splice(k, 1);
      }
    }
  }
  /** Every leaf there is now, each plant's in its own order. @returns {Shown[]} */
  function shown() {
    return plants.flatMap((plant) =>
      plant.plant.shoots.map((shoot, index) => {
        const row = /** @type {number} */ (rows.get(shoot));
        // it unrolls once the growing has come by, and curls in while a plant stands in its place
        const start = RISEN * unsmooth(Math.min(1, shoot.along / plant.plant.long));
        const over = plants.find((one) => one.under === plant && one.from === shoot);
        const end = Math.min(1, start + UNROLLS);
        const begun = start + WRITES * (end - start);
        const curl = over ? 1 - (1 - CURLED) * smooth(0, 0.35, over.grown) : 1;
        return {
          ...{ shoot, plant, row, open: plant.open === shoot, wanted: plant.wanted, own: own(index, 3) },
          ...{ at: plus(plant.foot, shoot.at), way: shoot.way, length: shoot.length },
          unrolled: smooth(start, end, plant.grown) * curl,
          written: Math.min(1, Math.max(0, (plant.grown - begun) / (end - begun))) * smooth(0.5, 1, curl),
        };
      }),
    );
  }
  /** Every strand there is now: its places, its length, how much of it is up (0 to 1), and how far its plant has grown. */
  function strands() {
    return plants.flatMap(({ plant, foot, grown }) =>
      /** @type {ReturnType<typeof evenly>[]} */ (lines.get(plant)).map(({ long, places }, i) => {
        const up =
          plant.long * smooth(0, RISEN, grown) - /** @type {Opening['strands'][number]} */ (plant.strands[i]).from;
        return {
          ...{ long, grown, up: Math.min(1, Math.max(0, up / long)) },
          places: places.map((place) => plus(place, [...foot, 0])),
        };
      }),
    );
  }
  return {
    texts,
    /** how it stands, as text: the same while nothing of it moves */
    key: () =>
      plants.map((p) => [rows.get(p.plant.shoots[0]), p.grown, p.wanted, p.open && rows.get(p.open)].join()).join(';'),
    /** the most leaves and strands that ever stand at once: one plant may still be drawing back as others grow */
    most,
    isOpen,
    toggle,
    openFrom,
    advance,
    shown,
    strands,
    /** how far the first plant has grown, 0 to 1 */
    grown: () => plants[0]?.grown ?? 0,
    /** the room all of it will take when it is done growing: its left, its right and its top */
    room() {
      const room = { left: 0, right: 0, top: 0 };
      for (const { plant, foot, wanted } of plants) {
        if (!wanted) continue;
        const leaf = Math.max(...plant.shoots.map(({ length }) => length));
        for (const { line } of plant.strands) {
          const [right, up] = /** @type {[number, number]} */ (plus(foot, /** @type {number[]} */ (line.at(-1))));
          room.left = Math.min(room.left, right - leaf);
          room.right = Math.max(room.right, right + leaf);
          room.top = Math.max(room.top, up);
        }
      }
      return room;
    },
  };
}

/** the share of a plant's growth a broad leaf of one that stands takes to unroll */
const OPENS = 0.06;
/** The broad leaves of a plant that stands, as createGrowth has those of one that opens: they come where the plant has grown to
 * them, and roll up as its own leaves fall. Its strands are the plant's own (plants.js).
 * @param {{foot: number[], leaves: any[], now: () => {out: number, up: number}}} plant @param {number[]} right the plant's own
 *   axes, from the Eye: east, up, north @param {number[]} toward */
export function createStanding({ foot, leaves, now }, right, toward) {
  /** on the plant's own axes, from Landfall's (z runs south) */
  const turned = ([x, y, z]) => [right[0] * x - right[2] * z, y, toward[0] * x - toward[2] * z];
  const texts = /** @type {string[]} */ ([]);
  const all = leaves.map((one, index) => ({
    ...{ shoot: { text: one.text, touched: one.touched }, born: one.born, limb: one.limb },
    ...{ at: turned(one.at.map((x, k) => x - foot[k])), way: turned(one.way), length: one.length },
    ...{ row: one.text === undefined ? -1 : texts.push(one.text) - 1, own: own(index, 3), open: false, wanted: true },
  }));
  return {
    texts,
    /** what touches of them do */
    touches: leaves.flatMap(({ touched }) => (touched ? [touched] : [])),
    most: { leaves: all.length, strands: 0 },
    key: () => Object.values(now()).join(),
    isOpen: () => true,
    advance() {},
    strands: () => [],
    grown: () => now().up,
    shown() {
      const { out, up } = now();
      return all.map((one) => {
        const unrolled = smooth(one.born, one.born + OPENS, up) * out;
        return { ...one, unrolled, written: Math.max(0, (unrolled - WRITES) / (1 - WRITES)) };
      });
    },
  };
}
