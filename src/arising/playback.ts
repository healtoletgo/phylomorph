// A person's moves as they are kept and played: a few moments of the solved round (moves.ts, grounded.ts), and the page
// blends between them (meta/design/grounded.md). The build and the tests keep them; the page only reads. A run of bytes:
// the length of the words, the words (JSON), then for the moments kept their times, where the root is, and each moving
// joint's turn, a channel after the other, each moment as its step from the one before, which packs small.

import type { Bearer, Hand } from './bearing.ts';
import { fk, type Skeleton } from './body.ts';

export { skinned } from './body.ts';
export { breathing } from './breathes.ts';

/** metres of flesh over a joint, at most */
export const FLESH = 0.13;
/** how often the solved round is looked at, to keep moments of it */
export const RATE = 15;
/** metres a joint of the played motion may be from the solved, at any time looked at */
const NEAR = 0.003;
/** metres over which a joint's turn is measured, for what it carries past it */
const ARM = 0.05;
const ONE = 32767;

/** a person at one time: their bones, and which of their poses they are between (by number) and how far */
export interface Now {
  bones: Skeleton;
  from: number;
  to: number;
  amount: number;
}
/** a part that should bear a pose and stands off the ground, metres */
export interface Floating {
  pose: string;
  /** (or a hand that should lie on a knee) */
  bearer: Bearer | Hand;
  gap: number;
}
/** a stretch of the round: seconds, the poses it is between, and whether it moves from one to the other */
export interface Stretch {
  long: number;
  from: number;
  to: number;
  route: boolean;
}
/** what a motion was made for: the person, their round, their body and the ground about them */
export interface Made {
  /** which making this is of: all of a motion and the pose it opens in have the same */
  key: string;
  x: number;
  z: number;
  facing: number;
  round: string[];
  /** of the body's joints at rest */
  body: number;
  /** metres the ground stands over their place, at `PLACES` about it */
  ground: number[];
}
interface Words {
  made: Made;
  long: number;
  stretches: Stretch[];
  floating: Floating[];
  joints: number;
  /** the joints that move, and the turns of all the others */
  moving: number[];
  still: number[];
  moments: number;
}
/** what of a body its bones are worked out from */
export interface Frame {
  rest: Float32Array;
  parents: readonly number[];
}
/** what the solver gives (moves.ts) */
export interface Solved {
  long: number;
  stretches: Stretch[];
  floating: Floating[];
  at: (t: number) => Now;
}
/** the places about a person where the ground is noted, metres east and south */
export const PLACES: [number, number][] = [-1.2, -0.6, 0, 0.6, 1.2].flatMap((east) =>
  [-1.2, -0.6, 0, 0.6, 1.2].map((south): [number, number] => [east, south]),
);
export const bodySum = (rest: Float32Array): number => Math.round(1000 * rest.reduce((a, b) => a + Math.abs(b), 0));

interface Sample {
  t: number;
  /** each joint's turn from its parent */
  q: Float32Array;
  root: [number, number, number];
  now: Now;
}
const fkOf = (frame: Frame, root: [number, number, number], q: Float32Array): Skeleton =>
  fk({ rest: frame.rest, h: { bones: frame.parents, parents: frame.parents } } as never, { p: root, q });

