// The public face of Form Language 0.2 (stage 1): check(source) -> { forms?, diagnostics }.

import type { Expr } from './ast.ts';
import type { Span } from './diagnostics.ts';
import { DiagError, type Diagnostic, formatDiagnostic, REGISTRY } from './diagnostics.ts';
import { Evaluator, type Form } from './eval.ts';
import { parse } from './parse.ts';
import type { FnValue, Value } from './values.ts';

export type { Doc, Expr } from './ast.ts';
export { BY_NAME, CATALOG, type Catalog, type InputSpec, type OutputSpec, ROOT } from './catalog.ts';
export { pointOf } from './functions.ts';
export { edit, type PolarLiteral, printPolar } from './print.ts';
export type { Anchor, Section, SpaceNode, Value } from './values.ts';
export { show } from './values.ts';
export type { Form };
export { type Diagnostic, formatDiagnostic, REGISTRY };

export interface Result<T> {
  value?: T;
  diagnostics: Diagnostic[];
}

// The checked scene: walk its parts and ask a form's members, lazily.
export class Forms {
  root: Form;
  private ev: Evaluator;
  constructor(root: Form, ev: Evaluator) {
    this.root = root;
    this.ev = ev;
  }
  /** Every form in the tree, root first, parts in declaration order. */
  walk(visit: (f: Form, path: string) => void) {
    this.ev.walk(this.root, (f) => visit(f, f.name));
  }
  find(path: string): Form | undefined {
    let found: Form | undefined;
    this.walk((f, p) => {
      if (p === path) found = f;
    });
    return found;
  }
  parts(f: Form): Form[] {
    return this.ev.partsOf(f);
  }
  /** The catalog prototype a form derives from ("weatheredRock", "form" for scene-defined roots). */
  kind(f: Form): string {
    return f.native.name;
  }
  /** An input, output or part of a form, evaluated on demand and remembered. */
  get(f: Form, name: string): Result<Value> {
    try {
      return { value: this.ev.member(f, name, f.span), diagnostics: [] };
    } catch (e) {
      if (e instanceof DiagError) return { diagnostics: [e.diag] };
      throw e;
    }
  }
  /** Names of a form's inputs (with where each value comes from), outputs and parts. */
  describe(f: Form) {
    const st = this.ev.structureOf(f);
    return {
      inputs: [...st.inputs.entries()].map(([name, d]) => ({
        name,
        type: d.type.arg ? `${d.type.name}<${d.type.arg.name}>` : d.type.name,
        source: st.overrides.has(name) ? 'written' : d.def || d.nativeDefault ? 'default' : 'unbound',
      })),
      outputs: [...st.outputs.keys()],
      parts: [...st.parts.keys()],
    };
  }
  /**
   * The literal an input's value was written as, with its span, so an edit can replace it. `owner` says
   * whether this form's own body wrote it or an inherited body did. When the value is written as a call
   * with exactly one polar literal among its arguments (`atDatum(@S/5m/0m, seaHeight)`), that literal is
   * given and `through` names the call. Otherwise `{none: reason}`: a default, a reference, an expression.
   */
  written(f: Form, input: string): Written {
    const st = this.ev.structureOf(f);
    const decl = st.inputs.get(input);
    if (!decl) return { none: `${f.name} has no input "${input}".` };
    const ov = st.overrides.get(input);
    if (!ov) return { none: decl.def || decl.nativeDefault ? 'it is a default, not written here' : 'it has no value' };
    const owner = f.layers[f.layers.length - 1] === ov.layer ? 'own' : 'inherited';
    return literalOf(ov.expr, owner);
  }
  /** The limits a filter's predicate sets (`inlandDistance(c, p) > 2m`): the function and the evaluated length. */
  limits(pred: FnValue, span: Span): { fn: string; bound: number }[] {
    return this.ev.limitsOf(pred, span);
  }
  /** The labels of the members this member read when it was evaluated. */
  dependencies(f: Form, name: string): string[] {
    const c = f.cells.get(`out:${name}`) ?? f.cells.get(`in:${name}`);
    return c ? [...c.deps] : [];
  }
  /** How many times each member was evaluated (label -> count). */
  evaluations(): Map<string, number> {
    return this.ev.counts;
  }
}

/** Where an input's value was written: the literal's span and kind, and whether this form wrote it or inherited it. */
export type Written =
  | { span: Span; literal: 'num' | 'str' | 'bool' | 'polar'; owner: 'own' | 'inherited'; through?: string }
  | { none: string };

function literalOf(e: Expr, owner: 'own' | 'inherited'): Written {
  switch (e.k) {
    case 'num':
    case 'str':
    case 'bool':
    case 'polar':
      return { span: e.span, literal: e.k, owner };
    case 'call': {
      const polars = e.args.filter((a) => a.k === 'polar');
      const fn = e.fn.k === 'name' ? e.fn.name : 'a function';
      const one = polars[0];
      if (polars.length === 1 && one) return { span: one.span, literal: 'polar', owner, through: fn };
      return { none: `computed by a call to ${fn}` };
    }
    case 'name':
      return { none: `a reference to ${e.name}` };
    case 'self':
    case 'member':
    case 'index':
    case 'unary':
    case 'binary':
    case 'range':
    case 'lambda':
    case 'list':
    case 'record':
    case 'derive':
      return { none: `computed by ${e.k === 'binary' ? `an expression (${e.op})` : `a ${e.k}`}` };
    default: {
      const k: never = e;
      throw new Error(`written: unknown expression shape ${JSON.stringify((k as { k?: string }).k)}.`);
    }
  }
}

export interface CheckResult {
  forms?: Forms | undefined;
  diagnostics: Diagnostic[];
}

/**
 * Parse and check a scene. With `eager` (the default) every member reachable from the root is
 * evaluated, so every mistake is reported; with eager false nothing is evaluated until asked.
 */
export function check(source: string, options: { eager?: boolean } = {}): CheckResult {
  const eager = options.eager ?? true;
  const ev = new Evaluator();
  try {
    const doc = parse(source);
    const root = ev.run(doc);
    if (!root) return { diagnostics: sorted(ev.diagnostics) };
    if (eager) ev.validate(root, doc);
    else ev.guard(() => ev.structureOf(root));
    return { forms: ev.diagnostics.length ? undefined : new Forms(root, ev), diagnostics: sorted(ev.diagnostics) };
  } catch (e) {
    if (e instanceof DiagError) return { diagnostics: sorted([...ev.diagnostics, e.diag]) };
    throw new Error(`Form Language checker failed on an unexpected error: ${(e as Error).message}`, { cause: e });
  }
}

const sorted = (d: Diagnostic[]) => [...d].sort((a, b) => a.span.start - b.span.start);
