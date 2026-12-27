// A person at one moment, standing on the ground they are given: what a pose says bears them is laid on it, what a move
// lifts goes over it and comes down onto it, and nothing is under it (meta/design/grounded.md). This is run when the
// scene is built and by the tests; the page blends between the moments kept of it (playback.ts) and nothing there moves
// the flesh but its bones.

import { type Bearer, bearerOf, type Hand, type Stance } from './bearing.ts';
import { type Body, fk, type Pose, type Skeleton } from './body.ts';
import type { Aside } from './clears.ts';
import type { LimbShape, Points, Shapes } from './flesh.ts';
import { bend, kneeling, STRAIGHT } from './limbs.ts';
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
  slerp,
  times,
  turned,
  turnTo,
  UP,
  undo,
  unit,
  type V,
} from './turns.ts';

/** how high the ground is, metres over the person's place, at a place east and south of it */
export type Surface = (x: number, z: number) => number;
/** metres the flesh gives where it rests */
const GIVE = { end: 0.004, trunk: 0.012 };
/** the share of its length an arm that lies on a knee may use: it stays a little bent */
const REACHES = 0.96;
/** metres a thigh is thicker at the hip than at the knee, over its bone */
const THICKER = 0.05;
/** metres from the knee's joint to the ground it rests on */
const KNEE = 0.055;
/** and how much further a thigh's flesh gives under someone sitting */
const SPREADS = 0.0055;

/** a limb's end that is set down: what bears it, and the place on the ground that stays put */
interface Placed {
  word: Bearer;
  at: [number, number];
  yaw: number;
}
/** what of one pose a move goes from or to */
export interface Key {
  stance: Stance;
  /** how the pose moves the skin at rest (flesh.ts, fit) */
  fit: Int16Array | undefined;
  /** how far the body is moved over the ground so that what stays down does not move */
  shift: [number, number];
  limbs: { down: Placed | null; swivel: number; rel: Q; own: Q; near: number; moved: V }[];
}
export interface Maker {
  body: Body;
  shapes: Shapes;
  surface: Surface;
}
/** one moment's place in the round: the move's own pose and place, the two poses it is between, and how far */
export interface Moment {
  pose: Pose;
  yaw: number;
  x: number;
  z: number;
  from: Key;
  to: Key;
  share: number;
  /** how far each limb is held aside to keep clear of the rest of the body (clears.ts); none: not at all */
  aside?: readonly (Aside | null)[] | undefined;
}

const q4 = (of: Float32Array, i: number): Q => [...of.subarray(4 * i, 4 * i + 4)] as unknown as Q;
const flatOf = (v: V): V => [v[0], 0, v[2]];

