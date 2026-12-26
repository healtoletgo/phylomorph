import type { Body, Decl, Doc, Expr, TypeRef } from './ast.ts';
import { fail, type Span } from './diagnostics.ts';
import { lex, type Tok } from './lex.ts';

const BIN: Record<string, number> = {
  '&&': 2,
  '<': 4,
  '<=': 4,
  '>': 4,
  '>=': 4,
  '..': 5,
  '+': 6,
  '-': 6,
  '*': 7,
  '/': 7,
};
const NOT_YET = ['||', '==', '!='];
const KEYWORDS = ['let', 'input', 'output', 'part', 'omit', 'if', 'then', 'else'];

const join = (a: Span, b: Span): Span => ({ ...a, end: b.end });

export function parse(src: string): Doc {
  return new Parser(lex(src)).document();
}

class Parser {
  toks: Tok[];
  i = 0;
  constructor(toks: Tok[]) {
    this.toks = toks;
  }
  get tok(): Tok {
    return this.toks[this.i] as Tok;
  }
  peek(n = 1): Tok {
    return this.toks[Math.min(this.i + n, this.toks.length - 1)] as Tok;
  }
  isOp(v: string, t: Tok = this.tok): boolean {
    return t.k === 'op' && t.v === v;
  }
  isName(v: string, t: Tok = this.tok): boolean {
    return t.k === 'name' && t.v === v;
  }
  describe(t: Tok): string {
    return t.k === 'eof' ? 'the end' : t.k === 'nl' ? 'a new line' : t.k === 'op' || t.k === 'name' ? `"${t.v}"` : t.k;
  }
  expect(v: string, why: string): Tok {
    const t = this.tok;
    if (!this.isOp(v))
      fail('syntax-error', t.span, `Expected "${v}" ${why}, found ${this.describe(t)}.`, `Write "${v}" here.`);
    this.i++;
    return t;
  }
  atEof(): boolean {
    return this.tok.k === 'eof';
  }
  skipNl() {
    while (this.tok.k === 'nl') this.i++;
  }
  skipSeps() {
    while (this.tok.k === 'nl' || this.isOp(';')) this.i++;
  }
  name(what: string): { v: string; span: Span } {
    const t = this.tok;
    if (t.k !== 'name')
      fail('syntax-error', t.span, `Expected ${what}, found ${this.describe(t)}.`, 'Write a name here.');
    this.i++;
    return { v: t.v, span: t.span };
  }

  document(): Doc {
    const lets: Doc['lets'] = [];
    this.skipSeps();
    const start = this.tok.span;
    while (this.isName('let')) {
      const s = this.tok.span;
      this.i++;
      const n = this.name('a name after let');
      this.expect('=', 'after the name');
      this.skipNl();
      const expr = this.expr(0);
      lets.push({ name: n.v, expr, span: join(s, expr.span) });
      this.skipSeps();
    }
    let scene: Expr | null = null;
    if (this.tok.k !== 'eof') {
      scene = this.expr(0);
      this.skipSeps();
      if (!this.atEof())
        fail(
          'syntax-error',
          this.tok.span,
          `Unexpected ${this.describe(this.tok)} after the scene.`,
          'A document is lets, then one final expression.',
        );
    }
    return { lets, scene, span: start };
  }

  type(): TypeRef {
    const n = this.name('a type');
    let arg: TypeRef | undefined;
    if (this.isOp('<')) {
      this.i++;
      arg = this.type();
      this.expect('>', 'to close the type');
    }
    return { name: n.v, arg, span: n.span };
  }

  /** whether nothing is left to read */
  ended(): boolean {
    return this.tok.k === 'eof';
  }
  body(): Body {
    const open = this.expect('{', 'to open the body');
    const decls: Decl[] = [];
    this.skipSeps();
    while (!this.isOp('}')) {
      if (this.tok.k === 'eof') fail('syntax-error', open.span, 'This "{" is never closed.', 'Add a "}".');
      decls.push(this.decl());
      // (one that ends here was never closed, which is told at the top)
      if (!this.isOp('}') && this.tok.k !== 'nl' && !this.ended() && !this.isOp(';'))
        fail(
          'syntax-error',
          this.tok.span,
          `Expected a new line or ";" after the declaration, found ${this.describe(this.tok)}.`,
          'End each declaration with a new line or ";".',
        );
      this.skipSeps();
    }
    const close = this.tok;
    this.i++;
    return { decls, span: join(open.span, close.span) };
  }

