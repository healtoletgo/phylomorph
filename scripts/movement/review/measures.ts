// What can be measured of how a body goes from one pose to another, the same for a made way and for one that somebody was recorded
// going, so that the one can be held against the other (meta/reviews/transitions.md).
import { type Body, fk, type Pose, type Skeleton } from '../../../src/arising/body.ts';
import { less, long, mix, type Q, slerp, type V } from '../../../src/arising/turns.ts';
import { type Bar, barsOf, gap, HEAD, TRUNK } from '../clear.ts';
import { SIDES } from '../points.ts';
import { rollsOf } from '../route.ts';
import { between, facing, type Shape, shaper } from '../shape.ts';
import { RISES, unborne, weigher } from '../weight.ts';
import people from './people.json' with { type: 'json' };

/** looks a second: recordings differ, so all are measured at one rate */
export const RATE = 30;

/** Each is worse the more there is of it. */
export interface Measures {
  /** the fastest any joint goes, metres a second */
  fast: number;
  /** the most any joint's speed changes, metres a second each second: a jolt */
  jolt: number;
  /** the fastest any bone turns on its parent, degrees a second */
  spin: number;
  /** how often the whole body all but stops on the way */
  halts: number;
  /** how much longer the way is than the straight one, as the sum over hands, head and hips, 1 for straight */
  round: number;
  /** the hips up and down more than they had to, metres */
  bobs: number;
  /** a foot on the floor going along it, metres in all */
  slides: number;
  /** the weight outside what bears it, metres, over the whole way, beyond a line between its ends (`unborne`) */
  falls: number;
  /** a forearm, hand or shin in another part of the body, metres deeper than at the ends */
  through: number;
  /** the trunk leaning further from upright than at either end, degrees */
  leans: number;
  /** a joint beyond a straight line between its two ends, degrees, the most of any elbow or knee */
  strays: number;
  /** seconds for each thirty degrees between its ends */
  slow: number;
}
/** a way as it was measured, and how much higher the hips end than they began, metres: by that it is held against people's */
export type Measured = Measures & { rises: number };
export const NAMES = [
  ...(['fast', 'jolt', 'spin', 'halts', 'round', 'bobs'] as const),
  ...(['slides', 'falls', 'through', 'leans', 'strays', 'slow'] as const),
];

const [L, R] = [barsOf('L'), barsOf('R')];
/** the parts that may not go into each other */
const APART: readonly (readonly [Bar, Bar])[] = [
  ...[L, R].flatMap((one) =>
    [one.fore, one.hand].flatMap((arm) =>
      [TRUNK, HEAD, L.thigh, R.thigh, L.shin, R.shin].map((b) => [arm, b] as const),
    ),
  ),
  ...[L.fore, L.hand].flatMap((a) => [R.fore, R.hand].map((b) => [a, b] as const)),
  ...([
    [L.shin, R.shin],
    [L.shin, R.thigh],
    [L.thigh, R.shin],
  ] as const),
];
/** The same way at even times. @param at the poses, and the second of each */
export function evenly(poses: readonly Pose[], at: readonly number[]): Pose[] {
  const [first, last] = [at[0] as number, at.at(-1) as number];
  const count = Math.max(4, Math.round((last - first) * RATE) + 1);
  let i = 0;
  return Array.from({ length: count }, (_, k) => {
    const t = first + ((last - first) * k) / (count - 1);
    while (i < at.length - 2 && (at[i + 1] as number) < t) i++;
    const [a, b] = [poses[i], poses[i + 1]] as [Pose, Pose];
    const u = Math.max(0, Math.min(1, (t - (at[i] as number)) / ((at[i + 1] as number) - (at[i] as number) || 1)));
    const q = new Float32Array(a.q.length);
    for (let n = 0; n < q.length; n += 4)
      q.set(slerp([...a.q.subarray(n, n + 4)] as unknown as Q, [...b.q.subarray(n, n + 4)] as unknown as Q, u), n);
    return { p: mix(a.p, b.p, u), q };
  });
}
const DEGREES = 180 / Math.PI;
const most = (list: readonly number[]): number => list.reduce((a, b) => Math.max(a, b), 0);

