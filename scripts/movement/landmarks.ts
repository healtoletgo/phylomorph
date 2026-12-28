// The 33 landmarks of MediaPipe's pose model, and the 21 of each hand, as the points of a body: for video files and for the webcam alike.
import type { V } from '../../src/arising/turns.ts';
import { fingersOf, type Point, type Points, type Side } from './points.ts';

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

/** The points of one frame: the hips' middle is at no place, the camera is taken to be level, and y is up.
 * @param world the model's places in metres (x to the picture's right, y down, z away from the camera) */
export function pointsOfLandmarks(world: readonly Landmark[]): Points {
  if (world.length !== 33) throw new Error(`Expected the pose model's 33 landmarks, found ${world.length}.`);
  const out: Points = {};
  for (const [point, k] of Object.entries(LANDMARKS)) {
    const { x, y, z, visibility } = world[k] as Landmark;
    if (visibility >= SEEN && [x, y, z].every(Number.isFinite)) out[point as Point] = [x, -y, -z] as V;
  }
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
