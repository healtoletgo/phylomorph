// The 33 landmarks of MediaPipe's pose model, and the 21 of each hand, as the points of a body: for video files and for the webcam alike.
import { cross, less, long, plus, type Q, times, turned, type V } from '../../src/arising/turns.ts';
import { fingersOf, type Point, type Points, SIDES, type Side } from './points.ts';

/** which landmark is which point */
export const LANDMARKS: Readonly<Partial<Record<Point, number>>> = {
  nose: 0,
  ...{ 'ear.L': 7, 'ear.R': 8, 'shoulder.L': 11, 'shoulder.R': 12, 'elbow.L': 13, 'elbow.R': 14 },
  ...{ 'wrist.L': 15, 'wrist.R': 16, 'knuckle.little.L': 17, 'knuckle.little.R': 18 },
  ...{ 'knuckle.index.L': 19, 'knuckle.index.R': 20, 'hip.L': 23, 'hip.R': 24, 'knee.L': 25, 'knee.R': 26 },
  ...{ 'ankle.L': 27, 'ankle.R': 28, 'heel.L': 29, 'heel.R': 30, 'toe.L': 31, 'toe.R': 32 },
};
export interface Landmark {
  x: number;
  y: number;
  z: number;
  visibility: number;
}
/** a landmark the model is less sure of than this was hidden, and its place is a guess */
export const SEEN = 0.3;

/** The pose model's two points of a hand lie to the side of the thumb: by so much, radians. Over nine videos the middle hand was bent
 * that way on its wrist by 22 to 36 degrees, whatever the arm was doing, where every measured recording has it within 16 of straight. */
const LEANS = 0.52;
/** a hand's two points set straight on its wrist */
function straightened(points: Points): void {
  for (const side of SIDES) {
    const wrist = points[`wrist.${side}`];
    const names = [`knuckle.index.${side}`, `knuckle.little.${side}`] as const;
    const [index, little] = names.map((name) => points[name]);
    if (!wrist || !index || !little) continue;
    const [a, b] = [less(index, wrist), less(little, wrist)];
    const over = cross(a, b);
    // (where the two are in one line with the wrist, they do not say which way the hand lies)
    if (long(over) < 1e-5) continue;
    const s = Math.sin(LEANS / 2) / long(over);
    const by: Q = [over[0] * s, over[1] * s, over[2] * s, Math.cos(LEANS / 2)];
    names.forEach((name, k) => {
      points[name] = plus(wrist, turned(by, k ? b : a));
    });
  }
}
/** The points of one frame: the hips' middle is at no place, the camera is taken to be level, and y is up.
 * @param world the model's places in metres (x to the picture's right, y down, z away from the camera) */
export function pointsOfLandmarks(world: readonly Landmark[]): Points {
  if (world.length !== 33) throw new Error(`Expected the pose model's 33 landmarks, found ${world.length}.`);
  const out: Points = {};
  for (const [point, k] of Object.entries(LANDMARKS)) {
    const { x, y, z, visibility } = world[k] as Landmark;
    if (visibility >= SEEN && [x, y, z].every(Number.isFinite)) out[point as Point] = [x, -y, -z] as V;
  }
  straightened(out);
  return out;
}
/** A hand's points, set on the wrist that the pose model saw: the hand's own model says where they are about the hand. */
export function pointsOfHand(world: readonly Omit<Landmark, 'visibility'>[], side: Side, wrist: V): Points {
  if (world.length !== 21) throw new Error(`Expected the hand model's 21 landmarks, found ${world.length}.`);
  const from = world[0] as Landmark;
  const out: Points = {};
  // (the first is the wrist, and then four to a finger, thumb first)
  fingersOf(side)
    .flat()
    .forEach((point, k) => {
      const { x, y, z } = world[k + 1] as Landmark;
      if ([x, y, z].every(Number.isFinite))
        out[point] = [wrist[0] + x - from.x, wrist[1] - y + from.y, wrist[2] - z + from.z];
    });
  return out;
}

type Flat = Pick<Landmark, 'x' | 'y'>;
/** a camera of a computer or a phone sees about so far, as a share of its picture's width: 60 degrees across */
const FOCAL = 0.87;
/** a hand is taken to be no further from its shoulder than this share of the arm */
const REACHES = 0.98;

/** Metres in the whole width of the picture, where these landmarks are: by how their places in metres lie in it. What points at the
 * camera is short in both, and so does not mislead.
 * @param tall the picture's height beside its width */
function widthAt(world: readonly Flat[], flat: readonly Flat[], tall: number): number {
  const n = world.length;
  const middleOf = (list: readonly Flat[]) => [
    list.reduce((sum, p) => sum + p.x, 0) / n,
    list.reduce((sum, p) => sum + p.y, 0) / n,
  ];
  const [[wx, wy], [fx, fy]] = [middleOf(world), middleOf(flat)] as [[number, number], [number, number]];
  let [both, own] = [0, 0];
  world.forEach((p, k) => {
    const q = flat[k] as Flat;
    const [a, b, c, d] = [p.x - wx, p.y - wy, q.x - fx, (q.y - fy) * tall];
    both += a * c + b * d;
    own += c * c + d * d;
  });
  return own > 1e-6 ? both / own : NaN;
}
/** Where a hand's wrist is, that the pose model did not see: by the hand's place in the picture and how large it is there, beside
 * those of the body. Null where too little of the body is seen to say.
 * @param world and `flat`: the pose model's landmarks, in metres and in the picture
 * @param arm how long the arm is, metres */
export function wristOfHand(
  hand: { world: readonly Flat[]; flat: readonly Flat[] },
  world: readonly Landmark[],
  flat: readonly Flat[],
  side: Side,
  arm: number,
  tall: number,
): V | null {
  // (the head and the shoulders: legs are most often guessed)
  const sure = [0, 7, 8, 11, 12].filter((i) => (world[i]?.visibility ?? 0) >= SEEN);
  const k = side === 'L' ? 11 : 12;
  const [shoulder, there, own] = [world[k], flat[k], hand.flat[0]];
  if (sure.length < 3 || !shoulder || !there || !own) return null;
  const bodys = widthAt(
    sure.map((i) => world[i] as Landmark),
    sure.map((i) => flat[i] as Flat),
    tall,
  );
  const hands = widthAt(hand.world, hand.flat, tall);
  if (!(bodys > 0 && hands > 0)) return null;
  // (as a lens shows it: what is nearer is larger, and further from the middle of the picture)
  const off: V = [
    (own.x - 0.5) * hands - (there.x - 0.5) * bodys,
    -((own.y - 0.5) * hands - (there.y - 0.5) * bodys) * tall,
    FOCAL * (bodys - hands),
  ];
  const from: V = [shoulder.x, -shoulder.y, -shoulder.z];
  // (how far it is from the camera is the least sure: that gives way first)
  const across = Math.hypot(off[0], off[1]);
  const most = REACHES * arm;
  const deep = Math.sqrt(Math.max(0, most * most - across * across));
  off[2] = Math.max(-deep, Math.min(deep, off[2]));
  return plus(from, across > most ? times(off, most / long(off)) : off);
}
