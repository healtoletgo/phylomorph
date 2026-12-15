// The polar printer and the source edit: S3 writes a moved literal back into the source text.
// A bearing is printed in degrees clockwise from north (`@247.5°/120m`),
// to a millionth of a degree; a length in metres to the millimetre (km for a whole number of hundreds of metres from 1
// km up). What is printed is lexed again and must be what was meant.

import type { Interval } from './ast.ts';
import type { Span } from './diagnostics.ts';
import { lex } from './lex.ts';

export interface PolarLiteral {
  bearing: Interval | null;
  distance: Interval | null;
  elevation: Interval | null | undefined;
}

const trim = (n: number, places: number): number => Number(n.toFixed(places));

/** a bearing in degrees: 0 up to 360 */
const printBearing = (deg: number): string => {
  if (!Number.isFinite(deg)) throw new Error(`printPolar: a bearing must be finite, found ${deg}.`);
  const d = trim(((deg % 360) + 360) % 360, 6);
  return `${d >= 360 ? 0 : d}°`;
};

function printLength(m: number): string {
  if (!Number.isFinite(m)) throw new Error(`printPolar: a length must be finite, found ${m}.`);
  const r = trim(m, 3);
  if (Math.abs(r) >= 1000 && r % 100 === 0) return `${r / 1000}km`;
  return `${r}m`;
}

function printInterval(iv: Interval | null, one: (n: number) => string): string {
  if (iv === null) return '*';
  return iv.lo === iv.hi ? one(iv.lo) : `${one(iv.lo)}..${one(iv.hi)}`;
}

/** A polar literal as Form source: `@bearing/distance[/elevation]`, the numbers rounded as above. */
export function printPolar(p: PolarLiteral): string {
  const parts = [`@${printInterval(p.bearing, printBearing)}`, printInterval(p.distance, printLength)];
  if (p.elevation !== undefined) parts.push(printInterval(p.elevation, printLength));
  const text = parts.join('/');
  // Round trip proof: what we print must lex to the literal it was made from (to the digits printed), or we say so.
  const t = lex(text)[0];
  const near = (a: Interval | null | undefined, b: Interval | null | undefined, tol: number, wrap = false): boolean =>
    a === undefined || b === undefined || a === null || b === null
      ? a === b
      : [a.lo - b.lo, a.hi - b.hi].every((x) => Math.abs(wrap ? ((((x + 180) % 360) + 360) % 360) - 180 : x) <= tol);
  if (
    t?.k !== 'polar' ||
    !near(t.bearing, p.bearing, 5e-7, true) ||
    !near(t.distance, p.distance, 5e-4) ||
    !near(t.elevation, p.elevation, 5e-4)
  )
    throw new Error(`printPolar: "${text}" does not read back as the literal it was printed from.`);
  return text;
}

/** The source with the text at `span` replaced; the one place a literal is rewritten. */
export function edit(source: string, span: Pick<Span, 'start' | 'end'>, text: string): string {
  if (!(span.start >= 0 && span.start <= span.end && span.end <= source.length))
    throw new Error(`edit: the span ${span.start}..${span.end} is outside the source (length ${source.length}).`);
  return source.slice(0, span.start) + text + source.slice(span.end);
}