/** the ground's own turn about a place */
function lie(surface: Surface, x: number, z: number, wide: number): Q {
  const dx = (surface(x + wide, z) - surface(x - wide, z)) / (2 * wide);
  const dz = (surface(x, z + wide) - surface(x, z - wide)) / (2 * wide);
  return turnTo(UP, unit([-dx, 1, -dz]));
}
/** the turn of the plane that lies nearest the ground under a limb's end, turned by `q` with its joint over (x, z) */
function under(surface: Surface, limb: LimbShape, q: Q, x: number, z: number): Q {
  const spots: V[] = [];
  for (let i = 0; i < limb.toe.length; i += 3) {
    const v = turned(q, [
      limb.shape[3 * i] as number,
      limb.shape[3 * i + 1] as number,
      limb.shape[3 * i + 2] as number,
    ]);
    spots.push([v[0], surface(x + v[0], z + v[2]), v[2]]);
  }
  const middle = times(
    spots.reduce((a, b) => plus(a, b)),
    1 / spots.length,
  );
  let [xx, xz, zz, xh, zh] = [0, 0, 0, 0, 0];
  for (const spot of spots) {
    const [dx, dh, dz] = less(spot, middle);
    [xx, xz, zz, xh, zh] = [xx + dx * dx, xz + dx * dz, zz + dz * dz, xh + dx * dh, zh + dz * dh];
  }
  const det = xx * zz - xz * xz || 1e-9;
  return turnTo(UP, unit([-(zz * xh - xz * zh) / det, 1, -(xx * zh - xz * xh) / det]));
}
/** how high a limb's end joint has to be at (x, z), turned by `q`, for its lowest flesh to rest on the ground */
function resting(surface: Surface, limb: LimbShape, q: Q, toes: Q | null, toed: number, x: number, z: number): number {
  let high = -Infinity;
  const { shape, toe } = limb;
  const at = limb.toes.map((one) => turned(q, one.at));
  const bent = toes ? slerp(q, toes, toed) : q;
  for (let i = 0; i < toe.length; i++) {
    let v: V = [shape[3 * i] as number, shape[3 * i + 1] as number, shape[3 * i + 2] as number];
    const k = toe[i] as number;
    if (k >= 0) v = plus(at[k] as V, turned(bent, less(v, (limb.toes[k] as { at: V }).at)));
    else v = turned(q, v);
    high = Math.max(high, surface(x + v[0], z + v[2]) - v[1]);
  }
  return high - GIVE.end;
}
interface End {
  at: V;
  q: Q;
  /** 0 free, 1 bearing */
  weight: number;
  /** a ball's toes lie on the ground */
  toes: Q | null;
  toed: number;
}
/** a flat foot turned heel to toe till both meet ground that is not a plane */
function rocked(surface: Surface, limb: LimbShape, q: Q, x: number, z: number): Q {
  const ahead = turned(q, limb.points);
  const along = unit([ahead[0], 0, ahead[2]]);
  const across = unit(cross(UP, along));
  let turn = q;
  for (let pass = 0; pass < 2; pass++) {
    const spots: V[] = [];
    for (let i = 0; i < limb.toe.length; i++)
      spots.push(
        turned(turn, [limb.shape[3 * i] as number, limb.shape[3 * i + 1] as number, limb.shape[3 * i + 2] as number]),
      );
    const reach = spots.map((v) => dot(v, along));
    const [back, front] = [Math.min(...reach), Math.max(...reach)];
    // (the height the joint would have to be at for this part of the foot to touch)
    const lowest = (from: number, to: number): { high: number; at: number } =>
      spots.reduce(
        (best, v, i) => {
          const at = reach[i] as number;
          const high = surface(x + v[0], z + v[2]) - v[1];
          return at >= from && at <= to && high > best.high ? { high, at } : best;
        },
        { high: -Infinity, at: from },
      );
    const heel = lowest(back, back + 0.3 * (front - back));
    const ball = lowest(back + 0.65 * (front - back), back + 0.85 * (front - back));
    const angle = Math.atan2(heel.high - ball.high, Math.max(ball.at - heel.at, 0.05));
    // (turning about `across` takes the front down)
    const half = angle / 2;
    turn = qmul([...times(across, Math.sin(half)), Math.cos(half)] as unknown as Q, turn);
  }
  return turn;
}
/** where each end that a pose sets down lies: it is the same at every moment of the moves to and from it */
const lying = new WeakMap<Placed, End>();
/** a limb's end where it is set down */
function setDown(make: Maker, limb: LimbShape, set: Placed, own: Q): End {
  const known = lying.get(set) ?? laidDown(make, limb, set, own);
  lying.set(set, known);
  return { ...known };
}
function laidDown(make: Maker, limb: LimbShape, set: Placed, own: Q): End {
  const { surface } = make;
  const [x, z] = set.at;
  const kind = set.word.split('.')[0];
  const turn = about(set.yaw);
  const flat = kind === 'sole' || kind === 'palm' ? limb.flat : own;
  const level = qmul(turn, flat);
  const off = turned(level, limb.anchor);
  const [jx, jz] = [x - off[0], z - off[2]];
  // (a ball's foot keeps its pitch: only the ground under it leans it)
  const tilt = kind === 'ball' || kind === 'instep' ? lie(surface, x, z, 0.08) : under(surface, limb, level, jx, jz);
  const q = kind === 'sole' ? rocked(surface, limb, qmul(tilt, level), jx, jz) : qmul(tilt, level);
  const toes = kind === 'ball' ? qmul(tilt, qmul(turn, limb.flat)) : null;
  return { at: [jx, resting(surface, limb, q, toes, 1, jx, jz), jz], q, weight: 1, toes, toed: toes ? 1 : 0 };
}
/** a limb's end at a moment: set down, lifted over to where it goes next, or carried by the body */
function endOf(make: Maker, limb: LimbShape, i: number, moment: Moment, free: End): End {
  const { from, to, share } = moment;
  const [a, b] = [from.limbs[i] as Key['limbs'][number], to.limbs[i] as Key['limbs'][number]];
  const down = a.down ? setDown(make, limb, a.down, a.own) : null;
  if (from === to) return down ?? free;
  const next = b.down ? setDown(make, limb, b.down, b.own) : null;
  if (!down && !next) return free;
  // feet and hands that both step go one after the other; what comes down does so before the move ends
  const both = down && next;
  const side = limb.name.endsWith('.R') ? 0 : 1;
  const far = both ? long(flatOf(less(next.at, down.at))) : 0;
  // (a foot turning over its toes, ball to instep or back, slides on them and never leaves the ground)
  const onToes = [a.down, b.down].some((set) => set?.word.startsWith('instep'));
  const steps = both && far > 0.04 && !onToes;
  const sitting = (key: Key): boolean => Boolean(bearerOf(key.stance, 'seat'));
  const lone = down ? (sitting(to) ? [0.75, 1] : [0.3, 0.9]) : sitting(from) ? [0, 0.35] : [0.05, 0.75];
  const [s, e] = steps ? [0.45 * side, 0.55 + 0.45 * side] : both ? [0, 1] : (lone as [number, number]);
  const p = ease(s, e, share);
  const [one, two] = [down ?? free, next ?? free];
  const lift = steps || !both ? Math.min(0.1, 0.35 * long(less(two.at, one.at))) * 4 * p * (1 - p) : 0;
  const q = slerp(one.q, two.q, p);
  const at = mix(one.at, two.at, p);
  const toes = one.toes ?? two.toes;
  const toed = one.toed * (1 - p) + two.toed * p;
  const low = resting(make.surface, limb, q, toes, toed, at[0], at[2]);
  // (what stays down as its word changes, a heel coming down, rolls on the ground)
  at[1] = both && !steps ? low : Math.max(at[1] + lift, low);
  const weight = both ? (steps ? 1 - 4 * p * (1 - p) : 1) : down ? 1 - p : p;
  return { at, q, weight, toes, toed };
}
/** a skeleton turned by `turn` about `centre`, then moved by `by` */
function moved(sk: Skeleton, turn: Q, centre: V, by: V): Skeleton {
  const wp = sk.wp.map((p) => plus(plus(centre, turned(turn, less(p as V, centre))), by));
  const wq = sk.wq.map((q) => qmul(turn, q as Q));
  return { wp, wq, dq: sk.dq };
}
const shifted = (sk: Skeleton, by: V): void => {
  for (let i = 0; i < sk.wp.length; i++) sk.wp[i] = plus(sk.wp[i] as V, by);
};
/** each joint's turn and move as a dual quaternion, eight numbers each, as the body is drawn with */
function carrying(rest: V[], sk: Skeleton): Float64Array {
  const dq = new Float64Array(8 * sk.wp.length);
  sk.wp.forEach((p, i) => {
    const q = sk.wq[i] as Q;
    const move = less(p as V, turned(q, rest[i] as V));
    dq.set(q, 8 * i);
    dq.set(qmul([...move, 0], q), 8 * i + 4);
    for (let k = 4; k < 8; k++) dq[8 * i + k] = (dq[8 * i + k] as number) / 2;
  });
  return dq;
}
/** the least a set of the body's points stands over the ground, shaped by the poses and carried as the body is drawn
 * (body.ts, `skinned`; here without its normals, as this is asked several times a frame).
 * @param by what carries the skin, if it is known: `carrying` */
