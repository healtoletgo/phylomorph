// What of a body meets the ground, taken once from its skin and bones: each limb end's shape as its joint carries it,
// the trunk's and knees' surface, and how its limbs hang at rest (meta/design/grounded.md).
import { type Body, type Clip, fk, poseOf } from '../phylomorph/body.ts';
import type { Bearer } from './bearing.ts';
import { about, cross, less, long, type Q, qmul, times, turned, undo, unit, type V } from './turns.ts';

/** the body's skin at rest, as far as standing on the ground asks of it */
export interface Flesh {
  pos: Float32Array;
  skinI: Uint8Array;
  skinW: Uint8Array;
  /** how a pose moves each place at rest, three numbers each, 10 µm to one; none: it does not */
  fit: (pose: string) => Int16Array | undefined;
}
export interface LimbShape {
  name: string;
  arm: boolean;
  /** the bones: the upper, the lower, the forearm's twist (a leg has none: -1), and the end */
  bones: [number, number, number, number];
  girdle: number;
  lengths: [number, number];
  /** at rest: each bone's way, and the side of the hinge they bend about */
  ways: [V, V];
  hinge: V;
  /** the place on it that stays put as it rolls (a foot's ball, a palm's heel), from its end joint */
  anchor: V;
  /** where it points from there, and how it lies flat */
  points: V;
  flat: Q;
  /** its surface from the end joint, three each; `toe`: which toe each is of (-1: none) */
  shape: Float32Array;
  toe: Int8Array;
  /** each toe's first bone, and where that is from the end joint */
  toes: { bone: number; at: V }[];
  /** the toes' other joints */
  tips: number[];
  /** the fingers' turns that lay it flat (the arm's) */
  fingers: [number, Q][];
}
/** some places of the skin, as a mesh of their own: where they are at rest, what carries them, and which of the skin's
 * places each is */
export interface Points {
  pos: Float32Array;
  skinI: Uint8Array;
  skinW: Uint8Array;
  of: number[];
}
export interface Shapes {
  flesh: Flesh;
  limbs: LimbShape[];
  rest: V[];
  /** points of the body, each with the bone that carries it: those a seat and hips rest on, the trunk's, and the
   * limbs' between their roots and ends */
  seat: Points;
  hips: Points;
  trunk: Points;
  limbed: Points;
  /** each limb's end: the hand or foot with its fingers or toes */
  ends: Points[];
  /** what each bearer sets down, in the places that each have to meet the ground: a sole's heel and ball, a palm's heel,
   * knuckles and finger ends */
  patches: Map<Bearer, Points[]>;
}
const POSE: Clip = { kind: 'pose', key: 'plank' };

