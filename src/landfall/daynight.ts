// Day and night: one day and one night, sunrise to the next sunrise, and where the eye turns through it. Pure:
// main.ts plays it (About → Day and night).
//
// The eye goes once round, east by south, west and north to east again, at 9 to 20 degrees an hour. It follows the
// sun, lets it run ahead to the frame's right edge by sunset, when the moon has come in at the left, follows the moon
// through the night, and lets the sun catch up for the sunrise.
//
// The day was found by a search over 2026 and 2027 and the latitudes 56 to 80. A full moon stands opposite the sun, so
// the eye would have to swing half round at dusk and at dawn. This moon, a wide crescent, is 55 to 70 degrees behind
// the sun, near enough for one wide frame to hold both at each change. It is far enough north never to set, and at
// this latitude it clears the northern ridges but for two summits it passes behind. The sun stays under 12 degrees up
// and the moon under 37, so the land is always in the frame. At lower latitudes the ridges hide the moon for most of
// the night; at higher ones there is no night.

import { dayNumber, heaven, isoOf } from './sky/when.ts';
import { smooth01, wrapDeg } from './ui/math.ts';

const DATE = '2026-03-23';
const LAT = 80;
/** the hour the sun is still just behind the eastern hill */
const RISE = 8.5;
/** the hours played: a day, and the few minutes that bring the next sun just over the hill */
const SPAN = 24.1;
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

/** a smooth closed curve through [hour, value], one turn of 24 hours (cubic Hermite, tangents from the neighbours) */
function round(keys: [number, number][], hour: number): number {
  const n = keys.length;
  const key = (j: number): [number, number] => {
    const k = keys[((j % n) + n) % n] as [number, number];
    return [k[0] + 24 * Math.floor(j / n), k[1]];
  };
  let i = 0;
  while (key(i + 1)[0] <= hour) i++;
  const [[a, p], [b, q], [z, o], [c, r]] = [key(i), key(i + 1), key(i - 1), key(i + 2)];
  const w = b - a;
  const u = (hour - a) / w;
  const m = ((q - o) / (b - z)) * w;
  const l = ((r - p) / (c - a)) * w;
  return (
    (2 * u ** 3 - 3 * u * u + 1) * p +
    (u ** 3 - 2 * u * u + u) * m +
    (3 * u * u - 2 * u ** 3) * q +
    (u ** 3 - u * u) * l
  );
}

/** the moment at a share (0 to 1) of the way through, for a picture of this size */
export function dayAndNight(share: number, frame: Frame): Moment {
  const hour = RISE + SPAN * Math.min(1, Math.max(0, share));
  const h = heavenAt(hour);
  // how far the eye is behind the sun: to the sun's rise and set at no more than keeps the sun in the frame, and three
  // hours from them on the night's side at no less than keeps the moon in it
  const edge = 0.4 * frame.across;
  const [dusk, night, dawn] = [gapAt(SET), gapAt((SET + RISE + 24) / 2), gapAt(RISE + 24)];
  const behind = round(
    [
      [RISE, Math.min(0.5 * dawn, edge)],
      [(RISE + SET) / 2, 0],
      [SET, Math.min(0.5 * dusk, edge)],
      [SET + 3, Math.max(0.6 * dusk, dusk - edge)],
      [(SET + RISE + 24) / 2, 0.9 * night],
      [RISE + 21, Math.max(0.6 * dawn, dawn - edge)],
    ],
    hour,
  );
  // the land's level stands a third of the way up, the eye rising as far as the body it follows needs, but never so
  // far that the land leaves the frame
  const moonly = smooth01(SET - 4, SET, hour) * (1 - smooth01(RISE + 21, RISE + 24, hour));
  const up = (h.sun.elevation * (1 - moonly) + h.moon.elevation * moonly) / RAD;
  const tilt = lesser(greater(frame.high / 6, up - 0.36 * frame.high, 4), frame.high / 2 - 5, 2);
  return {
    view: { pan: h.sun.bearing - behind, tilt, fov: frame.high },
    when: { time: hour % 24, date: isoOf(DAY + Math.floor(hour / 24)), lat: LAT },
  };
}