function over(make: Maker, moment: Moment, sk: Skeleton, points: Points, by?: Float64Array): number {
  const dq = by ?? carrying(make.shapes.rest, sk);
  const [a, b] = [moment.from.fit, moment.to.fit];
  const share = moment.share;
  const { pos, skinI, skinW } = points;
  const sum = new Float64Array(8);
  const at: V = [0, 0, 0];
  let low = Infinity;
  for (let i = 0; i < points.of.length; i++) {
    const v = points.of[i] as number;
    for (let k = 0; k < 3; k++)
      at[k] = (pos[3 * i + k] as number) + 1e-5 * ((a?.[3 * v + k] ?? 0) * (1 - share) + (b?.[3 * v + k] ?? 0) * share);
    sum.fill(0);
    const first = 8 * (skinI[4 * i] as number);
    for (let j = 0; j < 4; j++) {
      const weight = (skinW[4 * i + j] as number) / 255;
      if (weight === 0) continue;
      const bone = 8 * (skinI[4 * i + j] as number);
      let same = 0;
      for (let k = 0; k < 4; k++) same += (dq[bone + k] as number) * (dq[first + k] as number);
      for (let k = 0; k < 8; k++)
        sum[k] = (sum[k] as number) + (same < 0 ? -weight : weight) * (dq[bone + k] as number);
    }
    low = Math.min(low, above(make.surface, sum, at));
  }
  return low;
}
/** how far over the ground a point at rest is, moved by a blend of dual quaternions */
function above(surface: Surface, sum: Float64Array, [px, py, pz]: V): number {
  // (by index: unpacking a typed array walks an iterator, and this is asked for every point of the skin)
  const at = (k: number): number => sum[k] as number;
  const size = Math.sqrt(at(0) * at(0) + at(1) * at(1) + at(2) * at(2) + at(3) * at(3)) || 1;
  const x = at(0) / size;
  const y = at(1) / size;
  const z = at(2) / size;
  const w = at(3) / size;
  const dx = at(4) / size;
  const dy = at(5) / size;
  const dz = at(6) / size;
  const dw = at(7) / size;
  const tx = 2 * (y * pz - z * py);
  const ty = 2 * (z * px - x * pz);
  const tz = 2 * (x * py - y * px);
  const atX = px + w * tx + y * tz - z * ty + 2 * (w * dx - dw * x + y * dz - z * dy);
  const atY = py + w * ty + z * tx - x * tz + 2 * (w * dy - dw * y + z * dx - x * dz);
  const atZ = pz + w * tz + x * ty - y * tx + 2 * (w * dz - dw * z + x * dy - y * dx);
  return atY - surface(atX, atZ);
}
/** what of a held pose's bearers stands off the ground, and how far, metres: the furthest of its places */
export function gapsOf(make: Maker, held: Moment): { bearer: Bearer; gap: number }[] {
  const { stance } = held.from;
  if ('hovers' in stance) return [];
  const sk = made(make, held);
  return stance.bears.map((bearer) => ({
    bearer,
    gap: Math.max(...(make.shapes.patches.get(bearer) as Points[]).map((points) => over(make, held, sk, points))),
  }));
}
/** how far the body has to come down, its limbs now laid, for what bears it to meet the ground, metres: its seat or
 * hips, whose skin the legs pull as they turn; or with neither, a knee (the knees beside a seat are turned, knelt) */
