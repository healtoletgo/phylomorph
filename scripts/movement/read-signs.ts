// The sign language archive's poses: how each joint is turned at each time, on the skeleton that Mixamo's figures have, in metres, y up.
import { createHash } from 'node:crypto';
import { less, plus, type Q, qmul, times, turned, type V } from '../../src/arising/turns.ts';
import { fingersOf, type Point, SIDES } from './points.ts';
import { KEEPS } from './read-bvh.ts';
import { checked, type Source, type Take } from './take.ts';

interface Signed {
  fps: number;
  frames: number;
  bones: string[];
  parents: number[];
  rest: Record<string, { t: V }>;
  hips_pos: number[];
  quats: Record<string, number[]>;
}
const JOINTS: Partial<Record<Point, string>> = { head: 'Head', neck: 'Neck' };
for (const side of SIDES) {
  const word = side === 'L' ? 'Left' : 'Right';
  for (const [point, name] of Object.entries({
    ...{ shoulder: 'Arm', elbow: 'ForeArm', wrist: 'Hand', hip: 'UpLeg', knee: 'Leg', ankle: 'Foot', toe: 'ToeBase' },
  }))
    JOINTS[`${point}.${side}` as Point] = `${word}${name}`;
  fingersOf(side).forEach((points, finger) => {
    const name = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'][finger];
    // (it does not say where a finger ends)
    points.slice(0, 3).forEach((point, k) => {
      JOINTS[point] = `${word}Hand${name}${k + 1}`;
    });
  });
}
/** nobody is this tall from ankle to shoulder, metres: who is, is in centimetres */
const METRES = 5;
/** Nine in ten of the files are in centimetres, and one in ten has the body along -z, with y ahead, on its back as we read it. Each
 * begins standing with its arms out, so that says which way is up. Put right in place. */
function upright(frames: V[][], points: readonly Point[], name: string): void {
  const first = frames[0] ?? [];
  const [shoulder, ankle] = (['shoulder.L', 'ankle.L'] as const).map((point) => first[points.indexOf(point)]);
  if (!shoulder || !ankle) throw new Error(`${name}: it has no shoulder or ankle to tell which way is up.`);
  const [, y, z] = less(shoulder, ankle);
  const scale = Math.hypot(y, z) > METRES ? 0.01 : 1;
  const lies = y <= Math.abs(z);
  if (lies && -z < Math.abs(y))
    throw new Error(`${name}: it begins neither upright nor along -z, so which way is up is not known.`);
  for (const frame of frames)
    frame.forEach((p, i) => {
      frame[i] = times(lies ? [p[0], -p[2], p[1]] : p, scale);
    });
}
export function takeOfSign(
  bytes: Uint8Array,
  about: Pick<Take, 'name' | 'person' | 'says'> & { source: Omit<Source, 'sha256'> },
): Take {
  const {
    fps,
    frames: many,
    bones,
    parents,
    rest,
    hips_pos,
    quats,
  } = JSON.parse(new TextDecoder().decode(bytes)) as Signed;
  const wrong = (what: string): never => {
    throw new Error(`${about.name}: ${what}`);
  };
  if (!(fps > 0) || hips_pos.length !== 3 * many) wrong(`${hips_pos.length} numbers for the hips in ${many} frames`);
  for (const bone of bones)
    if (quats[bone]?.length !== 4 * many || !rest[bone]) wrong(`"${bone}" is not turned in every frame`);
  // (a joint may stand in the list before the one it hangs from)
  const order: number[] = [];
  const add = (i: number): void => {
    if (order.includes(i)) return;
    const parent = parents[i] as number;
    if (parent >= 0) add(parent);
    order.push(i);
  };
  bones.forEach((_, i) => {
    add(i);
  });
  // (one in a hundred has no head: it is the hands that are wanted of it)
  const points = (Object.keys(JOINTS) as Point[]).filter(
    (point) => point !== 'head' || bones.includes('mixamorig:Head'),
  );
  const at = points.map((point) => {
    const i = bones.indexOf(`mixamorig:${JOINTS[point]}`);
    return i < 0 ? wrong(`it has no joint for ${point}`) : i;
  });
  const every = Math.max(1, Math.round(fps / KEEPS));
  const [when, frames]: [number[], V[][]] = [[], []];
  for (let f = 0; f < many; f += every) {
    const p: V[] = [];
    const q: Q[] = [];
    for (const i of order) {
      const bone = bones[i] as string;
      const turn = (quats[bone] as number[]).slice(4 * f, 4 * f + 4) as unknown as Q;
      const [pp, pq] = [p[parents[i] as number], q[parents[i] as number]];
      p[i] = pp && pq ? plus(pp, turned(pq, (rest[bone] as { t: V }).t)) : (hips_pos.slice(3 * f, 3 * f + 3) as V);
      q[i] = pq ? qmul(pq, turn) : turn;
    }
    when.push(f / fps);
    frames.push(at.map((i) => p[i] as V));
  }
  upright(frames, points, about.name);
  return checked({
    ...{ format: 'take 1', ...about, sizes: 'measured', worked: [], points, times: when, frames },
    source: { ...about.source, sha256: createHash('sha256').update(bytes).digest('hex') },
  });
}
