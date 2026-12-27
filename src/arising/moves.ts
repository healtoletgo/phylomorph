// How a person goes through their poses: each held a while, then the Human Form's own route to the next, over and over
// (meta/design/brought-forward.md, A person who moves). The routes are each played where the last one ended.

import { bearerOf, LIMB_NAMES, stanceOf } from './bearing.ts';
import { type Body, type Clip, framesOf, hasClip, type Pose, poseOf, type Skeleton } from './body.ts';
import { type Flesh, shapesOf } from './flesh.ts';
import { gapsOf, type Key, keyOf, knelt, laidOnKnees, type Maker, made, type Surface } from './grounded.ts';
import type { Floating, Solved } from './playback.ts';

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
  /** the way this part goes, where it is one */
  way: Way | null;
  /** seconds */
  long: number;
  place: Place;
  from: number;
  to: number;
  /** the route that came to this pose: where it left off is settled from */
  after: Way | null;
}
/** A way from one pose to another: where the body is, so many frames on. */
interface Way {
  /** the number of its last frame */
  last: number;
  at: (frame: number) => Pose;
}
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
/** a turn, by the shorter way about */
const short = (yaw: number): number => yaw - 2 * Math.PI * Math.round(yaw / (2 * Math.PI));

/** a turn about the vertical, and then the turn `q` */
const turnedBy = (yaw: number, q: readonly number[]): [number, number, number, number] => {
  const [s, c] = [Math.sin(yaw / 2), Math.cos(yaw / 2)];
  const [x, y, z, w] = q as [number, number, number, number];
  return [c * x + s * z, c * y + s * w, c * z - s * x, c * w - s * y];
};
/** The way between two poses, or null if the body knows none. From standing, to sit down is to stand up backwards, and neither turns them:
 * the Human Form's own ways between the two swing round on the seat, and one leg folds behind (Shawn, 2026-12-27). */
function wayOf(body: Body, from: string, to: string): Way | null {
  const sits = (pose: string) => bearerOf(stanceOf(pose), 'seat') !== null;
  const back = sits(to) && from === 'standing';
  const clip: Clip = { kind: 'route', from: back ? to : from, to: back ? from : to };
  if (!hasClip(body, clip)) return null;
  const last = framesOf(body, clip) - 1;
  if (!back && !(sits(from) && to === 'standing')) return { last, at: (frame) => poseOf(body, clip, frame) };
  // (each step goes the way it would have gone, had they not turned)
  const all: Pose[] = [];
  for (let i = 0; i <= last; i++) {
    const { p, q } = poseOf(body, clip, i);
    const was = poseOf(body, clip, Math.max(0, i - 1));
    const yaw = -turnFrom(poseOf(body, clip, 0).q, q);
    const [x, z] = about(yaw, p[0] - was.p[0], p[2] - was.p[2]);
    const before = all[i - 1] ?? { p, q };
    const turned = q.slice();
    turned.set(turnedBy(yaw, [...q.slice(0, 4)]));
    all.push({ p: [before.p[0] + x, p[1], before.p[2] + z], q: turned });
  }
  // (it sets out from where the pose it leaves stands)
  const [stood, sets] = [poseOf(body, { kind: 'pose', key: from }, 0).p, (all[back ? last : 0] as Pose).p];
  const off = [stood[0] - sets[0], 0, stood[2] - sets[2]];
  return {
    last,
    at(frame) {
      const at = Math.min(last, Math.max(0, back ? last - frame : frame));
      const low = Math.min(last - 1, Math.floor(at));
      const [a, b] = [all[low] as Pose, all[low + 1] as Pose];
      const share = at - low;
      const mixed = between(a, b, share);
      const p = a.p.map((x, k) => x + ((b.p[k] as number) - x) * share + (off[k] as number)) as unknown as Pose['p'];
      return { p, q: mixed.q };
    },
  };
}

