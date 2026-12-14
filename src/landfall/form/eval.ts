// The kernel evaluator (round 2 of meta/design/landfall-next.md). Three forms: lambda, application, and an OBJECT with a late-bound
// `self` that can be extended and can drop a field. Everything else is a field of an object:
//   input  a settable field (a default, or required)     output  a field that cannot be set
//   part   a field holding any value (an object, usually) let     a field that is local: only the object's own expressions see it
//   omit   drops an inherited field                       name = value  (an override) sets an inherited input
// A record `{ a = 1 }` is an object whose fields are inputs; `object` is the empty object; `base { ... }` is extend.
// Late binding: a member's expression is evaluated with `self` = the object it was asked of, not the layer that wrote it, so an
// extension that changes `peak` changes every member that reads `peak`. Names resolve innermost first: a lambda's parameters, then the
// members of `self`, then the document's lets and the natives.
// A field is a value of the kind `Field` (a DAG node of ../field.ts); the natives build them, `+` of two fields and `sum` add them.
// Anything else in a field position (a number, text, an object, a product of fields) is a `not-lowerable` error at its span; the
// evaluation is lazy, so `check` forces every member and that is the checker.
import { add, cone, FieldError, type Node, noise } from '../field.ts';
import type { Body, Decl, Dim, Expr, TypeRef } from './ast.ts';
import { DiagError, diag, fail, nearest, type Span } from './diagnostics.ts';
import { parse } from './parse.ts';

// ---- values ----
export type Value = Num | Str | Bool | List | Fn | Native | Obj | Field;
export interface Num {
  t: 'num';
  v: number;
  dim: Dim;
}
export interface Str {
  t: 'str';
  v: string;
}
export interface Bool {
  t: 'bool';
  v: boolean;
}
export interface List {
  t: 'list';
  items: Value[];
}
export interface Fn {
  t: 'fn';
  params: string[];
  body: Expr;
  env: Env;
}
export interface Native {
  t: 'native';
  name: string;
  call(args: Value[], argSpans: Span[], at: Span): Value;
}
export interface Field {
  t: 'field';
  node: Node;
}
export interface Member {
  kind: 'input' | 'output' | 'part' | 'let';
  type?: TypeRef | undefined; // input and output
  expr?: Expr | undefined; // an input with no expr is required
  span: Span;
  env: Env; // where the expression was written
}
/** One layer of an object: what a block wrote; `null` is an omit. An object is a layer on a base object. */
export interface Obj {
  t: 'obj';
  base: Obj | null;
  members: Map<string, Member | null>;
  cache: Map<string, Value>; // evaluated members, per receiving object
  busy: Set<string>;
}
/** A scope frame: parameters or lets (vars), or an object's members (self). */
export interface Env {
  vars?: Map<string, Value>;
  self?: Obj;
  parent: Env | null;
}

const num = (v: number, dim: Dim = 'none'): Num => ({ t: 'num', v, dim });
const DIMS: Record<Dim, string> = {
  length: 'a length',
  angle: 'an angle',
  speed: 'a speed',
  time: 'a time',
  none: 'a plain number',
};
const describe = (v: Value): string =>
  v.t === 'num'
    ? DIMS[v.dim]
    : v.t === 'obj'
      ? 'an object'
      : v.t === 'fn' || v.t === 'native'
        ? 'a function'
        : v.t === 'field'
          ? 'a field'
          : v.t === 'str'
            ? 'text'
            : v.t === 'bool'
              ? 'a yes/no'
              : 'a list';

// ---- objects ----
const newObj = (base: Obj | null): Obj => ({ t: 'obj', base, members: new Map(), cache: new Map(), busy: new Set() });
/** The member a name means on `o`: the nearest layer that wrote it; an omit ends the search. */
export function lookup(o: Obj, name: string): Member | null {
  for (let l: Obj | null = o; l; l = l.base) {
    const m = l.members.get(name);
    if (m !== undefined) return m;
  }
  return null;
}
export function memberNames(o: Obj): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (let l: Obj | null = o; l; l = l.base)
    for (const n of l.members.keys())
      if (!seen.has(n)) {
        seen.add(n);
        if (lookup(o, n)) out.push(n);
      }
  return out;
}