function sampled(frame: Frame, solved: Solved, t: number): Sample {
  // (the end of the round is its beginning: it is asked for just short of it)
  const now = solved.at(Math.min(t, solved.long - 1e-6));
  const { wq, wp } = now.bones;
  const q = new Float32Array(4 * frame.parents.length);
  frame.parents.forEach((parent, i) => {
    const [x, y, z, w] = wq[i] as [number, number, number, number];
    if (parent < 0) {
      q.set([x, y, z, w], 4 * i);
      return;
    }
    const [a, b, c, d] = wq[parent] as [number, number, number, number];
    q.set(
      [
        d * x - a * w - b * z + c * y,
        d * y - b * w - c * x + a * z,
        d * z - c * w - a * y + b * x,
        d * w + a * x + b * y + c * z,
      ],
      4 * i,
    );
  });
  return { t, q, root: [...(wp[0] as [number, number, number])], now };
}
/** turns part way from one to another, each joint by its shorter way, into `out` */
function blend(a: Float32Array, b: Float32Array, share: number, joints: readonly number[], out: Float32Array): void {
  for (const joint of joints) {
    const i = 4 * joint;
    const dot =
      (a[i] as number) * (b[i] as number) +
      (a[i + 1] as number) * (b[i + 1] as number) +
      (a[i + 2] as number) * (b[i + 2] as number) +
      (a[i + 3] as number) * (b[i + 3] as number);
    const s = dot < 0 ? -share : share;
    let size = 0;
    for (let k = i; k < i + 4; k++) {
      const v = (a[k] as number) * (1 - share) + (b[k] as number) * s;
      out[k] = v;
      size += v * v;
    }
    size = Math.sqrt(size) || 1;
    for (let k = i; k < i + 4; k++) out[k] = (out[k] as number) / size;
  }
}
/** how far the blend of two samples is from the one between them, metres */
function off(frame: Frame, a: Sample, b: Sample, between: Sample, joints: readonly number[]): number {
  const share = (between.t - a.t) / (b.t - a.t);
  const q = a.q.slice();
  blend(a.q, b.q, share, joints, q);
  const root = a.root.map((x, k) => x + ((b.root[k] as number) - x) * share) as [number, number, number];
  const mixed = fkOf(frame, root, q);
  const { wp, wq } = between.now.bones;
  let far = 0;
  for (let i = 0; i < wp.length; i++) {
    const [p, was] = [mixed.wp[i] as number[], wp[i] as number[]];
    const [r, turn] = [mixed.wq[i] as number[], wq[i] as number[]];
    const dot = Math.abs(r.reduce((sum, x, k) => sum + x * (turn[k] as number), 0));
    const angle = 2 * Math.acos(Math.min(1, dot));
    far = Math.max(far, Math.hypot(...p.map((x, k) => x - (was[k] as number))) + ARM * angle);
  }
  return far;
}
/** the fewest samples whose blends stay near all of them: split at the worst till none is far */
function kept(frame: Frame, samples: Sample[], joints: readonly number[], ends: number[]): Sample[] {
  const keep = new Set(ends);
  const spans = ends.slice(1).map((to, i) => [ends[i] as number, to] as const);
  while (spans.length) {
    const [from, to] = spans.pop() as readonly [number, number];
    let [worst, at] = [NEAR, -1];
    for (let i = from + 1; i < to; i++) {
      const far = off(frame, samples[from] as Sample, samples[to] as Sample, samples[i] as Sample, joints);
      if (far > worst) [worst, at] = [far, i];
    }
    if (at < 0) continue;
    keep.add(at);
    spans.push([from, at], [at, to]);
  }
  return [...keep].sort((a, b) => a - b).map((i) => samples[i] as Sample);
}
/** the round's moments to keep: all of it, or, with `opening`, only the pose it begins in */
export function bake(frame: Frame, solved: Solved, made: Made, opening = false): Uint8Array {
  const times = new Set<number>([0]);
  let at = 0;
  for (const stretch of opening ? [] : solved.stretches) {
    const looks = Math.max(1, Math.ceil(stretch.long * RATE));
    for (let i = 1; i <= looks; i++) times.add(at + (stretch.long * i) / looks);
    at += stretch.long;
  }
  const samples = [...times].map((t) => sampled(frame, solved, t));
  const [first] = samples as [Sample];
  const joints = frame.parents.map((_, i) => i);
  const moving = joints.filter((i) =>
    samples.some((one) =>
      [0, 1, 2, 3].some((k) => Math.abs((one.q[4 * i + k] as number) - (first.q[4 * i + k] as number)) > 1e-4),
    ),
  );
  const moments = opening ? samples : kept(frame, samples, moving, [0, samples.length - 1]);
  const still = joints.filter((i) => !moving.includes(i)).flatMap((i) => [...first.q.subarray(4 * i, 4 * i + 4)]);
  const words: Words = {
    ...{ made, long: solved.long, stretches: solved.stretches, floating: solved.floating },
    ...{ joints: joints.length, moving, still, moments: moments.length },
  };
  return written(words, moments);
}
function written(words: Words, moments: Sample[]): Uint8Array {
  const text = new TextEncoder().encode(JSON.stringify(words));
  const pad = 4 * Math.ceil(text.length / 4);
  const count = moments.length;
  const floats = new Float32Array(4 * count);
  const turns = new Int16Array(4 * words.moving.length * count);
  moments.forEach((one, m) => {
    floats[m] = one.t;
    floats.set(one.root, count + 3 * m);
  });
  words.moving.forEach((joint, j) => {
    // (each moment the shorter way from the one before, so that the steps are small)
    let before = [0, 0, 0, 1];
    const channel = moments.map((one) => {
      const q = [...one.q.subarray(4 * joint, 4 * joint + 4)];
      const sign = q.reduce((sum, x, k) => sum + x * (before[k] as number), 0) < 0 ? -1 : 1;
      before = q.map((x) => sign * x);
      return before.map((x) => Math.round(ONE * x));
    });
    for (let k = 0; k < 4; k++)
      for (let m = 0; m < count; m++)
        turns[(4 * j + k) * count + m] = (channel[m]?.[k] as number) - (channel[m - 1]?.[k] ?? 0);
  });
  const bytes = new Uint8Array(4 + pad + floats.byteLength + turns.byteLength);
  new DataView(bytes.buffer).setUint32(0, text.length, true);
  bytes.set(text, 4);
  bytes.set(new Uint8Array(floats.buffer), 4 + pad);
  bytes.set(new Uint8Array(turns.buffer), 4 + pad + floats.byteLength);
  return bytes;
}

