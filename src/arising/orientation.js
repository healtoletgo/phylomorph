// The Orientation instrument's pure parts (meta/design/orientation.md): phases, and the spoken description. No DOM here.
import { wrap } from './lens.js';

const DIRECTIONS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Degrees the compass face turns so that its triangle points to north: -heading. */
export function compassRotation(heading) {
  return 0 - wrap(heading, 360) || 0;
}

/** Elapsed share of the day, as degrees of the daily ring. */
export function dailyAngle(hour) {
  return (hour / 24) * 360;
}

/** How many days the year of an ISO date has. */
export function daysIn(date) {
  const year = Number(date.slice(0, 4));
  return (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 864e5;
}

/** Elapsed share of the year, as degrees of the annual ring, from an ISO date. */
export function annualAngle(date) {
  const day = (Date.parse(date) - Date.UTC(Number(date.slice(0, 4)), 0, 1)) / 864e5;
  if (!Number.isFinite(day)) throw new Error(`orientation: date "${date}" is not an ISO date. Write YYYY-MM-DD.`);
  return (360 * day) / daysIn(date);
}

/** "Heading northeast, 35 degrees. Time 14:00. August 14." */
export function describe(heading, hour, date) {
  const h = wrap(Math.round(heading), 360);
  const name = DIRECTIONS[Math.round(h / 45) % 8];
  const minutes = Math.floor(wrap(hour, 24) * 60 + 1e-7) % 1440;
  const time = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  const month = Number(date.slice(5, 7)) - 1;
  if (!(month >= 0 && month < 12)) throw new Error(`orientation: date "${date}" has no month. Write YYYY-MM-DD.`);
  return `Heading ${name}, ${h} degrees. Time ${time}. ${MONTHS[month]} ${Number(date.slice(8, 10))}.`;
}

/** The moment it is by the clock of whoever is here, as the scene has its own. @param {Date} clock */
export function momentOf(clock) {
  const two = (/** @type {number} */ n) => String(n).padStart(2, '0');
  const date = `${String(clock.getFullYear()).padStart(4, '0')}-${two(clock.getMonth() + 1)}-${two(clock.getDate())}`;
  return { date, hour: clock.getHours() + clock.getMinutes() / 60 };
}
