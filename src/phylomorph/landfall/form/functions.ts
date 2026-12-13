import { fail, type Span } from './diagnostics.ts';
import type { Evaluator } from './eval.ts';
import { type FnValue, type Position, q, type SpaceNode, space, type Value } from './values.ts';

type Args = [Value, Value, Value, Value];
const RAD = Math.PI / 180;

export interface PointXY {
  x: number;
  y: number;
  h?: number | undefined;
}

// The single point a space names (a polar literal with one bearing and one distance), or null.
export function pointOf(s: SpaceNode): PointXY | null {
  if (s.kind === 'intersect') {
    for (const part of s.parts) {
      const p = pointOf(part);
      if (p) return p;
    }
    return null;
  }
  if (s.kind !== 'polar' || !s.bearing || !s.distance) return null;
  if (s.bearing.lo !== s.bearing.hi || s.distance.lo !== s.distance.hi) return null;
  const b = s.bearing.lo * RAD;
  const d = s.distance.lo;
  const h = s.elevation && s.elevation.lo === s.elevation.hi ? s.elevation.lo : undefined;
  return { x: d * Math.sin(b), y: d * Math.cos(b), h };
}

function polarContains(s: SpaceNode & { kind: 'polar' }, p: PointXY): boolean {
  const r = Math.hypot(p.x, p.y);
  const bearing = (((Math.atan2(p.x, p.y) / RAD) % 360) + 360) % 360;
  if (s.distance && (r < s.distance.lo - 1e-9 || r > s.distance.hi + 1e-9)) return false;
  if (s.bearing) {
    const { lo, hi } = s.bearing;
    const inside =
      lo <= hi ? bearing >= lo - 1e-9 && bearing <= hi + 1e-9 : bearing >= lo - 1e-9 || bearing <= hi + 1e-9;
    if (!inside) return false;
  }
  if (s.elevation && p.h !== undefined && (p.h < s.elevation.lo || p.h > s.elevation.hi)) return false;
  return true;
}

const sym = (ty: 'length' | 'bool' | 'number' | 'point', desc: string): Value => ({ t: 'sym', ty, desc });
const sp = (v: Value): SpaceNode => {
  if (v.t !== 'space') throw new Error('internal: expected a space after the argument check');
  return v.s;
};
const len = (v: Value): number => {
  if (v.t !== 'q') throw new Error('internal: expected a quantity after the argument check');
  return v.v;
};

// Native functions: name, argument types (checked by the evaluator, with spans), implementation.
export function makeFunctions(ev: Evaluator): FnValue[] {
  const def = (
    name: string,
    types: string[],
    native: (a: Args, span: Span) => Value,
    rest = false,
    position?: Position,
  ): FnValue => ({
    t: 'fn',
    name,
    params: types.map((_, i) => `arg${i + 1}`),
    types,
    rest,
    native: (a) => native(a as Args, ev.callSpan),
    ...(position ? { position } : {}),
  });
  return [
    def(
      'intersect',
      ['Space', 'Space'],
      (a) => space({ kind: 'intersect', parts: [...a].filter(Boolean).map(sp) }),
      true,
    ),
    def('union', ['Space', 'Space'], (a) => space({ kind: 'union', parts: [...a].filter(Boolean).map(sp) }), true),
    def('expand', ['Space', 'Length'], (a) => space({ kind: 'expand', of: sp(a[0]), by: len(a[1]) })),
    def('filter', ['Space', 'Function'], (a, span) => {
      const pred = a[1];
      if (pred.t !== 'fn') throw new Error('internal: expected a function');
      // Check the predicate now, on a symbolic point; it stays a closure for the compiler.
      const r = ev.callFn(pred, [sym('point', 'p')], span);
      if (r.t !== 'bool' && !(r.t === 'sym' && r.ty === 'bool'))
        fail(
          'type-mismatch',
          span,
          `A filter predicate must give true or false, found ${r.t === 'sym' ? r.ty : r.t}.`,
          'End the predicate with a comparison, for example p => elevation(p) < 5m.',
        );
      return space({ kind: 'filter', of: sp(a[0]), pred });
    }),
    def('contains', ['Space', 'Point'], (a) => {
      const s = sp(a[0]);
      const p = a[1].t === 'space' ? pointOf(a[1].s) : null;
      if (s.kind === 'polar' && p) return { t: 'bool', v: polarContains(s, p) };
      return sym('bool', 'contains');
    }),
    def(
      'atDatum',
      ['Space', 'Length'],
      (a) => {
        const s = sp(a[0]);
        const d = len(a[1]);
        if (s.kind === 'polar') {
          const e = s.elevation;
          return space({ ...s, elevation: e ? { lo: e.lo + d, hi: e.hi + d } : e });
        }
        return space({ kind: 'atDatum', of: s, datum: d });
      },
      false,
      { arg: 0, adds: { to: 'elevation', by: 1 } },
    ),
    def('sideOf', ['Space', 'Angle', 'Space'], (a) =>
      space({ kind: 'sideOf', course: sp(a[0]), direction: len(a[1]), extent: sp(a[2]) }),
    ),
    def(
      'ellipticColumn',
      ['Space', 'Length', 'Length'],
      (a) => space({ kind: 'ellipticColumn', center: sp(a[0]), rx: len(a[1]), ry: len(a[2]) }),
      false,
      { arg: 0 },
    ),
    def('distanceFromOrigin', ['Point'], (a) => {
      const p = a[0].t === 'space' ? pointOf(a[0].s) : null;
      return p ? q(Math.hypot(p.x, p.y), 'length') : sym('length', 'distanceFromOrigin');
    }),
    def('inlandDistance', ['Space', 'Point'], () => sym('length', 'inlandDistance')),
    def('wetEdgeDistance', ['Form', 'Point'], () => sym('length', 'wetEdgeDistance')),
    def('elevation', ['Point'], () => sym('length', 'elevation')),
    def('color', ['Number', 'Number', 'Angle', 'Number'], (a) => ({
      t: 'color',
      L: len(a[0]),
      C: len(a[1]),
      h: len(a[2]),
      a: len(a[3]),
    })),
  ];
}
