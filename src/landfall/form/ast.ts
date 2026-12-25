import type { Span } from './diagnostics.ts';

export type Dim = 'length' | 'angle' | 'speed' | 'time' | 'none';

export interface Interval {
  lo: number;
  hi: number;
}

export type Expr =
  | { k: 'num'; v: number; dim: Dim; span: Span }
  | { k: 'str'; v: string; span: Span }
  | { k: 'bool'; v: boolean; span: Span }
  | { k: 'name'; name: string; span: Span }
  | { k: 'self'; span: Span }
  | {
      k: 'polar';
      bearing: Interval | null;
      distance: Interval | null;
      elevation: Interval | null | undefined;
      span: Span;
    }
  | { k: 'member'; obj: Expr; name: string; span: Span }
  | { k: 'call'; fn: Expr; args: Expr[]; span: Span }
  | { k: 'index'; obj: Expr; index: Expr; span: Span }
  | { k: 'unary'; op: '-' | '!'; arg: Expr; span: Span }
  | { k: 'binary'; op: string; l: Expr; r: Expr; span: Span }
  | { k: 'if'; test: Expr; yes: Expr; no: Expr; span: Span }
  | { k: 'range'; lo: Expr; hi: Expr; span: Span }
  | { k: 'lambda'; params: string[]; body: Expr; span: Span }
  | { k: 'list'; items: Expr[]; span: Span }
  | { k: 'record'; fields: { name: string; value: Expr; span: Span }[]; span: Span }
  | { k: 'derive'; base: Expr; body: Body; span: Span };

export interface TypeRef {
  name: string;
  arg?: TypeRef | undefined;
  span: Span;
}

export type Decl =
  | { k: 'input'; name: string; type: TypeRef; default?: Expr | undefined; span: Span }
  | { k: 'output'; name: string; type: TypeRef; expr: Expr; span: Span }
  | { k: 'part'; name: string; expr: Expr; span: Span }
  | { k: 'let'; name: string; expr: Expr; span: Span }
  | { k: 'override'; name: string; expr: Expr; span: Span }
  | { k: 'omit'; name: string; span: Span };

export interface Body {
  decls: Decl[];
  span: Span;
}

export interface Doc {
  lets: { name: string; expr: Expr; span: Span }[];
  scene: Expr | null;
  span: Span;
}