// ---- types: a declared type is checked where a value arrives ----
const TYPES = ['Number', 'Length', 'Angle', 'Text', 'Bool', 'Field', 'List'];
function checkType(t: TypeRef, v: Value, at: Span): void {
  if (!TYPES.includes(t.name))
    fail('unknown-type', t.span, `"${t.name}" is not a type.`, `The types are ${TYPES.join(', ')}.`);
  const ok =
    t.name === 'Number'
      ? v.t === 'num' && v.dim === 'none'
      : t.name === 'Length'
        ? v.t === 'num' && v.dim === 'length'
        : t.name === 'Angle'
          ? v.t === 'num' && v.dim === 'angle'
          : t.name === 'Text'
            ? v.t === 'str'
            : t.name === 'Bool'
              ? v.t === 'bool'
              : t.name === 'Field'
                ? v.t === 'field'
                : v.t === 'list';
  if (!ok) {
    if (t.name === 'Field') notLowerable(v, at);
    fail(
      'type-mismatch',
      at,
      `Expected ${t.name}, found ${describe(v)}.`,
      `Write ${t.name === 'Length' ? 'a number with a unit, like 5000m' : `a ${t.name}`} here.`,
    );
  }
}
function notLowerable(v: Value, at: Span): never {
  fail(
    'not-lowerable',
    at,
    `${describe(v)} cannot stand where a field is wanted: the GPU computes only fields (noise, cone) and their sums.`,
    'Build the value from noise(...), cone(...), and + or sum([...]).',
  );
}
const asField = (v: Value, at: Span): Node => (v.t === 'field' ? v.node : notLowerable(v, at));

// ---- evaluation ----
function resolve(env: Env | null, name: string, at: Span): Value {
  const known: string[] = [];
  for (let e = env; e; e = e.parent) {
    const v = e.vars?.get(name);
    if (v) return v;
    if (e.self) {
      const m = lookup(e.self, name);
      if (m) return read(e.self, name, at);
      known.push(...memberNames(e.self));
    }
    if (e.vars) known.push(...e.vars.keys());
  }
  const guess = nearest(name, known);
  return fail(
    'unknown-name',
    at,
    `"${name}" is not defined here.`,
    guess ? `Did you mean "${guess}"?` : 'Define it with let, input or part.',
  );
}

/** The value of a member of `o`, evaluated once per receiving object (late-bound self). */
function read(o: Obj, name: string, at: Span): Value {
  const hit = o.cache.get(name);
  if (hit) return hit;
  const m = lookup(o, name);
  if (!m)
    return fail(
      'no-member',
      at,
      `This form has no member "${name}".`,
      `Its members are ${memberNames(o).join(', ') || '(none)'}.`,
    );
  if (o.busy.has(name)) return fail('cycle', m.span, `"${name}" depends on itself.`, 'Break the loop.');
  if (m.expr === undefined)
    return fail(
      'unbound-input',
      at,
      `The input "${name}" has no value.`,
      `Give it a default, or write ${name} = value where the form is used.`,
    );
  o.busy.add(name);
  try {
    const v = evalExpr(m.expr, { self: o, parent: m.env });
    if (m.type) checkType(m.type, v, m.expr.span);
    o.cache.set(name, v);
    return v;
  } finally {
    o.busy.delete(name);
  }
}

