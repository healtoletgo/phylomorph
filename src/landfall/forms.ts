// The scene's parts, as the Forms pane lists them: the evaluated tree (objects with parts), each with what its text writes on it. The tree and the values are the
// evaluator's (form/eval.ts); the kind and the written lines are read from the scene's parse, since an object remembers its layers and not their names.
import type { Body, Decl, Expr } from './form/ast.ts';
import { type Obj, objParts, read } from './form/eval.ts';
import { parse } from './form/parse.ts';

export interface Part {
  /** dotted names from the scene: `ground.alpine.summit` */
  path: string;
  name: string;
  /** the form it is made from, as written (`pin`, `rock`), or '' for what the library gives it */
  kind: string;
  depth: number;
  obj: Obj;
  /** what its text writes on it, one line each */
  written: string[];
}

const AT = { start: 0, end: 0, line: 1, col: 1 };
const bodyOf = (e: Expr): { kind: string; body: Body | null } =>
  e.k === 'derive'
    ? { kind: e.base.k === 'name' ? e.base.name : '', body: e.body }
    : { kind: e.k === 'name' ? e.name : '', body: null };

/** the parts of an evaluated scene, depth first, in the order written */
export function partsOf(source: string, scene: Obj): Part[] {
  const doc = parse(source);
  const out: Part[] = [];
  const walk = (o: Obj, decls: Decl[], prefix: string, depth: number): void => {
    for (const name of objParts(o)) {
      const v = read(o, name, AT);
      if (v.t !== 'obj') continue; // a part that is not a form (a list) is read by its form
      const d = decls.find((x) => x.k === 'part' && x.name === name);
      const { kind, body } = d && d.k === 'part' ? bodyOf(d.expr) : { kind: '', body: null };
      const written = (body?.decls ?? [])
        .filter((x) => x.k !== 'part')
        .map((x) => source.slice(x.span.start, x.span.end).replace(/\s+/g, ' ').trim());
      const path = `${prefix}${name}`;
      out.push({ path, name, kind, depth, obj: v, written });
      walk(v, body?.decls ?? [], `${path}.`, depth + 1);
    }
  };
  const root = doc.scene ? bodyOf(doc.scene).body : null;
  walk(scene, root?.decls ?? [], '', 0);
  return out;
}
