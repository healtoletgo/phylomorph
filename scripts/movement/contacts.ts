// What touched in a take, touches on our body: after each limb goes the performer's way (retarget.ts), planted feet are kept
// where they stand, hands on the floor are laid on it, and hands that met meet (meta/design/movement-library.md).
import { type Body, fk, type Pose, type Skeleton } from '../../src/arising/body.ts';
import { bend } from '../../src/arising/limbs.ts';
import {
  cross,
  ease,
  frameTo,
  less,
  long,
  mix,
  plus,
  type Q,
  qmul,
  slerp,
  times,
  turned,
  turnTo,
  UP,
  undo,
  unit,
  type V,
} from '../../src/arising/turns.ts';
import { middle, type Point, type Points, pointsOf, SIDES, type Side } from './points.ts';
import { retargeter } from './retarget.ts';
import { bridged, pointsAt, type Take } from './take.ts';

/** slower than this, metres a second, and as near the floor as this, metres, a foot or hand is down */
const SLOW = 0.3;
const NEAR = 0.05;
/** a heel this much higher than when it stands is up: the foot is on its ball */
const HEEL = 0.05;
/** nearer to each other than this, metres, two hands are together */
const MEET = 0.16;
/** the shortest time a touch lasts, and over how long it comes and goes, seconds */
const LASTS = 0.12;
const COMES = 0.12;
/** no two frames that belong together are this far apart, seconds */
const BREAK = 0.5;

export type Touch = 'sole' | 'ball' | 'palm';
export interface Moving {
  poses: Pose[];
  /** for each frame, what is down */
  down: Partial<Record<`foot.${Side}` | `hand.${Side}`, Touch>>[];
  /** whether every main joint was seen, or near enough to it in time: in other frames some are only held */
  seen: boolean[];
  /** and whether the hands are together */
  together: boolean[];
  /** metres, the mean over the frames that touch: how far feet slid and hands were from each other's true place, before and after */
  said: Record<'slid' | 'apart', { before: number; after: number; frames: number }>;
}
export interface Limb {
  upper: number;
  lower: number[];
  end: number;
  lengths: [number, number];
  /** which way the bend goes for a straight limb, at rest, as `bend` takes it */
  hinge: V;
}
const share = (list: readonly number[], at: number): number => {
  const sorted = [...list].filter(Number.isFinite).sort((a, b) => a - b);
  return sorted[Math.floor(at * (sorted.length - 1))] ?? NaN;
};

export function limbsOf(body: Body, rest: V[]) {
  const at = (name: string) => body.h.bones.indexOf(name);
  const of = (upper: string, lower: string[], end: string): Limb => {
    const [a, b, c] = [at(upper), at(lower[0] as string), at(end)];
    const [p, q, r] = [rest[a], rest[b], rest[c]] as [V, V, V];
    return {
      ...{ upper: a, lower: lower.map(at), end: c, lengths: [long(less(q, p)), long(less(r, q))] },
      hinge: end.startsWith('foot') ? [-1, 0, 0] : unit(cross(less(r, p), less(q, p))),
    };
  };
  return {
    foot: { L: of('upperleg01.L', ['lowerleg01.L'], 'foot.L'), R: of('upperleg01.R', ['lowerleg01.R'], 'foot.R') },
    hand: {
      L: of('upperarm01.L', ['lowerarm01.L', 'lowerarm02.L'], 'wrist.L'),
      R: of('upperarm01.R', ['lowerarm01.R', 'lowerarm02.R'], 'wrist.R'),
    },
  };
}
/** the side a limb's middle joint bends about, in the world: as it is bent, or as it bends at rest if it is nearly straight */
export function hingeOf(sk: Skeleton, limb: Limb): V {
  const [root, mid, end] = [limb.upper, limb.lower[0] as number, limb.end].map((i) => sk.wp[i] as V) as [V, V, V];
  const bent = cross(unit(less(end, root)), unit(less(mid, root)));
  const usual = turned(sk.wq[limb.upper] as Q, limb.hinge);
  return unit(mix(usual, long(bent) > 1e-6 ? unit(bent) : usual, ease(0.02, 0.12, long(bent))));
}
/** Move a limb's end to a place, turned so; the joint between bends the way it bent. Only as far as the limb is long.
 * @param given the side to bend about, if it is not to be told from the pose */
