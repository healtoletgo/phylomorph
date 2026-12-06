// The home page's branch: the plant study's grown branch ("A branch in spring", growth.ts), entering from the left edge with a
// few leaves on short stalks, swaying with the page's breath. Every look of the pressed set applies to it as to the drop.
import { type Drop, divide, type Frame, type Material, massOf, type Rgb, type Scene, stroke } from '../ink/index.ts';
import { record, SHOPS } from './growth.ts';
import { ageOf, beadSpots, breathing, colouring, demo, looks, matterOf, paler, parted, toned } from './home-kit.ts';
import { mixC } from './plants.ts';
import { type Item, itemsOf, runsOf } from './studies/grown.ts';

const SLOTS = 48;
const NO = 4127 + 3 * 11;
const shop = SHOPS.find((x) => x.id === 'branch') as (typeof SHOPS)[number];
const params = { ...shop.params, type: 'deciduous', years: 8 };
interface Spot {
  x: number;
  y: number;
  a: number;
}
/** the branch's recorded parts, bent a little about its root by the breath (up is negative y) */
const sway = (f: Frame, parts: unknown[]): unknown[] => {
  const k = f.still ? 0 : (2 * breathing(f) - 1) * 0.03;
  const [ox, oy] = [-f.w * 0.02, f.h * 0.5];
  const c = Math.cos(k);
  const s = Math.sin(k);
  const turn = (p: Spot): Spot => ({
    x: ox + (p.x - ox) * c - (p.y - oy) * s,
    y: oy + (p.x - ox) * s + (p.y - oy) * c,
    a: p.a + k,
  });
  return parts.map((o) => {
    const q = o as { P?: Spot[] };
    return q.P ? { ...q, P: q.P.map(turn) } : o;
  });
};
const runsOfBranch = (f: Frame, age: number): Item[][] =>
  runsOf(
    itemsOf(
      sway(
        f,
        record((E) => shop.draw(E, f.w, f.h, age * shop.dur, params, NO), f.w * 0.64, f.w),
      ) as never,
    ),
    SLOTS,
  );
let key = '';
let kept: Item[][] = [];
const runs = (f: Frame): Item[][] => {
  const k = `${f.w}|${f.h}|${f.t}|${looks.growing}`;
  if (k !== key) {
    key = k;
    kept = runsOfBranch(f, Math.max(0.02, ageOf(f)));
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
