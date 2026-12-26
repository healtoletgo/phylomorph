// The home page's branch: the plant study's grown branch ("A branch in spring", growth.ts), entering from the left edge with a
// few leaves on short stalks, swaying with the page's breath. Every look of the pressed set applies to it as to the drop.
import { type Drop, divide, type Frame, type Material, massOf, type Rgb, type Scene, stroke } from '../ink/index.ts';
import { ageOf, beadSpots, breathing, colouring, demo, looks, matterOf, paler, parted, toned } from './home-kit.ts';
import { at as along, leaf, mixC, type Part, smooth, spine, twig } from './plants.ts';
import { type Item, runsOf } from './studies/grown.ts';
import { size } from './studies/study.ts';

const SLOTS = 24;
const swing = (f: Frame): number => (f.still ? 0 : 2 * breathing(f) - 1);
/** the study's own colours and leaf, on a stem of its wood: reaching in from the left edge, carrying three leaves on short
 *  stalks. `age` (0 to 1) grows the stem from its root and each leaf, in turn, from its stalk. */
const partsOf = (f: Frame, age: number): Part[] => {
  const m = size(f);
  const [x0, y0, len] = [-f.w * 0.02, f.h * 0.74, f.w * 0.88];
  const g = smooth(0, 0.7, age);
  const bend = swing(f) * 0.07;
  const head = (s: number): number => -0.42 - 0.5 * s * s + bend * s;
  const whole = spine(x0, y0, len, 40, head);
  const stem = spine(x0, y0, len * g, Math.max(2, Math.round(40 * g)), (t) => head(t * g));
  const out: Part[] = g > 0.02 ? twig(stem, m * 1.5, 0.9) : [];
  [
    { s: 0.42, side: -1, k: 0.4, at: 0.15 },
    { s: 0.7, side: 1, k: 0.42, at: 0.3 },
    { s: 1, side: -1, k: 0.38, at: 0.45 },
  ].forEach((l, i) => {
    const grow = smooth(l.at, l.at + 0.5, age);
    if (grow <= 0.02 || l.s > g + 0.001) return;
    const p = along(whole, l.s);
    out.push(
      ...leaf(p.x, p.y, p.a + l.side * (l.s === 1 ? 0.5 : 1.0) + bend * 0.5, {
        len: m * l.k * grow,
        shape: 'oval',
        droop: 0.3 + 0.1 * swing(f),
        side: 1,
        pet: m * 0.05 * grow,
        petW: 1.1,
        open: 0.3 + 0.7 * grow,
        n: 7 + i,
        z: 1,
      }),
    );
  });
  return out;
};
/** the parts as things to draw: tissue as its part is, veins raised on it in a darker own colour */
const itemOf = (pt: Part): Item => {
  const vein = pt.kind !== 'tissue';
  const own = vein ? mixC(pt.colour, [30, 45, 25], 0.55) : pt.colour;
  return {
    key: `${vein ? 'vein|' : ''}${own.map(Math.round).join(',')}|${pt.through}|${pt.section ?? ''}`,
    path: pt.path,
    left: pt.right,
    right: pt.left,
    own: [...own],
    ...(vein ? { section: 'raised' as never } : pt.section ? { section: pt.section } : {}),
    material: vein
      ? { colour: own, merge: 0, translucency: 0.05, opacity: pt.kind === 'midrib' ? 0.55 : 0.35 }
      : { colour: pt.colour, merge: 0, translucency: pt.through, tint: pt.T.map((v) => v * 255) },
  };
};
const runsOfBranch = (f: Frame, age: number): Item[][] => runsOf(partsOf(f, age).map(itemOf), SLOTS);
let key = '';
let kept: Item[][] = [];
const runs = (f: Frame): Item[][] => {
  const k = `${f.w}|${f.h}|${f.t}|${looks.growing}`;
  if (k !== key) {
    key = k;
    kept = runsOfBranch(f, ageOf(f));
  }
  return kept;
};
const isVein = (it: Item): boolean => it.key.startsWith('vein|');
const rgb = (c: readonly number[] | undefined): Rgb | undefined => c as Rgb | undefined;
/** a part's colour under the colouring chosen; veins lie paler on their tissue, as the leaf's did */
const colourOf = (it: Item, f: Frame): Rgb | undefined => {
  const c = toned(f, rgb(it.own));
  return c && isVein(it) && colouring.mode !== 'Natural' ? paler(c, 0.75) : c;
};
const dropsOf = (it: Item): Drop[] =>
  stroke(it.path, { left: it.left, right: it.right, ...(it.section ? { crossSection: it.section } : {}) });
const apart = (f: Frame): number => (looks.divided ? parted(f) : 0);
const loose = (f: Frame): number => Math.min(1, apart(f) / 0.2);
const away = (f: Frame): number => Math.max(0, (apart(f) - 0.2) / 0.8);

/** the branch's ink at full growth, as the mass of one drop: what the drop and hand hold, so all part into the same beads */
let inkKey = '';
let inkKept = 0;
export const branchInk = (f: Frame): number => {
  const k = `${f.w}|${f.h}`;
  if (k !== inkKey) {
    inkKey = k;
    inkKept = massOf(runsOfBranch({ ...f, still: true }, 1).flatMap((r) => r.flatMap(dropsOf)));
  }
  return inkKept;
};

const materialOf = (it: Item | undefined, f: Frame): Material => {
  if (!it) return { opacity: 0 };
  const m = it.material as Material;
  const veined = isVein(it);
  const out: Material = veined
    ? { glow: 0, merge: loose(f), translucency: 0.05, opacity: 0.35 }
    : matterOf(f, 0, { ...(it.own ? { colour: rgb(it.own) as Rgb } : {}), ...(m.tint ? { tint: m.tint } : {}) });
  const c = colourOf(it, f);
  if (c) out.colour = c;
  if (!veined) {
    out.merge = Math.max(m.merge ?? 0, loose(f));
    if (looks.translucent && m.translucency !== undefined) out.translucency = m.translucency;
    if (!looks.transparent && m.opacity !== undefined) out.opacity = m.opacity;
  }
  if (looks.glow) out.glow = (0.2 + 0.7 * breathing(f)) * (veined ? 0.5 : 1);
  return out;
};

export const branchThing = (s: Scene): void => {
  for (let i = 0; i < SLOTS; i++)
    s.add({
      depth: 0.9 + i * 1e-4,
      material: (f) => materialOf(runs(f)[i]?.[0], f),
      drops: (f) => {
        const mine = runs(f)[i];
        if (!mine) return [];
        const u = away(f);
        if (u === 0) return mine.flatMap(dropsOf);
        if (i > 0) return [];
        // parting: one divide takes every part's drops, each keeping its colour, to the five beads, and back
        const all = runs(f).flatMap((r) =>
          r.flatMap((it) => {
            const c = colourOf(it, f);
            return dropsOf(it).map((d) => (c ? { ...d, colour: mixC(c, c, 0) as Rgb } : d));
          }),
        );
        return divide(all, beadSpots(f), u, f, 0);
      },
    });
};
demo('l-live', branchThing);