/** the parts of the round, each pose held and then the way to the next, and where each is played */
function partsOf(body: Body, rig: Rig, poses: readonly string[], hold: number) {
  const parts: Part[] = [];
  let place: Place = { yaw: 0, x: 0, z: 0 };
  let after: Way | null = null;
  poses.forEach((name, from) => {
    const to = (from + 1) % poses.length;
    parts.push({ clip: { kind: 'pose', key: name }, way: null, long: hold, place, from, to: from, after });
    const next = poses[to] as string;
    // (from a pose to itself there is no way to go)
    if (next === name) {
      after = null;
      return;
    }
    const clip: Clip = { kind: 'route', from: name, to: next };
    const way = wayOf(body, name, next);
    if (!way) throw new Error(`The body has no route from "${name}" to "${next}".`);
    parts.push({ clip, way, long: way.last / rig.h.fps, place, from, to, after: null });
    const ends = way.at(way.last);
    const starts = poseOf(body, { kind: 'pose', key: next }, 0);
    // the next clip starts at its pose as it is known: laid where this one ends
    const yaw = turnFrom(starts.q, ends.q);
    const [x, z] = about(yaw, starts.p[0], starts.p[2]);
    place = then({ yaw, x: ends.p[0] - x, z: ends.p[2] - z }, place);
    after = way;
  });
  return { parts, after, place };
}
/** a pose part way to another, each bone by its shorter way */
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
/** whether a move from one pose to another lifts every foot and hand that bore */
const liftsAll = (from: string, to: string): boolean => {
  const [a, b] = [stanceOf(from), stanceOf(to)];
  return !LIMB_NAMES.some((limb) => bearerOf(a, limb) && bearerOf(b, limb));
};
/** where the loop does not close by itself, what it leaves over is undone as they move: while nothing of their feet and
 * hands stays down, where there is such a move */
function closing(parts: readonly Part[], poses: readonly string[], place: Place) {
  const routes = parts.filter((one) => one.clip.kind === 'route');
  const free = routes.filter((one) => liftsAll(poses[one.from] as string, poses[one.to] as string));
  const over_ = new Set(free.length ? free : routes);
  const moving = [...over_].reduce((sum, one) => sum + one.long, 0);
  const over = short(place.yaw);
  const [backX, backZ] = about(-over, place.x, place.z);
  return {
    /** how far through the undoing a part is, having been `within` it seconds */
    share(part: Part, within: number): number {
      let gone = 0;
      for (const one of parts) {
        if (one === part) break;
        if (over_.has(one)) gone += one.long;
      }
      return moving ? (gone + (over_.has(part) ? Math.min(within, part.long) : 0)) / moving : 0;
    },
    undone: (share: number): Place => ({ yaw: -share * over, x: -share * backX, z: -share * backZ }),
  };
}

/** metres a bearer may stand off the ground before it is said to */
const FLOATS = 0.01;
/** @param flesh the body's skin at rest @param poses the names of the poses, in turn @param hold seconds each is held
 * @param stands where their first pose is @param surface the ground they are on, in the body's own place */
