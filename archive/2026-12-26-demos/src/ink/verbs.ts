// The verbs (ink and light, section 3), one line each over the six primitives, in one table. Each works on drops in a
// thing's frame; k is always a mover's value (0..1). Sentences are verbs on things in time, written by the page.
import { type Division, divideForm } from './divide.ts';
import { type Drop, type Point, radiusOf } from './drops.ts';
import type { Frame } from './frame.ts';
import { change, join, move, oscillate, split } from './primitives.ts';
import { clamp01, ease, TAU } from './time.ts';

type F = Pick<Frame, 'still'>;

/** lay: ink enters, drop after drop, as k goes 0..1 (the only way ink enters). */
export const lay = (ds: readonly Drop[], k: number): Drop[] =>
  ds.map((d, i) => change([d], { mass: 0 }, 1 - ease(k * ds.length - i))[0] ?? d);
/** confirm: what was expected becomes known (faint to full). */
export const confirm = (ds: readonly Drop[], k: number): Drop[] => change(ds, { weight: 1 }, k);
/** warm: from the material's ink toward its gold. */
export const warm = (ds: readonly Drop[], k: number): Drop[] => change(ds, { warmth: 1 }, k);
/** grey: toward the muted colour (a refusal, or what was lost). */
export const grey = (ds: readonly Drop[], k: number): Drop[] => change(ds, { grey: 1 }, k);
/** soak: ink leaves (the only way it leaves). */
export const soak = (ds: readonly Drop[], k: number): Drop[] => change(ds, { mass: 0, weight: 0 }, k);
/** settle: drops travel to another thing's places (counts matching). */
export const settle = (ds: readonly Drop[], onto: readonly Point[], k: number, f: F, stagger = 0.3): Drop[] =>
  move(ds, onto, k, f, stagger);
/**
 * Divide one drop into explicit places; or a form's own drops into places, each going to the nearest place that keeps
 * every place's mass equal (ink does the least work: short straight paths, none crossing), and joining there; or a whole
 * form into a bounded number of beads.
 */
