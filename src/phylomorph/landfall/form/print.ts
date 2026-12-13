// The polar printer and the source edit: S3 writes a moved literal back into the source text.
// print(lex(x)) gives back the same literal; the spelling follows the source's own (compass words
// with a fraction of the next step, m or km, `*`, ranges a..b).

import type { Interval } from './ast.ts';
import type { Span } from './diagnostics.ts';
import { COMPASS, lex } from './lex.ts';

export interface PolarLiteral {
  bearing: Interval | null;
  distance: Interval | null;
  elevation: Interval | null | undefined;
}

const STEP = 22.5;

// A bearing in degrees as a compass word with a fraction, the shortest spelling the lexer reads back exactly.
function printBearing(deg: number): string {
  const steps = deg / STEP;
  const idx = Math.floor(steps);
  const frac = steps - idx;
  if (idx < 0 || idx > 15)
    throw new Error(`printPolar: cannot spell the bearing ${deg}° as a compass word (bearings run 0 up to 360°).`);
  for (let p = 0; p <= 17; p++) {
    const s = frac.toFixed(p);
    if (s.startsWith('1')) {
      if (idx < 15 && (idx + 1) * STEP === deg) return COMPASS[idx + 1] as string;
      continue;
    }
    const back = p === 0 ? idx : idx + Number(`0.${s.slice(2)}`);
    if (back * STEP === deg) return p === 0 ? (COMPASS[idx] as string) : `${COMPASS[idx]}.${s.slice(2)}`;
  }
  throw new Error(`printPolar: cannot spell the bearing ${deg}° exactly as a compass word with a fraction.`);
}

// A length in metres: km when it is a whole number of hundreds of metres from 1 km up, otherwise m.
function printLength(m: number): string {
  if (!Number.isFinite(m)) throw new Error(`printPolar: a length must be finite, found ${m}.`);
  if (Math.abs(m) >= 1000 && m % 100 === 0) return `${m / 1000}km`;
  return `${m}m`;
}

function printInterval(iv: Interval | null, one: (n: number) => string): string {
  if (iv === null) return '*';
  return iv.lo === iv.hi ? one(iv.lo) : `${one(iv.lo)}..${one(iv.hi)}`;
}

/** A polar literal as Form source: `@bearing/distance[/elevation]`. */
export function printPolar(p: PolarLiteral): string {
  const parts = [`@${printInterval(p.bearing, printBearing)}`, printInterval(p.distance, printLength)];
  if (p.elevation !== undefined) parts.push(printInterval(p.elevation, printLength));
  const text = parts.join('/');
  // Round trip proof: what we print must lex to the same literal, or we say so.
  const t = lex(text)[0];
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  if (t?.k !== 'polar' || !same([t.bearing, t.distance, t.elevation], [p.bearing, p.distance, p.elevation]))
    throw new Error(`printPolar: "${text}" does not read back as the literal it was printed from.`);
  return text;
}

/** The source with the text at `span` replaced; the one place a literal is rewritten. */
export function edit(source: string, span: Pick<Span, 'start' | 'end'>, text: string): string {
  if (!(span.start >= 0 && span.start <= span.end && span.end <= source.length))
    throw new Error(`edit: the span ${span.start}..${span.end} is outside the source (length ${source.length}).`);
  return source.slice(0, span.start) + text + source.slice(span.end);
}