/** measure a way given at `RATE` looks a second */
export function measuring(body: Body): (poses: readonly Pose[]) => Measured {
  const at = (name: string): number => {
    const i = body.h.bones.indexOf(name);
    if (i < 0) throw new Error(`The body has no bone "${name}", which its way is measured by.`);
    return i;
  };
  const shape = shaper(body);
  const weight = weigher(body);
  const rolls = rollsOf(body);
  const bars = APART.map((pair) => pair.map(([from, to, thick]) => [at(from), at(to), thick] as const));
  const main = [
    'root',
    'head',
    ...SIDES.flatMap((s) => ['wrist', 'lowerarm01', 'lowerleg01', 'foot'].map((b) => `${b}.${s}`)),
  ].map(at);
  const ends = ['root', 'head', 'wrist.L', 'wrist.R'].map(at);
  const toes = SIDES.map((side) => at(`toe2-1.${side}`));
  const turning = body.h.bones.flatMap((bone, i) =>
    /^(root|spine|neck|head|clavicle|upper|lower|wrist|foot)/.test(bone) ? [i] : [],
  );
  const bends = SIDES.flatMap((s) => [
    [`upperarm01.${s}`, `lowerarm01.${s}`, `wrist.${s}`].map(at),
    [`upperleg01.${s}`, `lowerleg01.${s}`, `foot.${s}`].map(at),
  ]) as [number, number, number][];
  const [root, neck] = [at('root'), at('neck01')];
  const deep = (sk: Skeleton): number[] =>
    bars.map((pair) => {
      const [[a, b, r], [c, d, s]] = pair as unknown as [[number, number, number], [number, number, number]];
      return Math.max(0, r + s - gap(sk.wp[a] as V, sk.wp[b] as V, sk.wp[c] as V, sk.wp[d] as V));
    });
  const bent = (sk: Skeleton): number[] =>
    bends.map(([a, b, c]) => {
      const [p, q] = [less(sk.wp[a] as V, sk.wp[b] as V), less(sk.wp[c] as V, sk.wp[b] as V)];
      const near = (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / (long(p) * long(q));
      return Math.acos(Math.max(-1, Math.min(1, near))) * DEGREES;
    });
  const lean = (sk: Skeleton): number => {
    const up = less(sk.wp[neck] as V, sk.wp[root] as V);
    return Math.acos(Math.max(-1, Math.min(1, up[1] / long(up)))) * DEGREES;
  };
  return (poses) => {
    const sks = poses.map((pose) => fk(body, pose));
    const [first, last] = [sks[0], sks.at(-1)] as [Skeleton, Skeleton];
    const n = sks.length;
    const step = (i: number, k: number): V => less(sks[i + 1]?.wp[k] as V, sks[i]?.wp[k] as V);
    let [fast, jolt, spin, slides] = [0, 0, 0, 0];
    for (let i = 0; i < n - 1; i++) {
      for (const k of main) {
        fast = Math.max(fast, long(step(i, k)) * RATE);
        if (i > 0) jolt = Math.max(jolt, long(less(step(i, k), step(i - 1, k))) * RATE * RATE);
      }
      for (const k of turning) {
        let same = 0;
        for (let c = 0; c < 4; c++) same += (poses[i]?.q[4 * k + c] as number) * (poses[i + 1]?.q[4 * k + c] as number);
        spin = Math.max(spin, 2 * Math.acos(Math.min(1, Math.abs(same))) * DEGREES * RATE);
      }
      for (const k of toes) {
        const [a, b] = [sks[i]?.wp[k], sks[i + 1]?.wp[k]] as [V, V];
        if (a[1] < 0.04 && b[1] < 0.04) slides += Math.hypot(a[0] - b[0], a[2] - b[2]);
      }
    }
    // (over a tenth of a second, or trembling would be motion)
    const shapes = sks.map(shape);
    const speeds = shapes
      .slice(3)
      .map(
        (one, i) =>
          between(shapes[i] as Shape, one) + 60 * long(less(sks[i + 3]?.wp[root] as V, sks[i]?.wp[root] as V)),
      );
    const quick = [...speeds].sort((a, b) => a - b)[Math.floor(speeds.length * 0.7)] ?? 0;
    let [halts, peak, dip] = [0, 0, Infinity];
    for (const v of speeds) {
      if (v > 0.5 * quick) {
        if (peak && dip < 0.22 * quick) halts++;
        [peak, dip] = [v, Infinity];
      } else if (peak) dip = Math.min(dip, v);
    }
    const way = (k: number): number => {
      let sum = 0;
      for (let i = 0; i < n - 3; i += 3) sum += long(less(sks[Math.min(n - 1, i + 3)]?.wp[k] as V, sks[i]?.wp[k] as V));
      return sum;
    };
    const straight = ends.reduce((sum, k) => sum + long(less(last.wp[k] as V, first.wp[k] as V)), 0);
    const high = sks.map((sk) => (sk.wp[root] as V)[1]);
    const outs = sks.map((sk) => weight(sk) ?? 0.3);
    const [deepA, deepB] = [deep(first), deep(last)];
    const through = most(
      sks.flatMap((sk) => deep(sk).map((d, k) => d - Math.max(deepA[k] as number, deepB[k] as number))),
    );
    const [bentA, bentB] = [bent(first), bent(last)];
    const strays = most(
      sks.flatMap((sk) =>
        bent(sk).map((d, k) => {
          const [a, b] = [bentA[k] as number, bentB[k] as number];
          return Math.max(d - Math.max(a, b), Math.min(a, b) - d);
        }),
      ),
    );
    const far = between(shapes[0] as Shape, shapes.at(-1) as Shape);
    return {
      ...{ fast, jolt, spin, halts, slides, through, strays },
      round: ends.reduce((sum, k) => sum + way(k), 0) / Math.max(0.3, straight),
      bobs: Math.max(
        0,
        high.slice(1).reduce((sum, y, i) => sum + Math.abs(y - (high[i] as number)), 0) - rolls.travels(first, last),
      ),
      falls: unborne(outs),
      leans: Math.max(0, most(sks.map(lean)) - Math.max(lean(first), lean(last))),
      rises: (high.at(-1) as number) - (high[0] as number),
      slow: ((n - 1) / RATE / Math.max(15, far)) * 30,
    };
  };
}
/** how far round a body has turned about the vertical by each look, radians */
export function headings(body: Body, poses: readonly Pose[]): number[] {
  let [was, sum] = [0, 0];
  return poses.map((pose, i) => {
    const yaw = facing(body, fk(body, pose));
    if (i) sum += Math.atan2(Math.sin(yaw - was), Math.cos(yaw - was));
    was = yaw;
    return sum;
  });
}

type Theirs = Record<keyof Measures, [half: number, tenths: number, most: number]>;
/** the sorts of move that are measured apart: one that ends about as high as it began, and one up or down */
export const SORTS = ['level', 'up or down'] as const;
export type Sort = (typeof SORTS)[number];
export const sortOf = ({ rises }: Pick<Measured, 'rises'>): Sort => (Math.abs(rises) > RISES ? 'up or down' : 'level');
// (brought in, not read: the page judges ways too, and has no files)
const THEIRS = people['half, nine tenths and 97 in 100 have less than'] as unknown as Record<Sort, Theirs>;
/** what half, nine tenths and 97 in 100 of people's own moves of a sort have less than, by each measure (people.ts) */
export const peoples = (sort: Sort): Theirs => THEIRS[sort];
/** the faults of a way: whatever it has more of than all but 3 in 100 of people's own moves of its sort */
export const faultsOf = (is: Measured): (keyof Measures)[] =>
  NAMES.filter((name) => is[name] > peoples(sortOf(is))[name][2] + 1e-6);
/** the measures of a way that is still to be looked at */
export function measuringWays(body: Body): (at: (seconds: number) => Pose, seconds: number) => Measured {
  const measure = measuring(body);
  return (at, seconds) => {
    const count = Math.max(4, Math.round(seconds * RATE));
    return measure(Array.from({ length: count + 1 }, (_, i) => at((seconds * i) / count)));
  };
}
