// The plants that stand: the file's and those that lines add, in lists by their numbers and in buffers on the card; what the year,
// the growth and a leaving make of each; and where a way meets a leaf (plants.js draws them).
import { ease } from './curves.js';
import { Mistake } from './mistake.ts';
import { withMore } from './painted.ts';
import { MORE_MATTERS, mattersIn, mattersOf, PLANT, programsOf } from './plant-looks.ts';
import { together } from './plants-added.js';
import { layPlants } from './plants-laid.js';
import { mirroredTrees } from './plants-mirrored.js';

const PIECE = 16; // numbers a piece (plants-wgsl.js, Piece)
const NEAR = 60; // metres to the farthest plant whose leaves are looked through one at a time
/** How far along a way (east, up, north) it first meets a leaf that is out, metres; Infinity: none.
 * @param {{plants: Float32Array, reach: Float32Array}} laid @param {{data: Float32Array, first: Uint32Array}} pieces
 * @param {number[]} way */
export function meetsLeaf({ plants, reach }, { data, first }, [east, up, north]) {
  const words = new Uint32Array(data.buffer, data.byteOffset, data.length);
  const way = [east, up, -north];
  /** how far along it is, and how far off, of a place (Landfall's way about) */
  const by = (x, y, z) => {
    const along = x * way[0] + y * way[1] + z * way[2];
    return [along, Math.hypot(x - along * way[0], y - along * way[1], z - along * way[2])];
  };
  let nearest = Infinity;
  for (let i = 0; i + 1 < first.length; i++) {
    if (first[i + 1] === first[i]) continue;
    const [x, y, z] = plants.subarray(i * PLANT, i * PLANT + 3);
    const [out, tall] = reach.subarray(2 * i, 2 * i + 2);
    const ball = Math.hypot(out, tall / 2) + 0.3;
    const [from, off] = by(x, y + tall / 2, z);
    if (off > ball || from < -ball || from - ball > Math.min(nearest, NEAR)) continue;
    // (while a plant grows, or its leaves come and fall, they are not where they were laid)
    if (plants[i * PLANT + 10] < 0.5 || plants[i * PLANT + 11] < 1) continue;
    for (let at = PIECE * first[i]; at < PIECE * first[i + 1]; at += PIECE) {
      if ((words[at + 8] & 31) < 2) continue;
      const [a, b, c, p, q, r, wide] = data.subarray(at, at + 7);
      const [far, aside] = by(a + p / 2, b + q / 2, c + r / 2);
      if (far > 0 && far < nearest && aside < 0.6 * wide) nearest = far;
    }
  }
  return nearest;
}

/** Half the width of each plant's widest leaf, metres. */
function widestLeaves({ data, first }) {
  const each = data.length / Math.max(first.at(-1), 1);
  const words = new Uint32Array(data.buffer, data.byteOffset, data.length);
  return Float32Array.from({ length: first.length - 1 }, (_, i) => {
    let widest = 0;
    // (a leaf's word holds its picture + 2, from 2 up: plants-wgsl.js, Piece)
    for (let at = each * first[i]; at < each * first[i + 1]; at += each)
      if ((words[at + 8] & 31) >= 2) widest = Math.max(widest, data[at + 6]);
    return widest;
  });
}

/** Keeps the year, the growth and what leaves in the table of plants; `changed` is called when it holds something new.
 * @param {{plants: Float32Array, starts: Float32Array, late: number, sizes: Float32Array}} laid
 * @param {{falls: number}[]} matters all the plants' @param {() => void} changed
 * @returns {(out: number, grown: number, leaving?: {plants: Set<number>, share: number}) => void} */
function growthOf({ plants, starts, late, sizes }, matters, changed) {
  const count = plants.length / PLANT;
  // What the year and the growth make of each plant, which its light and its shade read too: the share of its leaves that
  // are out, and how tall it stands of what it will be
  let is = [1, 1, 0].join();
  const steps = sizes.length - 1;
  return (out, now, leaving) => {
    const next = [out, now, leaving?.share ?? 0].join();
    if (next === is) return;
    is = next;
    // (one that leaves lets go of its leaves, and then goes back into the ground)
    const bare = leaving ? ease(leaving.share / 0.6) : 0;
    const back = leaving ? ease((leaving.share - 0.45) / 0.55) : 0;
    for (let i = 0; i < count; i++) {
      const goes = leaving?.plants.has(i);
      plants[i * PLANT + 10] = (1 - matters[plants[i * PLANT + 7]].falls * (1 - out)) * (goes ? 1 - bare : 1);
      const age = now * (1 + late) - starts[i];
      plants[i * PLANT + 11] = sizes[Math.round(steps * Math.min(1, Math.max(0, age)))] * (goes ? 1 - back : 1);
    }
    changed();
  };
}

