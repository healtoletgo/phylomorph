// Colours as numbers one can work with: red, green and blue in linear light, where adding and scaling is what light
// does. So twice a colour is twice the light, which looks less than twice as bright. A sum may go under 0 or over 1
// on its way (`a + (b - a) * f` does). What a thing is made of may not: that is asked where a matter or range is made.

import type { Color, Ends, Matter, Num, Rgb, Value } from './eval.ts';
import { FieldError } from './field.ts';
import { metres, partsOf, picked, placed, worked } from './later.ts';

export const linear = (rgb: Rgb): Rgb =>
  rgb.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)) as Rgb;
export const encoded = (rgb: Rgb): Rgb =>
  rgb.map((x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)) as Rgb;
const plain = (v: number): Num => ({ t: 'num', v, dim: 'none' });
/** A colour from its three numbers, in linear light. */
export const colour = (of: Num[]): Color => ({ t: 'color', of });
/** one the screen has */
export const colourOf = (rgb: Rgb): Color => colour(linear(rgb).map(plain));
/** a share of the light, as a colour */
const grey = (n: Num): Color => colour([n, n, n]);
const SUMS: Record<string, 'add' | 'sub' | 'mul' | 'div' | undefined> = {
  '+': 'add',
  '-': 'sub',
  '*': 'mul',
  '/': 'div',
};
/** Two colours added, taken away or multiplied (as a filter does), or one scaled by a number; undefined: neither. */
export function colourSum(op: string, l: Value, r: Value): Color | undefined {
  const sum = SUMS[op];
  const number = (v: Value): v is Num => v.t === 'num' && v.dim === 'none';
  if (!sum) return undefined;
  if (l.t === 'color' && r.t === 'color' && op !== '/') {
    const b = r.of;
    return colour(l.of.map((n, i) => worked(sum, 'none', n, b[i] as Num)));
  }
  if (l.t === 'color' && number(r) && (op === '*' || op === '/'))
    return colour(l.of.map((n) => worked(sum, 'none', n, r)));
  if (number(l) && r.t === 'color' && op === '*') return colour(r.of.map((n) => worked(sum, 'none', l, n)));
  return undefined;
}
/** Two matters added or taken away, or one scaled by a number, part by part: so what mixes two numbers mixes two
 * matters. A sum may be none that a thing can be of; that is asked where it is drawn. Undefined: neither. */