const sameDim = (a: Num, b: Num): boolean => a.dim === b.dim;
function arith(op: string, l: Value, r: Value, span: Span): Value {
  if (l.t === 'field' && r.t === 'field' && op === '+') return { t: 'field', node: add(l.node, r.node) };
  if (l.t === 'field' || r.t === 'field')
    fail(
      'not-lowerable',
      span,
      `"${op}" of ${describe(l)} and ${describe(r)} cannot be computed on the GPU.`,
      'Fields can be added: a + b, or sum([a, b, ...]).',
    );
  if (l.t === 'bool' && r.t === 'bool' && op === '&&') return { t: 'bool', v: l.v && r.v };
  if (l.t !== 'num' || r.t !== 'num')
    return fail(
      'type-mismatch',
      span,
      `"${op}" needs two numbers, found ${describe(l)} and ${describe(r)}.`,
      'Use numbers here.',
    );
  const same = sameDim(l, r);
  switch (op) {
    case '+':
    case '-':
      if (!same)
        fail(
          'dimension-mismatch',
          span,
          `Cannot ${op === '+' ? 'add' : 'subtract'} ${describe(l)} and ${describe(r)}.`,
          'Give both sides the same unit.',
        );
      return num(op === '+' ? l.v + r.v : l.v - r.v, l.dim);
    case '*':
      if (l.dim !== 'none' && r.dim !== 'none')
        fail(
          'dimension-mismatch',
          span,
          `Cannot multiply ${describe(l)} by ${describe(r)}.`,
          'One side of a product must be a plain number.',
        );
      return num(l.v * r.v, l.dim === 'none' ? r.dim : l.dim);
    case '/':
      if (r.dim !== 'none' && !same)
        fail(
          'dimension-mismatch',
          span,
          `Cannot divide ${describe(l)} by ${describe(r)}.`,
          'Divide by a plain number or by the same unit.',
        );
      return num(l.v / r.v, same ? 'none' : l.dim);
    default: {
      if (!same)
        fail(
          'dimension-mismatch',
          span,
          `Cannot compare ${describe(l)} with ${describe(r)}.`,
          'Give both sides the same unit.',
        );
      const v = op === '<' ? l.v < r.v : op === '<=' ? l.v <= r.v : op === '>' ? l.v > r.v : l.v >= r.v;
      return { t: 'bool', v };
    }
  }
}

function evalExpr(e: Expr, env: Env): Value {
  switch (e.k) {
    case 'num':
      return num(e.v, e.dim);
    case 'str':
      return { t: 'str', v: e.v };
    case 'bool':
      return { t: 'bool', v: e.v };
    case 'name':
      return resolve(env, e.name, e.span);
    case 'self': {
      for (let f: Env | null = env; f; f = f.parent) if (f.self) return f.self;
      return fail('no-self', e.span, '"self" is written where there is no form.', 'Use self inside a form body.');
    }
    case 'member': {
      const o = evalExpr(e.obj, env);
      if (o.t !== 'obj') return fail('no-member', e.span, `${describe(o)} has no members.`, 'Only forms have members.');
      const m = lookup(o, e.name);
      if (m?.kind === 'let')
        return fail(
          'no-member',
          e.span,
          `"${e.name}" is a let: it is local to its form.`,
          'Make it an output or a part to read it from outside.',
        );
      return read(o, e.name, e.span);
    }
    case 'call': {
      const f = evalExpr(e.fn, env);
      const args = e.args.map((a) => evalExpr(a, env));
      if (f.t === 'native') {
        try {
          return f.call(
            args,
            e.args.map((a) => a.span),
            e.span,
          );
        } catch (err) {
          if (err instanceof FieldError) fail('bad-call', e.span, err.message, `Check the arguments of ${f.name}.`);
          throw err;
        }
      }
      if (f.t !== 'fn') return fail('bad-call', e.span, `${describe(f)} cannot be called.`, 'Call a function.');
      if (args.length !== f.params.length)
        fail(
          'bad-call',
          e.span,
          `This function takes ${f.params.length} argument${f.params.length === 1 ? '' : 's'}, got ${args.length}.`,
          `Write ${f.params.join(', ')}.`,
        );
      return evalExpr(f.body, { vars: new Map(f.params.map((p, i) => [p, args[i] as Value])), parent: f.env });
    }
    case 'index': {
      const l = evalExpr(e.obj, env);
      const i = evalExpr(e.index, env);
      if (l.t !== 'list') return fail('bad-index', e.span, `${describe(l)} cannot be indexed.`, 'Index a list.');
      if (i.t !== 'num' || !Number.isInteger(i.v) || i.v < 0 || i.v >= l.items.length)
        return fail(
          'bad-index',
          e.index.span,
          `The index must be a whole number from 0 to ${l.items.length - 1}.`,
          'Use an index inside the list.',
        );
      return l.items[i.v] as Value;
    }
    case 'unary': {
      const a = evalExpr(e.arg, env);
      if (a.t === 'field') return notLowerable(a, e.span);
      if (e.op === '-' && a.t === 'num') return num(-a.v, a.dim);
      if (e.op === '!' && a.t === 'bool') return { t: 'bool', v: !a.v };
      return fail(
        'type-mismatch',
        e.span,
        `"${e.op}" cannot apply to ${describe(a)}.`,
        'Use a number (or a yes/no for !).',
      );
    }
    case 'binary':
      return arith(e.op, evalExpr(e.l, env), evalExpr(e.r, env), e.span);
    case 'lambda':
      return { t: 'fn', params: e.params, body: e.body, env };
    case 'list':
      return { t: 'list', items: e.items.map((i) => evalExpr(i, env)) };
    case 'record': {
      const o = newObj(null);
      for (const f of e.fields) {
        if (o.members.has(f.name))
          fail('duplicate-name', f.span, `"${f.name}" is written twice in this record.`, 'Write each field once.');
        o.members.set(f.name, { kind: 'input', expr: f.value, span: f.span, env });
      }
      return o;
    }
    case 'derive': {
      const base = evalExpr(e.base, env);
      if (base.t !== 'obj')
        return fail(
          'not-a-form',
          e.base.span,
          `A body can follow a form, not ${describe(base)}.`,
          'Write a form before the "{".',
        );
      return extend(base, e.body, env);
    }
    case 'polar':
    case 'range':
      return fail(
        'not-yet',
        e.span,
        `${e.k === 'polar' ? 'A place literal' : 'A range'} is not in the kernel yet.`,
        'Round 3 and later bring places and distributions.',
      );
  }
}

