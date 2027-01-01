// The body rests on its skin, not on its joints: a seat gives way and a back is thinner than a thigh, so that joints kept at fixed heights
// had the body lie 5 cm over the floor, and fold forward 4 cm into it.
import { type Body, fk, type Pose, type Skeleton, skinned } from '../../src/arising/body.ts';
import { ease, less, plus, type Q, turned, undo, type V } from '../../src/arising/turns.ts';
import { handsOver } from './contacts.ts';
import type { limbsOf } from './reach.ts';
import { rollsOf } from './route.ts';

/** the ways that a part of the body can have down: its outermost points in each are those that can touch the floor first */
const WAYS: readonly V[] = [-1, 0, 1].flatMap((x) =>
  [-1, 0, 1].flatMap((y) => [-1, 0, 1].flatMap((z): V[] => (x || y || z ? [[x, y, z]] : []))),
);
/** a hand whose wrist is lower than this, metres, may be under the floor, or is soon to touch it */
const NEAR = 0.35;
const WRISTS = ['wrist.L', 'wrist.R'];
const HANDS = /^(wrist|finger|metacarpal)/;

interface Lowest {
  hands: number;
  rest: number;
  /** how far the rest is under the floor, past what a seat gives way by; 0 if it is not */
  under: number;
}
/** Who sits on the floor is pressed flat by it so far, metres: raised until none of the seat was under it, their legs would be in the air. */
const GIVES = 0.03;
/** and no joint of it is nearer the floor than this, metres */
const THICK = 0.02;
const SEAT = /^(root|upperleg|spine0[45])/;
/** where skin is as its bone alone would take it, it is this near to where it is, metres */
const STRETCHES = 0.05;
/** so does a face that looks up by the second of these, as a height of 1, and by the first none of it: nobody hops who is rolling on the back */
const ON_BACK = [0.3, 0.6] as const;
/** hips this low, metres, let the whole body down on the floor, and from the second of these up none of it: only there does anyone hop */
const LETS_DOWN = [0.4, 0.6] as const;

/** for each bone, the skin that can be its lowest: a mesh of few points, which `skinned` lays */
export function endsOf(body: Body) {
  const { pos, skinI, skinW } = body.skin;
  const bones = body.h.bones;
  const most = new Map<number, { far: number; at: number }[]>();
  for (let v = 0; v < pos.length / 3; v++) {
    const shares = [0, 1, 2, 3].map((k) => skinW[4 * v + k] as number);
    const bone = skinI[4 * v + shares.indexOf(Math.max(...shares))] as number;
    const ends = most.get(bone) ?? WAYS.map(() => ({ far: -Infinity, at: v }));
    most.set(bone, ends);
    WAYS.forEach(([x, y, z], k) => {
      const far = x * (pos[3 * v] as number) + y * (pos[3 * v + 1] as number) + z * (pos[3 * v + 2] as number);
      if (far > (ends[k]?.far as number)) ends[k] = { far, at: v };
    });
  }
  const taken = <T extends Uint8Array | Float32Array>(from: T, each: number, outer: readonly number[]): T => {
    const some = from.slice(0, outer.length * each) as T;
    outer.forEach((v, i) => {
      for (let k = 0; k < each; k++) some[each * i + k] = from[each * v + k] as number;
    });
    return some;
  };
  return [...most].map(([bone, ends]) => {
    const outer = [...new Set(ends.map(({ at }) => at))];
    const mesh = {
      ...body.skin,
      pos: taken(pos, 3, outer),
      skinI: taken(skinI, 4, outer),
      skinW: taken(skinW, 4, outer),
    };
    const place = (list: Float32Array, i: number): V => [list[3 * i], list[3 * i + 1], list[3 * i + 2]] as V;
    const hangs = outer.map((v) => less(place(pos, v), place(body.rest, bone)));
    const name = bones[bone] as string;
    return {
      ...{ name, bone, mesh, hangs, placed: new Float32Array(3 * outer.length) },
      ...{ hands: HANDS.test(name), thick: SEAT.test(name) ? THICK : 0, gives: SEAT.test(name) ? GIVES : 0 },
    };
  });
}
/** how high the lowest skin of a body is, metres over the floor: of its hands, and of all the rest */
function lowest(body: Body): (sk: Skeleton) => Lowest {
  const parts = endsOf(body);
  return (sk) => {
    const low: Lowest = { hands: Infinity, rest: Infinity, under: 0 };
    // (first about where each part would be if its bone alone moved it, as most are far too high to be looked at closely)
    const about = parts.map(({ bone, hangs }) => {
      const high = (sk.wp[bone] as V)[1];
      const [x, y, z] = turned(undo(sk.wq[bone] as Q), [0, 1, 0]);
      let least = Infinity;
      for (const p of hangs) least = Math.min(least, p[0] * x + p[1] * y + p[2] * z);
      return high + least;
    });
    // (the hands by themselves: whether the rest is over the floor is asked where they alone are on it)
    const nearest = (hands: boolean): number =>
      Math.max(0, Math.min(...about.filter((_, k) => parts[k]?.hands === hands)) + STRETCHES) + STRETCHES;
    const near = { hands: nearest(true), rest: nearest(false) };
    for (const [k, part] of parts.entries()) {
      const of = part.hands ? 'hands' : 'rest';
      if ((about[k] as number) > near[of]) continue;
      skinned(part.mesh, sk, part.placed);
      // (folded up altogether, the skin that is outermost at rest is not, and only the joint says where the body is)
      let lies = (sk.wp[part.bone] as V)[1] - (part.hands ? 0 : part.thick);
      for (let i = 1; i < part.placed.length; i += 3) lies = Math.min(lies, part.placed[i] as number);
      low[of] = Math.min(low[of], lies);
      if (!part.hands) low.under = Math.max(low.under, -lies - part.gives);
    }
    return low;
  };
}
const LOWEST = new WeakMap<Body, (sk: Skeleton) => Lowest>();
/** how high a pose is over the floor, metres */
export function over(body: Body, pose: Pose, sk = fk(body, pose)): Lowest {
  const low = LOWEST.get(body) ?? lowest(body);
  LOWEST.set(body, low);
  return low(sk);
}
/** Put a pose on the floor: raised if it would be under it, and let down if it is over it: a pose that is `held` always, and one on
 * the way to another where its hips are low or it is on its back. Hands that would then be under it bend back, and are raised by their arms.
 * @param most how high all but the hands may be, metres: a fingertip on the floor holds nobody up (Shawn, 1 January) */
export function onFloor(
  body: Body,
  pose: Pose,
  limbs: ReturnType<typeof limbsOf>,
  held = false,
  most = Infinity,
): void {
  const sk = fk(body, pose);
  const { hands, rest, under } = over(body, pose, sk);
  const falls = Math.max(1 - ease(...LETS_DOWN, pose.p[1]), ease(...ON_BACK, rollsOf(body).looksUp(sk)));
  const down = held ? 1 : falls;
  const high = under > 0 ? -under : Math.max(down * Math.max(0, Math.min(hands, rest)), rest - most);
  if (high) pose.p = plus(pose.p, [0, -high, 0]);
  // (that takes long, and most hands are well over it)
  const wrists = WRISTS.map((name) => (sk.wp[body.h.bones.indexOf(name)] as V)[1]);
  if (Math.min(...wrists) - high < NEAR) handsOver(body, pose, limbs);
  if (rest - most <= 0 || under > 0) return;
  // (it may have rested on an elbow, which that took away)
  const still = over(body, pose).rest - most;
  if (still <= 0) return;
  pose.p = plus(pose.p, [0, -still, 0]);
  handsOver(body, pose, limbs);
}