export function boneOf(body: Body, name: string): number {
  const i = body.h.bones.indexOf(name);
  if (i < 0) throw new Error(`The body has no joint "${name}": it cannot be stood on the ground.`);
  return i;
}
function hangs(parents: readonly number[], i: number, from: number): boolean {
  for (let k = i; k >= 0; k = parents[k] as number) if (k === from) return true;
  return false;
}
const vertex = (of: Float32Array, v: number): V => [
  of[3 * v] as number,
  of[3 * v + 1] as number,
  of[3 * v + 2] as number,
];
function carriers(flesh: Flesh): Int16Array {
  return Int16Array.from({ length: flesh.pos.length / 3 }, (_, v) => {
    const shares = flesh.skinW.subarray(4 * v, 4 * v + 4);
    return flesh.skinI[4 * v + shares.indexOf(Math.max(...shares))] as number;
  });
}
/** the palms as the plank lays them: each hand's turn there, its surface and its fingers' turns */
function planked(body: Body, flesh: Flesh, of: Int16Array, wrist: number, rest: V[]) {
  const pose = poseOf(body, POSE, 0);
  const sk = fk(body, pose);
  const q = sk.wq[wrist] as Q;
  const at = sk.wp[wrist] as V;
  const points: V[] = [];
  const fingers = new Set<number>();
  of.forEach((bone, v) => {
    if (!hangs(body.h.parents, bone, wrist)) return;
    if (bone !== wrist) fingers.add(bone);
    // (by the one bone that carries it most, as at rest)
    const local = less(vertex(flesh.pos, v), rest[bone] as V);
    const here = turned(sk.wq[bone] as Q, local).map((x, k) => x + ((sk.wp[bone] as V)[k] as number)) as V;
    points.push(turned(undo(q), less(here, at)));
  });
  const turns: [number, Q][] = [...fingers].map((i) => [i, [...pose.q.slice(4 * i, 4 * i + 4)] as unknown as Q]);
  const knuckle = boneOf(body, `finger3-1.${body.h.bones[wrist]?.slice(-1)}`);
  const ahead = less(sk.wp[knuckle] as V, at);
  const yaw = Math.atan2(ahead[0], ahead[2]);
  return { points, fingers: turns, flat: qmul(about(-yaw), q) };
}
function limbShape(body: Body, flesh: Flesh, of: Int16Array, rest: V[], name: string): LimbShape {
  const [kind, side] = name.split('.') as ['foot' | 'hand', 'L' | 'R'];
  const arm = kind === 'hand';
  const names = arm ? ['upperarm01', 'lowerarm01', 'lowerarm02', 'wrist'] : ['upperleg01', 'lowerleg01', '', 'foot'];
  const bones = names.map((one) => (one ? boneOf(body, `${one}.${side}`) : -1)) as LimbShape['bones'];
  const [up, low, , end] = bones;
  const [a, b, c] = [rest[up] as V, rest[low] as V, rest[end] as V];
  const ways: [V, V] = [unit(less(b, a)), unit(less(c, b))];
  // an elbow folds backward and a knee forward (the body looks along its own z)
  const hinge = unit(cross(ways[0], [0, 0, arm ? -1 : 1]));
  const toes = arm ? [] : [1, 2, 3, 4, 5].map((k) => boneOf(body, `toe${k}-1.${side}`));
  const tips = body.h.bones.flatMap((_, i) =>
    toes.some((first) => i !== first && hangs(body.h.parents, i, first)) ? [i] : [],
  );
  const shared = { name, arm, bones, ways, hinge, tips, girdle: boneOf(body, arm ? 'spine01' : 'root') };
  const lengths: [number, number] = [long(less(b, a)), long(less(c, b))];
  if (arm) {
    const { points, fingers, flat } = planked(body, flesh, of, end, rest);
    const shape = Float32Array.from(points.filter((_, i) => i % 3 === 0).flat());
    const toe = new Int8Array(shape.length / 3).fill(-1);
    // the palm's middle, a way from the wrist to the knuckles (in the hand's own frame)
    const knuckle = less(rest[boneOf(body, `finger3-1.${side}`)] as V, c);
    const palm = { anchor: times(knuckle, 0.4), points: unit(knuckle) };
    return { ...shared, lengths, ...palm, flat, shape, toe, toes: [], fingers };
  }
  const points: number[] = [];
  const toe: number[] = [];
  of.forEach((bone, v) => {
    if (v % 2 || !hangs(body.h.parents, bone, end)) return;
    points.push(...less(vertex(flesh.pos, v), c));
    toe.push(toes.findIndex((first) => hangs(body.h.parents, bone, first)));
  });
  const ball = less(rest[toes[2] as number] as V, c);
  const yaw = Math.atan2(ball[0], ball[2]);
  return {
    ...shared,
    ...{ lengths, anchor: ball, points: unit(ball), flat: about(-yaw) },
    ...{ shape: Float32Array.from(points), toe: Int8Array.from(toe), fingers: [] },
    toes: toes.map((bone) => ({ bone, at: less(rest[bone] as V, c) })),
  };
}
/** one place of those given from each cube of `by` metres a side that holds any, for the joint that carries it: an
 * even cover of the skin, far fewer than its places */
