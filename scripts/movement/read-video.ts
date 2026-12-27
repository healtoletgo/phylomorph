// A video of one person, read into a take. watch.py says where the pose model sees them; here that is made steady and set on
// the floor. One camera guesses sizes and sees no travel toward it, and the take says so.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { V } from '../../src/arising/turns.ts';
import { LANDMARKS, type Landmark, pointsOfLandmarks } from './landmarks.ts';
import type { Point } from './points.ts';
import type { About } from './read-c3d.ts';
import { checked, type Take } from './take.ts';

/** seconds over which what is seen is made steady: the model trembles from frame to frame, and a strike takes a fifth of a second */
const STEADY = 0.05;

/** each point made steady over the frames near it in which it was seen; one not seen stays not seen */
function steadied(times: readonly number[], frames: Take['frames'], over: number): Take['frames'] {
  return frames.map((frame, i) =>
    frame.map((at, k) => {
      if (!at) return null;
      const sum: V = [0, 0, 0];
      let all = 0;
      for (const way of [-1, 1])
        for (let j = way < 0 ? i : i + 1; j >= 0 && j < frames.length; j += way) {
          const gone = Math.abs((times[j] as number) - (times[i] as number));
          const other = frames[j]?.[k];
          if (gone > 3 * over || !other) break;
          const share = Math.exp(-(gone * gone) / (2 * over * over));
          for (let axis = 0; axis < 3; axis++) sum[axis] = (sum[axis] as number) + share * (other[axis] as number);
          all += share;
        }
      return sum.map((x) => x / all) as V;
    }),
  );
}
export function takeOfVideo(model: string, video: string, about: About): Take {
  const script = fileURLToPath(new URL('watch.py', import.meta.url));
  const run = spawnSync('uv', ['run', '--quiet', '--script', script, model, video], {
    maxBuffer: 2 ** 31 - 1,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (run.error) throw run.error;
  if (run.status !== 0)
    throw new Error(`watch.py ended with ${run.status ?? run.signal}: ${run.stderr.toString().slice(-600)}`);
  const end = run.stdout.indexOf(10);
  const head = JSON.parse(run.stdout.subarray(0, end).toString()) as { frames: number; wide: number; high: number };
  const data = new Float32Array(Uint8Array.from(run.stdout.subarray(end + 1)).buffer);
  if (data.length !== head.frames * 33 * 9)
    throw new Error(`watch.py gave ${data.length} numbers for ${head.frames} frames.`);
  const points = Object.keys(LANDMARKS) as Point[];
  const times: number[] = [];
  const frames: Take['frames'] = [];
  const across: number[] = [];
  for (let f = 0; f < head.frames; f++) {
    const at = (k: number, i: number): number => data[(f * 33 + k) * 9 + i] as number;
    times.push(at(0, 8));
    const world = Array.from(
      { length: 33 },
      (_, k): Landmark => ({ x: at(k, 0), y: at(k, 1), z: at(k, 2), visibility: at(k, 6) }),
    );
    const seen = pointsOfLandmarks(world);
    frames.push(points.map((point) => seen[point] ?? null));
    // (how far across the picture the hips are, in metres, by how large the person is in it)
    const [shoulders, hips] = [(i: number) => (at(11, i) + at(12, i)) / 2, (i: number) => (at(23, i) + at(24, i)) / 2];
    const metres = Math.hypot(shoulders(0) - hips(0), shoulders(1) - hips(1));
    const shares = Math.hypot((shoulders(3) - hips(3)) * head.wide, (shoulders(4) - hips(4)) * head.high);
    across.push(shares > 1 ? ((hips(3) - 0.5) * head.wide * metres) / shares : NaN);
  }
  if (!frames.some((frame) => frame.some(Boolean))) throw new Error(`Nobody is seen in ${video}.`);
  const steady = steadied(times, frames, STEADY);
  const ways = steadied(
    times,
    across.map((x) => [Number.isFinite(x) ? [x, 0, 0] : null]),
    6 * STEADY,
  );
  const placed = steady.map((frame, i) => {
    // (what is lowest is on the floor: a jump is not seen)
    const low = Math.min(...frame.map((at) => at?.[1] ?? Infinity));
    const x = ways[i]?.[0]?.[0] ?? 0;
    return frame.map((at) => at && ([at[0] + x, at[1] - low, at[2]] as V));
  });
  return checked({
    ...{ format: 'take 1', name: about.name, person: about.person, says: about.says, source: about.source },
    ...{ sizes: 'estimated', worked: points, points, times, frames: placed },
  });
}
