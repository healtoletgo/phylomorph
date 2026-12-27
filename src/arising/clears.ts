// The way a limb keeps clear of the rest of the body through a move (meta/design/grounded.md). The whole move is looked
// at before any of it is made: at some moments along it, each of a few ways the limb could be held aside is tried, and
// the way through them all that meets the least, goes the least aside and turns the least is taken. So an arm is already
// on its way out before the knee comes up, and it never changes sides.

import { endsOf, FIRM, meetings, nearest, type Part, type Parts } from './apart.ts';
import type { Skeleton } from './body.ts';
import { freed, type Maker, type Moment, reaching } from './grounded.ts';
import { less, long, mix, plus, type Q, turned, turnTo, unit, type V } from './turns.ts';

/** how far a limb is held aside: its end, metres outward, up and forward of the trunk, and its knee or elbow, radians round */
export type Aside = [number, number, number, number];
/** whether two ways of holding a limb aside are one; none is not aside at all */
export const sameAside = (a: Aside | null, b: Aside | null): boolean =>
  STEP.every((_, d) => Math.abs((a?.[d] ?? 0) - (b?.[d] ?? 0)) < 1e-6);
/** at how many even steps a move of so many seconds is looked at */
export const looksIn = (seconds: number): number => Math.max(4, Math.ceil(seconds * 8));
/** metres a leg or an arm may be deeper in another part than flesh gives, and be left: a foot rests on a thigh */
const GIVES = { leg: 0.01, arm: 0.002 };
/** the thickness kept while choosing: more than has to be, as the way is smoothed after; and more again if that touches */
export const ROOMS = [FIRM + 0.15, FIRM + 0.5, FIRM + 0.9];
/** what may be tried, in steps: the end outward, up and forward (metres), and the swivel (radians) */
const STEP: Aside = [0.06, 0.08, 0.08, Math.PI / 8];
const ARMS = every([range(0, 5), range(0, 1), range(-1, 2), range(-3, 3)]);
const LEGS = every([range(0, 3), [0], [0], range(-4, 4)]);
/** what each costs, against a centimetre squared of one part in another: a step aside, and a step from a moment to the next */
const [HELD, TURNS] = [0.02, 0.25];

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}
function every(values: number[][]): number[][] {
  return values.reduce<number[][]>((all, some) => all.flatMap((one) => some.map((x) => [...one, x])), [[]]);
}
const metres = (steps: readonly number[]): Aside => steps.map((n, d) => n * (STEP[d] as number)) as Aside;
type Bar = { ends: [V, V]; thick: [number, number] };
/** how deep two bars are in each other, centimetres squared (as `nearest` and `meetings` have it, apart.ts, in plain
 * numbers: it is asked some hundred thousand times) */
function deep(one: Bar, two: Bar, room: number): number {
  const [a, b] = one.ends;
  const [c, d] = two.ends;
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [vx, vy, vz] = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
  const [wx, wy, wz] = [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
  const uu = ux * ux + uy * uy + uz * uz || 1e-9;
  const uv = ux * vx + uy * vy + uz * vz;
  const vv = vx * vx + vy * vy + vz * vz || 1e-9;
  const uw = ux * wx + uy * wy + uz * wz;
  const vw = vx * wx + vy * wy + vz * wz;
  const den = uu * vv - uv * uv;
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (uv * vw - vv * uw) / den)) : 0;
  const t = Math.min(1, Math.max(0, (uv * s + vw) / vv));
  s = Math.min(1, Math.max(0, (uv * t - uw) / uu));
  const thick = one.thick[0] * (1 - s) + one.thick[1] * s + two.thick[0] * (1 - t) + two.thick[1] * t;
  const by = room * thick - Math.hypot(wx + ux * s - vx * t, wy + uy * s - vy * t, wz + uz * s - vz * t);
  return by > 0 ? (100 * by) ** 2 : 0;
}

/** the body at a moment, as it is solved there */
export interface Look {
  moment: Moment;
  bones: Skeleton;
}
/** a limb's own three parts, by number, and for each the others it may meet: the legs go clear of the trunk and of each
 * other, and then the arms of all of it */
