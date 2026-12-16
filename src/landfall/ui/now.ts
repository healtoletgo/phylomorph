// The viewer's own now: their clock, their calendar's day, and about how far north they are. Landfall opens at it, and
// the strip marks it.
import { dayNumber } from './when.ts';
import { latitudeOfZone } from './zones.ts';

/** the device's time zone */
export const zone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;
/** the latitude of its main city, degrees; null when it names no place */
export const latitudeHere = (): number | null => latitudeOfZone(zone());
/** today, as an ISO date, and as a day number */
export const dateNow = (): string => {
  const t = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())}`;
};
export const today = (): number => dayNumber(dateNow()) as number;
/** the clock, in hours, to the minute */
export const clockNow = (): number => new Date().getHours() + new Date().getMinutes() / 60;

/**
 * a clear summer morning: where the world stands when the device cannot say where it is, and what every measurement is
 * made at (the page's benchmark and the scripts), so that runs at different hours compare
 */
export const MEASURED = { time: 10, date: '2026-06-21', lat: 49 };