/** A new layer on `base`: what the body declares, with `omit` and overrides checked against what `base` has. */
function extend(base: Obj, body: Body, env: Env): Obj {
  const o = newObj(base);
  const written = new Set<string>();
  for (const d of body.decls) {
    if (written.has(d.name))
      fail('duplicate-name', d.span, `"${d.name}" is declared twice in this body.`, 'Declare each name once.');
    written.add(d.name);
    declare(o, base, d, env);
  }
  return o;
}
function declare(o: Obj, base: Obj, d: Decl, env: Env): void {
  const known = (): string[] => memberNames(base);
  switch (d.k) {
    case 'input':
      o.members.set(d.name, { kind: 'input', type: d.type, expr: d.default, span: d.span, env });
      return;
    case 'output':
      o.members.set(d.name, { kind: 'output', type: d.type, expr: d.expr, span: d.span, env });
      return;
    case 'part':
    case 'let':
      o.members.set(d.name, { kind: d.k, expr: d.expr, span: d.span, env });
      return;
    case 'omit':
      if (!lookup(base, d.name)) {
        const g = nearest(d.name, known());
        fail(
          'omit-unknown',
          d.span,
          `"${d.name}" is not a member of the form, so there is nothing to omit.`,
          g ? `Did you mean "${g}"?` : 'Omit a member the form has.',
        );
      }
      o.members.set(d.name, null);
      return;
    case 'override': {
      const m = lookup(base, d.name);
      if (!m) {
        const g = nearest(d.name, known());
        fail(
          'unknown-input',
          d.span,
          `The form has no input "${d.name}".`,
          g ? `Did you mean "${g}"?` : `Its inputs are ${known().join(', ') || '(none)'}.`,
        );
      }
      if (m.kind !== 'input')
        fail(
          'output-override',
          d.span,
          `"${d.name}" is ${m.kind === 'output' ? 'an output, which is read-only' : `a ${m.kind}, which is not settable`}.`,
          'Set an input.',
        );
      o.members.set(d.name, { kind: 'input', type: m.type, expr: d.expr, span: d.span, env });
      return;
    }
  }
}

