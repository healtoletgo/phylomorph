// Day and night: one day and the night after it, from sunrise until the sun stands just over the hills again, and
// where the eye turns through it. Pure: main.ts plays it (About → Day and night).
//
// The eye goes once round: from the east by the south, the west and the north to the east. It turns as steadily as it
// can (the least jerk, the change of its acceleration) while the sun is in the frame until it sets, the moon from
// some time after that until it is gone behind the northern peaks, and the sun again as it comes over the hills.
//
// The day was found by a search over 2026 and 2027 and the latitudes 56 to 80. A full moon stands opposite the sun, so
// the eye would have to swing half round at dusk. This moon, a wide crescent, is 55 degrees behind the sun then, near
// enough for one wide frame to hold both. It is far enough north to stay up all night, over every ridge until the
// first peak in the north. The sun stays under 12 degrees up and the moon under 37, so the land is always in the
// frame. At lower latitudes the ridges hide the moon early; at higher ones there is no night.
import { dayNumber, heaven, isoOf } from './sky/when.ts';
import { smooth01, wrapDeg } from './ui/math.ts';

const DATE = '2026-03-23';
const LAT = 80;
/** the hour the sun is still just behind the eastern hill */
const RISE = 8.15;
/** the hour, the next morning, the moon has just gone behind the first northern peak */
const MOON_GONE = 24 + 4.7;
/** the hour that morning the sun stands just over the south-eastern hill (it comes out at about 8.7) */
const RISEN = 24 + 8.85;
/** the hour it sets in the sea: its middle, and the last of its drawn disc */
const SET = 18.6;
const SUN_GONE = 19.4;
const DAY = (() => {
  const n = dayNumber(DATE);
  if (n === null) throw new Error(`day and night: ${DATE} is not an ISO date`);
  return n;
})();
const RAD = Math.PI / 180;

/** the picture's width and height, in degrees */
export interface Frame {
  across: number;
  high: number;
}
export interface Moment {
  view: { pan: number; tilt: number; fov: number };
  when: { time: number; date: string; lat: number };
}

/** the share of the way gone at a share of the time: an even pace, its speed rising and falling smoothly at the ends */
const EASE = 0.08;
export const paced = (t: number): number => {
  const s = Math.min(1, Math.max(0, t));
  const ramp = (x: number): number => {
    const u = x / EASE;
    return (EASE * (u ** 3 - u ** 4 / 2)) / (1 - EASE); // (the speed is a smoothstep of u)
  };
  if (s < EASE) return ramp(s);
  if (s > 1 - EASE) return 1 - ramp(1 - s);
  return (s - EASE / 2) / (1 - EASE);
};

/** the smooth greater of two, rounded over about `r` */
const greater = (a: number, b: number, r: number): number => (a + b + Math.hypot(a - b, r)) / 2;
const lesser = (a: number, b: number, r: number): number => -greater(-a, -b, r);

const heavenAt = (hour: number) => heaven(isoOf(DAY + Math.floor(hour / 24)), hour % 24, LAT);

/** the film's path is worked out at this many even steps, and read between them by a cubic B-spline */
const STEPS = 96;
/** the weight of the pull to the middle of the range: only enough to settle what the rest leaves open */
const PULL = 1e-9;
/** the weight of an even speed beside the jerk's: it evens what is longer than about a sixth of the film */
const EVEN = 2e-5;
/**
 * the values, one a step, with the least jerk (the sum of their squared third differences) and the speed nearest to
 * `speed` a step, that stay in their ranges [from, to]; a range broken by a hair costs far more than any jerk
 */
function steadiest(ranges: readonly (readonly [number, number])[], speed: number): number[] {
  const n = ranges.length;
  const D = [-1, 3, -3, 1];
  let at = ranges.map(([a, b]) => (a + b) / 2);
  for (let round = 0; round < 60; round++) {
    // the normal equations, symmetric and seven wide: m[i][k] is row i, column i + k
    const m = ranges.map(() => [PULL, 0, 0, 0]);
    const v = ranges.map(([a, b]) => (PULL * (a + b)) / 2);
    const add = (i: number, k: number, x: number): void => {
      const row = m[i] as number[];
      row[k] = (row[k] as number) + x;
    };
    for (let i = 0; i + 3 < n; i++)
      for (let j = 0; j < 4; j++) for (let k = j; k < 4; k++) add(i + j, k - j, (D[j] as number) * (D[k] as number));
    for (let i = 0; i + 1 < n; i++) {
      add(i, 0, EVEN);
      add(i + 1, 0, EVEN);
      add(i, 1, -EVEN);
      v[i] = (v[i] as number) - EVEN * speed;
      v[i + 1] = (v[i + 1] as number) + EVEN * speed;
    }
    ranges.forEach(([a, b], i) => {
      const x = at[i] as number;
      if (x >= a && x <= b) return;
      add(i, 0, 1);
      v[i] = (v[i] as number) + (x < a ? a : b);
    });
    for (let i = 0; i < n; i++) {
      const row = m[i] as number[];
      for (let j = 1; j < 4 && i + j < n; j++) {
        const f = (row[j] as number) / (row[0] as number);
        for (let k = j; k < 4; k++) add(i + j, k - j, -f * (row[k] as number));
        v[i + j] = (v[i + j] as number) - f * (v[i] as number);
      }
    }
    const next = new Array<number>(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      const row = m[i] as number[];
      let x = v[i] as number;
      for (let k = 1; k < 4 && i + k < n; k++) x -= (row[k] as number) * (next[i + k] as number);
      next[i] = x / (row[0] as number);
    }
    const moved = Math.max(...next.map((x, i) => Math.abs(x - (at[i] as number))));
    at = next.map((x, i) => (round < 20 ? x : (x + (at[i] as number)) / 2)); // (halved, where it would go to and fro)
    if (moved < 1e-3) break;
  }
  return at;
}

