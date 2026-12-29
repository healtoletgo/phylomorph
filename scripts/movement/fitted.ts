// A take made for the way between two poses, as our body goes it: its two ends are those poses exactly. It runs in the page.
import { type Body, fk, type Pose } from '../../src/arising/body.ts';
import {
  ease,
  less,
  long,
  mix,
  plus,
  type Q,
  qmul,
  slerp,
  times,
  turned,
  undo,
  type V,
} from '../../src/arising/turns.ts';
import { lifted, moving } from './contacts.ts';
import { type Point, type Points, pointsOf } from './points.ts';
import { limbsOf, standing } from './reach.ts';
import { pointsAt, type Take } from './take.ts';

const NONE: Q = [0, 0, 0, 1];
/** frames of the first pose put before the take, in which its joints come to rest as they are read */
const BEFORE = 20;
/** seconds in which what a limb is turned by at an end is made up: at least, for each radian of it, and as a share of the whole at most */
const MAKES_UP = { least: 0.35, each: 0.36, most: 0.6 };
/** what the way has its fingers and toes from: the two poses, as nothing read them */
const HELD = /^(finger|metacarpal|toe)/;

/** a head's points about where its bone is, for a body `scale` times ours */
export function headPoints(at: V, turn: Q, scale = 1): Pick<Points, 'head' | 'nose' | 'ear.L' | 'ear.R'> {
  const by = (off: V): V => plus(at, turned(turn, times(off, scale)));
  return { head: at, nose: by([0, -0.0132, 0.11]), 'ear.L': by([0.08, 0, 0]), 'ear.R': by([-0.08, 0, 0]) };
}
const limbOf = (bone: string): string =>
  /clavicle|arm|wrist/.test(bone) ? `arm${bone.slice(-2)}` : /leg|foot/.test(bone) ? `leg${bone.slice(-2)}` : 'trunk';
const legOf = (p: Points): number =>
  long(less(p['hip.L'] as V, p['knee.L'] as V)) + long(less(p['knee.L'] as V, p['ankle.L'] as V));

export function fitted(body: Body, take: Take, start: Pose, end: Pose): Pose[] {
  const [first, last] = [start, end].map((pose): Points => {
    const sk = fk(body, pose);
    const p = pointsOf(body, sk);
    return { ...p, ...headPoints(p.head as V, sk.wq[body.h.bones.indexOf('head')] as Q) };
  }) as [Points, Points];
  const count = take.times.length;
  const seconds = (take.times.at(-1) as number) - (take.times[0] as number);
  const share = (i: number): number => ease(0, 1, i / (count - 1));
  // where the points were missed by at the ends is made up evenly on the way, so that every limb's direction is right there
  const scale = legOf(pointsAt(take, 0)) / legOf(first);
  const off = (
    [
      [0, first],
      [count - 1, last],
    ] as const
  ).map(([i, pose]) =>
    take.points.map((name: Point, k) => {
      const [at, was] = [pose[name], take.frames[i]?.[k]];
      if (!at || !was) throw new Error(`The take "${take.name}" has no "${name}" at an end, so it cannot be fitted.`);
      return less(times(at, scale), was as V);
    }),
  ) as [V[], V[]];
  const frames = take.frames.map((frame, i) =>
    frame.map((at, k) => at && plus(at as V, mix(off[0][k] as V, off[1][k] as V, share(i)))),
  );
  const lead = Array.from({ length: BEFORE }, () => frames[0] as V[]);
  const whole = [...lead, ...frames];
  const rate = (count - 1) / seconds;
  const poses = moving(body, { ...take, times: whole.map((_, i) => i / rate), frames: whole }).poses.slice(BEFORE);

  // what is left is how limbs are rolled, which their points don't say: that is made up near each end
  const { bones } = body.h;
  const own = (pose: Pose, k: number): Q => [...pose.q.subarray(4 * k, 4 * k + 4)] as unknown as Q;
  const ends = (
    [
      [0, start],
      [count - 1, end],
    ] as const
  ).map(([i, pose]) => {
    const got = poses[i] as Pose;
    const turns = bones.map((_, k) => qmul(own(pose, k), undo(own(got, k))));
    const takes: Record<string, number> = {};
    bones.forEach((bone, k) => {
      if (HELD.test(bone)) return;
      const by = 2 * Math.acos(Math.min(1, Math.abs((turns[k] as Q)[3])));
      const over = Math.min(MAKES_UP.most * seconds, Math.max(MAKES_UP.least, MAKES_UP.each * by));
      takes[limbOf(bone)] = Math.max(takes[limbOf(bone)] ?? 0, over);
    });
    return { turns, takes, place: less(pose.p, got.p) };
  });
  const [a, b] = ends as [(typeof ends)[number], (typeof ends)[number]];
  const out = poses.map((pose, i): Pose => {
    const q = new Float32Array(pose.q.length);
    for (const [k, bone] of bones.entries()) {
      const near = (one: typeof a, since: number): Q =>
        slerp(NONE, one.turns[k] as Q, 1 - ease(0, one.takes[limbOf(bone)] as number, since / rate));
      const now = HELD.test(bone)
        ? slerp(own(start, k), own(end, k), share(i))
        : qmul(near(b, count - 1 - i), qmul(near(a, i), own(pose, k)));
      q.set(now, 4 * k);
    }
    return { p: plus(pose.p, mix(a.place, b.place, share(i))), q };
  });
  const limbs = limbsOf(body, standing(body).wp);
  const inner = out.slice(1, -1);
  lifted(
    body,
    inner,
    limbs,
    inner.map((_, i) => i / rate),
  );
  return out;
}
