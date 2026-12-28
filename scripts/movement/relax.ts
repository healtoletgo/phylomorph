// What a camera does not see goes back to how a person stands at ease: an arm out of the picture hangs at the side. It fills in
// points, so what comes after needs to know nothing of it.
import { type Body, fk, type Pose } from '../../src/arising/body.ts';
import {
  about,
  cross,
  dot,
  ease,
  frameTo,
  less,
  long,
  mix,
  plus,
  type Q,
  qmul,
  times,
  turned,
  turnTo,
  undo,
  unit,
  type V,
} from '../../src/arising/turns.ts';
import { chestOf, type Elbows } from './elbow.ts';
import { fingerPointsOf, fingersOf, middle, type Point, type Points, pointsOf, SIDES, type Side } from './points.ts';

/** seconds that a point is waited for where it was, and that it then takes to be at ease */
const WAITS = 0.35;
const SETTLES = 0.9;
/** the most seconds that one seen again takes to be caught up with */
const CATCHES = 0.3;
/** how far a relaxed finger bends at each joint from the hand outward, radians, and a thumb */
const CURLS = [0.3, 0.4, 0.25];
const THUMB = 0.12;

/** What a point is at ease on: the way the body faces, the limb it ends, or the palm. */
type On = 'body' | 'limb' | 'palm';
interface Placed {
  point: Point;
  /** what it hangs from; for the head's, the middle of the shoulders */
  from: Point | 'chest';
  on: On;
  side: Side | null;
}
const TRUNK = SIDES.flatMap((side) => [`shoulder.${side}`, `hip.${side}`] as const);
const HEAD: Placed[] = (['nose', 'ear.L', 'ear.R'] as const).map((point) => ({
  ...{ point, from: 'chest', on: 'body', side: null },
}));
const LIMBS: Placed[] = SIDES.flatMap((side) => {
  const one = (point: string, from: string, on: On): Placed => ({
    ...{ point: `${point}.${side}` as Point, from: `${from}.${side}` as Point, on, side },
  });
  return [
    ...[one('elbow', 'shoulder', 'body'), one('wrist', 'elbow', 'body')],
    ...[one('knuckle.index', 'wrist', 'limb'), one('knuckle.little', 'wrist', 'limb')],
    ...fingersOf(side).flatMap((joints) =>
      joints
        .map((point, k): Placed => ({ point, from: k ? (joints[k - 1] as Point) : `wrist.${side}`, on: 'palm', side }))
        .filter(({ point }) => !/^knuckle\.(index|little)/.test(point)),
    ),
    ...[one('knee', 'hip', 'body'), one('ankle', 'knee', 'body'), one('toe', 'ankle', 'limb')],
  ];
});
const BEFORE: Partial<Record<string, string>> = { wrist: 'elbow', ankle: 'knee' };

/** let an arm hang at its side, a little bent, its palm to the thigh */
function hung(at: Required<Points>, side: Side): void {
  const out = side === 'L' ? 1 : -1;
  const [shoulder, elbow, wrist] = [at[`shoulder.${side}`], at[`elbow.${side}`], at[`wrist.${side}`]];
  const [index, little] = [at[`knuckle.index.${side}`], at[`knuckle.little.${side}`]];
  const fore = unit([0.02 * out, -1, 0.2]);
  const hand = frameTo(unit(less(mix(index, little, 0.5), wrist)), less(index, little), fore, [-0.2 * out, 0, 1]);
  const newElbow = plus(shoulder, unit([0.16 * out, -1, -0.06]), long(less(elbow, shoulder)));
  const newWrist = plus(newElbow, fore, long(less(wrist, elbow)));
  for (const point of new Set(fingersOf(side).flat())) at[point] = plus(newWrist, turned(hand, less(at[point], wrist)));
  at[`elbow.${side}`] = newElbow;
  at[`wrist.${side}`] = newWrist;
}
/** Where every point is when our body stands at ease, facing +z.
 * @param stands how it stands, arms down */
