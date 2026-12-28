// BEAT's recordings: the body and every finger in a BVH file, and the face beside it, by ARKit's names, 60 times a second.
import { BLENDSHAPES } from './face.ts';
import { LAYOUTS } from './layouts.ts';
import { takeOfBvh } from './read-bvh.ts';
import { checked, type Take } from './take.ts';

interface Faces {
  names: string[];
  frames: { weights: number[]; time: number }[];
}
/** a face further in time than this from a frame of the body was not seen then, seconds */
const APART = 0.05;
/** of each recording so much is taken, from its start, seconds: some are of eleven minutes */
const LONG = 120;

/** what its numbers for a recording say it is: `person_name_kind_number_number` */
export function talkSays(name: string): string {
  const [, , kind, number] = name.split('_').map(Number) as [number, number, number, number];
  if (kind === 1) return 'talks with somebody';
  const feeling = [
    ...[
      [65, 'happy'],
      [73, 'angry'],
      [81, 'sad'],
      [87, 'with contempt'],
      [95, 'surprised'],
      [103, 'fearful'],
    ],
    ...[[111, 'disgusted']],
  ].findLast(([from]) => number >= (from as number))?.[1];
  return feeling ? `talks, ${feeling} (acted)` : 'talks';
}
export function takeOfTalk(body: Uint8Array, face: string, about: Parameters<typeof takeOfBvh>[2]): Take {
  const whole = takeOfBvh(body, LAYOUTS.beat, about);
  const some = whole.times.filter((t) => t <= LONG).length;
  const take = { ...whole, times: whole.times.slice(0, some), frames: whole.frames.slice(0, some) };
  const { names, frames } = JSON.parse(face) as Faces;
  const known = names.map((name) => BLENDSHAPES.includes(name));
  if (!known.some(Boolean))
    throw new Error(`${about.name}: its face names no blendshape we know: ${names.join(', ')}.`);
  let next = 0;
  const seen = take.times.map((t): number[] | null => {
    while (next + 1 < frames.length && (frames[next + 1] as Faces['frames'][number]).time <= t) next++;
    const near = [frames[next], frames[next + 1]].filter((one) => one !== undefined);
    const best = near.sort((a, b) => Math.abs(a.time - t) - Math.abs(b.time - t))[0];
    if (!best || Math.abs(best.time - t) > APART) return null;
    if (best.weights.length !== names.length)
      throw new Error(
        `${about.name}: ${best.weights.length} numbers for ${names.length} blendshapes at ${best.time} s.`,
      );
    return best.weights.filter((_, k) => known[k]).map((x) => Math.round(Math.min(1, Math.max(0, x)) * 1e3) / 1e3);
  });
  return checked({ ...take, face: { blendshapes: names.filter((_, k) => known[k]), frames: seen } });
}
