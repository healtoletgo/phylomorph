import type { Dim, Expr, Interval } from './ast.ts';
import type { Form, Scope } from './eval.ts';

// A Space is a lazy analytic value. Nothing here is a grid; height has one definition (the
// compiled land, stage 2), so spaces that depend on terrain height stay symbolic.
export type SpaceNode =
  | { kind: 'polar'; bearing: Interval | null; distance: Interval | null; elevation: Interval | null | undefined }
  | { kind: 'intersect'; parts: SpaceNode[] }
  | { kind: 'union'; parts: SpaceNode[] }
  | { kind: 'expand'; of: SpaceNode; by: number }
  | { kind: 'filter'; of: SpaceNode; pred: FnValue }
  | { kind: 'atDatum'; of: SpaceNode; datum: number }
  | { kind: 'sideOf'; course: SpaceNode; direction: number; extent: SpaceNode }
  | { kind: 'ellipticColumn'; center: SpaceNode; rx: number; ry: number }
  // Outputs that stay symbolic until the compiled land (stage 2): the owner's path says which.
  | { kind: 'surface'; owner: string }
  | { kind: 'channel'; owner: string }
  | { kind: 'meanSurface'; owner: string }
  // Ordered construction data, positions in metres (x east, y north), h in the eye datum.
  | { kind: 'course'; anchors: Anchor[] }
  | { kind: 'riverCourse'; sections: Section[] };

export interface Anchor {
  name: string;
  x: number;
  y: number;
  h: number;
}
export interface Section extends Anchor {
  width: number;
  depth: number;
  valleyHalfWidth: number;
}

export interface Q {
  t: 'q';
  v: number;
  dim: Dim;
}
export interface FnValue {
  t: 'fn';
  name: string;
  params: string[];
  body?: Expr;
  scope?: Scope;
  native?: (args: Value[]) => Value;
  types?: string[];
  rest?: boolean;
  /** Which argument the result's position comes from, and what the function does to it (declared once, in `def`). */
  position?: Position;
}
/** `adds`: the function adds the value of argument `by` to the position's elevation. */
export interface Position {
  arg: number;
  adds?: { to: 'elevation'; by: number };
}
export type Value =
  | Q
  | { t: 'range'; lo: Q; hi: Q }
  | { t: 'bool'; v: boolean }
  | { t: 'text'; v: string }
  | { t: 'color'; L: number; C: number; h: number; a: number }
  | { t: 'space'; s: SpaceNode }
  | { t: 'form'; f: Form }
  | FnValue
  | { t: 'list'; items: Value[] }
  | { t: 'rec'; fields: Map<string, Value> }
  // A value known only symbolically (a predicate's parameter, or a height query).
  | { t: 'sym'; ty: 'length' | 'bool' | 'point' | 'number'; desc: string }
  | { t: 'unset' };

export const q = (v: number, dim: Dim = 'none'): Q => ({ t: 'q', v, dim });
export const space = (s: SpaceNode): Value => ({ t: 'space', s });

export function typeName(v: Value): string {
  switch (v.t) {
    case 'q':
      return v.dim === 'none' ? 'number' : v.dim;
    case 'range':
      return `range of ${typeName(v.lo)}`;
    case 'sym':
      return v.ty === 'point' ? 'point' : v.ty;
    case 'rec':
      return 'record';
    case 'fn':
      return 'function';
    case 'unset':
      return 'an unset input';
    default:
      return v.t === 'bool' ? 'bool' : v.t;
  }
}

export function show(v: Value): string {
  switch (v.t) {
    case 'q':
      return v.dim === 'none'
        ? `${v.v}`
        : `${v.v}${v.dim === 'length' ? 'm' : v.dim === 'angle' ? '°' : v.dim === 'time' ? 's' : 'm/s'}`;
    case 'range':
      return `${show(v.lo)}..${show(v.hi)}`;
    case 'bool':
      return String(v.v);
    case 'text':
      return JSON.stringify(v.v);
    case 'list':
      return `[${v.items.map(show).join(', ')}]`;
    case 'form':
      return `form ${v.f.path ?? '?'}`;
    case 'space':
      return `space(${v.s.kind})`;
    default:
      return typeName(v);
  }
}

const DIM_ORDER: Dim[] = ['length', 'angle', 'speed', 'time', 'none'];

export type OpResult =
  | { value: Value }
  | { error: 'dimension-mismatch' | 'type-mismatch'; message: string; help: string };

const isQ = (v: Value): v is Q => v.t === 'q';
const symTy = (v: Value) =>
  v.t === 'sym'
    ? v.ty
    : isQ(v)
      ? v.dim === 'length'
        ? 'length'
        : v.dim === 'none'
          ? 'number'
          : null
      : v.t === 'bool'
        ? 'bool'
        : null;
const sym = (ty: 'length' | 'bool' | 'number', desc: string): Value => ({ t: 'sym', ty, desc });

