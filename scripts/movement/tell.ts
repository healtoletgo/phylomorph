// Can ours be told from a person's? What a move shows of itself in numbers, without a name or a source, for a classifier to try
// (tell.py; meta/design/movement-library.md, "To measure"). A person's move and ours go through the very same steps here.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { Body, Skeleton } from '../../src/arising/body.ts';
import { dot, less, long, mix, plus, times as scaled, type V } from '../../src/arising/turns.ts';
import { AT_ONCE } from './at-once.ts';
import { weigher } from './weight.ts';

/** looks a second, and how far each is smoothed over its neighbours, seconds: a recording trembles as a made move does not, and
 * that would tell of cameras and not of movement */
const RATE = 30;
const OVER = 0.07;
/** a move is looked at from when it has left its first pose by this share of its way until it is as near its last */
const LEAVES = 0.06;
/** the least looks that say anything */
const LEAST = 10;
/** a joint that goes less than this says nothing of its way, metres */
const GOES = 0.06;
const JOINTS = {
  hips: 'root',
  chest: 'neck01',
  head: 'head',
  'elbow.L': 'lowerarm01.L',
  'elbow.R': 'lowerarm01.R',
  'hand.L': 'wrist.L',
  'hand.R': 'wrist.R',
  'knee.L': 'lowerleg01.L',
  'knee.R': 'lowerleg01.R',
  'foot.L': 'foot.L',
  'foot.R': 'foot.R',
  'toe.L': 'toe2-1.L',
  'toe.R': 'toe2-1.R',
} as const;
type Joint = keyof typeof JOINTS;
const NAMES = Object.keys(JOINTS) as Joint[];
/** Numbers by name; what each is about is before the colon. None: it does not apply. */
export type Signs = Record<string, number | null>;

const sum = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);
const mean = (list: readonly number[]): number => sum(list) / list.length;

