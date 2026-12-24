// How a person goes through their poses: each held a while, then the Human Form's own route to the next, over and over
// (meta/design/brought-forward.md, A person who moves). The routes are each played where the last one ended.

import {
  type Body,
  type Clip,
  fk,
  framesOf,
  hasClip,
  type Pose,
  poseOf,
  type Skeleton,
  skinned,
} from '../phylomorph/body.ts';
import { anchored, chainsOf, FINE, SHIFTS } from './anchored.ts';

export { skinned };
/** what keeps them on the ground (scripts/arising-anchors.ts): SHIFTS numbers for each of `count` moments of the whole round */
export interface Anchors {
  /** each limb's three joints, by number (anchored.ts) */
  limbs: number[][];
  count: number;
  shifts: Int16Array;
}
/** what of a body its moves need */
export type Rig = Pick<Body, 'rest' | 'still' | 'clips' | 'lift'> & {
  h: Pick<Body['h'], 'bones' | 'parents' | 'moving' | 'poses' | 'fps'>;
};
/** where a clip is played: turned about the vertical through the person's own place, then moved over the ground */
export interface Place {
  yaw: number;
  x: number;
  z: number;
}
interface Part {
  clip: Clip;
  /** seconds */
  long: number;
  place: Place;
  from: number;
  to: number;
  /** the route that came to this pose: where it left off is settled from */
  after: Clip | null;
}
/** a person at one time: their bones, and which of their poses they are between (by number) and how far */
export interface Now {
  bones: Skeleton;
  from: number;
  to: number;
  amount: number;
}
/** metres of flesh over a joint, at most */
export const FLESH = 0.13;
const SETTLES = 1.2; // seconds a hand takes to let go what a route left it in

const about = (yaw: number, x: number, z: number): [number, number] => {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  return [x * c + z * s, z * c - x * s];
};
/** one place and then another */
const then = (a: Place, b: Place): Place => {
  const [x, z] = about(b.yaw, a.x, a.z);
  return { yaw: a.yaw + b.yaw, x: x + b.x, z: z + b.z };
};
/** how far a root is turned about the vertical from another */
function turnFrom(a: Float32Array, b: Float32Array): number {
  const [ax, ay, az, aw] = a as unknown as [number, number, number, number];
  const [bx, by, bz, bw] = b as unknown as [number, number, number, number];
  return 2 * Math.atan2(by * aw - bw * ay - bz * ax + bx * az, bw * aw + bx * ax + by * ay + bz * az);
}
/** how far the body and each limb's end are moved, so far through the round, for one who stands turned by `yaw` */
function shiftsAt({ count, shifts }: Anchors, share: number, yaw: number): Float64Array {
  const at = (share - Math.floor(share)) * count;
  const [i, u] = [Math.floor(at) % count, at - Math.floor(at)];
  const next = (i + 1) % count;
  const by = Float64Array.from({ length: SHIFTS }, (_, k) => {
    const [a, b] = [shifts[SHIFTS * i + k] as number, shifts[SHIFTS * next + k] as number];
    return FINE * (a + (b - a) * u);
  });
  for (let k = 0; k < SHIFTS; k += 3) [by[k], by[k + 2]] = about(yaw, by[k] as number, by[k + 2] as number);
  return by;
}
/** a turn, by the shorter way about */
const short = (yaw: number): number => yaw - 2 * Math.PI * Math.round(yaw / (2 * Math.PI));

/** @param poses the names of the poses, in turn @param hold seconds each is held @param stands where their first pose is
 * @param anchors what keeps them on the ground; without them the routes are as they were made, and float and slide a little */