function toRest(make: Maker, moment: Moment, sk: Skeleton, by: Float64Array): number {
  const [seat, hips] = [sits(moment, 'seat'), sits(moment, 'hips')];
  const weight = Math.max(seat, hips);
  if (weight > 0)
    return weight * (over(make, moment, sk, seat >= hips ? make.shapes.seat : make.shapes.hips, by) + GIVE.trunk);
  let down = 0;
  for (const side of ['L', 'R'] as const) {
    const share = sits(moment, `knee.${side}`);
    if (!share) continue;
    const [points] = make.shapes.patches.get(`knee.${side}`) as [Points];
    down = Math.max(down, share * over(make, moment, sk, points, by));
  }
  return down;
}
/** how far a part of the trunk (`seat`, `hips`) bears at this moment, 0 to 1 */
function sits(moment: Moment, part: string): number {
  const [a, b] = [moment.from, moment.to].map((key) => Number(Boolean(bearerOf(key.stance, part)))) as [number, number];
  if (a === b) return a;
  // (the feet are down before the seat leaves the ground, and stay till it is on it)
  return a + (b - a) * (b > a ? ease(0.4, 0.75, moment.share) : ease(0.35, 0.7, moment.share));
}
/** the trunk up by `rise` metres: all of it, or, where that would take a hand that bears out of its arm's reach, its
 * hips, about the shoulders */
function lifted(make: Maker, sk: Skeleton, ends: End[], rise: number): void {
  const arms = make.shapes.limbs.flatMap((limb, i) => (limb.arm ? [{ limb, end: ends[i] as End }] : []));
  const short = arms.some(({ limb, end }) => {
    const reach = (limb.lengths[0] + limb.lengths[1]) * STRAIGHT;
    return end.weight === 1 && long(less(end.at, plus(sk.wp[limb.bones[0]] as V, [0, rise, 0]))) > reach;
  });
  if (!short) {
    shifted(sk, [0, rise, 0]);
    return;
  }
  const pivot = times(
    arms.map(({ limb }) => sk.wp[limb.bones[0]] as V).reduce((a, b) => plus(a, b)),
    1 / arms.length,
  );
  const hips = less(sk.wp[0] as V, pivot);
  const flat = Math.max(Math.hypot(hips[0], hips[2]), 0.2);
  const turn = turnTo(unit([flat, 0, 0]), unit([flat, rise, 0]));
  const axis = unit(cross(hips, UP));
  const tilt: Q = [...times(axis, Math.hypot(turn[0], turn[1], turn[2])), turn[3]];
  sk.wp.forEach((p, i) => {
    sk.wp[i] = plus(pivot, turned(tilt, less(p as V, pivot)));
    sk.wq[i] = qmul(tilt, sk.wq[i] as Q);
  });
}
/** metres the body is off the ground at this moment: what its poses ask for by `hovers` */
function hovering(moment: Moment): number {
  const [a, b] = [moment.from, moment.to].map(({ stance }) => ('hovers' in stance ? stance.hovers : 0)) as [
    number,
    number,
  ];
  return a + (b - a) * ease(0, 1, moment.share);
}
/** the trunk as the move has it, over the ground: leaning as the ground does where the body lies along it, and coming
 * down onto it with what of it bears */
