// The way people went from one pose of the library to another: the middle of what several were recorded doing, which the body goes by
// in place of a way of its own (link.ts finds them, route.ts goes by them).
import { type Body, fk, type Pose, type Skeleton } from '../../src/arising/body.ts';
import { ease, less, mix, plus, type Q, qmul, slerp, times, turned, undo, type V } from '../../src/arising/turns.ts';
import { facing } from './shape.ts';

/** a way is told at so many moments, as far apart in time, its first and last among them */
export const MOMENTS = 9;
/** What several people did between two poses. */
export interface Went {
  people: number;
  seconds: number;
  /** at each moment: where the hips are from where they began, and their height, as the body faced when it began, thousandths of a metre */
  place: [number, number, number][];
  /** at each moment every bone's own turn (the first three of its four numbers, the last being positive), thousandths; the root's as
   * the body faced when it began. In the order of `Links.bones` */
  turns: number[][];
  /** when the left foot and the right leave the floor and come down, as shares of the way; null for one that stays */
  steps: [Step, Step];
}
export type Step = [number, number] | null;

const about = (yaw: number): Q => [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
/** the bones a way is told by: all that recordings turn, but no finger */
export const bonesOf = (body: Pick<Body, 'h'>): string[] =>
  body.h.bones.filter((bone) =>
    /^(root|spine0\d|neck0\d|head|clavicle|upperarm01|lowerarm0[12]|wrist|upperleg01|lowerleg01|foot)(\.|$)/.test(bone),
  );
/** a turn by its first three thousandths */
const whole = (list: readonly number[], k: number): Q => {
  const [x, y, z] = [0, 1, 2].map((n) => (list[3 * k + n] as number) / 1e3) as V;
  return [x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))];
};
/** between the moments, smoothly through each: how much each of the four about a share counts */
function counts(share: number): [first: number, counts: [number, number, number, number]] {
  const x = Math.max(0, Math.min(1, share)) * (MOMENTS - 1);
  const i = Math.min(MOMENTS - 2, Math.floor(x));
  const u = x - i;
  return [
    i - 1,
    [
      (-u + 2 * u * u - u ** 3) / 2,
      (2 - 5 * u * u + 3 * u ** 3) / 2,
      (u + 4 * u * u - 3 * u ** 3) / 2,
      (u ** 3 - u * u) / 2,
    ],
  ];
}
const within = (i: number): number => Math.max(0, Math.min(MOMENTS - 1, i));

/** where a body that goes this way from a pose will stand: `to`, moved and turned as people were */
export function endOf(body: Body, went: Went, bones: readonly string[], from: Skeleton): { yaw: number; hips: V } {
  const root = bones.indexOf('root');
  const yaw = facing(body, from);
  const last = whole(went.turns[MOMENTS - 1] as number[], root);
  const first = whole(went.turns[0] as number[], root);
  const heading = (turn: Q): number => {
    const [ahead, left] = [turned(turn, [0, 0, 1]), turned(turn, [1, 0, 0])];
    return Math.hypot(ahead[0], ahead[2]) > 0.35 ? Math.atan2(ahead[0], ahead[2]) : Math.atan2(-left[2], left[0]);
  };
  const gone = less(went.place[MOMENTS - 1] as V, went.place[0] as V);
  const hips = plus(from.wp[body.h.parents.indexOf(-1)] as V, turned(about(yaw), times([gone[0], 0, gone[2]], 1e-3)));
  return { yaw: yaw + heading(last) - heading(first), hips };
}
/** The body on the way from one pose to another as people went. The two are not quite those that people were in: what each differs by is
 * brought along, less of the first and more of the last. */
export function goingBy(
  body: Body,
  went: Went,
  bones: readonly string[],
  from: Pose,
  to: Pose,
): (share: number) => { pose: Pose; hips: V } {
  const root = body.h.parents.indexOf(-1);
  const at = bones.map((bone) => {
    const i = body.h.bones.indexOf(bone);
    if (i < 0) throw new Error(`A way is told by the bone "${bone}", which the body has not.`);
    return i;
  });
  const [a, b] = [fk(body, from), fk(body, to)];
  const faces = about(facing(body, a));
  const own = (pose: Pose, i: number): Q => [...pose.q.subarray(4 * i, 4 * i + 4)] as unknown as Q;
  const recorded = (moment: number, k: number): Q => {
    const turn = whole(went.turns[moment] as number[], k);
    return at[k] === root ? qmul(faces, turn) : turn;
  };
  const all = Array.from({ length: MOMENTS }, (_, moment) => bones.map((_bone, k) => recorded(moment, k)));
  // (a turn and its opposite are one: each is written as the one nearest to that of the moment before)
  for (let moment = 1; moment < MOMENTS; moment++)
    all[moment]?.forEach((q, k) => {
      const was = all[moment - 1]?.[k] as Q;
      if (q[0] * was[0] + q[1] * was[1] + q[2] * was[2] + q[3] * was[3] < 0)
        all[moment]?.splice(k, 1, q.map((x) => -x) as Q);
    });
  const differs = at.map((i, k): [Q, Q] => [
    qmul(undo(all[0]?.[k] as Q), own(from, i)),
    qmul(undo(all[MOMENTS - 1]?.[k] as Q), own(to, i)),
  ]);
  const places = went.place.map((place) => {
    const p = times(place, 1e-3);
    return plus(turned(faces, [p[0], 0, p[2]]), [0, p[1], 0]);
  });
  const [offA, offB] = [less(a.wp[root] as V, places[0] as V), less(b.wp[root] as V, places[MOMENTS - 1] as V)];
  return (share) => {
    const [first, by] = counts(share);
    const q = new Float32Array(from.q.length);
    // (what no recording turns goes straight there)
    for (let i = 0; i < q.length / 4; i++) q.set(slerp(own(from, i), own(to, i), ease(0, 1, share)), 4 * i);
    at.forEach((i, k) => {
      const sum: Q = [0, 0, 0, 0];
      by.forEach((count, n) => {
        const turn = all[within(first + n)]?.[k] as Q;
        for (let c = 0; c < 4; c++) sum[c] = (sum[c] as number) + (turn[c] as number) * count;
      });
      const size = Math.hypot(...sum);
      const middle = sum.map((x) => x / size) as Q;
      const [start, end] = differs[k] as [Q, Q];
      q.set(qmul(middle, slerp(start, end, share)), 4 * i);
    });
    let hips = mix(offA, offB, share);
    by.forEach((count, n) => {
      hips = plus(hips, places[within(first + n)] as V, count);
    });
    return { pose: { p: from.p, q }, hips };
  };
}

/** the same way in a mirror */
export function mirroredWay({ place, turns, steps, ...rest }: Went, bones: readonly string[]): Went {
  const other = bones.map((bone) =>
    bones.indexOf(bone.replace(/\.([LR])$/, (_, side: string) => (side === 'L' ? '.R' : '.L'))),
  );
  return {
    ...rest,
    place: place.map(([x, y, z]) => [-x, y, z]),
    turns: turns.map((list) =>
      other.flatMap((k) => [list[3 * k] as number, -(list[3 * k + 1] as number), -(list[3 * k + 2] as number)]),
    ),
    steps: [steps[1], steps[0]],
  };
}
