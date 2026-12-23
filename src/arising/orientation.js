// The Orientation instrument's pure parts (meta/design/orientation.md): ring geometry,
// phases, the spoken description and the contrast of its colours. No DOM here.

export const OBSIDIAN = '#080B0D';
export const INSTRUMENT = { diameter: 42, daily: 5, annual: 5, minimumCompass: 10 };
export const FOREGROUND = [
  '#9996F5',
  '#FFAA85',
  '#FFE099',
  '#87D6FF',
  '#DDA0E5',
  '#B8DFFF',
  '#D0ED9B',
  '#72D49A',
  '#FF7777',
];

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

/** Ring thicknesses that never consume the compass face: both shrink in proportion. */
export function ringGeometry(diameter, daily = 5, annual = 5, minimumCompass = 10) {
  const available = Math.max(0, (diameter - minimumCompass) / 2);
  const scale = Math.min(1, available / (daily + annual));
  const effectiveDaily = daily * scale;
  const effectiveAnnual = annual * scale;
  return {
    daily: effectiveDaily,
    annual: effectiveAnnual,
    compass: diameter - 2 * effectiveDaily - 2 * effectiveAnnual,
  };
}

const wrap = (x, n) => ((x % n) + n) % n;

/** Degrees the compass face turns so that its triangle points to north: -heading. */
export function compassRotation(heading) {
  return 0 - wrap(heading, 360) || 0;
}

/** Elapsed share of the day, as degrees of the daily ring. */
export function dailyAngle(hour) {
  return (hour / 24) * 360;
}

/** Elapsed share of the year, as degrees of the annual ring, from an ISO date. */
export function annualAngle(date) {
  const year = Number(date.slice(0, 4));
  const start = Date.UTC(year, 0, 1);
  const days = (Date.UTC(year + 1, 0, 1) - start) / 864e5;
  const day = (Date.parse(date) - start) / 864e5;
  if (!Number.isFinite(day)) throw new Error(`orientation: date "${date}" is not an ISO date. Write YYYY-MM-DD.`);
  return (360 * day) / days;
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

/** WCAG relative luminance and contrast ratio of two #RRGGBB colours. */
export function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
