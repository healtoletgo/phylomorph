// Every pose of the library as it stands on our body, on both sides, worked out once by the server: a page took most of a second to.
import type { Body, Pose } from '../../src/arising/body.ts';
import { type Entry, mirroredPose, poseOf } from './library.ts';

/** for each entry its pose, and its other side */
export const stoodOf = (body: Body, entries: readonly Entry[]): Pose[] =>
  entries.flatMap((entry) => {
    const pose = poseOf(body, entry);
    return [pose, mirroredPose(body, pose)];
  });
/** all of them as bytes: where each is, and then how each is turned, exactly */
export function bytesOf(poses: readonly Pose[]): Uint8Array {
  const turns = poses[0]?.q.length ?? 0;
  const bytes = new ArrayBuffer(poses.length * (24 + 4 * turns));
  const [places, turned] = [new Float64Array(bytes, 0, 3 * poses.length), new Float32Array(bytes, 24 * poses.length)];
  poses.forEach(({ p, q }, i) => {
    places.set(p, 3 * i);
    turned.set(q, turns * i);
  });
  return new Uint8Array(bytes);
}
export function stoodFrom(body: Body, entries: readonly Entry[], bytes: ArrayBuffer): Pose[] {
  const [count, turns] = [2 * entries.length, 4 * body.h.bones.length];
  const size = count * (24 + 4 * turns);
  if (bytes.byteLength !== size)
    throw new Error(
      `stood.bin has ${bytes.byteLength} bytes, not the ${size} of ${count} poses. Start movement.ts show again.`,
    );
  const [places, turned] = [new Float64Array(bytes, 0, 3 * count), new Float32Array(bytes, 24 * count)];
  if (!places.every(Number.isFinite) || !turned.every(Number.isFinite))
    throw new Error('stood.bin has something that is no number. Start movement.ts show again.');
  return Array.from({ length: count }, (_, i) => ({
    p: [...places.subarray(3 * i, 3 * i + 3)] as Pose['p'],
    q: turned.slice(turns * i, turns * (i + 1)),
  }));
}
