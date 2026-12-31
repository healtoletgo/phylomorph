// Where a body's weight is, and how far that is outside what bears it: nobody stays up for long with it far outside.
import type { Body, Skeleton } from '../../src/arising/body.ts';
import type { V } from '../../src/arising/turns.ts';
import { FLESH } from './contacts.ts';

/** each part of the body between two joints, and its share of the whole weight (Winter, Biomechanics and Motor Control) */
const SHARES: readonly (readonly [from: string, to: string, share: number])[] = [
  ['root', 'neck01', 0.497],
  ['neck01', 'head', 0.081],
  ...(['L', 'R'] as const).flatMap((side) => [
    [`upperleg01.${side}`, `lowerleg01.${side}`, 0.1] as const,
    [`lowerleg01.${side}`, `foot.${side}`, 0.0465] as const,
    [`foot.${side}`, `toe2-1.${side}`, 0.0145] as const,
    [`upperarm01.${side}`, `lowerarm01.${side}`, 0.028] as const,
    [`lowerarm01.${side}`, `wrist.${side}`, 0.016] as const,
    [`wrist.${side}`, `finger3-1.${side}`, 0.006] as const,
  ]),
];
/** as near the floor as this, metres over where its flesh rests, a part bears weight */
const BEARS = 0.03;
/** a trunk's joints are deep in it: lying, they are up to this high */
const TRUNK = 0.17;

/** the floor may be this far from where the joints that are lowest would have it, metres: the skin is what rests on it (floor.ts) */
const OFF = 0.1;

/** the corners of the smallest flat shape round some places, seen from above */
function round(places: [number, number][]): [number, number][] {
  const sorted = [...places].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: [number, number][]): [number, number][] => {
    const out: [number, number][] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out.at(-2), out.at(-1)] as [[number, number], [number, number]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return sorted.length < 3 ? sorted : [...half(sorted), ...half(sorted.reverse())];
}
/** how far the weight is outside what bears it, metres over the floor; 0 inside, null if nothing touches the floor */
export function weigher(body: Pick<Body, 'h'>): (sk: Pick<Skeleton, 'wp'>) => number | null {
  const at = (name: string): number => body.h.bones.indexOf(name);
  const parts = SHARES.map(([from, to, share]) => [at(from), at(to), share] as const);
  const bears = body.h.bones.flatMap((name, i) => {
    const flesh = FLESH.find(([which]) => which.test(name))?.[1];
    if (flesh === undefined) return [];
    const high = /^(root|spine|neck|clavicle|shoulder01)/.test(name) ? TRUNK : flesh + BEARS;
    return [[i, high, flesh] as const];
  });
  return ({ wp }) => {
    let [x, z] = [0, 0];
    for (const [from, to, share] of parts) {
      const [a, b] = [wp[from], wp[to]] as [V, V];
      x += (share * (a[0] + b[0])) / 2;
      z += (share * (a[2] + b[2])) / 2;
    }
    const lowest = Math.min(...bears.map(([i, , flesh]) => (wp[i] as V)[1] - flesh));
    const floor = Math.max(-OFF, Math.min(OFF, lowest));
    const corners = round(
      bears.flatMap(([i, high]) =>
        (wp[i] as V)[1] - floor < high ? [[(wp[i] as V)[0], (wp[i] as V)[2]] as [number, number]] : [],
      ),
    );
    if (!corners.length) return null;
    let [near, inside] = [Infinity, corners.length > 2];
    corners.forEach((a, k) => {
      const b = corners[(k + 1) % corners.length] as [number, number];
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const along = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      near = Math.min(near, Math.hypot(x - a[0] - along * dx, z - a[1] - along * dz));
      if (dx * (z - a[1]) - dz * (x - a[0]) < 0) inside = false;
    });
    return inside ? 0 : near;
  };
}

/** How far the weight is outside what bears it all along a way, metres, beyond a line between how far it is at its two ends: some poses
 * themselves lean on what is not there, and a step catches the weight, but nobody goes long with it outside. */
export function unborne(outs: readonly number[]): number {
  const [first, last] = [outs[0], outs.at(-1)] as [number, number];
  const over = outs.map((out, i) => Math.max(0, out - first - ((last - first) * i) / (outs.length - 1)));
  return over.reduce((sum, one) => sum + one, 0) / outs.length;
}
/** Hips that end so much higher or lower than they began, metres, went up or down: people lean and bend further then. */
export const RISES = 0.25;
