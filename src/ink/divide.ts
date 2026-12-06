import { type Drop, drop, type Point, radiusOf } from './drops.ts';
import { hash01 } from './number.ts';
import type { Mesh } from './scene.ts';
import { clamp01, mix, smooth, TAU } from './time.ts';

export interface Division {
  amount: number;
  number: number;
  /** Maximum number of loose beads. The source keeps its own geometry while it fades. */
  budget: number;
  /** Preferred bead radius in the source's units. A budget can make the beads larger. */
  radius: number;
  /** Include the undivided share in the returned drops. A caller drawing that share as a surface can omit it. */
  remainder?: boolean;
  /** Drift in the source's frame, as [right, down]. */
  drift: (x: number, y: number) => Point;
  onto?: readonly Point[] | undefined;
  still?: boolean;
}

/** The share of a form released into beads at this amount of Divide. */
export const released = (amount: number): number => smooth(0, 0.92, amount);

/** Take ink from the mesh's projected area, counting a point once even where triangles overlap in depth. */
export function sampleMesh(mesh: Mesh): readonly Drop[] {
  const { pos, tri } = mesh;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i + 2 < pos.length; i += 3) {
    const x = pos[i] ?? 0;
    const y = pos[i + 1] ?? 0;
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  if (!(x0 < x1 && y0 < y1)) return [];
  const step = Math.max(1.5, Math.max(x1 - x0, y1 - y0) / 120);
  const w = Math.ceil((x1 - x0) / step);
  const h = Math.ceil((y1 - y0) / step);
  const ink = new Uint8Array(w * h);
  for (let t = 0; t + 2 < tri.length; t += 3) {
    const a = (tri[t] ?? 0) * 3;
    const b = (tri[t + 1] ?? 0) * 3;
    const c = (tri[t + 2] ?? 0) * 3;
    const x = ((pos[a] ?? 0) - x0) / step;
    const y = ((pos[a + 1] ?? 0) - y0) / step;
    const u = ((pos[b] ?? 0) - x0) / step - x;
    const v = ((pos[b + 1] ?? 0) - y0) / step - y;
    const p = ((pos[c] ?? 0) - x0) / step - x;
    const q = ((pos[c + 1] ?? 0) - y0) / step - y;
    const area = u * q - v * p;
    if (Math.abs(area) < 1e-6) continue;
    const left = Math.max(0, Math.ceil(x + Math.min(0, u, p) - 0.5));
    const right = Math.min(w - 1, Math.floor(x + Math.max(0, u, p) - 0.5));
    const top = Math.max(0, Math.ceil(y + Math.min(0, v, q) - 0.5));
    const bottom = Math.min(h - 1, Math.floor(y + Math.max(0, v, q) - 0.5));
    for (let j = top; j <= bottom; j++)
      for (let i = left; i <= right; i++) {
        const dx = i + 0.5 - x;
        const dy = j + 0.5 - y;
        const s = (q * dx - p * dy) / area;
        const r = (u * dy - v * dx) / area;
        if (s >= 0 && r >= 0 && s + r <= 1) ink[j * w + i] = 1;
      }
  }
  const result: Drop[] = [];
  const mass = (step * step) / Math.PI;
  ink.forEach((on, i) => {
    if (on) result.push(drop(x0 + ((i % w) + 0.5) * step, y0 + (Math.floor(i / w) + 0.5) * step, mass));
  });
  return result;
}

/** Sample a whole form by mass. Each bead carries the same share, including the last fractional share. */
export function divideForm(drops: readonly Drop[], d: Division): readonly Drop[] {
  const amount = Number.isFinite(d.amount) ? clamp01(d.amount) : 0;
  const budget = Number.isFinite(d.budget) ? Math.floor(d.budget) : 0;
  if (amount === 0 || budget < 1 || !drops.length) return d.remainder === false ? [] : drops;

  let total = 0;
  let top = Infinity;
  let bottom = -Infinity;
  for (const source of drops) {
    if (source.mass <= 0) continue;
    total += source.mass;
    const r = radiusOf(source);
    top = Math.min(top, source.y - r);
    bottom = Math.max(bottom, source.y + r);
  }
  if (!(total > 0) || !Number.isFinite(total)) return d.remainder === false ? [] : drops;

  const count = Math.max(1, Math.min(budget, Math.round(total / Math.max(0.01, d.radius ** 2)) || 1));
  const share = total / count;
  const shareReleased = released(amount);
  const result: Drop[] = [];
  if (d.remainder !== false && shareReleased < 1) {
    for (const source of drops) result.push({ ...source, mass: source.mass * (1 - shareReleased) });
  }

  const height = Math.max(1, bottom - top);
  const places = d.onto;
  const n = places?.length ?? 0;
  const offset = Math.floor(hash01(d.number) * n);
  let i = 0;
  let end = 0;
  for (const source of drops) {
    if (source.mass <= 0) continue;
    end += source.mass;
    while (i < count && (i + 0.5) * share <= end) {
      const seed = d.number + Math.imul(i, 811);
      const angle = TAU * hash01(seed + 1);
      const r = Math.sqrt(hash01(seed + 2)) * radiusOf(source) * 0.82;
      const dx = Math.cos(angle) * r;
      const dy = Math.sin(angle) * r;
      const fromX = source.x + dx;
      const fromY = source.y + dy;
      const start = 0.4 * clamp01((fromY - top) / height) + 0.17 * hash01(seed + 3);
      const u = d.still ? 1 : smooth(start, Math.min(1, start + 0.43), amount);
      const spread = 0.6 + 0.8 * hash01(seed + 4);
      const [vx, vy] = d.drift(fromX, fromY);
      const target = n ? places?.[(offset + Math.floor(((i + 0.5) * n) / count)) % n] : undefined;
      const lift = u === 1 ? 0 : Math.sin(Math.PI * u) * 0.6;
      const scatter = Math.abs(vx) + Math.abs(vy);
      const x = target
        ? mix(fromX, target[0], u) + vx * lift * spread
        : fromX + (vx * spread + (hash01(seed + 7) - 0.5) * scatter * 0.7) * u;
      const y = target
        ? mix(fromY, target[1], u) + vy * lift * spread
        : fromY + (vy * spread + (hash01(seed + 8) - 0.5) * scatter * 0.5) * u;
      const loosen = smooth(0, 0.3, u);
      result.push({ ...source, mass: share * shareReleased, x: mix(source.x, x, loosen), y: mix(source.y, y, loosen) });
      i++;
    }
  }
  return result;
}
