import type { Body, Decl, Doc, Expr, TypeRef } from './ast.ts';
import { BY_NAME, CATALOG, type Catalog, type OutputSpec, ROOT } from './catalog.ts';
import { DiagError, type Diagnostic, diag, fail, nearest, type Span } from './diagnostics.ts';
import { makeFunctions } from './functions.ts';
import { COMPASS } from './lex.ts';
import { binary, conforms, type FnValue, q, TYPE_NAMES, typeName, type Value } from './values.ts';

export interface Layer {
  body: Body;
  scope: Scope; // where the body was written
}

export class Scope {
  vars = new Map<string, () => Value>();
  parent: Scope | null;
  self: Form | null;
  constructor(parent: Scope | null, self: Form | null) {
    this.parent = parent;
    this.self = self;
  }
  lookup(name: string): (() => Value) | undefined {
    for (let s: Scope | null = this; s; s = s.parent) {
      const f = s.vars.get(name);
      if (f) return f;
    }
    return undefined;
  }
  names(): string[] {
    const out: string[] = [];
    for (let s: Scope | null = this; s; s = s.parent) out.push(...s.vars.keys());
    return out;
  }
}

interface Cell {
  label: string;
  state: 'new' | 'running' | 'done' | 'error';
  value?: Value;
  error?: DiagError;
  deps: Set<string>;
}

export interface InputDecl {
  type: TypeRef | { name: string; arg?: { name: string } | undefined };
  required: boolean;
  def?: { expr: Expr; layer: Layer } | undefined;
  nativeDefault?: ((f: Form, ev: Evaluator) => Value) | undefined;
  doc: string;
}
export interface Structure {
  inputs: Map<string, InputDecl>;
  outputs: Map<string, { type: string; arg?: string | undefined; expr?: Expr; layer?: Layer; doc: string }>;
  overrides: Map<string, { expr: Expr; layer: Layer }>;
  parts: Map<string, { expr: Expr; layer: Layer; span: Span }>;
}

let nextId = 1;

export class Form {
  id = nextId++;
  path: string | null = null;
  native: Catalog;
  layers: Layer[];
  span: Span;
  cells = new Map<string, Cell>();
  scopes = new Map<Layer, Scope>();
  struct?: Structure;
  constructor(native: Catalog, layers: Layer[], span: Span) {
    this.native = native;
    this.layers = layers;
    this.span = span;
  }
  get name(): string {
    return this.path ?? `form#${this.id}`;
  }
}

const ZERO: Span = { start: 0, end: 0, line: 1, col: 1 };
const typeText = (t: { name: string; arg?: { name: string } | undefined }) =>
  t.arg ? `${t.name}<${t.arg.name}>` : t.name;

export class Evaluator {
  diagnostics: Diagnostic[] = [];
  counts = new Map<string, number>();
  callSpan: Span = ZERO;
  top = new Scope(null, null);
  topCells = new Map<string, Cell>();
  private stack: Cell[] = [];
  private seen = new Set<string>();
  rootName = 'form';
  /** the scene's root form, once run */
  root: Form | null = null;

  constructor() {
    for (const c of [ROOT, ...CATALOG]) this.top.vars.set(c.name, () => ({ t: 'form', f: new Form(c, [], ZERO) }));
    for (const fn of makeFunctions(this)) this.top.vars.set(fn.name, () => fn);
  }