  decl(): Decl {
    const t = this.tok;
    if (t.k !== 'name')
      fail(
        'syntax-error',
        t.span,
        `Expected a declaration, found ${this.describe(t)}.`,
        'Declarations are input, output, part, let, omit, or name = value.',
      );
    const s = t.span;
    if (t.v === 'input') {
      this.i++;
      const n = this.name('an input name');
      this.expect(':', 'before the type');
      const type = this.type();
      let def: Expr | undefined;
      if (this.isOp('=')) {
        this.i++;
        this.skipNl();
        def = this.expr(0);
      }
      return { k: 'input', name: n.v, type, default: def, span: s };
    }
    if (t.v === 'output') {
      this.i++;
      const n = this.name('an output name');
      this.expect(':', 'before the type');
      const type = this.type();
      this.expect('=', 'before the value');
      this.skipNl();
      return { k: 'output', name: n.v, type, expr: this.expr(0), span: s };
    }
    if (t.v === 'part' || t.v === 'let') {
      this.i++;
      const n = this.name(`a name after ${t.v}`);
      this.expect('=', 'after the name');
      this.skipNl();
      return { k: t.v, name: n.v, expr: this.expr(0), span: join(s, n.span) } as Decl;
    }
    if (t.v === 'omit') {
      this.i++;
      const n = this.name('a part name after omit');
      return { k: 'omit', name: n.v, span: join(s, n.span) };
    }
    this.i++;
    this.expect('=', `after "${t.v}" (an override is name = value)`);
    this.skipNl();
    return { k: 'override', name: t.v, expr: this.expr(0), span: s };
  }

  isLambdaAhead(): string[] | null {
    const t = this.tok;
    if (t.k === 'name' && this.isOp('=>', this.peek())) return [t.v];
    if (this.isOp('(')) {
      const names: string[] = [];
      let j = 1;
      for (;;) {
        const a = this.peek(j);
        if (a.k !== 'name') return null;
        names.push(a.v);
        const b = this.peek(j + 1);
        if (this.isOp(',', b)) {
          j += 2;
          continue;
        }
        if (this.isOp(')', b) && this.isOp('=>', this.peek(j + 2))) return names;
        return null;
      }
    }
    return null;
  }

  expr(min: number): Expr {
    const params = this.isLambdaAhead();
    if (params) {
      const s = this.tok.span;
      while (!this.isOp('=>')) this.i++;
      this.i++;
      this.skipNl();
      const body = this.expr(0);
      return { k: 'lambda', params, body, span: join(s, body.span) };
    }
    let l = this.unary();
    for (;;) {
      const t = this.tok;
      if (t.k !== 'op') break;
      if (NOT_YET.includes(t.v))
        fail(
          'not-yet',
          t.span,
          `"${t.v}" is not in this version of the language.`,
          'Use && and ! and the comparisons < <= > >=.',
        );
      const p = BIN[t.v];
      if (p === undefined || p < min) break;
      this.i++;
      this.skipNl();
      const r = this.expr(p + 1);
      l =
        t.v === '..'
          ? { k: 'range', lo: l, hi: r, span: join(l.span, r.span) }
          : { k: 'binary', op: t.v, l, r, span: join(l.span, r.span) };
    }
    return l;
  }

  unary(): Expr {
    const t = this.tok;
    if (t.k === 'op' && (t.v === '-' || t.v === '!')) {
      this.i++;
      const arg = this.unary();
      return { k: 'unary', op: t.v, arg, span: join(t.span, arg.span) };
    }
    return this.postfix();
  }