export function divide(d: Drop, to: readonly Point[], k: number, f: F, stagger?: number): Drop[];
export function divide(d: readonly Drop[], to: readonly Point[], k: number, f: F, stagger?: number): Drop[];
export function divide(d: readonly Drop[], options: Division): readonly Drop[];
export function divide(
  d: Drop | readonly Drop[],
  to: readonly Point[] | Division,
  k = 0,
  f: F = { still: false },
  stagger = 0.3,
): readonly Drop[] {
  if (!Array.isArray(to) && 'amount' in to) return divideForm(d as readonly Drop[], to as Division);
  const places = to as readonly Point[];
  if (!Array.isArray(d)) return move(split(d as Drop, places.length), places, k, f, stagger);
  return divideInto(d as readonly Drop[], places, k, f, stagger);
}
/** Each drop to the nearest place with room (every place takes an equal share of the mass), then each group straight there. */
/** the real mass of a set of drops: the area their ink covers, not the sum of their overlapping drops. */
export function massOf(ds: readonly Drop[]): number {
  if (!ds.length) return 0;
  const c = 2;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const d of ds) {
    const r = radiusOf(d);
    x0 = Math.min(x0, d.x - r);
    y0 = Math.min(y0, d.y - r);
    x1 = Math.max(x1, d.x + r);
    y1 = Math.max(y1, d.y + r);
  }
  const w = Math.ceil((x1 - x0) / c) + 1;
  const h = Math.ceil((y1 - y0) / c) + 1;
  const g = new Uint8Array(w * h);
  let n = 0;
  for (const d of ds) {
    const r2 = d.mass;
    const r = Math.sqrt(r2);
    for (let j = Math.floor((d.y - r - y0) / c); j <= Math.ceil((d.y + r - y0) / c); j++)
      for (let i = Math.floor((d.x - r - x0) / c); i <= Math.ceil((d.x + r - x0) / c); i++) {
        if (i < 0 || j < 0 || i >= w || j >= h || g[j * w + i]) continue;
        if ((x0 + i * c - d.x) ** 2 + (y0 + j * c - d.y) ** 2 <= r2) {
          g[j * w + i] = 1;
          n++;
        }
      }
  }
  return (n * c * c) / Math.PI;
}
/** each drop's own share of the real area the ink covers: overlapping drops split the ground they share */
function shares(ds: readonly Drop[]): number[] {
  const c = 2;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const d of ds) {
    const r = radiusOf(d);
    x0 = Math.min(x0, d.x - r);
    y0 = Math.min(y0, d.y - r);
    x1 = Math.max(x1, d.x + r);
    y1 = Math.max(y1, d.y + r);
  }
  const w = Math.ceil((x1 - x0) / c) + 1;
  const h = Math.ceil((y1 - y0) / c) + 1;
  const count = new Uint16Array(w * h);
  const cells = (d: Drop, each: (n: number) => void): void => {
    const r2 = d.mass;
    const r = Math.sqrt(r2);
    for (let j = Math.max(0, Math.floor((d.y - r - y0) / c)); j <= Math.min(h - 1, Math.ceil((d.y + r - y0) / c)); j++)
      for (
        let i = Math.max(0, Math.floor((d.x - r - x0) / c));
        i <= Math.min(w - 1, Math.ceil((d.x + r - x0) / c));
        i++
      )
        if ((x0 + i * c - d.x) ** 2 + (y0 + j * c - d.y) ** 2 <= r2) each(j * w + i);
  };
  for (const d of ds)
    cells(d, (n) => {
      count[n] = (count[n] ?? 0) + 1;
    });
  return ds.map((d) => {
    let a = 0;
    cells(d, (n) => {
      a += 1 / (count[n] as number);
    });
    return (a * c * c) / Math.PI;
  });
}
/** which place each drop goes to, decided once from where the drops start and kept while they move (and every run after) */
const chosen = new Map<string, number[]>();
function divideInto(ds: readonly Drop[], places: readonly Point[], k: number, f: F, stagger: number): Drop[] {
  if (!ds.length || !places.length) return [...ds];
  const key = `${ds.length}|${places.map((p) => `${Math.round(p[0])},${Math.round(p[1])}`).join(';')}`;
  const area = shares(ds);
  const room = area.reduce((a, v) => a + v, 0) / places.length;
  let pick = chosen.get(key);
  if (!pick) {
    const left = places.map(() => room);
    pick = ds.map(() => -1);
    const pairs: { i: number; j: number; d2: number }[] = [];
    for (let i = 0; i < ds.length; i++)
      for (let j = 0; j < places.length; j++) {
        const d = ds[i] as Drop;
        const p = places[j] as Point;
        pairs.push({ i, j, d2: (d.x - p[0]) ** 2 + (d.y - p[1]) ** 2 });
      }
    pairs.sort((a, b) => a.d2 - b.d2);
    for (const { i, j } of pairs) {
      if ((pick[i] as number) >= 0 || (left[j] as number) <= 1e-9 * room) continue;
      pick[i] = j;
      (left[j] as number) -= area[i] as number;
    }
    if (chosen.size > 16) chosen.clear();
    chosen.set(key, pick);
  }
  const group: Drop[][] = places.map(() => []);
  const groupArea = places.map(() => 0);
  ds.forEach((d, i) => {
    const j = Math.max(0, pick[i] as number);
    group[j]?.push(d);
    groupArea[j] = (groupArea[j] as number) + (area[i] as number);
  });
  // each bead is an equal share of the thing's real area (r = sqrt(A / n / pi)); the drops travelling to it carry its mass
  const bead = massOf(ds) / places.length;
  return places.flatMap((p, j) => {
    const g = group[j] as Drop[];
    if (!g.length) return [];
    if (k >= 1) return [{ ...join(g), mass: bead, x: p[0], y: p[1] }];
    const have = groupArea[j] as number;
    const s = 1 + (bead / Math.max(have, 1e-9) - 1) * clamp01(k);
    // the group shrinks as one shape (places about its centre by the same factor as its radii), so a thin part never
    // stands proud of a thick one as the thick one gives up mass
    const weight = Math.max(
      g.reduce((a, d) => a + d.mass, 0),
      1e-9,
    );
    const cx = g.reduce((a, d) => a + d.x * d.mass, 0) / weight;
    const cy = g.reduce((a, d) => a + d.y * d.mass, 0) / weight;
    const r = Math.sqrt(s);
    return move(
      g.map((d) => ({ ...d, x: cx + (d.x - cx) * r, y: cy + (d.y - cy) * r, mass: d.mass * s })),
      g.map(() => p),
      k,
      f,
      stagger,
    );
  });
}
/** gather: drops travel to one place and, there, join into one drop. */
export const gather = (ds: readonly Drop[], into: Point, k: number, f: F, stagger = 0.3): Drop[] => {
  if (!ds.length) return [];
  if (k >= 1) return [{ ...join(ds), x: into[0], y: into[1] }];
  return move(
    ds,
    ds.map(() => into),
    k,
    f,
    stagger,
  );
};
/** swell: mass, and the places about a point, rise and fall as a mover's value k goes 0..1; held at its middle when still. */
export const swell = (ds: readonly Drop[], k: number, share: number, about: Point, f: F): Drop[] => {
  const s = oscillate(k, share, f);
  return ds.map((d) => ({
    ...d,
    x: about[0] + (d.x - about[0]) * s,
    y: about[1] + (d.y - about[1]) * s,
    mass: d.mass * s * s,
  }));
};
/** turn: drops go round a centre, k a share of a whole turn. Still form: they stay where they are. */
export const turn = (ds: readonly Drop[], about: Point, k: number, f: F): Drop[] => {
  if (f.still) return [...ds];
  const c = Math.cos(TAU * k);
  const s = Math.sin(TAU * k);
  return ds.map((d) => {
    const x = d.x - about[0];
    const y = d.y - about[1];
    return { ...d, x: about[0] + x * c - y * s, y: about[1] + x * s + y * c };
  });
};
/** lean: toward a reach, by k 0..1, each drop by its own share (more toward a thing's far end); held when still. */
export const lean = (ds: readonly Drop[], reach: Point, k: number, share: (d: Drop) => number, f: F): Drop[] =>
  f.still
    ? [...ds]
    : ds.map((d) => ({ ...d, x: d.x + reach[0] * clamp01(k) * share(d), y: d.y + reach[1] * clamp01(k) * share(d) }));
/**
 * bloom: light goes out from a drop and dies away, as a light thing's spec (place it at the drop): radius ∝ √k, strength
 * (1 − k)^1.5. Still: it glows and fades in place.
 */
export const bloom = (d: Drop, k: number, f: F): { radius: number; strength: number } => {
  const u = clamp01(k);
  const r = radiusOf(d);
  return { radius: f.still ? r * 3 : r * (1.2 + 3.5 * Math.sqrt(u)), strength: (1 - u) ** 1.5 };
};
