// Colours as numbers one can work with: red, green and blue in linear light, where adding and scaling is what light
// does. So twice a colour is twice the light, which looks less than twice as bright. A sum may go under 0 or over 1
// on its way (`a + (b - a) * f` does). What a thing is made of may not: that is asked where a matter or range is made.

import type { Color, Colors, Ends, Matter, Num, Rgb, Value } from './eval.ts';
import { FieldError } from './field.ts';
import { metres, picked, placed, partsOf as placesOf, worked } from './later.ts';

export const linear = (rgb: Rgb): Rgb =>
  rgb.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)) as Rgb;
export const encoded = (rgb: Rgb): Rgb =>
  rgb.map((x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)) as Rgb;
const plain = (v: number): Num => ({ t: 'num', v, dim: 'none' });
/** its red, green and blue, in linear light */
export const partsOf = (c: Color): Num[] => c.of ?? linear(c.rgb).map(plain);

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
  if (range.of) {
    const [from, to] = range.of;
    const [a, b] = [colour(from), colour(to)];
    return colourSum('+', a, colourSum('*', colourSum('-', b, a) as Color, share) as Color) as Color;
  }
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
const spanOf = ([lo, hi]: Ends): Color | Colors =>
  lo.every((x, i) => x === hi[i])
    ? { t: 'color', rgb: encoded(lo) }
    : { t: 'colors', lo: encoded(lo), hi: encoded(hi) };
const grey = (x: number): Rgb => [x, x, x];
/** What a matter says of itself, by the name of its part; undefined: it has no such part. The light it lets by is a
 * colour, a grey one where it was written as a number. */
export function partOf(m: Matter, name: string): Value | undefined {
  if (name === 'roughness') return plain(m.roughness);
  if (name !== 'color' && name !== 'transmission') return undefined;
  if (m.open) return m.open[name];
  if (m.ends) return spanOf(m.ends[name]);
  return { t: 'color', rgb: name === 'color' ? m.color : encoded(grey(m.transmission)) };
}
/** A matter some of whose numbers aren't known yet: what asks it for them is told so. */
export const openMatter = (roughness: number, color: Color | Colors, transmission: Color | Colors | Num): Matter => ({
  ...{ t: 'matter', roughness, layers: [], transmission: 0, open: { color, transmission } },
  get color(): Rgb {
    return color.t === 'color' ? color.rgb : color.lo;
  },
});
/** whether any of a colour's, or a share's, numbers isn't known yet */
export const isUnknown = (v: Value | undefined): boolean =>
  v?.t === 'num'
    ? v.code !== undefined
    : (v?.t === 'color' || v?.t === 'colors') && Boolean(v.of?.flat().some((n) => n.code !== undefined));
/** One of two numbers, places or colours, by a test that isn't known yet; anything else stays a choice (Either). */
export function settled(v: Value): Value {
  if (v.t !== 'either') return v;
  const pick = (a: Num, b: Num): Num => picked(v.test, a, b);
  const yes = settled(v.yes());
  if (yes.t !== 'num' && yes.t !== 'place' && yes.t !== 'color') return v;
  const no = settled(v.no());
  if (yes.t === 'num' && no.t === 'num' && yes.dim === no.dim) return pick(yes, no);
  if (yes.t === 'color' && no.t === 'color') {
    const b = partsOf(no);
    return colour(partsOf(yes).map((n, i) => pick(n, b[i] as Num)));
  }
  if (yes.t !== 'place' || no.t !== 'place') return v;
  const [p, q] = [placesOf(yes), placesOf(no)];
  return placed(pick(p[0], q[0]), pick(p[1], q[1]), pick(p[2] ?? metres(0), q[2] ?? metres(0)));
}
