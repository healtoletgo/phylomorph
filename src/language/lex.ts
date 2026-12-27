import type { Dim, Interval } from './ast.ts';
import { fail, type Span } from './diagnostics.ts';

export const COMPASS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
];

export type Tok =
  | { k: 'num'; v: number; dim: Dim; span: Span }
  | { k: 'name'; v: string; span: Span }
  | { k: 'str'; v: string; span: Span }
  | {
      k: 'polar';
      bearing: Interval | null;
      distance: Interval | null;
      elevation: Interval | null | undefined;
      span: Span;
    }
  | { k: 'op'; v: string; span: Span }
  | { k: 'nl'; span: Span }
  | { k: 'eof'; span: Span };

const UNITS: Record<string, [number, Dim]> = {
  mm: [0.001, 'length'],
  cm: [0.01, 'length'],
  m: [1, 'length'],
  km: [1000, 'length'],
  '°': [1, 'angle'],
  'm/s': [1, 'speed'],
  s: [1, 'time'],
  min: [60, 'time'],
};

const OPS3 = ['..', '=>', '&&', '||', '==', '!=', '<=', '>='];
const OPS1 = '+-*/!=<>.,;:()[]{}';

const isDigit = (c: string | undefined) => c !== undefined && c >= '0' && c <= '9';
const isAlpha = (c: string | undefined) => c !== undefined && /[A-Za-z_]/.test(c);

