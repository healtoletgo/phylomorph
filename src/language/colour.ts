// Colours as numbers one can work with: red, green and blue in linear light, where adding and scaling is what light
// does. So twice a colour is twice the light, which looks less than twice as bright. A sum may go under 0 or over 1
// on its way (`a + (b - a) * f` does). What a thing is made of may not: that is asked where a matter or range is made.

import type { Color, Ends, Matter, Num, Range, Rgb, Value } from './eval.ts';
import { FieldError } from './field.ts';
import { worked } from './later.ts';

export const linear = (rgb: Rgb): Rgb =>
  rgb.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)) as Rgb;
export const encoded = (rgb: Rgb): Rgb =>
  rgb.map((x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)) as Rgb;
const plain = (v: number): Num => ({ t: 'num', v, dim: 'none' });
/** its red, green and blue, in linear light */
const partsOf = (c: Color): Num[] => c.of ?? linear(c.rgb).map(plain);

/** A colour from its three numbers, in linear light. */
function colour(of: Num[]): Color {
  return {
    ...{ t: 'color', of },
    // (as it is shown; what can't be is refused by `shown`, wherever it is to be; one not known yet has none)
    get rgb(): Rgb {
      return encoded(of.map((n) => Math.min(1, Math.max(0, n.v))) as Rgb);
    },
  };
}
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
    const b = partsOf(r);
    return colour(partsOf(l).map((n, i) => worked(sum, 'none', n, b[i] as Num)));
  }
  if (l.t === 'color' && number(r) && (op === '*' || op === '/'))
    return colour(partsOf(l).map((n) => worked(sum, 'none', n, r)));
  if (number(l) && r.t === 'color' && op === '*') return colour(partsOf(r).map((n) => worked(sum, 'none', l, n)));
  return undefined;
}
/** A colour's own numbers for the screen, once it is one that a thing can have. */
export function shown(c: Color): Rgb {
  const off = c.of?.find((n) => n.v < -1e-9 || n.v > 1 + 1e-9);
  if (off)
    throw new FieldError(
      `This colour gives back ${off.v < 0 ? 'less than none' : 'more than all'} of the light it is given ` +
        `(${(c.of ?? []).map((n) => n.v.toFixed(2)).join(', ')}, and each is from 0 to 1)`,
    );
  return c.rgb;
}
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
  const [lo, hi] = [linear(range.lo), linear(range.hi)];
  return colour(lo.map((x, i) => mix(x, hi[i] as number, 'none')));
}
/** smoothstep of a number: 0 up to `lo`, 1 from `hi`, and smooth between */
export function smoothly(lo: Num, hi: Num, x: Num): Num {
  const share = worked('div', 'none', worked('sub', x.dim, x, lo), worked('sub', x.dim, hi, lo));
  const t = worked('high', 'none', plain(0), worked('low', 'none', plain(1), share));
  const bend = worked('sub', 'none', plain(3), worked('mul', 'none', plain(2), t));
  return worked('mul', 'none', worked('mul', 'none', t, t), bend);
}
const spanOf = ([lo, hi]: Ends): Value => {
  const grey = [lo, hi].every(([r, g, b]) => r === g && g === b);
  if (grey) return lo[0] === hi[0] ? plain(lo[0]) : ({ t: 'range', lo: lo[0], hi: hi[0], dim: 'none' } as Range);
  return { t: 'colors', lo: encoded(lo), hi: encoded(hi) };
};
/** What a matter says of itself, by the name of its part; undefined: it has no such part. */
export function partOf(m: Matter, name: string): Value | undefined {
  if (name === 'roughness') return plain(m.roughness);
  if (name === 'transmission') return m.ends ? spanOf(m.ends.transmission) : plain(m.transmission);
  if (name !== 'color') return undefined;
  if (!m.ends) return { t: 'color', rgb: m.color };
  const [lo, hi] = m.ends.color.map(encoded) as [Rgb, Rgb];
  return lo.every((x, i) => x === hi[i]) ? { t: 'color', rgb: lo } : { t: 'colors', lo, hi };
}