function trunkOf(make: Maker, moment: Moment): Skeleton {
  const { from, to, share } = moment;
  const shift = [0, 1].map((k) => {
    const [a, b] = [from.shift[k] as number, to.shift[k] as number];
    return a + (b - a) * ease(0, 1, share);
  }) as [number, number];
  const flat = fk(make.body, moment.pose, moment.yaw, [moment.x + shift[0], moment.z + shift[1]]);
  const root = flat.wp[0] as V;
  const neck = flat.wp[make.body.h.bones.indexOf('neck01')] as V;
  const level = 1 - Math.abs(unit(less(neck, root))[1]);
  // (the ground under them, as broad as they stand)
  // (and as far off it as a pose that hovers asks)
  const ground = make.surface(root[0], root[2]) + hovering(moment);
  const [seat, hips] = [sits(moment, 'seat'), sits(moment, 'hips')];
  const lean = slerp([0, 0, 0, 1], lie(make.surface, root[0], root[2], 0.45), ease(0.1, 0.8, level));
  const sk = moved(flat, lean, [root[0], 0, root[2]], [0, ground, 0]);
  const weight = Math.max(seat, hips);
  if (weight > 0) {
    const gap = over(make, moment, sk, seat >= hips ? make.shapes.seat : make.shapes.hips);
    shifted(sk, [0, -weight * (gap + GIVE.trunk), 0]);
  }
  return sk;
}
/** brings the body nearer what bears it, till every limb that bears can reach, and keeps the trunk out of the ground */
function within(make: Maker, moment: Moment, sk: Skeleton, ends: End[]): void {
  clear(make, moment, sk, ends);
  for (let pass = 0; pass < 4; pass++)
    make.shapes.limbs.forEach((limb, i) => {
      const end = ends[i] as End;
      const reach = less(end.at, sk.wp[limb.bones[0]] as V);
      const most = (limb.lengths[0] + limb.lengths[1]) * 0.996;
      const short = long(reach) - most;
      if (short > 0) shifted(sk, times(unit(reach), short * end.weight));
    });
  const gap = over(make, moment, sk, make.shapes.trunk) + GIVE.trunk;
  if (gap >= 0) return;
  shifted(sk, [0, -gap, 0]);
  carried(ends, -gap);
}
/** a free end goes where the body goes; one that bears stays where it was set down */
function carried(ends: End[], rise: number): void {
  for (const end of ends) end.at = plus(end.at, [0, rise, 0], 1 - end.weight);
}
/** takes a foot that would pass through its own hip on the way out to that side of it: a leg never folds much
 * tighter than in the nearer of the two poses it moves between */
function clear(make: Maker, moment: Moment, sk: Skeleton, ends: End[]): void {
  if (moment.from === moment.to) return;
  make.shapes.limbs.forEach((limb, i) => {
    const end = ends[i] as End;
    if (limb.arm) return;
    const least = 0.8 * Math.min(moment.from.limbs[i]?.near as number, moment.to.limbs[i]?.near as number);
    const short = least - long(less(sk.wp[limb.bones[0]] as V, end.at));
    // (the body's x is to its left, and the left leg is the first)
    const out = turned(sk.wq[0] as Q, [i === 0 ? 1 : -1, 0, 0]);
    // (and by as little as the foot bears: a foot that is down stays where it is)
    if (short > 0) end.at = plus(end.at, unit([out[0], 0, out[2]]), 2 * short * (1 - end.weight));
  });
}
/** A limb's knee or elbow is one number, its swivel: how far round the line from root to end it has gone, from where
 * it would be for a line that way. That place is told smoothly by the line alone, save for one direction of the line,
 * which is put where no leg or arm goes: a leg up, back and across the body; an arm back and across it. The further a
 * line is from the middle of where its limb goes, the faster that place turns under it, so the middle is in the middle:
 * a leg down, forward and out. */
function unswivelled(limb: LimbShape, i: number, way: V): V {
  const out = i % 2 === 0 ? 1 : -1;
  const usual: V = limb.arm ? unit([0.7 * out, -0.2, 0.7]) : unit([0.5 * out, -0.5, 0.7]);
  const across = unit(cross(usual, [0, 1, 0]));
  const side = turned(turnTo(usual, way), across);
  return unit(plus(side, way, -dot(side, way)));
}
/** the side of a limb's hinge at this moment, told by the pose it leaves and the pose it goes to and by nothing else:
 * the swivel is taken part way between theirs, the short way round, for the line as it now is */
