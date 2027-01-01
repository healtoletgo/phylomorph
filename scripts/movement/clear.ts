// Limbs go round the body, not through it. Two poses may each be sound, and the straight way between them lead a hand through a thigh.
// The whole way is looked at beforehand, and each arm or leg that would go through something is carried past it on one side, smoothly.
import { type Body, fk, type Pose, type Skeleton } from '../../src/arising/body.ts';
import { ease, less, long, plus, type Q, times, turned, unit, type V } from '../../src/arising/turns.ts';
import { SIDES, type Side } from './points.ts';
import { limbsOf, reach, standing } from './reach.ts';
import { facing } from './shape.ts';

/** a part between two joints, and how thick it is, metres */
export type Bar = readonly [from: string, to: string, thick: number];
export const barsOf = (side: string): Record<'fore' | 'hand' | 'thigh' | 'shin', Bar> => ({
  fore: [`lowerarm01.${side}`, `wrist.${side}`, 0.035],
  hand: [`wrist.${side}`, `finger3-2.${side}`, 0.022],
  thigh: [`upperleg01.${side}`, `lowerleg01.${side}`, 0.065],
  shin: [`lowerleg01.${side}`, `foot.${side}`, 0.045],
});
export const TRUNK: Bar = ['root', 'spine01', 0.11];
export const HEAD: Bar = ['neck03', 'head', 0.085];
/** how near two lines between joints come */
export function gap(a: V, b: V, c: V, d: V): number {
  const [u, v, w] = [less(b, a), less(d, c), less(a, c)];
  const dots = (x: V, y: V): number => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const [uu, uv, vv, uw, vw] = [dots(u, u), dots(u, v), dots(v, v), dots(u, w), dots(v, w)];
  const within = (x: number): number => Math.max(0, Math.min(1, x));
  const size = uu * vv - uv * uv;
  let s = size > 1e-9 ? within((uv * vw - vv * uw) / size) : 0;
  const t = within((uv * s + vw) / vv);
  s = within((uv * t - uw) / uu);
  return long(less(plus(a, times(u, s)), plus(c, times(v, t))));
}

/** the ways an arm may be carried past something: across to its own side, up and ahead, as the body faces */
const WAYS: readonly V[] = (
  [
    [0, 0, 1],
    [0, 1, 0],
    [1, 0, 0],
    [0, 1, 1],
    [1, 0, 1],
    [1, 1, 0],
    [0, 0, -1],
    [1, 0, -1],
  ] as V[]
).map(unit);
/** a hand is carried no further than this, in steps of so much, and clears by so much, metres */
const [FURTHEST, STEP, CLEARS] = [0.32, 0.02, 0.008];
/** the way is looked at so many times a second; and an arm sets off for its detour so long before, and is back so long after, seconds */
const [LOOKS, EASES] = [20, 0.35];

/** A detour as far as the furthest need near by, less the longer it is until then: so it swells and dies away, and none is left at the
 * way's two ends. @param reaches over how many looks */
const swelling = (far: readonly number[], reaches: number): number[] =>
  far.map((_, i) => {
    const near = far.reduce((sum, need, j) => Math.max(sum, need * (1 - ease(0, reaches, Math.abs(i - j)))), 0);
    const share = i / (far.length - 1);
    return Math.min(near, FURTHEST) * ease(0, 0.12, share) * ease(0, 0.12, 1 - share);
  });