  postfix(): Expr {
    let e = this.primary();
    for (;;) {
      const t = this.tok;
      if (this.isOp('.')) {
        this.i++;
        const n = this.name('a member name after .');
        e = { k: 'member', obj: e, name: n.v, span: join(e.span, n.span) };
      } else if (this.isOp('(')) {
        this.i++;
        const args: Expr[] = [];
        while (!this.isOp(')')) {
          args.push(this.expr(0));
          if (this.isOp(',')) this.i++;
          else break;
        }
        const c = this.expect(')', 'to close the call');
        e = { k: 'call', fn: e, args, span: join(e.span, c.span) };
      } else if (this.isOp('[')) {
        this.i++;
        const index = this.expr(0);
        const c = this.expect(']', 'to close the index');
        e = { k: 'index', obj: e, index, span: join(e.span, c.span) };
      } else if (this.isOp('{')) {
        const body = this.body();
        e = { k: 'derive', base: e, body, span: join(e.span, body.span) };
      } else {
        void t;
        return e;
      }
    }
  }

  /** if a then b else c: only the side it takes is worked out */
  choice(): Expr {
    const s = this.tok.span;
    const side = (word: string): Expr => {
      this.skipNl();
      const t = this.tok;
      if (t.k !== 'name' || t.v !== word)
        fail('syntax-error', t.span, `Expected "${word}", found ${this.describe(t)}.`, 'Write if a then b else c.');
      this.i++;
      this.skipNl();
      return this.expr(0);
    };
    const [test, yes, no] = [side('if'), side('then'), side('else')];
    return { k: 'if', test, yes, no, span: join(s, no.span) };
  }

  primary(): Expr {
    const t = this.tok;
    switch (t.k) {
      case 'num':
        this.i++;
        return { k: 'num', v: t.v, dim: t.dim, span: t.span };
      case 'str':
        this.i++;
        return { k: 'str', v: t.v, span: t.span };
      case 'polar':
        this.i++;
        return { k: 'polar', bearing: t.bearing, distance: t.distance, elevation: t.elevation, span: t.span };
      case 'name': {
        if (KEYWORDS.includes(t.v)) {
          if (t.v === 'if') return this.choice();
          fail('syntax-error', t.span, `"${t.v}" is a keyword and cannot be used as a value.`, 'Pick another name.');
        }
        this.i++;
        if (t.v === 'true' || t.v === 'false') return { k: 'bool', v: t.v === 'true', span: t.span };
        if (t.v === 'self') return { k: 'self', span: t.span };
        return { k: 'name', name: t.v, span: t.span };
      }
      case 'op': {
        if (t.v === '(') {
          this.i++;
          const e = this.expr(0);
          this.expect(')', 'to close the parenthesis');
          return e;
        }
        if (t.v === '[') {
          this.i++;
          const items: Expr[] = [];
          while (!this.isOp(']')) {
            items.push(this.expr(0));
            if (this.isOp(',')) this.i++;
            else break;
          }
          const c = this.expect(']', 'to close the list');
          return { k: 'list', items, span: join(t.span, c.span) };
        }
        if (t.v === '{') {
          this.i++;
          const fields: { name: string; value: Expr; span: Span }[] = [];
          this.skipSeps();
          while (!this.isOp('}')) {
            const n = this.name('a field name');
            this.expect('=', 'after the field name');
            const value = this.expr(0);
            fields.push({ name: n.v, value, span: n.span });
            if (!this.isOp('}') && this.tok.k !== 'nl' && !this.isOp(';'))
              fail(
                'syntax-error',
                this.tok.span,
                `Expected ";" or "}" after the field, found ${this.describe(this.tok)}.`,
                'End each field with ";".',
              );
            this.skipSeps();
          }
          const c = this.tok;
          this.i++;
          return { k: 'record', fields, span: join(t.span, c.span) };
        }
        break;
      }
      case 'nl':
      case 'eof':
        break;
    }
    fail(
      'syntax-error',
      t.span,
      `Expected a value, found ${this.describe(t)}.`,
      'Write a number, name, @polar literal, list or call here.',
    );
  }
}