export function movesOf(
  rig: Rig,
  poses: readonly string[],
  hold: number,
  stands: Place = { yaw: 0, x: 0, z: 0 },
  anchors?: Anchors,
): { long: number; at: (t: number) => Now } {
  const body = rig as unknown as Body;
  for (const name of poses)
    if (!rig.h.poses.includes(name))
      throw new Error(`No body here holds the pose "${name}". Write one of ${rig.h.poses.join(', ')}.`);
  const parts: Part[] = [];
  let place: Place = { yaw: 0, x: 0, z: 0 };
  let after: Clip | null = null;
  poses.forEach((name, from) => {
    const to = (from + 1) % poses.length;
    parts.push({ clip: { kind: 'pose', key: name }, long: hold, place, from, to: from, after });
    const next = poses[to] as string;
    // (from a pose to itself there is no way to go)
    if (next === name) {
      after = null;
      return;
    }
    const clip: Clip = { kind: 'route', from: name, to: next };
    if (!hasClip(body, clip)) throw new Error(`The body has no route from "${name}" to "${next}".`);
    const last = framesOf(body, clip) - 1;
    parts.push({ clip, long: last / rig.h.fps, place, from, to, after: null });
    const ends = poseOf(body, clip, last);
    const starts = poseOf(body, { kind: 'pose', key: next }, 0);
    // the next clip starts at its pose as it is known: laid where this one ends
    const yaw = turnFrom(starts.q, ends.q);
    const [x, z] = about(yaw, starts.p[0], starts.p[2]);
    place = then({ yaw, x: ends.p[0] - x, z: ends.p[2] - z }, place);
    after = clip;
  });
  const [first] = parts;
  if (!first) throw new Error('A person goes through one pose or more, and was given none.');
  first.after = after;
  const long = parts.reduce((sum, one) => sum + one.long, 0);
  const moving = parts.reduce((sum, one) => sum + (one.clip.kind === 'route' ? one.long : 0), 0);
  // What the loop leaves over, undone a little at a time as they move
  const over = short(place.yaw);
  const [backX, backZ] = about(-over, place.x, place.z);
  const undone = (share: number): Place => ({ yaw: -share * over, x: -share * backX, z: -share * backZ });

  const chains = anchors && chainsOf(anchors.limbs, rig.h.parents);
  /** between two poses of the bones, each by its shorter way */
  function between(a: Pose, b: Pose, share: number): Pose {
    const q = new Float32Array(a.q.length);
    for (let i = 0; i < q.length; i += 4) {
      let dot = 0;
      for (let k = 0; k < 4; k++) dot += (a.q[i + k] as number) * (b.q[i + k] as number);
      const s = dot < 0 ? -1 : 1;
      let l = 0;
      for (let k = 0; k < 4; k++) {
        const v = s * (a.q[i + k] as number) * (1 - share) + (b.q[i + k] as number) * share;
        q[i + k] = v;
        l += v * v;
      }
      for (let k = 0; k < 4; k++) q[i + k] = (q[i + k] as number) / Math.sqrt(l || 1);
    }
    return { p: b.p, q };
  }
  return {
    long,
    /** t: seconds since they began the first pose */
    at(t) {
      let left = t - long * Math.floor(t / long);
      let moved = 0;
      let part = first;
      for (const one of parts) {
        part = one;
        if (left < one.long) break;
        left -= one.long;
        if (one.clip.kind === 'route') moved += one.long;
      }
      const route = part.clip.kind === 'route';
      const frame = route ? Math.min(left, part.long) * rig.h.fps : 0;
      let pose = poseOf(body, part.clip, frame);
      if (part.after && left < SETTLES) {
        const share = left / SETTLES;
        // (the root keeps to the pose: the route ended turned and moved, which `place` says)
        const root = pose.q.slice(0, 4);
        pose = between(poseOf(body, part.after, framesOf(body, part.after) - 1), pose, share * share * (3 - 2 * share));
        pose.q.set(root);
      }
      const share = moving ? (moved + (route ? Math.min(left, part.long) : 0)) / moving : 0;
      const at = then(then(part.place, undone(share)), stands);
      const bones = fk(body, pose, at.yaw, [at.x, at.z]);
      return {
        bones: chains && anchors ? anchored(body, chains, bones, shiftsAt(anchors, t / long, stands.yaw)) : bones,
        ...{ from: part.from, to: part.to },
        amount: route && part.long ? Math.min(1, left / part.long) : 0,
      };
    },
  };
}