  report(d: Diagnostic) {
    const key = `${d.code}|${d.span.start}|${d.span.end}|${d.message}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.diagnostics.push(d);
  }

  // Run `fn`, recording an author's mistake as a diagnostic. Bugs are not caught.
  guard<T>(fn: () => T): T | undefined {
    try {
      return fn();
    } catch (e) {
      if (e instanceof DiagError) {
        this.report(e.diag);
        return undefined;
      }
      throw e;
    }
  }

  // ---- cells: lazy, memoised, with dependency tracking and cycle detection
  private force(cells: Map<string, Cell>, key: string, label: string, span: Span, thunk: () => Value): Value {
    let c = cells.get(key);
    if (!c) {
      c = { label, state: 'new', deps: new Set() };
      cells.set(key, c);
    }
    this.stack[this.stack.length - 1]?.deps.add(c.label);
    if (c.state === 'done') return c.value as Value;
    if (c.state === 'error') throw c.error;
    if (c.state === 'running') {
      const at = this.stack.indexOf(c);
      const chain = [...this.stack.slice(at).map((x) => x.label), c.label];
      fail(
        'cycle',
        span,
        `Circular definition: ${chain.join(' -> ')}.`,
        'Break the loop: one of these must not depend on the next.',
      );
    }
    c.state = 'running';
    this.counts.set(label, (this.counts.get(label) ?? 0) + 1);
    this.stack.push(c);
    try {
      c.value = thunk();
      c.state = 'done';
      return c.value;
    } catch (e) {
      c.state = 'error';
      if (e instanceof DiagError) c.error = e;
      throw e;
    } finally {
      this.stack.pop();
    }
  }

  // ---- the document
  run(doc: Doc): Form | null {
    let lastForm: string | null = null;
    for (const l of doc.lets) {
      if (this.top.vars.has(l.name) && !BY_NAME.has(l.name) && this.topCells.has(l.name))
        this.report(diag('duplicate-name', l.span, `"${l.name}" is already defined.`, 'Rename one of them.'));
      this.top.vars.set(l.name, () =>
        this.force(this.topCells, l.name, `let ${l.name}`, l.span, () => this.evalExpr(l.expr, this.top)),
      );
    }
    if (!doc.scene) {
      this.report(
        diag(
          'no-scene',
          doc.span,
          'The document has no final expression.',
          'End the document with the form to show, for example: v8',
        ),
      );
      return null;
    }
    const scene = doc.scene;
    const v = this.guard(() => this.evalExpr(scene, this.top));
    if (!v) return null;
    if (v.t !== 'form') {
      this.report(
        diag(
          'type-mismatch',
          scene.span,
          `The scene must be a form, found ${typeName(v)}.`,
          'End the document with a form, for example: let v8 = world { ... }  then  v8',
        ),
      );
      return null;
    }
    if (scene.k === 'name') lastForm = scene.name;
    const root = v.f.path === null ? v.f : this.clone(v.f);
    root.path = root.native.name !== 'form' ? root.native.name : (lastForm ?? 'form');
    this.rootName = root.path;
    this.root = root;
    return root;
  }

  // Force everything an instance reachable from the root has, so every mistake is reported.
  /** the world's sea level: the default of an ocean's level */
  rootSeaLevel(): Value {
    if (this.root?.native.name !== 'world')
      fail(
        'unbound-input',
        this.root?.span ?? ZERO,
        'An ocean has no level to default to: the scene is not a world.',
        'Write level = ... in the ocean, or make the scene a world with a seaLevel.',
      );
    return this.input(this.root, 'seaLevel');
  }

  validate(root: Form, doc: Doc) {
    for (const l of doc.lets) {
      this.guard(() => {
        const v = (this.top.lookup(l.name) as () => Value)();
        if (v.t === 'form' && v.f.path === null) this.structureOf(v.f);
      });
    }
    this.walk(root, (f) => {
      const st = this.guard(() => this.structureOf(f));
      if (!st) return;
      for (const n of st.inputs.keys()) this.guard(() => this.input(f, n));
      for (const n of [...st.outputs.keys()]) this.guard(() => this.output(f, n));
    });
    this.guard(() => this.checkAgainstDrawing(root));
  }

  // What the drawing reads, checked in the language: one form of a kind the drawing reads one of, one sea height, and the members nothing draws yet.
  private checkAgainstDrawing(root: Form) {
    const first = new Map<string, Form>();
    const said = new Set<string>();
    this.walk(root, (f) => {
      const c = f.native;
      if (c.single) {
        const one = first.get(c.name);
        if (!one) first.set(c.name, f);
        else
          this.report(
            diag(
              'too-many',
              f.span,
              `The scene has two ${c.name} forms ("${one.name}" and "${f.name}"): the drawing reads exactly one.`,
              `Keep one ${c.name} and remove or change the other.`,
            ),
          );
      }
      if (c.drawn === false && !said.has(c.name)) {
        said.add(c.name);
        this.report(
          diag(
            'not-drawn',
            f.span,
            `${c.name} (${f.name}) is checked but not drawn yet.`,
            'It has no effect on the picture in this version.',
          ),
        );
      }
      const st = this.structureOf(f);
      for (const [n, spec] of Object.entries(c.inputs)) {
        const ov = st.overrides.get(n);
        const key = `${c.name}.${n}`;
        if (spec.drawn === false && ov && !said.has(key)) {
          said.add(key);
          this.report(
            diag(
              'not-drawn',
              ov.expr.span,
              `${key} (written in ${f.name}) is checked but not drawn yet.`,
              'It has no effect on the picture in this version.',
            ),
          );
        }
      }
      if (c.name === 'oceanForm' && st.overrides.has('level') && root.native.name === 'world') {
        const lv = this.input(f, 'level');
        const sea = this.input(root, 'seaLevel');
        if (lv.t === 'q' && sea.t === 'q' && Math.abs(lv.v - sea.v) > 1e-9)
          this.report(
            diag(
              'sea-level-differs',
              (st.overrides.get('level') as { expr: { span: Span } }).expr.span,
              `The ocean's level (${lv.v} m) differs from the world's seaLevel (${sea.v} m).`,
              "The sea has one height: write it once as the world's seaLevel and leave the ocean's level out.",
            ),
          );
      }
    });
  }

  walk(f: Form, visit: (f: Form) => void) {
    visit(f);
    for (const p of this.partsOf(f)) this.walk(p, visit);
  }

  // ---- structure of a form: inputs, outputs, overrides, parts, from its layers
  structureOf(f: Form): Structure {
    if (f.struct) return f.struct;
    const st: Structure = { inputs: new Map(), outputs: new Map(), overrides: new Map(), parts: new Map() };
    f.struct = st;
    for (const [n, s] of Object.entries(f.native.inputs))
      st.inputs.set(n, { type: parseTypeText(s.type), required: !!s.required, nativeDefault: s.default, doc: s.doc });
    for (const [n, s] of Object.entries(f.native.outputs)) st.outputs.set(n, { ...splitType(s.type), doc: s.doc });
    const overrides: { d: Extract<Decl, { k: 'override' }>; layer: Layer }[] = [];
    for (const layer of f.layers) {
      const names = new Set<string>();
      for (const d of layer.body.decls) {
        if (d.k !== 'omit' && d.k !== 'override') {
          if (
            names.has(`${d.k === 'let' ? 'let' : 'm'}:${d.name}`) ||
            (d.k !== 'let' && names.has(`let:${d.name}`)) ||
            (d.k === 'let' && names.has(`m:${d.name}`))
          )
            this.report(
              diag('duplicate-name', d.span, `"${d.name}" is declared twice in this body.`, 'Rename or remove one.'),
            );
          names.add(`${d.k === 'let' ? 'let' : 'm'}:${d.name}`);
        }
        switch (d.k) {
          case 'input':
            this.checkTypeRef(d.type);
            st.inputs.set(d.name, {
              type: d.type,
              required: !d.default,
              def: d.default ? { expr: d.default, layer } : undefined,
              doc: '',
            });
            break;
          case 'output':
            this.checkTypeRef(d.type);
            st.outputs.set(d.name, { type: d.type.name, arg: d.type.arg?.name, expr: d.expr, layer, doc: '' });
            break;
          case 'part':
            st.parts.set(d.name, { expr: d.expr, layer, span: d.span });
            break;
          case 'omit':
            if (!st.parts.delete(d.name))
              this.report(
                diag(
                  'omit-unknown',
                  d.span,
                  `Cannot omit "${d.name}": no inherited part has that name.`,
                  `Parts here: ${[...st.parts.keys()].join(', ') || 'none'}.`,
                ),
              );
            break;
          case 'override':
            overrides.push({ d, layer });
            break;
          case 'let':
            break;
        }
      }
    }
    for (const { d, layer } of overrides) {
      if (st.inputs.has(d.name)) st.overrides.set(d.name, { expr: d.expr, layer });
      else if (st.outputs.has(d.name))
        this.report(
          diag(
            'output-override',
            d.span,
            `"${d.name}" is an output of ${f.native.name}; it cannot be set.`,
            'Outputs are read-only. Set an input, or define your own output.',
          ),
        );
      else
        this.report(
          diag(
            'unknown-input',
            d.span,
            `${f.native.name} has no input "${d.name}".`,
            `Inputs: ${[...st.inputs.keys()].join(', ') || 'none'}.${nearest(d.name, st.inputs.keys()) ? ` Did you mean "${nearest(d.name, st.inputs.keys())}"?` : ''}`,
          ),
        );
    }
    return st;
  }

  private checkTypeRef(t: TypeRef) {
    if (!TYPE_NAMES.includes(t.name))
      this.report(diag('unknown-type', t.span, `Unknown type "${t.name}".`, `Types: ${TYPE_NAMES.join(', ')}.`));
    if (t.arg) this.checkTypeRef(t.arg);
  }

  scopeFor(f: Form, layer: Layer): Scope {
    let s = f.scopes.get(layer);
    if (s) return s;
    const scope = new Scope(layer.scope, f);
    f.scopes.set(layer, scope);
    for (const d of layer.body.decls) {
      if (d.k === 'let')
        scope.vars.set(d.name, () =>
          this.force(f.cells, `let:${d.name}`, `${f.name}:let ${d.name}`, d.span, () => this.evalExpr(d.expr, scope)),
        );
    }
    for (const n of this.structureOf(f).parts.keys()) scope.vars.set(n, () => ({ t: 'form', f: this.part(f, n) }));
    s = scope;
    return s;
  }

  part(f: Form, name: string): Form {
    const p = this.structureOf(f).parts.get(name);
    if (!p) fail('no-member', f.span, `${f.name} has no part "${name}".`, 'Check the spelling.');
    const v = this.force(f.cells, `part:${name}`, `${f.name}.${name}`, p.span, () => {
      const val = this.evalExpr(p.expr, this.scopeFor(f, p.layer));
      if (val.t !== 'form')
        fail(
          'not-a-form',
          p.expr.span,
          `A part must be a form, found ${typeName(val)}.`,
          'Write part name = prototype { ... }.',
        );
      const child = val.f.path === null ? val.f : this.clone(val.f);
      child.path = `${f.name}.${name}`;
      if (f.native.accepts && !f.native.accepts.includes(child.native.name))
        this.report(
          diag(
            'part-not-accepted',
            p.span,
            `${f.native.name} does not accept a ${child.native.name} part.`,
            `It accepts: ${f.native.accepts.join(', ')}.`,
          ),
        );
      return { t: 'form', f: child };
    });
    return (v as { f: Form }).f;
  }

  partsOf(f: Form): Form[] {
    return [...this.structureOf(f).parts.keys()].map((n) => this.part(f, n));
  }

  private clone(f: Form): Form {
    return new Form(f.native, f.layers, f.span);
  }

  input(f: Form, name: string): Value {
    const st = this.structureOf(f);
    const decl = st.inputs.get(name);
    if (!decl)
      fail('no-member', f.span, `${f.name} has no input "${name}".`, `Inputs: ${[...st.inputs.keys()].join(', ')}.`);
    const label = `${f.name}.${name}`;
    return this.force(f.cells, `in:${name}`, label, f.span, () => {
      const ov = st.overrides.get(name);
      let v: Value;
      let span = f.span;
      if (ov) {
        v = this.evalExpr(ov.expr, this.scopeFor(f, ov.layer));
        span = ov.expr.span;
      } else if (decl.def) {
        v = this.evalExpr(decl.def.expr, this.scopeFor(f, decl.def.layer));
        span = decl.def.expr.span;
      } else if (decl.nativeDefault) v = decl.nativeDefault(f, this);
      else if (decl.required)
        fail(
          'unbound-input',
          f.span,
          `Input "${name}" of ${f.name} has no value.`,
          `Write ${name} = ... in the body of ${f.name}.`,
        );
      else v = { t: 'unset' };
      // an optional input a native prototype leaves unset (its default is `unset`) is not a type mistake
      if (v.t === 'unset' && decl.nativeDefault) return v;
      this.checkType(v, decl.type, span, `Input "${name}" of ${f.name}`);
      return v;
    });
  }

  output(f: Form, name: string): Value {
    const st = this.structureOf(f);
    const o = st.outputs.get(name);
    if (!o)
      fail('no-member', f.span, `${f.name} has no output "${name}".`, `Outputs: ${[...st.outputs.keys()].join(', ')}.`);
    return this.force(f.cells, `out:${name}`, `${f.name}.${name}`, o.expr?.span ?? f.span, () => {
      const v =
        o.expr && o.layer
          ? this.evalExpr(o.expr, this.scopeFor(f, o.layer))
          : (f.native.outputs[name] as OutputSpec).compute(f, this);
      this.checkType(
        v,
        { name: o.type, arg: o.arg ? { name: o.arg } : undefined },
        o.expr?.span ?? f.span,
        `Output "${name}" of ${f.name}`,
      );
      return v;
    });
  }

  member(f: Form, name: string, span: Span): Value {
    const st = this.structureOf(f);
    if (st.inputs.has(name)) return this.input(f, name);
    if (st.outputs.has(name)) return this.output(f, name);
    if (st.parts.has(name)) return { t: 'form', f: this.part(f, name) };
    const all = [...st.inputs.keys(), ...st.outputs.keys(), ...st.parts.keys()];
    const n = nearest(name, all);
    fail(
      'no-member',
      span,
      `${f.name} has no member "${name}".`,
      `Members: ${all.join(', ') || 'none'}.${n ? ` Did you mean "${n}"?` : ''}`,
    );
  }

  private checkType(v: Value, t: { name: string; arg?: { name: string } | undefined }, span: Span, what: string) {
    const bad = conforms(v, t.name, t.arg?.name);
    if (bad !== null)
      fail(
        bad.startsWith('unknown type') ? 'unknown-type' : 'type-mismatch',
        span,
        `${what} should be ${typeText(t)}, found ${bad}.`,
        `Write a ${typeText(t)} value here.`,
      );
  }

  // ---- expressions
  evalExpr(e: Expr, scope: Scope): Value {
    switch (e.k) {
      case 'num':
        return q(e.v, e.dim);
      case 'str':
        return { t: 'text', v: e.v };
      case 'bool':
        return { t: 'bool', v: e.v };
      case 'name': {
        const get = scope.lookup(e.name);
        if (get) return get();
        const i = COMPASS.indexOf(e.name);
        if (i >= 0) return q(i * 22.5, 'angle');
        const n = nearest(e.name, scope.names());
        return fail(
          'unknown-name',
          e.span,
          `"${e.name}" is not defined here.`,
          n
            ? `Did you mean "${n}"? Names are looked up in the enclosing blocks only.`
            : 'Names are looked up in the enclosing blocks only (there is no global search).',
        );
      }
      case 'self':
        if (!scope.self)
          fail(
            'no-self',
            e.span,
            'self is used outside a form.',
            'self means the form whose body this is; write it inside a { ... } body.',
          );
        return { t: 'form', f: scope.self };
      case 'polar':
        return { t: 'space', s: { kind: 'polar', bearing: e.bearing, distance: e.distance, elevation: e.elevation } };
      case 'member': {
        const o = this.evalExpr(e.obj, scope);
        if (o.t === 'form') return this.member(o.f, e.name, e.span);
        if (o.t === 'rec') {
          const v = o.fields.get(e.name);
          if (!v)
            fail(
              'no-member',
              e.span,
              `The record has no field "${e.name}".`,
              `Fields: ${[...o.fields.keys()].join(', ')}.`,
            );
          return v;
        }
        return fail(
          'no-member',
          e.span,
          `A ${typeName(o)} has no member "${e.name}".`,
          'Only forms and records have members.',
        );
      }
      case 'call': {
        const fn = this.evalExpr(e.fn, scope);
        if (fn.t !== 'fn')
          return fail(
            'bad-call',
            e.span,
            `${typeName(fn)} is not a function.`,
            'Only functions can be called with ( ).',
          );
        const args = e.args.map((a) => this.evalExpr(a, scope));
        return this.callFn(
          fn,
          args,
          e.span,
          e.args.map((a) => a.span),
        );
      }
      case 'index': {
        const o = this.evalExpr(e.obj, scope);
        const i = this.evalExpr(e.index, scope);
        if (o.t !== 'list')
          fail(
            'type-mismatch',
            e.obj.span,
            `Only lists can be indexed, found ${typeName(o)}.`,
            'Index a list: items[0].',
          );
        if (i.t !== 'q' || i.dim !== 'none' || !Number.isInteger(i.v) || i.v < 0 || i.v >= o.items.length)
          fail(
            'bad-index',
            e.index.span,
            `Index must be a whole number from 0 to ${o.items.length - 1}.`,
            'Lists start at 0.',
          );
        return o.items[i.v] as Value;
      }
      case 'unary': {
        const a = this.evalExpr(e.arg, scope);
        if (e.op === '-') {
          if (a.t === 'q') return q(-a.v, a.dim);
          if (a.t === 'sym' && (a.ty === 'length' || a.ty === 'number')) return a;
          fail('type-mismatch', e.span, `Cannot negate ${typeName(a)}.`, 'Negate a number or quantity.');
        }
        if (a.t === 'bool') return { t: 'bool', v: !a.v };
        if (a.t === 'sym' && a.ty === 'bool') return a;
        return fail(
          'type-mismatch',
          e.span,
          `"!" needs true or false, found ${typeName(a)}.`,
          'Negate a comparison or contains(...).',
        );
      }
      case 'binary': {
        const r = binary(e.op, this.evalExpr(e.l, scope), this.evalExpr(e.r, scope));
        if ('error' in r) fail(r.error, e.span, r.message, r.help);
        return r.value;
      }
      case 'range': {
        const lo = this.evalExpr(e.lo, scope);
        const hi = this.evalExpr(e.hi, scope);
        if (lo.t !== 'q' || hi.t !== 'q')
          fail('bad-range', e.span, 'A range needs numbers or quantities at both ends.', 'Write 10m..15m.');
        if (lo.dim !== hi.dim)
          fail(
            'bad-range',
            e.span,
            `The ends of a range differ: ${lo.dim} and ${hi.dim}.`,
            'Give both ends the same unit.',
          );
        if (lo.v > hi.v) fail('bad-range', e.span, 'The range runs backwards.', 'Write the smaller end first.');
        return { t: 'range', lo, hi };
      }
      case 'lambda':
        return { t: 'fn', name: 'lambda', params: e.params, body: e.body, scope };
      case 'list':
        return { t: 'list', items: e.items.map((i) => this.evalExpr(i, scope)) };
      case 'record': {
        const fields = new Map<string, Value>();
        for (const f of e.fields) {
          if (fields.has(f.name)) fail('duplicate-name', f.span, `Field "${f.name}" appears twice.`, 'Remove one.');
          fields.set(f.name, this.evalExpr(f.value, scope));
        }
        return { t: 'rec', fields };
      }
      case 'derive': {
        const base = this.evalExpr(e.base, scope);
        if (base.t !== 'form')
          fail(
            'not-a-form',
            e.base.span,
            `A { ... } body can only follow a form, found ${typeName(base)}.`,
            'Write prototype { ... }, for example world { ... } or form { ... }.',
          );
        return { t: 'form', f: new Form(base.f.native, [...base.f.layers, { body: e.body, scope }], e.span) };
      }
    }
  }

  /**
   * The limits a predicate sets: each comparison `f(..) > bound` (or >=) of a named function against a length, with the bound evaluated
   * in the predicate's own scope (so it may be a name or a sum, not only a literal), the predicate's parameters standing as symbolic points.
   */
  limitsOf(fn: FnValue, span: Span): { fn: string; bound: number }[] {
    if (!fn.body || !fn.scope) throw new Error('internal: a limit was asked of a native function');
    const s = new Scope(fn.scope, fn.scope.self);
    for (const p of fn.params) s.vars.set(p, () => ({ t: 'sym', ty: 'point', desc: p }));
    const out: { fn: string; bound: number }[] = [];
    const walk = (e: Expr) => {
      if (e.k !== 'binary') return;
      if ((e.op === '>' || e.op === '>=') && e.l.k === 'call' && e.l.fn.k === 'name') {
        const b = this.evalExpr(e.r, s);
        if (b.t !== 'q' || b.dim !== 'length')
          fail(
            'type-mismatch',
            span,
            `The limit of ${e.l.fn.name} should be a length, found ${typeName(b)}.`,
            `${e.l.fn.name}(..) > 2m`,
          );
        out.push({ fn: e.l.fn.name, bound: b.v });
      }
      walk(e.l);
      walk(e.r);
    };
    walk(fn.body);
    return out;
  }
  callFn(fn: FnValue, args: Value[], span: Span, argSpans: Span[] = []): Value {
    this.callSpan = span;
    if (fn.native) {
      const types = fn.types ?? [];
      if (fn.rest ? args.length < types.length : args.length !== types.length)
        fail(
          'bad-call',
          span,
          `${fn.name} takes ${types.length}${fn.rest ? ' or more' : ''} arguments, found ${args.length}.`,
          `${fn.name}(${types.join(', ')})`,
        );
      args.forEach((a, i) => {
        const t = types[Math.min(i, types.length - 1)] as string;
        const bad = conforms(a as Value, t);
        if (bad !== null)
          fail(
            'type-mismatch',
            argSpans[i] ?? span,
            `Argument ${i + 1} of ${fn.name} should be ${t}, found ${bad}.`,
            `${fn.name}(${types.join(', ')})`,
          );
      });
      return fn.native(args);
    }
    if (args.length !== fn.params.length)
      fail(
        'bad-call',
        span,
        `This function takes ${fn.params.length} arguments, found ${args.length}.`,
        `(${fn.params.join(', ')}) => ...`,
      );
    const body = fn.body as Expr;
    const s = new Scope(fn.scope as Scope, (fn.scope as Scope).self);
    for (const [i, p] of fn.params.entries()) s.vars.set(p, () => args[i] as Value);
    return this.evalExpr(body, s);
  }
}

function splitType(t: string): { type: string; arg?: string } {
  const m = /^(\w+)<(\w+)>$/.exec(t);
  return m ? { type: m[1] as string, arg: m[2] as string } : { type: t };
}
function parseTypeText(t: string): { name: string; arg?: { name: string } | undefined } {
  const s = splitType(t);
  return { name: s.type, arg: s.arg ? { name: s.arg } : undefined };
}