/** the path at a share of the way: its slope and its acceleration have no corner */
function along(path: readonly number[], share: number): number {
  const last = path.length - 1;
  const x = Math.min(1, Math.max(0, share)) * last;
  const i = Math.min(last - 1, Math.floor(x));
  const u = x - i;
  const at = (j: number): number => {
    if (j < 0) return 2 * (path[0] as number) - (path[1] as number);
    if (j > last) return 2 * (path[last] as number) - (path[last - 1] as number);
    return path[j] as number;
  };
  return (
    ((1 - u) ** 3 * at(i - 1) +
      (3 * u ** 3 - 6 * u ** 2 + 4) * at(i) +
      (-3 * u ** 3 + 3 * u ** 2 + 3 * u + 1) * at(i + 1) +
      u ** 3 * at(i + 2)) /
    6
  );
}

/**
 * the skyline from the eye, degrees up, every 10 degrees of bearing from north: the greatest angle of the ground's
 * height (heightAt, the sea at 0) along each. Measured 2026-12-15; like the hours above it belongs to this scene
 */
const SKYLINE = [
  20.3, 14.1, 18.5, 21.5, 16.2, 16.2, 15.2, 13.9, 16.7, 17, 13.1, 9.2, 9.6, 6.6, 1.5, 1.9, 2.5, 1.3, 0.9, 0.7, 0.3, 0.3,
  0, 0, 0, 0, 0, 0, 0, 0, 5.4, 12, 14.3, 11.1, 10, 10,
];
/** the skyline's mean height over a frame `across` degrees wide, the middle counting most, so it changes smoothly */
const landAt = (pan: number, across: number): number => {
  let sum = 0;
  let weights = 0;
  SKYLINE.forEach((up, i) => {
    const off = wrapDeg(i * 10 - pan) / across;
    if (Math.abs(off) >= 0.75) return;
    const w = Math.cos((off * Math.PI) / 1.5) ** 2;
    sum += w * up;
    weights += w;
  });
  return sum / weights;
};

const hourAt = (share: number): number => RISE + (RISEN - RISE) * Math.min(1, Math.max(0, share));

/** where the eye looks through the whole film, a step at a time, in a picture of this size */
function pathOf(frame: Frame): { pan: number[]; tilt: number[] } {
  const edge = 0.38 * frame.across; // how far from the middle the body it follows may stand
  const steps = Array.from({ length: STEPS + 1 }, (_, i) => hourAt(i / STEPS));
  // the bearings go on past 360: each is within half a turn of the one before
  let bearing = 90;
  const bodies = steps.map((hour) => {
    const h = heavenAt(hour);
    bearing += wrapDeg(h.sun.bearing - bearing);
    const sun = bearing;
    return { hour, sun, moon: sun - wrapDeg(h.sun.bearing - h.moon.bearing), h };
  });
  const pan = steadiest(
    bodies.map(({ hour, sun, moon }) => {
      if (hour <= SUN_GONE) return [sun - edge, sun + edge];
      if (hour >= RISEN - 0.3) return [sun - 0.6 * edge, sun + 0.6 * edge]; // (it ends well inside the picture)
      if (hour >= SET + 4 && hour <= MOON_GONE - 3) return [moon - edge, moon + edge];
      return [moon - edge, sun + edge]; // dusk and dawn: anywhere from the one to the other
    }),
    (bearing - 90) / STEPS,
  );
  // the land takes the lowest third of the frame, the eye rising and falling with the skyline; higher only as the
  // body it follows needs, and never so far that the land leaves the frame
  const third = Math.atan(Math.tan((frame.high * RAD) / 2) / 3) / RAD;
  const tilt = steadiest(
    bodies.map(({ hour, h }, i) => {
      const land = landAt(pan[i] as number, Math.max(50, frame.across));
      const moonly = smooth01(SET - 4, SET, hour) * (1 - smooth01(MOON_GONE, RISEN - 1, hour));
      const up = (h.sun.elevation * (1 - moonly) + h.moon.elevation * moonly) / RAD;
      const best = lesser(greater(land + third, up - 0.4 * frame.high, 3), land + frame.high / 2 - 5, 2);
      return [best - 2, best + 2];
    }),
    0,
  );
  return { pan, tilt };
}
let made: { of: string; path: ReturnType<typeof pathOf> } | null = null; // the last picture size's

/** the moment at a share (0 to 1) of the way through, for a picture of this size */
export function dayAndNight(share: number, frame: Frame): Moment {
  const of = `${frame.across} ${frame.high}`;
  if (made?.of !== of) made = { of, path: pathOf(frame) };
  const { pan, tilt } = made.path;
  const hour = hourAt(share);
  return {
    view: { pan: along(pan, share), tilt: along(tilt, share), fov: frame.high },
    when: { time: hour % 24, date: isoOf(DAY + Math.floor(hour / 24)), lat: LAT },
  };
}

/**
 * the milliseconds a written duration means: hours, minutes and seconds by their letters ("17m", "1h 30m", "90s"), a
 * number alone in seconds; null when it is not one, or is nothing
 */
export function durationOf(written: string): number | null {
  const t = written.trim().toLowerCase();
  const alone = /^(\d+\.?\d*|\.\d+)$/.test(t) ? `${t}s` : t;
  const m = /^(?:([\d.]+)\s*h)?\s*(?:([\d.]+)\s*m)?\s*(?:([\d.]+)\s*s)?$/.exec(alone);
  if (!m) return null;
  const ms = 1000 * (3600 * Number(m[1] ?? 0) + 60 * Number(m[2] ?? 0) + Number(m[3] ?? 0));
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}