function spread(flesh: Flesh, of: Int16Array, list: readonly number[], by: number): number[] {
  const kept = new Map<string, number>();
  for (const v of list) kept.set(`${of[v]} ${vertex(flesh.pos, v).map((x) => Math.floor(x / by))}`, v);
  return [...kept.values()];
}
function pointsOf(flesh: Flesh, list: readonly number[]): Points {
  const pos = new Float32Array(3 * list.length);
  const skinI = new Uint8Array(4 * list.length);
  const skinW = new Uint8Array(4 * list.length);
  list.forEach((v, i) => {
    pos.set(flesh.pos.subarray(3 * v, 3 * v + 3), 3 * i);
    skinI.set(flesh.skinI.subarray(4 * v, 4 * v + 4), 4 * i);
    skinW.set(flesh.skinW.subarray(4 * v, 4 * v + 4), 4 * i);
  });
  return { pos, skinI, skinW, of: [...list] };
}
/** metres round the knee's joint that a knee is */
const KNEE_ROUND = 0.09;
/** the places of each limb's bearers */
function patchesOf(body: Body, flesh: Flesh, of: Int16Array, rest: V[]): Map<Bearer, Points[]> {
  const patches = new Map<Bearer, Points[]>();
  const all = [...of.keys()];
  const where = (match: RegExp): number[] => all.filter((v) => match.test(body.h.bones[of[v] as number] as string));
  const set = (bearer: Bearer, ...lists: number[][]) =>
    patches.set(
      bearer,
      lists.map((list) => pointsOf(flesh, spread(flesh, of, list, 0.015))),
    );
  for (const side of ['L', 'R'] as const) {
    const foot = where(new RegExp(`^foot\\.${side}$`));
    const toes = where(new RegExp(`^toe.*\\.${side}$`));
    const z = (v: number) => flesh.pos[3 * v + 2] as number;
    const [back, front] = [Math.min(...foot.map(z)), Math.max(...foot.map(z))];
    const heel = foot.filter((v) => z(v) < back + 0.35 * (front - back));
    const ball = foot.filter((v) => z(v) > back + 0.7 * (front - back));
    set(`sole.${side}`, heel, ball);
    set(`ball.${side}`, [...ball, ...toes]);
    set(`instep.${side}`, [...foot, ...toes]);
    set(
      `palm.${side}`,
      where(new RegExp(`^wrist\\.${side}$`)),
      where(new RegExp(`^(metacarpal|finger\\d-1).*\\.${side}$`)),
      where(new RegExp(`^finger\\d-3\\.${side}$`)),
    );
    const knee = rest[boneOf(body, `lowerleg01.${side}`)] as V;
    set(
      `knee.${side}`,
      where(new RegExp(`^(upperleg|lowerleg)0\\d\\.${side}$`)).filter(
        (v) => long(less(vertex(flesh.pos, v), knee)) < KNEE_ROUND,
      ),
    );
  }
  return patches;
}
/** what of a body meets the ground */
export function shapesOf(body: Body, flesh: Flesh, names: readonly string[]): Shapes {
  const rest: V[] = body.h.bones.map((_, i) => vertex(body.rest, i));
  const of = carriers(flesh);
  const limbs = names.map((name) => limbShape(body, flesh, of, rest, name));
  const ends = limbs.map((limb) => limb.bones[3]);
  const roots = ['root', 'spine05'].map((name) => boneOf(body, name));
  const thighs = limbs.filter((l) => !l.arm).map((l) => l.bones[0]);
  const uppers = limbs.map((limb) => limb.bones[0]);
  const torso: number[] = [];
  const limbed: number[] = [];
  const all: number[] = [];
  of.forEach((bone, v) => {
    const limb = uppers.some((up) => hangs(body.h.parents, bone, up));
    const end = ends.some((from) => hangs(body.h.parents, bone, from));
    if (!limb) torso.push(v);
    else if (!end) limbed.push(v);
    if (!end) all.push(v);
  });
  const carried = (v: number): number => of[v] as number;
  const patches = patchesOf(body, flesh, of, rest);
  const seat = all.filter((v) => roots.includes(carried(v)));
  const hips = all.filter((v) => roots.includes(carried(v)) || thighs.includes(carried(v)));
  const own = ends.map((end) => [...of.keys()].filter((v) => hangs(body.h.parents, of[v] as number, end)));
  const cover = (list: number[], by: number): Points => pointsOf(flesh, spread(flesh, of, list, by));
  for (const [bearer, part] of [
    ['seat', seat],
    ['hips', hips],
  ] as const)
    patches.set(bearer, [cover(part, 0.025)]);
  return {
    ...{ flesh, limbs, rest, patches },
    ...{
      seat: cover(seat, 0.025),
      hips: cover(hips, 0.03),
      trunk: cover(torso, 0.03),
      limbed: cover(limbed, 0.018),
      ends: own.map((list) => cover(list, 0.018)),
    },
  };
}