export interface Played extends Solved {
  made: Made;
  moments: number;
}
/** a kept motion, to be asked where the body is at any time. `bytes` begins at a multiple of four */
export function played(frame: Frame, bytes: Uint8Array): Played {
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  const words = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))) as Words;
  const count = words.moments;
  const start = bytes.byteOffset + 4 + 4 * Math.ceil(length / 4);
  const size = start - bytes.byteOffset + 16 * count + 8 * words.moving.length * count;
  if (words.joints !== frame.parents.length || bytes.byteLength < size)
    throw new Error(
      `The motion is for ${words.joints} joints in ${size} bytes; the body has ${frame.parents.length}, and ${bytes.byteLength} bytes came. Run npm run arising.`,
    );
  const times = new Float32Array(bytes.buffer, start, count);
  const roots = new Float32Array(bytes.buffer, start + 4 * count, 3 * count);
  const steps = new Int16Array(bytes.buffer, start + 16 * count, 4 * words.moving.length * count);
  const base = new Float32Array(4 * words.joints);
  const moving = new Set(words.moving);
  let next = 0;
  for (let i = 0; i < words.joints; i++) {
    if (moving.has(i)) continue;
    base.set(words.still.slice(next, next + 4), 4 * i);
    next += 4;
  }
  const moments = Array.from({ length: count }, () => base.slice());
  words.moving.forEach((joint, j) => {
    for (let k = 0; k < 4; k++) {
      let sum = 0;
      for (let m = 0; m < count; m++) {
        sum = ((sum + (steps[(4 * j + k) * count + m] as number) + 32768) & 65535) - 32768;
        (moments[m] as Float32Array)[4 * joint + k] = sum / ONE;
      }
    }
  });
  const root = (m: number) => [roots[3 * m] as number, roots[3 * m + 1] as number, roots[3 * m + 2] as number] as const;
  // (a stretch in which nothing moves is worked out once)
  const rests = moments.map((one, m) => {
    const after = moments[m + 1];
    return !after || (one.every((x, i) => x === after[i]) && root(m).every((x, k) => x === root(m + 1)[k]));
  });
  const held: (Skeleton | undefined)[] = [];
  const q = base.slice();
  const bonesAt = (t: number): Skeleton => {
    let [low, high] = [0, count - 1];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if ((times[middle] as number) <= t) low = middle;
      else high = middle - 1;
    }
    if (rests[low]) {
      held[low] ??= fkOf(frame, [...root(low)], moments[low] as Float32Array);
      return held[low] as Skeleton;
    }
    const share = (t - (times[low] as number)) / ((times[low + 1] as number) - (times[low] as number));
    blend(moments[low] as Float32Array, moments[low + 1] as Float32Array, share, words.moving, q);
    const to = root(low + 1);
    const at = root(low).map((x, k) => x + ((to[k] as number) - x) * share) as [number, number, number];
    return fkOf(frame, at, q);
  };
  const { made, long, stretches, floating } = words;
  return {
    ...{ made, long, stretches, floating, moments: count },
    /** t: seconds since they began the first pose */
    at(t) {
      let left = t - long * Math.floor(t / long);
      const bones = bonesAt(left);
      let stretch = stretches[0] as Stretch;
      for (const one of stretches) {
        stretch = one;
        if (left < one.long) break;
        left -= one.long;
      }
      const amount = stretch.route && stretch.long ? Math.min(1, left / stretch.long) : 0;
      return { bones, from: stretch.from, to: stretch.to, amount };
    },
  };
}