export function matterSum(op: string, l: Value, r: Value): Matter | undefined {
  const matters = [l, r].filter((v): v is Matter => v.t === 'matter');
  const [a, b] = matters;
  if (!a || !SUMS[op]) return undefined;
  if (matters.some((m) => m.layers.length))
    throw new FieldError('This is several matters, one on another, and a sum takes one alone');
  const each = (
    sum: (of: 'color' | 'transmission' | 'glow', end: 0 | 1) => Color | undefined,
    roughness: number,
  ): Matter => ({
    ...{ t: 'matter', roughness, layers: [] },
    color: [sum('color', 0) as Color, sum('color', 1) as Color],
    transmission: [sum('transmission', 0) as Color, sum('transmission', 1) as Color],
    glow: [sum('glow', 0) as Color, sum('glow', 1) as Color],
  });
  if (b) {
    if (op !== '+' && op !== '-') return undefined;
    const rough = op === '+' ? a.roughness + b.roughness : a.roughness - b.roughness;
    return each((of, end) => colourSum(op, a[of][end], b[of][end]), rough);
  }
  const by = l === a ? r : l;
  if (op !== '*' || by.t !== 'num' || by.dim !== 'none') return undefined;
  if (by.code !== undefined && Math.abs(a.roughness) > 1e-9)
    throw new FieldError(
      "Two matters of different roughness can't be mixed from spot to spot yet: give both the same roughness",
    );
  return each((of, end) => colourSum('*', a[of][end], by), by.code === undefined ? a.roughness * by.v : 0);
}
/** A colour, if it is one that a thing can have: what isn't known yet is taken to be. */
export function possible(c: Color): Color {
  const off = c.of.find((n) => n.code === undefined && (n.v < -1e-9 || n.v > 1 + 1e-9));
  if (off)
    throw new FieldError(
      `This colour gives back ${off.v < 0 ? 'less than none' : 'more than all'} of the light it is given ` +
        `(${c.of.map((n) => (n.code === undefined ? n.v.toFixed(2) : 'not known yet')).join(', ')}, ` +
        'and each is from 0 to 1)',
    );
  return c;
}
/** Its numbers for the screen, once it is one that a thing can have. */
export const shown = (c: Color): Rgb => encoded(possible(c).of.map((n) => Math.min(1, Math.max(0, n.v))) as Rgb);
/** The value so far along a range, 0 to 1; what is no range is the same all along. */
export function along(range: Value, share: Num): Value {
  if (share.code === undefined && !(share.v >= 0 && share.v <= 1))
    throw new FieldError(`along needs a share from 0 to 1, got ${share.v}`);
  const mix = (from: number, to: number, dim: Num['dim']): Num => {
    const step = worked('mul', dim, { t: 'num', v: to - from, dim }, share);
    return worked('add', dim, { t: 'num', v: from, dim }, step);
  };
  if (range.t === 'range') return mix(range.lo, range.hi, range.dim);
  if (range.t !== 'colors') return range;
  const [a, b] = range.ends;
  return colourSum('+', a, colourSum('*', colourSum('-', b, a) as Color, share) as Color) as Color;
}
/** smoothstep of a number: 0 up to `lo`, 1 from `hi`, and smooth between */
export function smoothly(lo: Num, hi: Num, x: Num): Num {
  const share = worked('div', 'none', worked('sub', x.dim, x, lo), worked('sub', x.dim, hi, lo));
  const t = worked('high', 'none', plain(0), worked('low', 'none', plain(1), share));
  const bend = worked('sub', 'none', plain(3), worked('mul', 'none', plain(2), t));
  return worked('mul', 'none', worked('mul', 'none', t, t), bend);
}
/** What a colour, a share or a range of either lies between; undefined: it is none of them. */
export function endsOf(v: Value | undefined): [Color, Color] | undefined {
  if (v?.t === 'colors') return v.ends;
  if (v?.t === 'range') return [grey(plain(v.lo)), grey(plain(v.hi))];
  const one = v?.t === 'num' ? grey(v) : v;
  return one?.t === 'color' ? [one, one] : undefined;
}
/** the numbers of two colours, in linear light */
export const lightOf = (ends: [Color, Color]): Ends => ends.map(({ of }) => of.map((n) => n.v)) as Ends;
const same = (a: Color, b: Color): boolean =>
  a === b || a.of.every((n, i) => n.code === b.of[i]?.code && (n.code !== undefined || n.v === b.of[i]?.v));
/** What a matter says of itself, by the name of its part; undefined: it has no such part. The light it lets by is a
 * colour, a grey one where it was written as a number. */
export function partOf(m: Matter, name: string): Value | undefined {
  if (name === 'roughness') return plain(m.roughness);
  if (name !== 'color' && name !== 'transmission' && name !== 'glow') return undefined;
  return same(...m[name]) ? m[name][0] : { t: 'colors', ends: m[name] };
}
/** One of two numbers, places or colours, by a test that isn't known yet; anything else stays a choice (Either). */
export function settled(v: Value): Value {
  if (v.t !== 'either') return v;
  const pick = (a: Num, b: Num): Num => picked(v.test, a, b);
  const yes = settled(v.yes());
  if (yes.t !== 'num' && yes.t !== 'place' && yes.t !== 'color') return v;
  const no = settled(v.no());
  if (yes.t === 'num' && no.t === 'num' && yes.dim === no.dim) return pick(yes, no);
  if (yes.t === 'color' && no.t === 'color') {
    return colour(yes.of.map((n, i) => pick(n, no.of[i] as Num)));
  }
  if (yes.t !== 'place' || no.t !== 'place') return v;
  const [p, q] = [partsOf(yes), partsOf(no)];
  return placed(pick(p[0], q[0]), pick(p[1], q[1]), pick(p[2] ?? metres(0), q[2] ?? metres(0)));
}