export function reach(body: Body, pose: Pose, limb: Limb, to: V, turn: Q | null, given?: V): void {
  const { parents } = body.h;
  const sk = fk(body, pose);
  const [root, mid, end] = [limb.upper, limb.lower[0] as number, limb.end].map((i) => sk.wp[i] as V) as [V, V, V];
  const hinge = given ?? hingeOf(sk, limb);
  const laid = bend(root, to, limb.lengths[0], limb.lengths[1], hinge);
  const up = turnTo(unit(less(mid, root)), unit(less(laid.mid, root)));
  const low = turnTo(unit(less(end, mid)), unit(less(laid.end, laid.mid)));
  const whole = new Map<number, Q>([[limb.upper, qmul(up, sk.wq[limb.upper] as Q)]]);
  for (const i of limb.lower) whole.set(i, qmul(low, sk.wq[i] as Q));
  whole.set(limb.end, turn ?? (sk.wq[limb.end] as Q));
  for (const [i, q] of whole) {
    const parent = parents[i] as number;
    pose.q.set(qmul(undo(whole.get(parent) ?? (sk.wq[parent] as Q)), q), 4 * i);
  }
}
/** runs of true that last, as [first, after the last] */
function runs(on: readonly boolean[], times_: readonly number[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < on.length; i++) {
    if (!on[i]) continue;
    const from = i;
    // (a break in the recording ends a touch: nobody saw what was between)
    i++;
    while (i < on.length && on[i] && (times_[i] as number) - (times_[i - 1] as number) < BREAK) i++;
    if ((times_[i - 1] as number) - (times_[from] as number) >= LASTS) out.push([from, i]);
    i--;
  }
  return out;
}
/** how much a touch holds at each frame: whole while it lasts, and coming and going outside it */
function holds(run: readonly [number, number], times_: readonly number[], i: number): number {
  const t = times_[i] as number;
  const [a, b] = [times_[run[0]] as number, times_[run[1] - 1] as number];
  return t < a ? ease(a - COMES, a, t) : t > b ? 1 - ease(b, b + COMES, t) : 1;
}