/** what a move shows, from the body at any rising times, seconds; null if it is too short to say */
export function signer(body: Body): (times: readonly number[], sks: readonly Skeleton[]) => Signs | null {
  const at = NAMES.map((name) => body.h.bones.indexOf(JOINTS[name]));
  const weight = weigher(body);

  /** every bone's place at even times, smoothed */
  function even(times: readonly number[], sks: readonly Skeleton[]): V[][] {
    const [first, last] = [times[0] as number, times.at(-1) as number];
    const many = Math.floor((last - first) * RATE) + 1;
    let i = 0;
    const rough = Array.from({ length: many }, (_, k) => {
      const t = first + k / RATE;
      while (i < times.length - 2 && (times[i + 1] as number) < t) i++;
      const [a, b] = [times[i] as number, times[i + 1] as number];
      const share = Math.max(0, Math.min(1, (t - a) / (b - a)));
      return (sks[i] as Skeleton).wp.map((p, j) => mix(p as V, sks[i + 1]?.wp[j] as V, share));
    });
    const wide = Math.ceil(3 * OVER * RATE);
    return rough.map((frame, k) =>
      frame.map((_, j) => {
        let [all, place]: [number, V] = [0, [0, 0, 0]];
        // (as many on each side, so that the ends are not drawn inward)
        const side = Math.min(wide, k, many - 1 - k);
        for (let n = -side; n <= side; n++) {
          const w = Math.exp(-((n / RATE / OVER) ** 2) / 2);
          place = plus(place, rough[k + n]?.[j] as V, w);
          all += w;
        }
        return scaled(place, 1 / all);
      }),
    );
  }
  /** from when it has left till it is nearly there */
  function trimmed(frames: V[][]): V[][] {
    const apart = (a: V[], b: V[]): number => mean(at.map((j) => long(less(a[j] as V, b[j] as V))));
    const [first, last] = [frames[0] as V[], frames.at(-1) as V[]];
    const whole = apart(first, last);
    const from = frames.findIndex((frame) => apart(first, frame) > LEAVES * whole);
    const to = frames.findLastIndex((frame) => apart(last, frame) > LEAVES * whole);
    return from < 0 || to <= from ? [] : frames.slice(from, to + 1);
  }

  return (times, sks) => {
    if (times.length < 3) return null;
    const frames = trimmed(even(times, sks));
    const n = frames.length;
    if (n < LEAST) return null;
    const out: Signs = {};
    const ways = NAMES.map((name, k) => {
      const path = frames.map((frame) => frame[at[k] as number] as V);
      const speed = path.slice(1).map((p, i) => long(less(p, path[i] as V)) * RATE);
      return { name, path, speed, gone: sum(speed) / RATE };
    });
    const all = Array.from({ length: n - 1 }, (_, i) => mean(ways.map(({ speed }) => speed[i] as number)));
    const [whole, usual] = [sum(all), mean(all)];
    /** when, as a share of the time, so much of the way is behind */
    const when = (speed: readonly number[], share: number): number => {
      let left = share * sum(speed);
      const i = speed.findIndex((v) => {
        left -= v;
        return left <= 0;
      });
      return (i < 0 ? speed.length : i + 1 + left / (speed[i] as number)) / speed.length;
    };
    out['time: seconds'] = Math.log(n / RATE);
    out['time: speed'] = Math.log(usual);
    for (const share of [0.25, 0.5, 0.75]) out[`speed: when ${share} is behind`] = when(all, share);
    out['speed: most over usual'] = Math.max(...all) / usual;
    out['speed: when it is most'] = all.indexOf(Math.max(...all)) / all.length;
    out['ends: speed at the start'] = mean(all.slice(0, 3)) / usual;
    out['ends: speed at the end'] = mean(all.slice(-3)) / usual;
    let peaks = 0;
    for (let i = 1; i < all.length - 1; i++)
      if ((all[i] as number) > (all[i - 1] as number) && (all[i] as number) >= (all[i + 1] as number)) peaks++;
    out['smoothness: times it speeds up, a second'] = (peaks * RATE) / n;
    const middle = when(all, 0.5);
    for (const { name, path, speed, gone } of ways) {
      const moves = gone > GOES;
      const [first, last] = [path[0] as V, path.at(-1) as V];
      const line = less(last, first);
      const far = long(line);
      out[`order: ${name}`] = moves ? when(speed, 0.5) - middle : null;
      out[`share: ${name}`] = sum(speed) / whole;
      if (/^(toe|knee|elbow)/.test(name)) continue;
      // (how far to the side of the straight line it goes, for the length of it)
      const off = path.map((p) => {
        const from = less(p, first);
        return long(plus(from, line, -dot(from, line) / Math.max(dot(line, line), 1e-9)));
      });
      out[`path: ${name} round`] = moves ? Math.log(gone / Math.max(far, 0.02)) : null;
      out[`path: ${name} aside`] = moves ? Math.max(...off) / gone : null;
      let jerk = 0;
      for (let i = 3; i < n; i++) {
        const [a, b, c, d] = [path[i - 3], path[i - 2], path[i - 1], path[i]] as [V, V, V, V];
        jerk +=
          long(
            [0, 1, 2].map(
              (k) => (d[k] as number) - 3 * (c[k] as number) + 3 * (b[k] as number) - (a[k] as number),
            ) as V,
          ) ** 2;
      }
      // (without a size or a time: how much it jerks for how far and how long it goes)
      out[`smoothness: ${name}`] = moves ? Math.log((jerk * n ** 5) / gone ** 2 + 1e-9) : null;
    }
    const outside = frames.map((wp) => weight({ wp }) ?? 0.4);
    out['weight: outside, usual'] = mean(outside);
    out['weight: outside, most'] = Math.max(...outside);
    const hips = ways[0]?.path as V[];
    const dip = hips.map((p, i) => p[1] - ((hips[0] as V)[1] * (n - 1 - i) + (hips[n - 1] as V)[1] * i) / (n - 1));
    out['weight: hips lower than the straight way'] = Math.min(...dip);
    out['weight: hips higher'] = Math.max(...dip);
    for (const side of ['L', 'R']) {
      const { path, speed } = ways.find(({ name }) => name === `toe.${side}`) as (typeof ways)[number];
      const low = path.map((p) => p[1] < 0.035);
      const down = speed.filter((_, i) => low[i] && low[i + 1]);
      out[`feet: ${side} slides`] = down.length ? mean(down) : null;
      out[`feet: ${side} is down`] = low.filter(Boolean).length / n;
      out[`feet: ${side} rises`] =
        Math.max(...path.map((p) => p[1])) - Math.max((path[0] as V)[1], (path.at(-1) as V)[1]);
    }
    return out;
  };
}
/** one person's move, and the same move by each way of making it */
export interface Shown {
  person: string;
  source: string;
  take: string;
  theirs: Signs;
  made: Record<string, Signs>;
}
/** Have the classifier try, and give its words. `quick`: without the check of the test itself and without telling people apart. */
export function told(rows: readonly Shown[], quick = false): Promise<string> {
  return new Promise((done, fail) => {
    const run = spawn(
      'uv',
      [
        'run',
        '--quiet',
        '--script',
        fileURLToPath(new URL('tell.py', import.meta.url)),
        String(AT_ONCE),
        ...(quick ? ['quick'] : []),
      ],
      {
        stdio: ['pipe', 'pipe', 'inherit'],
      },
    );
    let words = '';
    run.stdout.setEncoding('utf8').on('data', (part: string) => {
      words += part;
    });
    run.on('error', fail);
    run.stdin.on('error', fail);
    run.on('close', (code) =>
      code === 0 ? done(words) : fail(new Error(`tell.py ended with ${code}. Its words are above.`)),
    );
    run.stdin.end(JSON.stringify(rows));
  });
}