function atEase(body: Body, stands: Pose): Required<Points> {
  const q = stands.q.slice();
  const still = new Float32Array(q.length).map((_, i) => (i % 4 === 3 ? 1 : 0));
  const flat = fingerPointsOf(body, fk(body, { p: [0, 0, 0], q: still })) as Required<Points>;
  const wrists = pointsOf(body, fk(body, { p: [0, 0, 0], q: still })) as Required<Points>;
  for (const side of SIDES) {
    // (a finger bends about the line across the palm, the way that it already does a little)
    const bends = unit(
      cross(
        less(flat[`knuckle.middle.${side}`], wrists[`wrist.${side}`]),
        less(flat[`tip.middle.${side}`], flat[`dip.middle.${side}`]),
      ),
    );
    for (let finger = 1; finger <= 5; finger++)
      CURLS.forEach((curl, k) => {
        const half = (finger === 1 ? THUMB : curl) / 2;
        const i = body.h.bones.indexOf(`finger${finger}-${k + 1}.${side}`);
        q.set([...times(bends, Math.sin(half)), Math.cos(half)], 4 * i);
      });
  }
  const sk = fk(body, { p: stands.p, q });
  const at = { ...pointsOf(body, sk), ...fingerPointsOf(body, sk) } as Required<Points>;
  const across = less(at['shoulder.L'], at['shoulder.R']);
  const back = about(-Math.atan2(-across[2], across[0]));
  for (const [name, p] of Object.entries(at)) at[name as Point] = turned(back, p);
  for (const side of SIDES) hung(at, side);
  // (our body has no bone at its nose or ears: as far from its head as a person's are)
  const ears = plus(at.head, [0, 0.07, 0.03]);
  Object.assign(at, { 'ear.L': plus(ears, [0.075, 0, 0]), 'ear.R': plus(ears, [-0.075, 0, 0]) });
  at.nose = plus(ears, [0, -0.012, 0.1]);
  return at;
}

/** For one person as one camera sees them, given in order: every point, those that are not seen on their way to being at ease.
 * `relaxed` are those that were not seen.
 * @param elbows where an elbow is by its hand, for one that is not seen while its hand is */
