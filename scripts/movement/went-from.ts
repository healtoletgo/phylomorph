// Finds the ways people went between the library's poses: each time a recording goes from near one to near another, and of those the
// middle of what several people did. One person's own way is never kept: what they did stays on this machine.
import { type Body, fk, type Pose, type Skeleton } from '../../src/arising/body.ts';
import { less, type Q, qmul, slerp, turned, type V } from '../../src/arising/turns.ts';
import { SIDES, type Side } from './points.ts';
import { between, facing, type Shape, shaper } from './shape.ts';
import { bonesOf, MOMENTS, type Step, type Told, type Went } from './went.ts';

/** a body this near a pose is in it, or passes it, degrees; the same as for a hold */
const SAME = 17;
/** and with its hips no further above or below, metres */
const LEVEL = 0.2;
/** a way lasts from so long to so long, seconds: a longer one stopped, or went by something the library has not */
const LASTS = [0.15, 4] as const;
/** ways further than this from the one nearest to all are other ways, degrees */
const ALIKE = 20;
/** a foot is off the floor when its toes are this high, metres, or go this fast, metres a second */
const OFF = { high: 0.07, fast: 0.5 };

export interface Known {
  shape: Shape;
  high: number;
}
/** one time somebody went from pose to pose, each by twice its place in the library, and one more for its other side */
export interface Once {
  from: number;
  to: number;
  person: string;
  seconds: number;
  place: V[];
  turns: Float32Array[];
  steps: [Step, Step];
}
const about = (yaw: number): Q => [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];

/** the ways in one take, each from a pose whose own side it is: one that began in an other side is told as in a mirror */
export function onces(
  body: Body,
  known: readonly Known[],
  person: string,
  times: readonly number[],
  seen: readonly boolean[],
  poses: readonly Pose[],
): Once[] {
  const shape = shaper(body);
  const root = body.h.parents.indexOf(-1);
  // (each made when it is asked for: a long recording's all at once are more than fits)
  const sks = (f: number): Skeleton => fk(body, poses[f] as Pose);
  // which pose the body is nearest, every other frame, and in each stay the moment it is nearest
  const stays: { pose: number; frame: number; far: number }[] = [];
  let was = -1;
  for (let f = 0; f < poses.length; f += 2) {
    const sk = sks(f);
    let [best, far] = [-1, SAME];
    if (seen[f]) {
      const [own, high] = [shape(sk), (sk.wp[root] as V)[1]];
      known.forEach((one, i) => {
        if (Math.abs(one.high - high) > LEVEL) return;
        const d = between(own, one.shape);
        if (d < far) [best, far] = [i, d];
      });
    }
    const last = stays.at(-1);
    if (best < 0) was = -1;
    else if (last && best === last.pose && was === best) {
      if (far < last.far) Object.assign(last, { frame: f, far });
    } else stays.push({ pose: best, frame: f, far });
    was = best;
  }
  const out: Once[] = [];
  for (let k = 0; k + 1 < stays.length; k++) {
    const [a, b] = [stays[k], stays[k + 1]] as [(typeof stays)[number], (typeof stays)[number]];
    const seconds = (times[b.frame] as number) - (times[a.frame] as number);
    if (a.pose === b.pose || seconds < LASTS[0] || seconds > LASTS[1]) continue;
    if (!seen.slice(a.frame, b.frame + 1).every(Boolean)) continue;
    out.push(told(body, sks, poses, a, b, person, seconds));
  }
  return out;
}
export function told(
  body: Body,
  sks: (f: number) => Skeleton,
  poses: readonly Pose[],
  a: { pose: number; frame: number },
  b: { pose: number; frame: number },
  person: string,
  seconds: number,
): Once {
  const { bones, parents } = body.h;
  const root = parents.indexOf(-1);
  const mirrored = a.pose % 2 === 1;
  const start = sks(a.frame);
  const back = about(-facing(body, start));
  const hips = start.wp[root] as V;
  const names = bonesOf(body);
  const [place, turns]: [V[], Float32Array[]] = [[], []];
  for (let m = 0; m < MOMENTS; m++) {
    const x = a.frame + ((b.frame - a.frame) * m) / (MOMENTS - 1);
    const [i, share] = [Math.floor(x), x - Math.floor(x)];
    const [p, q] = [poses[i] as Pose, (poses[i + 1] ?? poses[i]) as Pose];
    const [h0, h1] = [i, Math.min(i + 1, poses.length - 1)].map((n) => sks(n).wp[root] as V) as [V, V];
    const at = h0.map((one, n) => one + ((h1[n] as number) - one) * share) as V;
    const gone = turned(back, less(at, [hips[0], 0, hips[2]]));
    place.push([mirrored ? -gone[0] : gone[0], gone[1], gone[2]]);
    const list = new Float32Array(4 * names.length);
    names.forEach((name, k) => {
      const other = name.replace(/\.([LR])$/, (_, side: string) => (side === 'L' ? '.R' : '.L'));
      const n = bones.indexOf(mirrored ? other : name);
      const [u, v] = [p, q].map((pose) => [...pose.q.subarray(4 * n, 4 * n + 4)] as unknown as Q) as [Q, Q];
      const own = slerp(u, v, share);
      const [tx, ty, tz, tw] = n === root ? qmul(back, own) : own;
      list.set(mirrored ? [tx, -ty, -tz, tw] : [tx, ty, tz, tw], 4 * k);
    });
    turns.push(list);
  }
  const toeOf = (side: Side): number => bones.indexOf(`toe2-1.${mirrored ? (side === 'L' ? 'R' : 'L') : side}`);
  const passed = Array.from({ length: b.frame - a.frame + 1 }, (_, n) => {
    const { wp } = sks(a.frame + n);
    return { L: wp[toeOf('L')] as V, R: wp[toeOf('R')] as V };
  });
  const steps = SIDES.map((side): Step => {
    const frames = Array.from({ length: b.frame - a.frame }, (_, n) => a.frame + n);
    const gap = seconds / Math.max(1, frames.length);
    const off = frames.map((_, n) => {
      const [p, q] = [passed[n]?.[side], passed[n + 1]?.[side]] as [V, V];
      return p[1] > OFF.high || Math.hypot(q[0] - p[0], q[2] - p[2]) / gap > OFF.fast;
    });
    const [first, last] = [off.indexOf(true), off.lastIndexOf(true)];
    return first < 0 ? null : [first / off.length, (last + 1) / off.length];
  }) as [Step, Step];
  return { from: a.pose ^ (mirrored ? 1 : 0), to: b.pose ^ (mirrored ? 1 : 0), person, seconds, place, turns, steps };
}
const nearness = (a: Float32Array, b: Float32Array): number => {
  let sum = 0;
  for (let i = 0; i < a.length; i += 4) {
    let d = 0;
    for (let n = i; n < i + 4; n++) d += (a[n] as number) * (b[n] as number);
    d = Math.abs(d);
    sum += (2 * Math.acos(Math.min(1, d))) ** 2;
  }
  return (Math.sqrt((sum / a.length) * 4) * 180) / Math.PI;
};
const MIDDLES = [2, 4, 6] as const;
const apart = (a: Once, b: Once): number =>
  Math.hypot(...MIDDLES.map((m) => nearness(a.turns[m] as Float32Array, b.turns[m] as Float32Array))) /
  Math.sqrt(MIDDLES.length);