function hingeOf(moment: Moment, sk: Skeleton, limb: LimbShape, i: number, to: V): V {
  const [a, b] = [moment.from.limbs[i]?.swivel as number, moment.to.limbs[i]?.swivel as number];
  const aside = moment.aside?.[i]?.[3] ?? 0;
  const by = a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * ease(0, 1, moment.share) + aside;
  const girdle = sk.wq[limb.girdle] as Q;
  const way = unit(turned(undo(girdle), to));
  const side = unswivelled(limb, i, way);
  return turned(girdle, plus(times(side, Math.cos(by)), cross(way, side), Math.sin(by)));
}
/** how free a limb's end is to be held aside at this moment: 0 where it bears, 1 where nothing keeps it */
export function freed(make: Maker, moment: Moment, i: number): number {
  const end: End = { at: [0, 0, 0], q: [0, 0, 0, 1], weight: 0, toes: null, toed: 0 };
  return 1 - endOf(make, make.shapes.limbs[i] as LimbShape, i, moment, end).weight;
}
/** a limb's joints if its end were at a place and its knee or elbow `round` radians further round */
export function reaching(make: Maker, moment: Moment, sk: Skeleton, i: number, end: V, round: number) {
  const limb = make.shapes.limbs[i] as LimbShape;
  const root = sk.wp[limb.bones[0]] as V;
  const aside: Aside = [0, 0, 0, round];
  const side = hingeOf({ ...moment, aside: [0, 1, 2, 3].map(() => aside) }, sk, limb, i, less(end, root));
  return { root, ...bend(root, end, limb.lengths[0], limb.lengths[1], side) };
}
const local = (parent: Q, world: Q): Q => qmul(undo(parent), world);
/** one limb's turns, written into the pose */
function layLimb(make: Maker, moment: Moment, sk: Skeleton, i: number, end: End, q: Float32Array): void {
  const limb = make.shapes.limbs[i] as LimbShape;
  const [up, low, turner, tip] = limb.bones;
  const root = sk.wp[up] as V;
  const [first, second] = limb.lengths;
  const side = hingeOf(moment, sk, limb, i, less(end.at, root));
  const { mid, end: to, hinge } = bend(root, end.at, first, second, side);
  const upper = frameTo(limb.ways[0], limb.hinge, less(mid, root), hinge);
  const lower = frameTo(limb.ways[1], limb.hinge, less(to, mid), hinge);
  const parent = sk.wq[make.body.h.parents[up] as number] as Q;
  // the free end keeps the pose's own turn at its joint
  const kept = qmul(lower, slerp(moment.from.limbs[i]?.rel as Q, moment.to.limbs[i]?.rel as Q, moment.share));
  const ended = slerp(kept, end.q, end.weight);
  // the forearm turns half as far as the hand does about it
  let twist: Q = [0, 0, 0, 1];
  if (limb.arm) {
    const whole = local(lower, ended);
    const along = dot([whole[0], whole[1], whole[2]], limb.ways[1]);
    const angle = 2 * Math.atan(along / (whole[3] || 1e-9));
    const [s, c] = [Math.sin(angle / 4), Math.cos(angle / 4)];
    twist = [limb.ways[1][0] * s, limb.ways[1][1] * s, limb.ways[1][2] * s, c];
  }
  q.set(local(parent, upper), 4 * up);
  q.set(local(upper, lower), 4 * low);
  if (turner >= 0) q.set(twist, 4 * turner);
  q.set(local(qmul(lower, twist), ended), 4 * tip);
  // the toes are as at rest, or lie along the ground as far as the foot is on its ball
  const bent = end.toes ? slerp(ended, end.toes, end.toed) : ended;
  for (const toe of limb.toes) q.set(local(ended, bent), 4 * toe.bone);
  for (const joint of limb.tips) q.set([0, 0, 0, 1], 4 * joint);
  const bearing = limb.arm ? end.weight : 0;
  if (bearing > 0) for (const [bone, flat] of limb.fingers) q.set(slerp(q4(q, bone), flat, bearing), 4 * bone);
}
/** the person at a moment */
export function made(make: Maker, moment: Moment): Skeleton {
  const sk = trunkOf(make, moment);
  const clip = fk(make.body, moment.pose, moment.yaw, [moment.x, moment.z]);
  const carry = qmul(sk.wq[0] as Q, undo(clip.wq[0] as Q));
  const ends = make.shapes.limbs.map((limb, i) => {
    const joint = limb.bones[3];
    const [a, b] = [moment.from.limbs[i]?.moved as V, moment.to.limbs[i]?.moved as V];
    const by = turned(sk.wq[0] as Q, mix(a, b, ease(0, 1, moment.share)));
    const at = plus(plus(sk.wp[0] as V, turned(carry, less(clip.wp[joint] as V, clip.wp[0] as V))), by);
    const q = qmul(carry, clip.wq[joint] as Q);
    at[1] = Math.max(at[1], resting(make.surface, limb, q, null, 0, at[0], at[2]));
    const end = endOf(make, limb, i, moment, { at, q, weight: 0, toes: null, toed: 0 });
    const aside = moment.aside?.[i];
    if (!aside) return end;
    // (what bears stays where it was set down)
    const off = turned(sk.wq[0] as Q, [i % 2 === 0 ? aside[0] : -aside[0], aside[1], aside[2]]);
    return { ...end, at: plus(end.at, off, 1 - end.weight) };
  });
  within(make, moment, sk, ends);
  return laidOn(make, moment, sk, ends);
}
/** the limbs laid from where the trunk is to where their ends are. A skin blends between its bones, so what lies in
 * the ground once laid is measured as drawn: a hand or foot goes up by that, anything else takes the body up with it,
 * and the limbs are laid again from there, what bears staying where it is */