/** the ways two legs may be parted, the left one's: to its own side, or ahead or back; the right goes the other way */
const PARTS: readonly V[] = [
  [1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
];
/** Which way the body faces all along a way, in looks: it turns no faster than somebody does. Who folds forward until their trunk hangs
 * head down seems to face about all at once, and an arm that was carried past a leg to the left was carried to the right a frame later. */
const TURNS = 4 / LOOKS;
export function steadily(faces: readonly number[]): number[] {
  const all: number[] = [];
  for (const face of faces) {
    const last = all.at(-1) ?? face;
    const by = Math.atan2(Math.sin(face - last), Math.cos(face - last));
    all.push(last + Math.max(-TURNS, Math.min(TURNS, by)));
  }
  return all;
}
/** hips over this, metres, are borne by the feet that are on the floor, those lower than the second */
const [STANDS, DOWN] = [0.3, 0.05];

export function clearing(body: Body) {
  const at = (name: string): number => {
    const i = body.h.bones.indexOf(name);
    if (i < 0) throw new Error(`The body has no bone "${name}", which an arm is kept out of.`);
    return i;
  };
  const limbs = limbsOf(body, standing(body).wp);
  const bar = ([from, to, thick]: Bar) => ({ from: at(from), to: at(to), thick });
  const [left, right] = SIDES.map(barsOf) as [ReturnType<typeof barsOf>, ReturnType<typeof barsOf>];
  const solid = [TRUNK, HEAD, left.thigh, right.thigh, left.shin, right.shin].map(bar);
  const mine = { L: [left.fore, left.hand].map(bar), R: [right.fore, right.hand].map(bar) };
  /** how deep each part of an arm is in each other part, with its hand moved by so much and its elbow by half that */
  function deep(sk: Skeleton, side: Side, by: V): number[] {
    const others = side === 'L' ? solid : [...solid, ...mine.L];
    const [elbow, wrist] = [mine[side][0]?.from, mine[side][0]?.to] as [number, number];
    const moved = (i: number): V => plus(sk.wp[i] as V, by, i === elbow ? 0.5 : 1);
    return mine[side].flatMap((part) =>
      others.map((other) => {
        const [a, b] = [moved(part.from === elbow ? elbow : wrist), moved(part.to)];
        return part.thick + other.thick - gap(a, b, sk.wp[other.from] as V, sk.wp[other.to] as V);
      }),
    );
  }
  const legs = (
    [
      [left.shin, right.shin],
      [left.shin, right.thigh],
      [left.thigh, right.shin],
    ] as const
  ).map(([a, b]) => [bar(a), bar(b)] as const);
  const [knees, toes, root] = [
    ['L', 'R'].map((s) => at(`lowerleg01.${s}`)),
    ['L', 'R'].map((s) => at(`toe2-1.${s}`)),
    at('root'),
  ];
  /** how deep the legs are in each other, with each foot moved by so much and its knee by half that */
  function crossed(sk: Skeleton, by: readonly [V, V]): number[] {
    const moved = (i: number, side: 0 | 1): V => {
      const p = sk.wp[i] as V;
      return i === limbs.foot[SIDES[side] as Side].end
        ? plus(p, by[side])
        : i === knees[side]
          ? plus(p, by[side], 0.5)
          : p;
    };
    return legs.map(
      ([a, b]) => a.thick + b.thick - gap(moved(a.from, 0), moved(a.to, 0), moved(b.from, 1), moved(b.to, 1)),
    );
  }
  type Goes = (dir: V, side: Side, yaw: number) => V;
  /** how the legs are parted where they would go through each other */
  function parting(sks: readonly Skeleton[], faces: readonly number[], reaches: number, goes: Goes) {
    const none: [V, V] = [
      [0, 0, 0],
      [0, 0, 0],
    ];
    const [first, last] = [sks[0], sks.at(-1)].map((sk) => crossed(sk as Skeleton, none)) as [number[], number[]];
    const most = first.map((d, k) => Math.max(d, last[k] as number, -CLEARS));
    const clear = (i: number, by: [V, V]): boolean =>
      crossed(sks[i] as Skeleton, by).every((d, k) => d <= (most[k] as number) + 0.004);
    const bad = sks.flatMap((_, i) => (clear(i, none) ? [] : [i]));
    if (!bad.length) return null;
    const high = (i: number, one: number): number => ((sks[i] as Skeleton).wp[one] as V)[1];
    // (a foot that the body stands on stays, and the other goes round it)
    const free = toes.map(
      (toe) => bad.filter((i) => high(i, toe) < DOWN && high(i, root) > STANDS).length < bad.length / 2,
    );
    if (!free.includes(true)) return null;
    const shares = free.map((is) => (is ? 1 / free.filter(Boolean).length : 0)) as [number, number];
    let best: { dir: V; far: number[]; cost: number } | null = null;
    for (const dir of PARTS) {
      const far = sks.map(() => 0);
      let cost = 0;
      for (const i of bad) {
        const yaw = faces[i] as number;
        const ways = [goes(dir, 'L', yaw), goes([dir[0], 0, -dir[2]], 'R', yaw)] as [V, V];
        let by = STEP;
        while (by < FURTHEST && !clear(i, [times(ways[0], by * shares[0]), times(ways[1], by * shares[1])])) by += STEP;
        far[i] = by;
        cost += by >= FURTHEST ? 4 * FURTHEST : by;
      }
      if (!best || cost < best.cost) best = { dir, far, cost };
    }
    const { dir, far } = best as { dir: V; far: number[] };
    return { dir, shares, swell: swelling(far, reaches) };
  }
  /** @param way the body at each second of a way
   * @returns keeps the arms of a pose of that way out of the body; null if nothing is in the way */
  return (way: (seconds: number) => Pose, seconds: number): ((pose: Pose, time: number) => void) | null => {
    const count = Math.max(6, Math.ceil(seconds * LOOKS));
    const sks = Array.from({ length: count + 1 }, (_, i) => fk(body, way((seconds * i) / count)));
    const faces = steadily(sks.map((sk) => facing(body, sk)));
    const goes = (dir: V, side: Side, yaw: number): V =>
      turned([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] as Q, [side === 'L' ? dir[0] : -dir[0], dir[1], dir[2]]);
    const detours = SIDES.flatMap((side) => {
      const [first, last] = [sks[0], sks.at(-1)].map((sk) => deep(sk as Skeleton, side, [0, 0, 0])) as [
        number[],
        number[],
      ];
      // (what touches at either end may touch all the way)
      const most = first.map((d, k) => Math.max(d, last[k] as number, -CLEARS));
      const clear = (i: number, by: V): boolean =>
        deep(sks[i] as Skeleton, side, by).every((d, k) => d <= (most[k] as number) + 0.004);
      const bad = sks.flatMap((_, i) => (clear(i, [0, 0, 0]) ? [] : [i]));
      if (!bad.length) return [];
      let best: { dir: V; far: number[]; cost: number } | null = null;
      for (const dir of WAYS) {
        const far = sks.map(() => 0);
        let cost = 0;
        for (const i of bad) {
          const one = goes(dir, side, faces[i] as number);
          let by = STEP;
          while (by < FURTHEST && !clear(i, times(one, by))) by += STEP;
          far[i] = by;
          cost += by >= FURTHEST ? 4 * FURTHEST : by;
        }
        if (!best || cost < best.cost) best = { dir, far, cost };
      }
      const { dir, far } = best as { dir: V; far: number[] };
      const swell = swelling(far, Math.max(1, (EASES * count) / seconds));
      return [{ side, dir, swell }];
    });
    const parted = parting(sks, faces, Math.max(1, (EASES * count) / seconds), goes);
    if (!detours.length && !parted) return null;
    return (pose, time) => {
      const x = Math.max(0, Math.min(count, (time / seconds) * count));
      const i = Math.min(count - 1, Math.floor(x));
      // (a way begins and ends just in its poses, however near to one something is gone round)
      const rim = Math.min(EASES, seconds / 4);
      const within = ease(0, rim, time) * ease(0, rim, seconds - time);
      const now = (swell: readonly number[]): number =>
        within * ((swell[i] as number) + ((swell[i + 1] as number) - (swell[i] as number)) * (x - i));
      const [face, next] = [faces[i], faces[i + 1]] as [number, number];
      const yaw = face + (next - face) * (x - i);
      if (parted && now(parted.swell) > 1e-4) {
        const sk = fk(body, pose);
        SIDES.forEach((side, k) => {
          const share = parted.shares[k] as number;
          const { dir } = parted;
          const limb = limbs.foot[side];
          const off = goes(k ? [dir[0], 0, -dir[2]] : dir, side, yaw);
          if (share)
            reach(body, pose, limb, plus(sk.wp[limb.end] as V, off, share * now(parted.swell)), sk.wq[limb.end] as Q);
        });
      }
      for (const { side, dir, swell } of detours) {
        const by = now(swell);
        if (by < 1e-4) continue;
        const sk = fk(body, pose);
        const limb = limbs.hand[side];
        reach(body, pose, limb, plus(sk.wp[limb.end] as V, goes(dir, side, yaw), by), null);
      }
    };
  };
}
