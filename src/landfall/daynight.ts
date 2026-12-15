// Day and night: one day and the night after it, from sunrise until the moon has gone behind the northern peaks, and
// where the eye turns through it. Pure: main.ts plays it (About → Day and night).
//
// The eye goes round from the east by the south and the west to the north. It follows the sun, lets it run ahead to
// the frame's right edge by sunset, when the moon has come in at the left, and follows the moon until it is gone.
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
const RISE = 8.5;
/** the hour, the next morning, the moon has just gone behind the first northern peak */
const MOON_GONE = 24 + 4.7;
/** the hour it sets in the sea */
const SET = 18.6;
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

/** the share of the way gone at a share of the time: an even pace, started and stopped gently */
const EASE = 0.04;
export const paced = (t: number): number => {
  const s = Math.min(1, Math.max(0, t));
  const v = 1 / (1 - EASE);
  if (s < EASE) return (v * s * s) / (2 * EASE);
  if (s > 1 - EASE) return 1 - (v * (1 - s) ** 2) / (2 * EASE);
  return v * (s - EASE / 2);
};

/** the smooth greater of two, rounded over about `r` */
const greater = (a: number, b: number, r: number): number => (a + b + Math.hypot(a - b, r)) / 2;
const lesser = (a: number, b: number, r: number): number => -greater(-a, -b, r);

const heavenAt = (hour: number) => heaven(isoOf(DAY + Math.floor(hour / 24)), hour % 24, LAT);
/** how far the moon is behind the sun, degrees of bearing */
const gapAt = (hour: number): number => {
  const h = heavenAt(hour);
  return wrapDeg(h.sun.bearing - h.moon.bearing);
};

/** a smooth curve through [hour, value], level at its ends (cubic Hermite, tangents from the neighbours) */
function through(keys: [number, number][], hour: number): number {
  const key = (j: number) => keys[Math.min(keys.length - 1, Math.max(0, j))] as [number, number];
  let i = 0;
  while (i < keys.length - 2 && key(i + 1)[0] <= hour) i++;
  const slope = (j: number): number =>
    j <= 0 || j >= keys.length - 1 ? 0 : (key(j + 1)[1] - key(j - 1)[1]) / (key(j + 1)[0] - key(j - 1)[0]);
  const [[a, p], [b, q]] = [key(i), key(i + 1)];
  const w = b - a;
  const u = (hour - a) / w;
  const [u2, u3] = [u * u, u ** 3];
  return (
    (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * slope(i) * w + (3 * u2 - 2 * u3) * q + (u3 - u2) * slope(i + 1) * w
  );
}

/** the moment at a share (0 to 1) of the way through, for a picture of this size */
export function dayAndNight(share: number, frame: Frame): Moment {
  const hour = RISE + (MOON_GONE - RISE) * Math.min(1, Math.max(0, share));
  const h = heavenAt(hour);
  // how far the eye is behind the sun: to its rise and set at no more than keeps the sun in the frame, three hours
  // after sunset at no less than keeps the moon in it, and at the end with the moon near the middle
  const edge = 0.4 * frame.across;
  const dusk = gapAt(SET);
  const behind = through(
    [
      [RISE, Math.min(28, edge)],
      [(RISE + SET) / 2, 0],
      [SET, Math.min(0.5 * dusk, edge)],
      [SET + 3, Math.max(0.65 * dusk, dusk - edge)],
      [MOON_GONE, gapAt(MOON_GONE) - 4],
    ],
    hour,
  );
  // the land's level stands a third of the way up, the eye rising as far as the body it follows needs, but never so
  // far that the land leaves the frame
  const moonly = smooth01(SET - 4, SET, hour);
  const up = (h.sun.elevation * (1 - moonly) + h.moon.elevation * moonly) / RAD;
  const tilt = lesser(greater(frame.high / 6, up - 0.36 * frame.high, 4), frame.high / 2 - 5, 2);
  return {
    view: { pan: h.sun.bearing - behind, tilt, fov: frame.high },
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

/** the time left, as a clock counts it down: "9:05", "1:02:09" */
export function countdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60];
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}