// a lexer is one loop over the text;
// dense but fine (meta/reviews/2026-12-15-code-quality.md)
// biome-ignore lint/complexity/noExcessiveLinesPerFunction: the reason is in the comment above
export function lex(src: string): Tok[] {
  const toks: Tok[] = [];
  const stack: string[] = [];
  let i = 0;
  let line = 1;
  let lineStart = 0;
  const span = (s: number, e: number): Span => ({
    start: s,
    end: e,
    line,
    col: s - lineStart + 1,
  });

  // number with optional unit at i: returns value in base units
  const readNumber = (at: number): { v: number; dim: Dim; end: number } => {
    const m = /^\d+(\.\d+)?/.exec(src.slice(at));
    if (!m) fail('bad-number', span(at, at + 1), 'Expected a number.', 'Write digits, for example 12m.');
    let j = at + m[0].length;
    let v = Number(m[0]);
    let dim: Dim = 'none';
    const u = /^[A-Za-z°]+/.exec(src.slice(j));
    if (u) {
      let unit = u[0];
      if (unit === 'm' && src.startsWith('/s', j + 1) && !isAlpha(src[j + 3])) unit = 'm/s';
      const spec = UNITS[unit];
      if (!spec)
        fail(
          'unknown-unit',
          span(j, j + u[0].length),
          `Unknown unit "${u[0]}".`,
          'Units are mm cm m km, ° (angle), m/s, s and min.',
        );
      v *= spec[0];
      dim = spec[1];
      j += unit.length;
    }
    return { v, dim, end: j };
  };

  const readQty = (at: number): { v: number; dim: Dim; end: number } => {
    let neg = false;
    let j = at;
    if (src[j] === '-') {
      neg = true;
      j++;
    }
    const r = readNumber(j);
    return { v: neg ? -r.v : r.v, dim: r.dim, end: r.end };
  };

  const readInterval = (at: number, want: Dim): { iv: Interval | null; end: number } => {
    if (src[at] === '*') return { iv: null, end: at + 1 };
    const a = readQty(at);
    if (a.dim !== want)
      fail(
        'dimension-mismatch',
        span(at, a.end),
        `Expected a ${want} here, found ${a.dim}.`,
        `Write the number with a ${want} unit, for example ${want === 'length' ? '12m' : '3°'}.`,
      );
    if (src.startsWith('..', a.end)) {
      const b = readQty(a.end + 2);
      if (b.dim !== want)
        fail(
          'dimension-mismatch',
          span(a.end + 2, b.end),
          `Expected a ${want} here, found ${b.dim}.`,
          'Both ends of a range need the same unit kind.',
        );
      return { iv: { lo: a.v, hi: b.v }, end: b.end };
    }
    return { iv: { lo: a.v, hi: a.v }, end: a.end };
  };

  // compass word with optional .fraction at `at`, returns degrees
  const readBearing = (at: number): { deg: number; end: number } => {
    if (isDigit(src[at])) {
      // degrees clockwise from north, the spelling the printer writes (`@247.5°/…`)
      const r = readNumber(at);
      if (r.dim !== 'angle')
        fail(
          'bad-bearing',
          span(at, r.end),
          'A bearing written as a number needs degrees.',
          'Write 247.5°, or a compass word (WSW).',
        );
      return { deg: r.v, end: r.end };
    }
    let j = at;
    while (/[A-Z]/.test(src[j] ?? '')) j++;
    const word = src.slice(at, j);
    const idx = COMPASS.indexOf(word);
    if (idx < 0)
      fail(
        'bad-bearing',
        span(at, Math.max(j, at + 1)),
        `"${word}" is not a compass word.`,
        `Use one of ${COMPASS.join(' ')}, then optionally .fraction of the next step (NNE.5).`,
      );
    let frac = 0;
    if (src[j] === '.' && isDigit(src[j + 1])) {
      const m = /^\.\d+/.exec(src.slice(j));
      frac = Number(`0${m?.[0]}`);
      j += m?.[0].length ?? 0;
    }
    return { deg: (idx + frac) * 22.5, end: j };
  };

  while (i < src.length) {
    const c = src[i] as string;
    if (c === ' ' || c === '\t' || c === '\r') {
      i++;
    } else if (c === '\n') {
      const top = stack[stack.length - 1];
      if ((top === undefined || top === '{') && toks[toks.length - 1]?.k !== 'nl')
        toks.push({ k: 'nl', span: span(i, i + 1) });
      i++;
      line++;
      lineStart = i;
    } else if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++;
    } else if (isDigit(c)) {
      const r = readNumber(i);
      toks.push({ k: 'num', v: r.v, dim: r.dim, span: span(i, r.end) });
      i = r.end;
    } else if (c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== '"' && src[j] !== '\n') j += src[j] === '\\' && src[j + 1] !== '\n' ? 2 : 1;
      if (src[j] !== '"')
        fail('unterminated-string', span(i, j), 'This string is never closed.', 'Add a closing " on the same line.');
      const written = src.slice(i + 1, j).replace(/\\(.)/g, (said, one: string, at: number) => {
        const means = { n: '\n', '"': '"', '\\': '\\' }[one];
        return (
          means ??
          fail(
            'unexpected-character',
            span(i + 1 + at, i + 3 + at),
            `A string has no "${said}".`,
            'Write \\n for a new line, \\" for a quote or \\\\ for a backslash.',
          )
        );
      });
      toks.push({ k: 'str', v: written, span: span(i, j + 1) });
      i = j + 1;
    } else if (c === '@') {
      const start = i;
      let j = i + 1;
      let bearing: Interval | null;
      if (src[j] === '*') {
        bearing = null;
        j++;
      } else {
        const a = readBearing(j);
        j = a.end;
        let hi = a.deg;
        if (src.startsWith('..', j)) {
          const b = readBearing(j + 2);
          hi = b.deg;
          j = b.end;
        }
        bearing = { lo: a.deg, hi };
      }
      if (src[j] !== '/')
        fail(
          'syntax-error',
          span(j, j + 1),
          'Expected / after the bearing.',
          'A polar literal is @bearing/distance/elevation.',
        );
      const d = readInterval(j + 1, 'length');
      j = d.end;
      let elevation: Interval | null | undefined;
      if (src[j] === '/') {
        const e = readInterval(j + 1, 'length');
        elevation = e.iv;
        j = e.end;
      }
      toks.push({ k: 'polar', bearing, distance: d.iv, elevation, span: span(start, j) });
      i = j;
    } else if (isAlpha(c)) {
      let j = i;
      while (isAlpha(src[j]) || isDigit(src[j])) j++;
      const word = src.slice(i, j);
      if (COMPASS.includes(word) && src[j] === '.' && isDigit(src[j + 1])) {
        const b = readBearing(i);
        toks.push({ k: 'num', v: b.deg, dim: 'angle', span: span(i, b.end) });
        i = b.end;
      } else {
        toks.push({ k: 'name', v: word, span: span(i, j) });
        i = j;
      }
    } else {
      const two = src.slice(i, i + 2);
      if (OPS3.includes(two)) {
        toks.push({ k: 'op', v: two, span: span(i, i + 2) });
        i += 2;
      } else if (OPS1.includes(c)) {
        if (c === '(' || c === '[' || c === '{') stack.push(c);
        if (c === ')' || c === ']' || c === '}') stack.pop();
        toks.push({ k: 'op', v: c, span: span(i, i + 1) });
        i++;
      } else {
        fail(
          'unexpected-character',
          span(i, i + 1),
          `Unexpected character "${c}".`,
          'Remove it, or check the spelling.',
        );
      }
    }
  }
  toks.push({ k: 'eof', span: span(src.length, src.length) });
  return toks;
}