// ---- the natives: Field-building functions, positional, each argument checked for its dimension ----
type Sig = Dim[];
function native(name: string, sig: Sig, build: (a: number[]) => Node): Native {
  return {
    t: 'native',
    name,
    call(args, spans, at) {
      if (args.length !== sig.length)
        fail(
          'bad-call',
          at,
          `${name} takes ${sig.length} arguments, got ${args.length}.`,
          `Write ${name}(${sig.length} values).`,
        );
      const vs = args.map((a, i) => {
        const want = sig[i] as Dim;
        if (a.t !== 'num')
          return fail(
            'type-mismatch',
            spans[i] as Span,
            `Argument ${i + 1} of ${name} must be a number, found ${describe(a)}.`,
            'Write a number.',
          );
        if (a.dim !== want)
          return fail(
            'dimension-mismatch',
            spans[i] as Span,
            `Argument ${i + 1} of ${name} must be ${DIMS[want]}, found ${DIMS[a.dim]}.`,
            want === 'length' ? 'Write a length, like 5000m.' : 'Write a plain number.',
          );
        return a.v;
      });
      return { t: 'field', node: build(vs) };
    },
  };
}
const sum: Native = {
  t: 'native',
  name: 'sum',
  call(args, spans, at) {
    const l = args[0];
    if (args.length !== 1 || l?.t !== 'list')
      return fail('bad-call', at, 'sum takes one list of fields.', 'Write sum([a, b, ...]).');
    if (l.items.length === 0) return fail('bad-call', at, 'sum of an empty list.', 'Give sum at least one field.');
    return { t: 'field', node: add(...l.items.map((v) => asField(v, spans[0] as Span))) };
  },
};
const NATIVES: [string, Value][] = [
  [
    'noise',
    native('noise', ['length', 'length', 'none', 'none'], ([scale, amp, octaves, seed]) =>
      noise({ scale: scale as number, amp: amp as number, octaves: octaves as number, seed: seed as number }),
    ),
  ],
  [
    'cone',
    native('cone', ['length', 'length', 'length', 'length'], ([x, z, height, radius]) =>
      cone({ x: x as number, z: z as number, height: height as number, radius: radius as number }),
    ),
  ],
  ['sum', sum],
  ['object', newObj(null)],
];

// ---- the document ----
export interface Overrides {
  [name: string]: { v: number; dim: Dim };
}
/** Force every member that has a value: the checker. Required inputs nobody set are skipped; parts are followed. */
export function check(o: Obj, at: Span, seen = new Set<Obj>()): void {
  if (seen.has(o)) return;
  seen.add(o);
  for (const n of memberNames(o)) {
    const m = lookup(o, n) as Member;
    if (m.expr === undefined) continue;
    const v = read(o, n, at);
    if (v.t === 'obj') check(v, m.span, seen);
  }
}

/** Evaluate a document to its scene object; the document's lets are visible to every expression. */
export function evaluate(src: string, overrides: Overrides = {}): Obj {
  const doc = parse(src);
  const env: Env = { vars: new Map(NATIVES), parent: null };
  for (const l of doc.lets) env.vars?.set(l.name, evalExpr(l.expr, env));
  if (!doc.scene) fail('no-scene', doc.span, 'The document has no final expression.', 'End it with the form to show.');
  let scene = evalExpr(doc.scene, env);
  if (scene.t !== 'obj')
    return fail(
      'not-a-form',
      doc.scene.span,
      `The scene must be a form, found ${describe(scene)}.`,
      'End the document with a form.',
    );
  const names = Object.keys(overrides);
  if (names.length) {
    const decls: Decl[] = names.map((name) => {
      const x = overrides[name] as { v: number; dim: Dim };
      return {
        k: 'override',
        name,
        expr: { k: 'num', v: x.v, dim: x.dim, span: doc.scene?.span as Span },
        span: doc.scene?.span as Span,
      };
    });
    scene = extend(scene, { decls, span: doc.scene.span }, env);
  }
  check(scene, doc.scene.span);
  return scene;
}

/** The world's ground: the scene's output `height`, a field. */
export function groundOf(scene: Obj): Node {
  const at: Span = { start: 0, end: 0, line: 1, col: 1 };
  if (!lookup(scene, 'height'))
    return fail('no-member', at, 'The scene has no output "height".', 'Write output height: Field = ... in the scene.');
  return asField(read(scene, 'height', at), at);
}
export { DiagError, diag };