export function movesOf(
  rig: Rig,
  flesh: Flesh,
  poses: readonly string[],
  hold: number,
  stands: Place = { yaw: 0, x: 0, z: 0 },
  surface: Surface = () => 0,
): Solved {
  const body = rig as unknown as Body;
  for (const name of poses)
    if (!rig.h.poses.includes(name))
      throw new Error(`No body here holds the pose "${name}". Write one of ${rig.h.poses.join(', ')}.`);
  const { parts, after, place } = partsOf(body, rig, poses, hold);
  const [first] = parts;
  if (!first) throw new Error('A person goes through one pose or more, and was given none.');
  first.after = after;
  const long = parts.reduce((sum, one) => sum + one.long, 0);
  const { share, undone } = closing(parts, poses, place);
  const make: Maker = { body, surface, shapes: shapesOf(body, flesh, LIMB_NAMES) };
  const keys: Key[] = [];
  const floating: Floating[] = [];
  poses.forEach((name, i) => {
    const part = parts.find((one) => one.from === i) as Part;
    const where = then(then(part.place, undone(share(part, 0))), stands);
    const still = poseOf(body, { kind: 'pose', key: name }, 0);
    const key = { ...keyOf(make, stanceOf(name), still, where, keys[i - 1] ?? null), fit: flesh.fit(name) };
    const moment = { pose: still, ...where, from: key, to: key, share: 0 };
    knelt(make, moment, key);
    const hands = laidOnKnees(make, moment, key);
    keys.push(key);
    // (a limb that cannot reach, or a body the passes could not settle, is said, not hidden)
    for (const { bearer, gap } of [...gapsOf(make, moment), ...hands])
      if (gap > FLOATS) floating.push({ pose: name, bearer, gap });
  });
  /** a pose held still is made once: nothing of it changes while it is held */
  const held = new Map<Part, Skeleton>();
  return {
    long,
    floating,
    stretches: parts.map((one) => ({ long: one.long, from: one.from, to: one.to, route: one.clip.kind === 'route' })),
    /** t: seconds since they began the first pose */
    at(t) {
      let left = t - long * Math.floor(t / long);
      let part = first;
      for (const one of parts) {
        part = one;
        if (left < one.long) break;
        left -= one.long;
      }
      const route = part.clip.kind === 'route';
      const frame = route ? Math.min(left, part.long) * rig.h.fps : 0;
      let pose = part.way ? part.way.at(frame) : poseOf(body, part.clip, frame);
      if (part.after && left < SETTLES) {
        const settled = left / SETTLES;
        // (the root keeps to the pose: the route ended turned and moved, which `place` says)
        const root = pose.q.slice(0, 4);
        pose = between(part.after.at(part.after.last), pose, settled * settled * (3 - 2 * settled));
        pose.q.set(root);
      }
      const at = then(then(part.place, undone(share(part, route ? left : 0))), stands);
      const amount = route && part.long ? Math.min(1, left / part.long) : 0;
      const [a, b] = [keys[part.from] as Key, keys[part.to] as Key];
      const still = !route && !(part.after && left < SETTLES);
      const kept = still ? held.get(part) : undefined;
      const bones = kept ?? made(make, { pose, ...at, from: a, to: b, share: amount });
      if (still) held.set(part, bones);
      return {
        bones,
        ...{ from: part.from, to: part.to, amount },
      };
    },
  };
}

/** metres that a joint may go in a tenth of a second: past that it is not moving but jumping */
const JUMP = 0.4;
/** Refuse a round in which something jumps: between some poses a leg folds so tight that its knee has no one way to point.
 * @param poses the names in the order they were given to `movesOf` */
export function smooth(moves: Solved, poses: readonly string[]): void {
  const worst = new Map<string, number>();
  let began = 0;
  let before = moves.at(0).bones.wp;
  for (const { long, from, to, route } of moves.stretches) {
    const looks = Math.ceil(long * 10);
    for (let i = 1; i <= looks; i++) {
      const now = moves.at(began + (long * i) / looks).bones.wp;
      const far = Math.max(...now.map((at, k) => Math.hypot(...at.map((x, axis) => x - (before[k]?.[axis] ?? x)))));
      const move = `"${poses[from]}" to "${poses[to]}"`;
      if (route && far > JUMP) worst.set(move, Math.max(far, worst.get(move) ?? 0));
      before = now;
    }
    began += long;
  }
  if (!worst.size) return;
  const said = [...worst].map(([move, far]) => `from ${move} a joint jumps ${far.toFixed(2)} m in a tenth of a second`);
  throw new Error(
    `These poses cannot follow each other: ${said.join('; ')}. Write another pose between them, such as "standing".`,
  );
}