function partsAbout(make: Maker, parts: Parts, i: number) {
  const limb = make.shapes.limbs[i];
  if (!limb) throw new Error(`There is no limb ${i} to hold aside.`);
  const side = limb.name.slice(-1);
  const names = limb.arm ? ['upperarm', 'forearm', 'hand'] : ['thigh', 'shin', 'foot'];
  const own = names.map((name) => parts.all.findIndex((part) => part.name === `${name}.${side}`));
  const others = own.map((mine) =>
    parts.pairs.flatMap(([a, b]) => {
      const other = a === mine ? b : b === mine ? a : -1;
      const arm = /arm|hand/.test(parts.all[other]?.name ?? '');
      return other < 0 || (!limb.arm && arm) ? [] : [other];
    }),
  );
  return { limb, own, others };
}
/** how much deeper than it may be a limb is in anything, at the worst of some moments, metres: 0 if it is clear */
export function meets(make: Maker, parts: Parts, i: number, looks: readonly Look[]): number {
  const { limb, own, others } = partsAbout(make, parts, i);
  const gives = limb.arm ? GIVES.arm : GIVES.leg;
  let worst = 0;
  for (const { bones } of looks)
    for (const { a, b, deep: by } of meetings(parts, bones.wp as V[]))
      if (own.some((mine, k) => (mine === a || mine === b) && others[k]?.includes(mine === a ? b : a)))
        worst = Math.max(worst, by - gives);
  return worst;
}
/** For each moment, what each way tried of holding a limb aside costs, `room` of the parts' thickness being kept. */
function costsOf(make: Maker, parts: Parts, i: number, looks: readonly Look[], room: number): number[][] {
  const { limb, own, others } = partsAbout(make, parts, i);
  const tried = limb.arm ? ARMS : LEGS;
  const out = i % 2 === 0 ? 1 : -1;
  const [, low, , tip] = limb.bones;
  return looks.map(({ moment, bones }) => {
    const wp = bones.wp as V[];
    const bars = parts.all.map((part): Bar => ({ ends: endsOf(part, wp), thick: part.thick }));
    const free = freed(make, moment, i);
    const [elbow, wrist] = [wp[low] as V, wp[tip] as V];
    const last = less((bars[own[2] as number] as Bar).ends[1], wrist);
    const thicks = own.map((one) => (parts.all[one] as Part).thick);
    // (what is further from the limb's root than it could ever reach is not asked about)
    const from = wp[limb.bones[0]] as V;
    const reach = limb.lengths[0] + limb.lengths[1] + long(last) + 0.1;
    const close = others.map((all) =>
      all.flatMap((other) => {
        const bar = bars[other] as Bar;
        const [, t] = nearest([from, from], bar.ends);
        return long(less(from, mix(...bar.ends, t))) < reach + Math.max(...bar.thick) ? [bar] : [];
      }),
    );
    return tried.map((one) => {
      const [x, y, z, w] = metres(one);
      const by = turned(bones.wq[0] as Q, [out * x * free, y * free, z * free]);
      const { root, mid, end } = reaching(make, moment, bones, i, plus(wrist, by), w);
      const tail = plus(end, turned(turnTo(unit(less(wrist, elbow)), unit(less(end, mid))), last));
      const ends: [V, V][] = [
        [mix(root, mid, 0.2), mid],
        [mix(mid, end, 0.05), end],
        [end, tail],
      ];
      let meeting = 0;
      ends.forEach((bar, k) => {
        const mine: Bar = { ends: bar, thick: thicks[k] as [number, number] };
        for (const other of close[k] as Bar[]) meeting += deep(mine, other, room);
      });
      return meeting + HELD * one.reduce((sum, n) => sum + n * n, 0);
    });
  });
}
/** How a limb is held aside all through a pose, or null: as it is. @param look the pose as it is solved */
export function heldAside(make: Maker, parts: Parts, i: number, look: Look): Aside | null {
  if (!meets(make, parts, i, [look])) return null;
  const [cost] = costsOf(make, parts, i, [look], ROOMS[0] as number) as [number[]];
  const tried = make.shapes.limbs[i]?.arm ? ARMS : LEGS;
  return metres(tried[cost.indexOf(Math.min(...cost))] as number[]);
}
/** One limb's way through a move.
 * @param looks the move as it is solved without this, at `looksIn` even steps from end to end
 * @param leaves how it is held in the pose it leaves @param goes and in the one it goes to @param room of `ROOMS` */
export function asideOf(
  make: Maker,
  parts: Parts,
  i: number,
  looks: readonly Look[],
  leaves: Aside | null,
  goes: Aside | null,
  room: number,
): Aside[] {
  const tried = make.shapes.limbs[i]?.arm ? ARMS : LEGS;
  const place = (aside: Aside | null) =>
    tried.findIndex((one) => one.every((n, d) => n === Math.round((aside?.[d] ?? 0) / (STEP[d] as number))));
  const way = cheapest(tried, costsOf(make, parts, i, looks, room), place(leaves), place(goes));
  return smoothed(way.map((one) => metres(tried[one] as number[])));
}
/** the cheapest way through what was tried at every moment, a step at most from one to the next */
function cheapest(tried: number[][], costs: number[][], from_: number, to: number): number[] {
  const next = tried.map((a) =>
    tried.flatMap((b, j) => {
      const far = a.map((n, d) => Math.abs(n - (b[d] as number)));
      return Math.max(...far) > 1 ? [] : [[j, TURNS * far.reduce((x, y) => x + y, 0)] as const];
    }),
  );
  let spent = tried.map((_, j) => (j === from_ ? 0 : Infinity));
  const came = costs.slice(1).map((cost) => {
    const from = tried.map(() => from_);
    const now = tried.map(() => Infinity);
    next.forEach((all, j) => {
      for (const [before, turn] of all) {
        const all_ = (spent[before] as number) + turn + (cost[j] as number);
        if (all_ < (now[j] as number)) [now[j], from[j]] = [all_, before];
      }
    });
    spent = now;
    return from;
  });
  const way = [to];
  for (const from of came.reverse()) way.unshift(from[way[0] as number] as number);
  return way;
}
/** its corners rounded, its two ends as they were */
function smoothed(way: Aside[]): Aside[] {
  let now = way;
  for (let pass = 0; pass < 2; pass++)
    now = now.map((one, k) => {
      const [a, b] = [now[k - 1], now[k + 1]];
      return a && b ? (one.map((x, d) => (2 * x + (a[d] as number) + (b[d] as number)) / 4) as Aside) : one;
    });
  return now;
}
/** how far aside a limb is, so far through its move, of 1 */
export function asideAt(way: Aside[], share: number): Aside {
  const at = Math.min(Math.max(share, 0), 1) * (way.length - 1);
  const k = Math.min(Math.floor(at), way.length - 2);
  const u = at - k;
  const [a, b] = [way[k], way[k + 1]] as [Aside, Aside];
  const [before, after] = [way[k - 1] ?? a, way[k + 2] ?? b];
  return a.map((p, d) => {
    const q = b[d] as number;
    const [m, n] = [(q - (before[d] as number)) / 2, ((after[d] as number) - p) / 2];
    // (a smooth curve through what was chosen)
    return p + u * (m + u * (3 * (q - p) - 2 * m - n + u * (2 * (p - q) + m + n)));
  }) as Aside;
}