function laidOn(make: Maker, moment: Moment, sk: Skeleton, ends: End[]): Skeleton {
  const q = moment.pose.q.slice();
  q.set(sk.wq[0] as Q, 0);
  let done = sk;
  // (a leg can carry the thighs several times further than the body is moved, so a step may overshoot: the body's
  // height is held between the highest it has had to go up from and the lowest it has had to come down from)
  let [off, low, high] = [0, -Infinity, Infinity];
  for (let pass = 0; pass < 8; pass++) {
    make.shapes.limbs.forEach((_, i) => {
      layLimb(make, moment, sk, i, ends[i] as End, q);
    });
    done = fk(make.body, { p: sk.wp[0] as V, q });
    const by = carrying(make.shapes.rest, done);
    // (a thigh a person sits by gives further, as the seat beside it does)
    const thighs = over(make, moment, done, make.shapes.limbed, by) + SPREADS * sits(moment, 'seat');
    const body = Math.min(thighs, over(make, moment, done, make.shapes.trunk, by));
    // (what sinks comes first; then what bears the trunk is brought down to the ground, as far as nothing else
    // would sink for it)
    const sinks = -(body + GIVE.trunk);
    // (a seat comes down only as far as its thighs let it; a knee leads the body down)
    const trunked = sits(moment, 'seat') || sits(moment, 'hips');
    const down = Math.max(toRest(make, moment, done, by), 0);
    const rise = sinks > 0.002 ? sinks : -(trunked ? Math.min(down, Math.max(-sinks, 0)) : down);
    let again = Math.abs(rise) > 0.002;
    make.shapes.ends.forEach((points, i) => {
      const sunk = -(over(make, moment, done, points, by) + GIVE.trunk);
      if (sunk <= 0.002) return;
      (ends[i] as End).at = plus((ends[i] as End).at, [0, sunk, 0]);
      again = true;
    });
    if (!again) break;
    if (Math.abs(rise) > 0.002) {
      if (rise > 0) low = Math.max(low, off);
      else high = Math.min(high, off);
      const to = off + rise > low && off + rise < high ? off + rise : (low + high) / 2;
      const step = to - off;
      off = to;
      lifted(make, sk, ends, step);
      // (hands stay where they are when the body comes down: they are near the ground already)
      carried(step > 0 ? ends : ends.filter((_, i) => !make.shapes.limbs[i]?.arm), step);
      q.set(sk.wq[0] as Q, 0);
    }
  }
  return done;
}
/** what a pose sets down, as it stands where the moves would have it: `before` is the pose before, whose places the
 * same feet and hands keep if the pose would have them where they were */
export function keyOf(
  make: Maker,
  stance: Stance,
  still: Pose,
  place: { yaw: number; x: number; z: number },
  before: Key | null,
): Key {
  const sk = fk(make.body, still, place.yaw, [place.x, place.z]);
  const sets = make.shapes.limbs.map((limb): Placed | null => {
    const word = bearerOf(stance, limb.name);
    if (!word) return null;
    const joint = limb.bones[3];
    const q = sk.wq[joint] as Q;
    const anchor = plus(sk.wp[joint] as V, turned(q, limb.anchor));
    const points = turned(q, limb.points);
    // (a foot on its instep points behind it: it is laid by the way the body faces)
    const yaw = word.startsWith('instep') || word.startsWith('ball') ? place.yaw : Math.atan2(points[0], points[2]);
    return { word, at: [anchor[0], anchor[2]], yaw };
  });
  // the same ends stay where they were, and the body goes to them (a foot rolled onto its instep is set down anew)
  const kept = sets.map((set, i) => {
    const was = before?.limbs[i]?.down;
    if (!set || !was || !before) return null;
    if (set.word.startsWith('instep') !== was.word.startsWith('instep')) return null;
    const far = Math.hypot(set.at[0] + before.shift[0] - was.at[0], set.at[1] + before.shift[1] - was.at[1]);
    return far < 0.3 ? was : null;
  });
  const shift = ([0, 1] as const).map((k) => {
    const all = sets.flatMap((set, i) => (kept[i] && set ? [(kept[i] as Placed).at[k] - set.at[k]] : []));
    return all.length ? all.reduce((a, b) => a + b) / all.length : (before?.shift[k] ?? 0);
  }) as [number, number];
  const limbs = make.shapes.limbs.map((limb, i) => {
    const set = sets[i];
    const same = kept[i];
    const down = set
      ? {
          word: set.word,
          at: (same ? same.at : [set.at[0] + shift[0], set.at[1] + shift[1]]) as [number, number],
          yaw: same ? same.yaw : set.yaw,
        }
      : null;
    return { down, ...shapeOfPose(sk, limb, i, place.yaw) };
  });
  return { stance, shift, limbs, fit: undefined };
}
/** a held pose's knees that bear, swivelled down to the ground its body is on: found once, so that the moves to and from
 * it go between swivels as between any others. `held` is the moment the pose is held, its from and to `key`.*/