/** how far a joint's middle is over the floor when its flesh rests on it, metres, by the bone's name */
export const FLESH: readonly (readonly [RegExp, number])[] = [
  [/^toe/, 0.012],
  [/^(foot|wrist|finger|metacarpal)/, 0.015],
  [/^lowerleg/, 0.055],
  [/^(root|upperleg|spine|neck|head|clavicle|scapula|shoulder|upperarm)/, 0.08],
  [/^lowerarm/, 0.04],
  // (the face, for who lies on it)
  [/^(levator|oris|oculi|orbicularis|risorius|jaw)/, 0.015],
];
/** places in time, each the mean of those about it, near ones counting most, over so many seconds */
function smoothed(list: readonly V[], t: readonly number[], over: number): V[] {
  return list.map((_, i) => {
    let [sum, all]: [V, number] = [[0, 0, 0], 0];
    for (const way of [-1, 1])
      for (let j = way < 0 ? i : i + 1; j >= 0 && j < list.length; j += way) {
        const gone = Math.abs((t[j] as number) - (t[i] as number));
        if (gone >= 3 * over) break;
        const w = Math.exp(-(gone * gone) / (2 * over * over));
        sum = plus(sum, list[j] as V, w);
        all += w;
      }
    return times(sum, 1 / all);
  });
}
/** how far to raise a pose, or lower it, for what is lowest of it to rest on the floor */
export function restsAt(body: Body, pose: Pose): number {
  const { wp } = fk(body, pose);
  return Math.max(
    ...body.h.bones.map((name, i) => (FLESH.find(([which]) => which.test(name))?.[1] ?? -Infinity) - (wp[i] as V)[1]),
  );
}
/** Nothing is under the floor: hands that would be are raised by their arms, and for the rest the whole body is, smoothly. */
export function lifted(body: Body, poses: Pose[], limbs: ReturnType<typeof limbsOf>, t: readonly number[]): void {
  const needs = body.h.bones.map((name) => FLESH.find(([which]) => which.test(name))?.[1]);
  const hand = body.h.bones.map((name) => /^(wrist|finger|metacarpal)/.test(name));
  const under = (pose: Pose, hands: boolean, side = ''): number => {
    const sk = fk(body, pose);
    return sk.wp.reduce((most, p, i) => {
      const need = needs[i];
      if (need === undefined || hand[i] !== hands || !body.h.bones[i]?.endsWith(side)) return most;
      return Math.max(most, need - p[1]);
    }, 0);
  };
  const short = poses.map((pose) => under(pose, false));
  poses.forEach((pose, i) => {
    let up = 0;
    for (const way of [-1, 1])
      for (let j = i; j >= 0 && j < t.length; j += way) {
        const gone = Math.abs((t[j] as number) - (t[i] as number));
        if (gone > 0.3) break;
        up = Math.max(up, (short[j] as number) * (1 - ease(0, 0.3, gone)));
      }
    pose.p = plus(pose.p, [0, up, 0]);
    for (const side of SIDES) {
      const low = under(pose, true, `.${side}`);
      if (low <= 0) continue;
      const limb = limbs.hand[side];
      reach(body, pose, limb, plus(fk(body, pose).wp[limb.end] as V, [0, low, 0]), null);
    }
  });
}

