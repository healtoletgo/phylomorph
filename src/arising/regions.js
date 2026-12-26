// @ts-check
// Where a form of the scene is in the world, and whether a point one sees belongs to it. The build works the regions out from
// what the form says of itself (regionsOf in src/language/eval.ts); a becoming finds its drops with them (becoming.js).

import { estuary } from './shape.js';

/** how far off a form is looked for, metres */
const FARTHEST = 12000;
/** @typedef {{x: number, z: number, r: number, on: 'water' | 'sea' | 'land' | number}} Region (src/language/eval.ts) */
/** Whether what one sees at a height there is the region's own.
 * @param {Region} region @param {number} up its height @param {number} ground the land's there
 * @param {number} level the water's there @param {number} sea the sea's @param {number} slack how far off it may be */
export function isOf({ on }, up, ground, level, sea, slack) {
  if (on === 'land') return Math.abs(up - ground) < slack;
  if (typeof on === 'number') return up > ground + 0.1 && up < ground + 1.15 * on;
  return level > ground && Math.abs(up - level) < slack && (on !== 'sea' || level === sea);
}
const CELL = 16; // metres
/** Which regions are near a place. It is asked for every pixel and a wood has ten thousand, so only a cell's are looked at.
 * @param {Region[]} regions @returns {(x: number, z: number) => Region[]} */
export function nearIn(regions) {
  /** @type {Map<string, Region[]>} */
  const cells = new Map();
  const wide = regions.filter((one) => one.r > 8 * CELL);
  for (const one of regions) {
    if (one.r > 8 * CELL) continue;
    const ends = [one.x - one.r, one.x + one.r, one.z - one.r, one.z + one.r];
    const [x0, x1, z0, z1] = ends.map((n) => Math.floor(n / CELL));
    for (let i = x0; i <= x1; i++)
      for (let j = z0; j <= z1; j++) {
        const key = `${i} ${j}`;
        const cell = cells.get(key);
        if (cell) cell.push(one);
        else cells.set(key, [...wide, one]);
      }
  }
  return (x, z) => {
    const cell = cells.get(`${Math.floor(x / CELL)} ${Math.floor(z / CELL)}`) ?? wide;
    return cell.filter((one) => (x - one.x) ** 2 + (z - one.z) ** 2 < one.r ** 2);
  };
}

const rad = Math.PI / 180;
const off = (/** @type {number} */ a, /** @type {number} */ b) => Math.abs(((((a - b + 180) % 360) + 360) % 360) - 180);
/** Where to look for a form from the Eye. @param {Region[]} regions */
export function sightOf(regions) {
  /** the parts of it that no land hides: which way each is, how far, and how large it looks
   * @param {import('./ground.js').Ground} land */
  const inSight = (land) =>
    regions
      .flatMap((one) => {
        // (what is everywhere is looked for all round)
        if (one.r < 1e6) return [one];
        return Array.from({ length: 108 }, (_, i) => {
          const [away, a] = [[120, 400, 1500][i % 3], (Math.floor(i / 3) * Math.PI) / 18];
          return { ...one, x: away * Math.sin(a), z: away * Math.cos(a), r: away / 6 };
        });
      })
      .flatMap((one) => {
        const [east, north] = [one.x, -one.z];
        const [ground, level] = [land.height(east, north), land.water(east, north)];
        const wet = one.on === 'water' || one.on === 'sea';
        if (wet && !(level > ground && (one.on === 'water' || level === estuary.sea))) return [];
        const half = typeof one.on === 'number' ? 0.5 * one.on : 0;
        const up = (wet ? level : ground + half) - land.eye;
        const away = Math.hypot(east, north);
        if (away > FARTHEST || land.hides(east, north, one.r, up + half)) return [];
        // (how much of the view it fills: what lies flat is seen aslant)
        const tall = half || (one.r * Math.abs(up)) / away;
        const size = Math.min(1, one.r / away) * Math.min(1, tall / away);
        return [
          {
            pan: Math.atan2(east, north) / rad,
            tilt: Math.atan2(up, away) / rad,
            size,
            at: [east, up, north],
            r: one.r,
            stands: typeof one.on === 'number',
          },
        ];
      });
  /** those that lie the way most of it does */
  const most = (/** @type {import('./ground.js').Ground} */ land) => {
    const all = inSight(land);
    const around = (/** @type {number} */ way) => all.filter((one) => off(one.pan, way) < 24);
    const ways = Array.from({ length: 60 }, (_way, i) => ({ pan: 6 * i, much: sum(around(6 * i)) }));
    const { pan } = ways.reduce((a, b) => (b.much > a.much ? b : a));
    return { pan, those: around(pan) };
  };
  const sum = (/** @type {{size: number}[]} */ some) => some.reduce((n, one) => n + one.size, 0);
  return {
    /** why it can't be seen, or null @param {import('./ground.js').Ground} land */
    hidden: (land) => (inSight(land).length ? null : 'It is out of sight from here.'),
    /** toward where most of it is @param {import('./ground.js').Ground} land */
    view(land) {
      const { pan, those } = most(land);
      const mean = (/** @type {(one: typeof those[number]) => number} */ of) =>
        those.reduce((n, one) => n + of(one) * one.size, 0) / sum(those);
      // (measured from there, for bearings go round)
      const aside = mean((one) => ((((one.pan - pan + 180) % 360) + 360) % 360) - 180);
      return { pan: pan + aside, tilt: mean((one) => one.tilt), fov: 57 };
    },
    /** the nearest part of it in sight, as `middle` tells it, or null @param {import('./ground.js').Ground} land */
    nearest: (land) =>
      inSight(land).reduce(
        (a, b) => (a && Math.hypot(...a.at) <= Math.hypot(...b.at) ? a : b),
        /** @type {ReturnType<typeof inSight>[number] | null} */ (null),
      ),
    /** the part of it there that looks largest: east, up and north of the Eye, how wide it is, metres,
     * and whether it stands on the land
     * @param {import('./ground.js').Ground} land */
    middle(land) {
      const { at, r, stands } = most(land).those.reduce((a, b) => (b.size > a.size ? b : a));
      return { at, r, stands };
    },
  };
}

// A crest travels down the picture. Measure on the sphere so a turn or a zoom can't move it.
// The same height orders the drops and cuts the surface they leave.
/** @param {number[]} place */
export function crest([x, y, z]) {
  const r = Math.hypot(x, y, z);
  return y / r + 0.012 * Math.sin((35 * x) / r) * Math.cos((39 * z) / r);
}
export const CREST = /* wgsl */ `
fn crest(at: vec3f) -> f32 {
  let d = normalize(at);
  return d.y + 0.012*sin(35.0*d.x)*cos(39.0*d.z);
}`;