export function relaxing(body: Body, stands: Pose, elbows: Elbows) {
  const ease0 = atEase(body, stands);
  const chest = middle(ease0, 'shoulder') as V;
  const had = new Map<Point, { seen: boolean; since: number; from: V; lasts: number }>();
  let last: Points = {};
  let heading: Q = about(0);

  /** from one offset to another, by the open side of the body where they are opposite */
  function between(from: V, to: V, share: number, side: Side | null): V {
    const [a, b] = [unit(from), unit(to)];
    const wide: V = side ? [side === 'L' ? 0.7 : -0.7, 0, 0.7] : [0, 0, 1];
    const round = 3 * share * (1 - share) * Math.max(0, -dot(a, b));
    return times(unit(plus(mix(a, b, share), wide, round)), long(from) * (1 - share) + long(to) * share);
  }
  return function relax(given: Points, t: number): { points: Points; relaxed: Point[] } {
    const points = { ...given };
    const out: Points = {};
    const relaxed: Point[] = [];
    const pair = (['shoulder', 'hip'] as const).find((name) => points[`${name}.L`] && points[`${name}.R`]);
    const across = pair ? less(points[`${pair}.L`] as V, points[`${pair}.R`] as V) : null;
    if (across && Math.hypot(across[0], across[2]) > 0.02) heading = about(Math.atan2(-across[2], across[0]));

    /** @param at where what it hangs from is now, and @param was where that was
     * @param eased how far from it the point is at ease, before @param frame turns it */
    function place({ point, side }: Placed, at: V, was: V | undefined, eased: V, frame: Q, hidden: boolean): void {
      const now = hidden ? undefined : points[point];
      const own = (v: V): V => turned(undo(frame), v);
      let state = had.get(point);
      if (!state || state.seen !== Boolean(now)) {
        const before = last[point];
        const gone = state ? t - state.since : 0;
        state = {
          ...{ seen: Boolean(now), since: t, from: before && was ? own(less(before, was)) : eased },
          lasts: now ? Math.min(CATCHES, gone / 2) : SETTLES,
        };
        had.set(point, state);
      }
      const waits = now ? 0 : WAITS;
      const share = state.lasts > 0 ? ease(waits, waits + state.lasts, t - state.since) : 1;
      const to = now ? own(less(now, at)) : eased;
      out[point] = plus(at, turned(frame, share >= 1 ? to : between(state.from, to, share, side)));
      if (!now) relaxed.push(point);
    }

    // the trunk, from what is seen of it
    const order = [...TRUNK].sort((a, b) => Number(Boolean(points[b])) - Number(Boolean(points[a])));
    order.forEach((point, k) => {
      const seen = points[point];
      if (k === 0) {
        out[point] = seen ?? last[point] ?? ease0[point];
        had.set(point, { seen: Boolean(seen), since: t, from: [0, 0, 0], lasts: 0 });
        if (!seen) relaxed.push(point);
        return;
      }
      const [what, side] = point.split('.') as ['shoulder' | 'hip', Side];
      const beside = `${what}.${side === 'L' ? 'R' : 'L'}` as const;
      const over = `${what === 'hip' ? 'shoulder' : 'hip'}.${side}` as const;
      const from = out[over] ? over : beside;
      const at = out[from] ?? (out[order[0] as Point] as V);
      place({ point, from, on: 'body', side: null }, at, last[from], less(ease0[point], ease0[from]), heading, false);
    });

    const [mid, wasMid] = [middle(out, 'shoulder') as V, middle(last, 'shoulder') ?? undefined];
    for (const one of HEAD) {
      // (an ear that the head itself hides goes with the head)
      const turnedAway = one.point !== 'nose' && !points[one.point] && points.nose && last[one.point] && last.nose;
      if (turnedAway) {
        out[one.point] = plus(points.nose as V, less(last[one.point] as V, last.nose as V));
        continue;
      }
      place(one, mid, wasMid, less(ease0[one.point], chest), heading, false);
    }

    // (an arm is so long for shoulders so wide)
    const wide =
      long(less(out['shoulder.L'] as V, out['shoulder.R'] as V)) / long(less(ease0['shoulder.L'], ease0['shoulder.R']));
    const stood = chestOf(out);
    for (const side of SIDES) {
      const [shoulder, wrist] = [out[`shoulder.${side}`], points[`wrist.${side}`]];
      if (points[`elbow.${side}`] || !wrist || !shoulder || !stood) continue;
      const of = (a: 'shoulder' | 'elbow', b: 'elbow' | 'wrist'): number =>
        wide * long(less(ease0[`${b}.${side}`], ease0[`${a}.${side}`]));
      points[`elbow.${side}`] = elbows(side, shoulder, wrist, stood, [of('shoulder', 'elbow'), of('elbow', 'wrist')]);
    }

    for (const one of LIMBS) {
      const { point, side, on } = one;
      const from = one.from as Point;
      const at = out[from] as V;
      let frame = heading;
      if (on === 'limb') {
        const joint = `${BEFORE[from.split('.')[0] as string]}.${side}` as Point;
        const was = turned(heading, unit(less(ease0[from], ease0[joint])));
        frame = qmul(turnTo(was, unit(less(at, out[joint] as V))), heading);
      } else if (on === 'palm') {
        const palm = (all: Points): [V, V] => {
          const [wrist, index, little] = [`wrist.${side}`, `knuckle.index.${side}`, `knuckle.little.${side}`].map(
            (name) => all[name as Point] as V,
          ) as [V, V, V];
          return [unit(less(mix(index, little, 0.5), wrist)), less(index, little)];
        };
        frame = frameTo(...palm(ease0), ...palm(out));
      }
      // (what is past a joint that is not seen hangs from it, wherever the model guesses it)
      place(one, at, last[from], less(ease0[point], ease0[from]), frame, relaxed.includes(from));
    }
    last = out;
    return { points: out, relaxed };
  };
}