const MAIN = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'] as const;
const whole = (points: Points): boolean => SIDES.every((side) => MAIN.every((name) => points[`${name}.${side}`]));
/** the length of a leg, or NaN where not all of it was seen */
function legOf(points: Points, side: Side): number {
  const [hip, knee, ankle] = [points[`hip.${side}`], points[`knee.${side}`], points[`ankle.${side}`]];
  return hip && knee && ankle ? long(less(hip, knee)) + long(less(knee, ankle)) : NaN;
}
/** the rig at rest, on its own place */
export function standing(body: Body): Skeleton {
  const still = new Float32Array(body.h.bones.length * 4);
  for (let i = 0; i < body.h.bones.length; i++) still[4 * i + 3] = 1;
  return fk(body, { p: [body.rest[0] ?? 0, body.rest[1] ?? 0, body.rest[2] ?? 0], q: still });
}
export function moving(body: Body, given: Take): Moving {
  const take = bridged(given);
  const stood = standing(body);
  const rest = pointsOf(body, stood) as Required<Points>;
  const limbs = limbsOf(body, stood.wp);
  const seen = take.times.map((_, i) => pointsAt(take, i));
  const t = take.times;
  const y = (name: Point) => seen.map((points) => points[name]?.[1] ?? NaN);

  // how the performer's size and floor become ours
  const theirs = share(
    seen.flatMap((points) => SIDES.map((side) => legOf(points, side))),
    0.5,
  );
  if (!(theirs > 0.1)) throw new Error(`The take "${take.name}" never shows a whole leg, so its size is not known.`);
  const grow = legOf(rest, 'L') / theirs;
  const lowest = { toe: 0, ankle: 0 };
  for (const name of ['toe', 'ankle'] as const)
    lowest[name] = share(
      SIDES.flatMap((side) => y(`${name}.${side}`)),
      0.04,
    );
  const retarget = retargeter(body);
  const poses = seen.map((points) => retarget(points).pose);
  const placeOf = (points: Points, i: number): V => {
    const hips = middle(points, 'hip');
    if (!hips) return i ? (poses[i - 1] as Pose).p : [0, rest['hip.L'][1], 0];
    return [grow * hips[0], grow * (hips[1] - lowest.ankle) + rest['ankle.L'][1], grow * hips[2]];
  };
  const hipsOf = (pose: Pose): V => middle(pointsOf(body, fk(body, pose)), 'hip') as V;
  poses.forEach((pose, i) => {
    const off = less(placeOf(seen[i] as Points, i), hipsOf(pose));
    if (middle(seen[i] as Points, 'hip')) pose.p = plus(pose.p, off);
    else if (i) pose.p = [...(poses[i - 1] as Pose).p];
  });

  // what is down
  const speed = (name: Point, i: number): number => {
    const [a, b] = [Math.max(0, i - 2), Math.min(seen.length - 1, i + 2)];
    const [p, q] = [seen[a]?.[name], seen[b]?.[name]];
    return p && q && b > a ? long(less(q, p)) / ((t[b] as number) - (t[a] as number)) : NaN;
  };
  const down: Moving['down'] = seen.map(() => ({}));
  interface Planted {
    limb: Limb;
    run: [number, number];
    /** where the end joint goes at each frame of it, and how it is turned */
    at: (i: number) => { at: V; turn: Q | null };
    foot: boolean;
  }
  const planted: Planted[] = [];
  const before = poses.map((pose) => fk(body, pose));
  const mean = (run: readonly [number, number], of: (i: number) => V): V =>
    times(
      Array.from({ length: run[1] - run[0] }, (_, k) => of(run[0] + k)).reduce((a, b) => plus(a, b)),
      1 / (run[1] - run[0]),
    );
  let [slid, slides] = [0, 0];
  for (const side of SIDES) {
    const [toe, ankle] = [`toe.${side}`, `ankle.${side}`] as const;
    const limb = limbs.foot[side];
    const tip = body.h.bones.indexOf(`toe2-1.${side}`);
    const on = seen.map((points, i) => {
      const at = points[toe];
      return Boolean(at && at[1] < lowest.toe + NEAR / grow && speed(toe, i) < SLOW);
    });
    for (const run of runs(on, t)) {
      const toes = mean(run, (i) => (before[i] as Skeleton).wp[tip] as V);
      toes[1] = rest[toe][1];
      const fromToe = less(rest[ankle], rest[toe]);
      for (let i = run[0]; i < run[1]; i++) {
        const up = (seen[i]?.[ankle]?.[1] ?? lowest.ankle) > lowest.ankle + HEEL / grow;
        (down[i] as Moving['down'][number])[`foot.${side}`] = up ? 'ball' : 'sole';
        slides++;
        const was = (before[i] as Skeleton).wp[tip] as V;
        slid += Math.hypot(was[0] - toes[0], was[2] - toes[2]);
      }
      // (a foot that stands keeps its heading, and lies flat as far as its heel is down)
      const lies = (i: number) => {
        const k = Math.max(run[0], Math.min(run[1] - 1, i));
        const own = (before[i] as Skeleton).wq[limb.end] as Q;
        const ahead = turned(own, less(rest[toe], rest[ankle]));
        const flat = frameTo(unit([0, 0, 1]), UP, unit([ahead[0], 0, ahead[2]]), UP);
        const high = (seen[k]?.[ankle]?.[1] ?? lowest.ankle) - lowest.ankle;
        const level = 1 - ease(0.4 * HEEL, 1.6 * HEEL, high * grow);
        const turn = level > 0 ? slerp(own, flat, level) : own;
        return { at: plus(toes, turned(turn, fromToe)), turn };
      };
      planted.push({ limb, run, at: lies, foot: true });
    }
    const palm = `knuckle.index.${side}` as const;
    const wrist = `wrist.${side}` as const;
    const floor = lowest.toe;
    const laid = seen.map((points, i) => {
      const [a, b] = [points[palm], points[wrist]];
      return Boolean(a && b && a[1] < floor + 2 * NEAR && b[1] < floor + 0.14 && speed(wrist, i) < SLOW);
    });
    for (const run of runs(laid, t)) {
      const hand = limbs.hand[side];
      const at = mean(run, (i) => (before[i] as Skeleton).wp[hand.end] as V);
      at[1] = 0.05;
      for (let i = run[0]; i < run[1]; i++) (down[i] as Moving['down'][number])[`hand.${side}`] = 'palm';
      planted.push({ limb: hand, run, at: () => ({ at, turn: null }), foot: false });
    }
  }

  // the body goes with what is planted, so that no leg has to stretch for it, and then each limb reaches its place
  const moves = poses.map((_, i): V => {
    let [sum, all]: [V, number] = [[0, 0, 0], 0];
    for (const one of planted) {
      const w = one.foot ? holds(one.run, t, i) : 0;
      if (w <= 0) continue;
      sum = plus(sum, less(one.at(i).at, (before[i] as Skeleton).wp[one.limb.end] as V), w);
      all += w;
    }
    return all ? times(sum, 1 / Math.max(1, all)) : [0, 0, 0];
  });
  const eased = smoothed(moves, t, 0.15);
  let [slidAfter, apart, apartAfter, met] = [0, 0, 0, 0];
  const together: boolean[] = [];
  const near = seen.map((points) => {
    const [a, b] = [points['knuckle.index.L'], points['knuckle.index.R']];
    const [c, d] = [points['wrist.L'], points['wrist.R']];
    return a && b && c && d ? Math.min(long(less(a, b)), long(less(c, d))) < MEET / grow : false;
  });
  const meets = runs(near, t);
  poses.forEach((pose, i) => {
    pose.p = plus(pose.p, eased[i] as V);
    for (const one of planted) {
      const w = holds(one.run, t, i);
      if (w <= 0) continue;
      const now = fk(body, pose);
      const goal = one.at(i);
      const was = now.wp[one.limb.end] as V;
      reach(body, pose, one.limb, mix(was, goal.at, w), goal.turn && slerp(now.wq[one.limb.end] as Q, goal.turn, w));
    }
    const w = Math.max(0, ...meets.map((run) => holds(run, t, i)));
    together.push(meets.some(([a, b]) => i >= a && i < b));
    const [l, r] = [seen[i]?.['wrist.L'], seen[i]?.['wrist.R']];
    if (w > 0 && l && r) {
      const now = fk(body, pose);
      const [a, b] = [now.wp[limbs.hand.L.end] as V, now.wp[limbs.hand.R.end] as V];
      const should = less(l, r);
      const off = less(should, less(a, b));
      reach(body, pose, limbs.hand.L, plus(a, off, w / 2), null);
      reach(body, pose, limbs.hand.R, plus(b, off, -w / 2), null);
      if (together[i]) {
        const after = fk(body, pose);
        met++;
        apart += long(off);
        apartAfter += long(less(should, less(after.wp[limbs.hand.L.end] as V, after.wp[limbs.hand.R.end] as V)));
      }
    }
  });
  lifted(body, poses, limbs, t);
  for (const one of planted) {
    if (!one.foot) continue;
    const tip = body.h.bones.indexOf(one.limb === limbs.foot.L ? 'toe2-1.L' : 'toe2-1.R');
    const at = Array.from(
      { length: one.run[1] - one.run[0] },
      (_, k) => fk(body, poses[one.run[0] + k] as Pose).wp[tip] as V,
    );
    const centre = times(
      at.reduce((a, b) => plus(a, b)),
      1 / at.length,
    );
    for (const p of at) slidAfter += Math.hypot(p[0] - centre[0], p[2] - centre[2]);
  }
  const per = (sum: number, n: number): number => (n ? sum / n : 0);
  return {
    ...{
      poses,
      down,
      together,
      seen: seen.map(whole),
    },
    said: {
      slid: { before: per(slid, slides), after: per(slidAfter, slides), frames: slides },
      apart: { before: per(apart, met), after: per(apartAfter, met), frames: met },
    },
  };
}