/** the middle of what several people did between two poses, each person counting once; none if fewer than two did much the same */
export function middleOf(all: readonly Once[]): Went | null {
  const middle = middleBy(all);
  return middle && { people: middle.persons, ...middle.told };
}
/** the same of what was done by any, and by how many of them */
export function middleBy(all: readonly Once[]): { persons: number; told: Told } | null {
  if (new Set(all.map((one) => one.person)).size < 2) return null;
  const some = all.filter((_, i) => i % Math.ceil(all.length / 60) === 0);
  const sums = some.map((one) => some.reduce((sum, other) => sum + Math.min(60, apart(one, other)), 0));
  const best = some[sums.indexOf(Math.min(...sums))] as Once;
  const alike = all.filter((one) => apart(one, best) < ALIKE);
  const by = new Map<string, number>();
  for (const { person } of alike) by.set(person, (by.get(person) ?? 0) + 1);
  if (by.size < 2) return null;
  return { persons: by.size, told: averaged(alike, best, by) };
}
/** the mean of ways that are much alike, `best` among them, where those of one person count together as one */
export function averaged(alike: readonly Once[], best: Once, by: ReadonlyMap<string, number>): Told {
  const count = (one: Once): number => 1 / (by.get(one.person) as number) / by.size;
  const mean = (of: (one: Once) => number): number => alike.reduce((sum, one) => sum + of(one) * count(one), 0);
  const turns = best.turns.map((list, m) =>
    Array.from({ length: list.length / 4 }, (_, k) => {
      const sum = [0, 0, 0, 0];
      for (const one of alike) {
        const own = (one.turns[m] as Float32Array).subarray(4 * k, 4 * k + 4);
        const same = own.reduce((d, x, n) => d + x * (list[4 * k + n] as number), 0) < 0 ? -1 : 1;
        own.forEach((x, n) => {
          sum[n] = (sum[n] as number) + x * same * count(one);
        });
      }
      const size = Math.hypot(...sum) * ((sum[3] as number) < 0 ? -1 : 1);
      return sum.slice(0, 3).map((x) => Math.round((x / size) * 1e3));
    }).flat(),
  );
  const place = best.place.map(
    (_, m) => [0, 1, 2].map((n) => Math.round(1e3 * mean((one) => (one.place[m] as V)[n] as number))) as V,
  );
  const steps = [0, 1].map((side): Step => {
    const went = alike.filter((one) => one.steps[side]);
    const share = went.reduce((sum, one) => sum + count(one), 0);
    if (share < 0.5) return null;
    return [0, 1].map(
      (n) =>
        Math.round(
          (100 *
            went.reduce((sum, one) => sum + ((one.steps[side] as [number, number])[n] as number) * count(one), 0)) /
            share,
        ) / 100,
    ) as [number, number];
  }) as [Step, Step];
  return {
    seconds: Math.round(100 * Math.exp(mean((one) => Math.log(one.seconds)))) / 100,
    place,
    turns,
    steps,
  };
}
