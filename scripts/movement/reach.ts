// A limb's end moved to a place: the legs and arms of our body, and how each bends to get there.
import { type Body, fk, type Pose, type Skeleton } from '../../src/arising/body.ts';
import { bend } from '../../src/arising/limbs.ts';
import {
  cross,
  ease,
  less,
  long,
  mix,
  type Q,
  qmul,
  turned,
  turnTo,
  undo,
  unit,
  type V,
} from '../../src/arising/turns.ts';

export interface Limb {
  upper: number;
  lower: number[];
  end: number;
  lengths: [number, number];
  /** which way the bend goes for a straight limb, at rest, as `bend` takes it */
  hinge: V;
}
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
/** the rig at rest, on its own place */
export function standing(body: Body): Skeleton {
  const still = new Float32Array(body.h.bones.length * 4);
  for (let i = 0; i < body.h.bones.length; i++) still[4 * i + 3] = 1;
  return fk(body, { p: [body.rest[0] ?? 0, body.rest[1] ?? 0, body.rest[2] ?? 0], q: still });
}