export function binary(op: string, l: Value, r: Value): OpResult {
  if (op === '&&') {
    if (symTy(l) === 'bool' && symTy(r) === 'bool') {
      if (l.t === 'bool' && r.t === 'bool') return { value: { t: 'bool', v: l.v && r.v } };
      return { value: sym('bool', '&&') };
    }
    return {
      error: 'type-mismatch',
      message: `&& needs true/false on both sides, found ${typeName(l)} and ${typeName(r)}.`,
      help: 'Compare first, for example elevation(p) < 5m.',
    };
  }
  const cmp = op === '<' || op === '<=' || op === '>' || op === '>=';
  const isSym = l.t === 'sym' || r.t === 'sym';
  const numeric = (v: Value) => isQ(v) || (v.t === 'sym' && (v.ty === 'length' || v.ty === 'number'));
  if (!numeric(l) || !numeric(r))
    return {
      error: 'type-mismatch',
      message: `"${op}" cannot combine ${typeName(l)} and ${typeName(r)}.`,
      help: 'Arithmetic and comparison work on numbers and quantities.',
    };
  if (isQ(l) && isQ(r)) {
    const same = l.dim === r.dim;
    if (op === '+' || op === '-' || cmp) {
      if (!same)
        return {
          error: 'dimension-mismatch',
          message: `Cannot ${cmp ? 'compare' : op === '+' ? 'add' : 'subtract'} ${l.dim} and ${r.dim}.`,
          help: 'Both sides need the same unit kind, for example 12m + 3m.',
        };
      if (cmp)
        return {
          value: {
            t: 'bool',
            v: op === '<' ? l.v < r.v : op === '<=' ? l.v <= r.v : op === '>' ? l.v > r.v : l.v >= r.v,
          },
        };
      return { value: q(op === '+' ? l.v + r.v : l.v - r.v, l.dim) };
    }
    if (op === '*') {
      if (l.dim === 'none') return { value: q(l.v * r.v, r.dim) };
      if (r.dim === 'none') return { value: q(l.v * r.v, l.dim) };
      return {
        error: 'dimension-mismatch',
        message: `Cannot multiply ${l.dim} by ${r.dim}.`,
        help: 'Multiply a quantity by a plain number.',
      };
    }
    if (op === '/') {
      if (r.dim === 'none') return { value: q(l.v / r.v, l.dim) };
      if (same) return { value: q(l.v / r.v) };
      return {
        error: 'dimension-mismatch',
        message: `Cannot divide ${l.dim} by ${r.dim}.`,
        help: 'Divide by a plain number or by the same unit kind.',
      };
    }
  }
  // at least one symbolic side
  if (isSym) {
    const ld = l.t === 'sym' ? l.ty : isQ(l) ? l.dim : 'none';
    const rd = r.t === 'sym' ? r.ty : isQ(r) ? r.dim : 'none';
    const dimOf = (x: string) => (x === 'length' ? 'length' : x === 'number' || x === 'none' ? 'none' : x);
    const a = dimOf(ld);
    const b = dimOf(rd);
    if (op === '+' || op === '-' || cmp) {
      if (a !== b)
        return {
          error: 'dimension-mismatch',
          message: `Cannot ${cmp ? 'compare' : op === '+' ? 'add' : 'subtract'} ${a === 'none' ? 'number' : a} and ${b === 'none' ? 'number' : b}.`,
          help: 'Both sides need the same unit kind.',
        };
      return { value: cmp ? sym('bool', op) : sym(a === 'length' ? 'length' : 'number', op) };
    }
    if (a === 'none' || b === 'none') return { value: sym(a === 'length' || b === 'length' ? 'length' : 'number', op) };
    if (op === '/' && a === b) return { value: sym('number', op) };
    return {
      error: 'dimension-mismatch',
      message: `Cannot ${op === '*' ? 'multiply' : 'divide'} ${a} and ${b}.`,
      help: 'Use a plain number on one side.',
    };
  }
  return {
    error: 'type-mismatch',
    message: `"${op}" cannot combine ${typeName(l)} and ${typeName(r)}.`,
    help: 'Arithmetic works on numbers and quantities.',
  };
}

// Does `v` fit the written type? Returns null when it does, else what it is.
export function conforms(v: Value, type: string, arg?: string): string | null {
  const ok = (b: boolean) => (b ? null : typeName(v));
  switch (type) {
    case 'Any':
      return null;
    case 'Space':
      return ok(v.t === 'space');
    case 'Point':
      return ok((v.t === 'space' && v.s.kind === 'polar') || (v.t === 'sym' && v.ty === 'point'));
    case 'Length':
      return ok((v.t === 'q' && v.dim === 'length') || (v.t === 'sym' && v.ty === 'length'));
    case 'Angle':
      return ok(v.t === 'q' && v.dim === 'angle');
    case 'Speed':
      return ok(v.t === 'q' && v.dim === 'speed');
    case 'Time':
      return ok(v.t === 'q' && v.dim === 'time');
    case 'Number':
      return ok((v.t === 'q' && v.dim === 'none') || (v.t === 'sym' && v.ty === 'number'));
    case 'Bool':
      return ok(v.t === 'bool' || (v.t === 'sym' && v.ty === 'bool'));
    case 'Text':
      return ok(v.t === 'text');
    case 'Color':
      return ok(v.t === 'color');
    case 'Form':
      return ok(v.t === 'form');
    case 'Function':
      return ok(v.t === 'fn');
    case 'Record':
      return ok(v.t === 'rec');
    case 'List':
      return ok(v.t === 'list' && (!arg || v.items.every((i) => conforms(i, arg) === null)));
    case 'Spec':
      return v.t === 'range' ? conforms(v.lo, arg ?? 'Any') : conforms(v, arg ?? 'Any');
    default:
      return `unknown type ${type}`;
  }
}

export const TYPE_NAMES = [
  'Any',
  'Space',
  'Point',
  'Length',
  'Angle',
  'Speed',
  'Time',
  'Number',
  'Bool',
  'Text',
  'Color',
  'Form',
  'Function',
  'Record',
  'List',
  'Spec',
];
void DIM_ORDER;
