// The Land study's tree, drawn by the originals' code (growth.ts): each leaf is the vegetation study's `leaf()` (species shape,
// spine, veins, fold, curl, petiole, per-leaf variation), laid once in the leaf's own frame and then placed in the world by
// the leaf's at, dir and n; the woody axes take the bough's taper and collar flare (`treeWidths`). All drops are world drops
// (z set), so the renderer projects them, lights them and puts the air in front. Wind moves each leaf rigidly (a swing of its
// own bone, with its own lag), so a breath step is a cheap re-placement and never a new drawing.
import { type Drop, hex, stroke } from '../../ink/index.ts';
import { C, clamp, growTree, leaf, mix, mul, TR, treeWidths } from '../growth.ts';
import { itemsOf } from './grown.ts';

type V = [number, number, number];
interface Leaf {
  at: V;
  dir: V;
  n: V;
  len: number;
  no: number;
}
interface Axis {
  pts: V[];
  order: number;
  hw: number[];
  n: number;
}
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const turn = (a: V, k: V, t: number): V => {
  const c = Math.cos(t);
  const s = Math.sin(t);
  const d = k[0] * a[0] + k[1] * a[1] + k[2] * a[2];
  const x = cross(k, a);
  return [0, 1, 2].map((i) => (a[i] as number) * c + (x[i] as number) * s + (k[i] as number) * d * (1 - c)) as V;
};

export interface Tree {
  axes: Axis[];
  leaves: Leaf[];
  /** the leaf's drops in its own frame (x along its heading, y across, z its normal; metres), made once, at three levels of
   * detail: 0 the whole leaf (blade, veins, petiole), 1 the blade alone, 2 a coarse blade (detail by size on screen) */
  pieces: Drop[][][];
  height: number;
}

/** the tree from one number: the skeleton, the bough's widths, and every leaf drawn by `leaf()` in its own frame */
export function makeTree(no: number, height: number): Tree {
  const t = growTree(no, height) as { axes: Axis[]; leaves: Leaf[] };
  treeWidths(t.axes, height * 0.5);
  const pieces = t.leaves.map((lf) => {
    const E = { parts: [] as unknown[] };
    // the study's own leaf (its default branch: oval, rolled), 100 units long; scaled to this leaf's length below
    leaf(E, 0, 0, 0, {
      len: 100,
      shape: 'oval',
      open: 1,
      fold: 'rolled',
      mature: 1,
      z: 1,
      droop: 0.3,
      pet: 14,
      petW: 1.1,
      n: lf.no,
    });
    const k = lf.len / 100;
    const out: Drop[] = [];
    const blades: Drop[] = [];
    for (const it of itemsOf(E.parts as never)) {
      const blade = it.section === 'folded';
      const vein = it.section === 'round';
      const own = (vein ? mul(it.own as number[], 0.8) : (it.own ?? [90, 120, 60])) as [number, number, number];
      const ds = stroke(
        it.path.map((p) => [p[0] * k, p[1] * k, 0] as V),
        { left: (u) => it.left(u) * k, right: (u) => it.right(u) * k },
        {
          normal: [0, 0, 1],
          ...(blade ? { crossSection: 'folded' as const } : {}),
        },
      );
      for (const d of ds) {
        out.push({ ...d, colour: own });
        if (blade) blades.push({ ...d, colour: own });
      }
    }
    const mid = (blades[0]?.colour ?? [90, 120, 60]) as [number, number, number];
    // seen from far a leaf is a few round drops down its length (radius is the root of the mass)
    const coarse: Drop[] = [0.28, 0.55, 0.8].map((q) => ({
      x: q * lf.len,
      y: 0,
      z: 0,
      mass: (0.19 * lf.len) ** 2,
      weight: 1,
      warmth: 0,
      grey: 0,
      normal: [0, 0, 1] as V,
      colour: mid,
    }));
    return [out, blades, coarse];
  });
  return { ...t, pieces, height };
}