/**
 * @param {{context: import('./light.js').LayerContext, gpu: any, laid: any, things: any, land: any, river: any}} given
 * @param {(table: GPUBuffer, lists: any, held: any, matters: GPUBuffer) => {sway: any, light: any, shadeGroup: GPUBindGroup}} drawn
 *   what draws them, made again whenever there are others
 * @param {(programs: string[]) => Promise<void>} learn makes what draws them know these programs of matters
 */
export function createStand({ context, gpu, laid, things, land, river }, drawn, learn) {
  const { device, shade } = context;
  const { STORAGE, UNIFORM, COPY_DST, COPY_SRC } = GPUBufferUsage;
  /** @param {string} label @param {any} data @param {number} usage */
  const buffer = (label, data, usage) => {
    const one = gpu.buffer({ label, size: data.byteLength, usage: usage | COPY_DST });
    device.queue.writeBuffer(one, 0, data);
    return one;
  };
  const { all, wood } = laid;
  const room = mattersOf(things.looks).length + MORE_MATTERS;
  /** how the plants look, the file's and then what is added @type {import('../language/eval.ts').Look[]} */
  let known = [...things.looks];
  /** the programs of their matters that what draws them has */
  let programs = programsOf(known);
  const matters = buffer("Arising plants' matters", mattersIn(known, room, programs), UNIFORM);
  const files = /** @type {Record<string, any>} */ ({ pieces: all.data, wood: wood.numbers, limbs: laid.limbs });
  const labels = Object.entries({ pieces: 'Arising plant pieces', wood: 'Arising wood', limbs: 'Arising limbs' });
  /** @type {Record<string, GPUBuffer>} */
  const held = {};
  for (const [name, label] of labels) held[name] = buffer(label, files[name], STORAGE | COPY_SRC);
  // (as they were laid: the year and what leaves change those that stand)
  const asLaid = { ...laid, plants: laid.plants.slice() };
  /** the file's own by themselves */
  const alone = () => ({
    ...{ plants: asLaid.plants.slice(), reach: laid.reach, starts: laid.starts, late: laid.late, sizes: laid.sizes },
    ...{ behind: laid.behind, owners: laid.owners, ceiling: laid.ceiling, count: laid.behind.length },
    broad: laid.broad,
    ...{
      first: all.first,
      firstWood: wood.first,
      before: /** @type {number[]} */ ([]),
      more: /** @type {any} */ (null),
    },
  });
  const widestOwn = widestLeaves(all);
  /** @param {ReturnType<typeof alone>} lists */
  function made(lists) {
    const table = buffer('Arising plants', lists.plants, STORAGE);
    const { count, first, more } = lists;
    const added = more && { data: more.pieces, first: first.subarray(count).map((n) => n - first[count]) };
    const { sway, light, shadeGroup } = drawn(table, lists, held, matters);
    return {
      ...{ ...lists, more: added, table, sway, light, shadeGroup },
      widest: added ? Float32Array.from([...widestOwn, ...widestLeaves(added)]) : widestOwn,
      setGrowth: growthOf(lists, mattersOf(known), () => {
        device.queue.writeBuffer(table, 0, lists.plants);
        shade.renew();
      }),
      free() {
        sway.destroy();
        light.destroy();
        gpu.free(table);
      },
    };
  }
  let now = made(alone());
  let gone = false;
  /** those that leave, by their numbers, and how far they have @type {{plants: Set<number>, share: number} | undefined} */
  let leaving;
  /** those added by lines, as they were asked for @type {any[]} */
  let extra = [];
  /** what is asked to leave @type {Set<any> | null} */
  let asked = null;
  /** The number a look has, one of its own if none has it. @param {any} look */
  function numberOf(look) {
    const written = JSON.stringify(look);
    const at = known.findIndex((one) => JSON.stringify(one) === written);
    if (at >= 0) return at;
    if (mattersOf([...known, look]).length > room)
      throw new Mistake(
        `Plants added here may be of ${MORE_MATTERS} new matters, and these are more. Write fewer in it.`,
      );
    return known.push(look) - 1;
  }
  /** Puts these after the file's own on the card, in place of what was there. @param {Record<string, any> | null} more */
  function follow(more) {
    const encoder = device.createCommandEncoder({ label: 'Arising plants added' });
    const old = labels.map(([name]) => held[name]);
    const copies = labels.map(([name, label], i) => {
      const [size, added] = [files[name].byteLength, more?.[name]];
      const usage = STORAGE | COPY_DST | COPY_SRC;
      held[name] = gpu.buffer({ label, size: size + (added?.byteLength ?? 0), usage });
      encoder.copyBufferToBuffer(old[i], 0, held[name], 0, size);
      return () => added?.length && device.queue.writeBuffer(held[name], size, added);
    });
    device.queue.submit([encoder.finish()]);
    for (const copy of copies) copy();
    for (const one of old) gpu.free(one);
  }
  /** Their numbers in the table. @param {Set<any> | null} which plants, as things.json or a line has them */
  function numbersOf(which) {
    const keys = new Set([...(which ?? [])].map((p) => [p.x, p.z, p.height].map(Math.fround).join()));
    const { plants } = now;
    /** @type {Set<number>} */
    const found = new Set();
    for (let i = 0; i < plants.length / PLANT; i++)
      if (keys.has([plants[i * PLANT], plants[i * PLANT + 2], plants[i * PLANT + 3]].join())) found.add(i);
    return found;
  }
  return {
    get now() {
      return now;
    },
    ...{ held, matters, room },
    known: () => known,
    /** every plant that was asked for, the file's and then those added */
    asked: () => [...things.plants, ...extra],
    programs: () => programs,
    /** Stands these beside the file's own, in place of those added before, or changes nothing. Whether the water may show
     * others than it did. @param {any[]} added */
    async add(added) {
      if (added.length === 0 && !now.more) return false;
      const knew = known;
      known = [...things.looks];
      /** @type {any} */
      let next = alone();
      let shows = now.more !== null;
      /** @type {any[]} */
      let plants = [];
      try {
        plants = added.map((one) => ({ ...one, look: numberOf(one.look), written: true }));
        if (plants.length > 0) {
          const more = await layPlants({ plants, looks: known, ...land, water: river.levels }, { few: true });
          next = together(asLaid, more);
          shows ||= mirroredTrees(more, land, river.levels).length > 0;
        }
        const every = withMore(programs, mattersOf(known));
        if (every !== programs) {
          // (the programs that have it are made beside those that draw)
          await learn(every);
          programs = every;
          shows = true;
        }
      } catch (error) {
        known = knew;
        throw error;
      }
      if (gone) return false;
      device.queue.writeBuffer(matters, 0, mattersIn(known, room, programs));
      follow(next.more);
      now.free();
      now = made(next);
      extra = plants;
      if (leaving) leaving = { plants: numbersOf(asked), share: leaving.share };
      return shows;
    },
    /** These leave, so far (0 to 1); none: whatever left is back. @param {Set<any> | null} which @param {number} share */
    leave(which, share) {
      leaving =
        which && share > 0
          ? { plants: which === asked && leaving ? leaving.plants : numbersOf(which), share }
          : undefined;
      asked = which;
    },
    /** The plants that have broad leaves (menu.js draws those): where each stands, how tall it will be, its leaves, and how
     * it is now: `out`, the share of its leaves that are; `up`, how tall it has grown, 0 to 1. */
    broad() {
      const { broad: leaves } = now;
      return [...new Set(leaves.map(({ plant }) => plant))].map((plant) => {
        const row = () => now.plants.subarray(plant * PLANT, (plant + 1) * PLANT);
        const [x, y, z, tall] = row();
        return {
          ...{ plant, foot: [x, y, z], tall, leaves: leaves.filter((one) => one.plant === plant) },
          now: () => ({ out: row()[10], up: row()[11] }),
        };
      });
    },
    /** What the year and the growth are now. @param {number} out @param {number} grown */
    grow: (out, grown) => now.setGrowth(out, grown, leaving),
    /** @param {number[]} way */
    leafAlong(way) {
      const nearest = meetsLeaf(now, { data: all.data, first: all.first }, way);
      if (!now.more) return nearest;
      const added = { plants: now.plants.subarray(now.count * PLANT), reach: now.reach.subarray(2 * now.count) };
      return Math.min(nearest, meetsLeaf(added, now.more, way));
    },
    destroy() {
      gone = true;
      now.free();
      for (const one of [...Object.values(held), matters]) gpu.free(one);
    },
  };
}
