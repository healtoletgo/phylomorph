// Days: an ISO date ('YYYY-MM-DD', years from -10000 to 10000 and beyond) and the day number (days since 1970-01-01).
const DAY = 86400000;

/** the day number (days since 1970-01-01) of an ISO date; null if it is not one */
export function dayNumber(iso: string): number | null {
  const m = /^([+-]?\d{4,6})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const d = new Date(0);
  d.setUTCFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const n = d.getTime() / DAY;
  return Number.isFinite(n) ? Math.round(n) : null;
}

/** the ISO date of a day number: four digits for years 0 to 9999, else a sign and six */
export function isoOf(day: number): string {
  const d = new Date(Math.round(day) * DAY);
  const y = d.getUTCFullYear();
  const yy =
    y >= 0 && y <= 9999 ? String(y).padStart(4, '0') : `${y < 0 ? '-' : '+'}${String(Math.abs(y)).padStart(6, '0')}`;
  return `${yy}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