/** the tissue's and the bark's own matter: translucency and tint as the study's `through` and TR say */
export const LEAF_MATERIAL = {
  translucency: 0.3,
  sheen: 0.5,
  tint: TR.leaf.map((v) => v * 255) as [number, number, number],
};
export const WOOD_MATERIAL = { translucency: 0.1, tint: TR.wood.map((v) => v * 255) as [number, number, number] };
export const LEAF_COLOUR = hex('#4b7932');
export const WOOD_COLOUR = hex('#5f4d3e');

/** a wind step: how far the whole tree leans (w, -1..1) and the lag of each leaf's own swing */
export interface Wind {
  w: number;
  phase: number;
}

/** every leaf's drops placed in the world: base through `place` (sway then compression), its own bone swung about the
 * horizontal axis across the wind by its own lag */
export function leavesAt(
  tree: Tree,
  origin: V,
  sway: (p: V, w: number) => V,
  shift: (p: V) => V,
  wind: Wind,
  level: (i: number) => number,
): Drop[] {
  const out: Drop[] = [];
  const across: V = [-0.37, 0, 0.93];
  tree.leaves.forEach((lf, i) => {
    const lag = ((lf.no % 997) / 997) * 2.4;
    const own = Math.sin(wind.phase - lag);
    const th = 0.28 * own * wind.w;
    const dir = turn(lf.dir, across, th);
    const n = turn(lf.n, across, th);
    const side = cross(n, dir);
    const base = shift(add(origin, sway(lf.at, wind.w)));
    const set = (tree.pieces[i] as Drop[][])[level(i)] as Drop[];
    const g = 0.25 * lf.len;
    for (const d of set) {
      const q = clamp(d.x / lf.len, 0, 1.2);
      out.push({
        ...d,
        x: base[0] + dir[0] * d.x + side[0] * d.y + n[0] * (d.z ?? 0),
        y: base[1] + dir[1] * d.x + side[1] * d.y + n[1] * (d.z ?? 0) - g * q * q,
        z: base[2] + dir[2] * d.x + side[2] * d.y + n[2] * (d.z ?? 0),
        normal: n,
      });
    }
  });
  return out;
}

/** the colour of an axis's wood (drawBough's): young green to wood to old wood, by the age and the order */
const woodColour = (order: number, yrs = 0.85): number[] =>
  mix(mix(C.stem, C.wood, clamp(0.35 + yrs * 0.9 - order * 0.25)), C.oldWood, clamp(yrs * (1 - 0.38 * order)) * 0.5);

/** the woody axes, each smoothed through its points, its half-width by the bough's taper and collar flare */
export function woodAt(tree: Tree, place: (p: V) => V): Drop[] {
  return tree.axes.flatMap((ax) => {
    const P = ax.pts.map(place);
    const path: V[] = [];
    const hw: number[] = [];
    const m = 4;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[Math.max(0, i - 1)] as V;
      const b = P[i] as V;
      const c = P[i + 1] as V;
      const d = P[Math.min(P.length - 1, i + 2)] as V;
      for (let j = 0; j < m; j++) {
        const u = j / m;
        const u2 = u * u;
        const u3 = u2 * u;
        path.push(
          [0, 1, 2].map(
            (k) =>
              0.5 *
              (2 * (b[k] as number) +
                ((c[k] as number) - (a[k] as number)) * u +
                (2 * (a[k] as number) - 5 * (b[k] as number) + 4 * (c[k] as number) - (d[k] as number)) * u2 +
                (3 * (b[k] as number) - (a[k] as number) - 3 * (c[k] as number) + (d[k] as number)) * u3),
          ) as V,
        );
        hw.push((ax.hw[i] as number) * (1 - u) + (ax.hw[i + 1] as number) * u);
      }
    }
    path.push(P[P.length - 1] as V);
    hw.push(ax.hw[ax.hw.length - 1] as number);
    const colour = woodColour(ax.order) as [number, number, number];
    const w = (u: number): number => hw[Math.min(hw.length - 1, Math.round(u * (hw.length - 1)))] as number;
    return stroke(path, w).map((d) => ({ ...d, colour }));
  });
}