export function knelt(make: Maker, held: Moment, key: Key): void {
  const kneels = make.shapes.limbs.flatMap((limb, i) =>
    !limb.arm && bearerOf(key.stance, `knee.${limb.name.slice(-1)}`) ? [{ limb, i }] : [],
  );
  if (!kneels.length) return;
  for (let pass = 0; pass < 2; pass++) {
    const sk = made(make, held);
    for (const { limb, i } of kneels) {
      const bones = [limb.bones[0], limb.bones[1], limb.bones[3]].map((bone) => sk.wp[bone] as V) as [V, V, V];
      (key.limbs[i] as Key['limbs'][number]).swivel += kneeling(...bones, make.surface, KNEE);
    }
  }
}

/** a held pose's hands that lie on its knees, moved as those knees were from where the pose has them: down to the ground,
 * by `knelt`. An arm too short for that lies further up the thigh. Returns the hands that reach none of it, and by how much. */
export function laidOnKnees(make: Maker, held: Moment, key: Key): { bearer: Hand; gap: number }[] {
  const { stance } = key;
  const rests = 'rests' in stance && stance.rests ? Object.entries(stance.rests) : [];
  const short = new Map<Hand, number>();
  const { limbs } = make.shapes;
  const clip = fk(make.body, held.pose, held.yaw, [held.x, held.z]);
  // (twice: the body itself may settle as the arms are laid)
  for (let pass = 0; pass < 2; pass++) {
    const sk = made(make, held);
    const carry = qmul(sk.wq[0] as Q, undo(clip.wq[0] as Q));
    for (const [hand, knee] of rests) {
      const i = limbs.findIndex(({ name }) => name === hand);
      const arm = limbs[i] as LimbShape;
      const [hip, joint] = (limbs.find(({ name }) => name === `foot.${knee.slice(-1)}`) as LimbShape).bones;
      const [shoulder, , , wrist] = arm.bones;
      const off = turned(carry, less(clip.wp[wrist] as V, clip.wp[joint] as V));
      const reach = REACHES * (arm.lengths[0] + arm.lengths[1]);
      let up = 0;
      const wanted = (): V => plus(plus(mix(sk.wp[joint] as V, sk.wp[hip] as V, up), off), UP, THICKER * up);
      const beyond = (): number => long(less(wanted(), sk.wp[shoulder] as V)) - reach;
      while (up < 0.6 && beyond() > 0) up += 0.02;
      short.set(hand as Hand, Math.max(beyond(), 0));
      const by = turned(undo(sk.wq[0] as Q), less(wanted(), sk.wp[wrist] as V));
      const one = key.limbs[i] as Key['limbs'][number];
      one.moved = plus(one.moved, by);
    }
  }
  return [...short].map(([bearer, gap]) => ({ bearer, gap }));
}

/** how a limb is bent and its end turned in a pose */
function shapeOfPose(sk: Skeleton, limb: LimbShape, i: number, yaw: number) {
  const [up, low, , tip] = limb.bones;
  const [root, mid, end] = [sk.wp[up] as V, sk.wp[low] as V, sk.wp[tip] as V];
  // bent, the hinge is told by where the joints are; straight, by the way the upper bone is turned
  const bent = cross(unit(less(end, root)), unit(less(mid, root)));
  const held = turned(sk.wq[up] as Q, limb.hinge);
  const way = unit(plus(bent, held, 0.15));
  const girdle = undo(sk.wq[limb.girdle] as Q);
  const along = unit(turned(girdle, less(end, root)));
  const hinge = turned(girdle, way);
  const side = unswivelled(limb, i, along);
  const swivel = Math.atan2(dot(cross(side, hinge), along), dot(side, hinge));
  const lower = frameTo(limb.ways[1], limb.hinge, less(end, mid), way);
  const rel = local(lower, sk.wq[tip] as Q);
  // the end's own turn, as if the pose faced along z
  const own = qmul(about(-yaw), sk.wq[tip] as Q);
  // (`moved`: how far the end goes from where the pose has it, in the trunk's own frame: a hand with its knee, laidOnKnees)
  return { swivel, rel, own, near: long(less(end, root)), moved: [0, 0, 0] as V };
}
