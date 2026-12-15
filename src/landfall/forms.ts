// The scene's parts, as the Forms pane lists them: the evaluated tree (objects with parts),
// each with what its text writes on it. The tree and the values are the
// evaluator's (form/eval.ts); the kind and the written lines are read from the scene's parse,
// since an object remembers its layers and not their names.
import type { Body, Decl, Expr, Interval } from './form/ast.ts';
import { type Obj, objParts, read } from './form/eval.ts';
import { parse } from './form/parse.ts';

/**
 * a written point: a move handle on a part whose `where` is written, a knot on each written point of a course.
 * `x` east, `z` south (the world's), `span` the literal in the text
 */
export interface Handle {
  kind: 'move' | 'knot';
  x: number;
  z: number;
  span: { start: number; end: number };
  /** the third part as written, kept when the literal is printed again (a pin's height) */
  elevation: Interval | null | undefined;
}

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
  handles: Handle[];
}

const AT = { start: 0, end: 0, line: 1, col: 1 };
const bodyOf = (e: Expr): { kind: string; body: Body | null } =>
  e.k === 'derive'
    ? { kind: e.base.k === 'name' ? e.base.name : '', body: e.body }
    : { kind: e.k === 'name' ? e.name : '', body: null };

const RAD = Math.PI / 180;
/** the handle of one polar literal, if it is a single place (not a range or `*`) */
function pointOf(e: Expr, kind: Handle['kind']): Handle | null {
  if (e.k !== 'polar' || !e.bearing || !e.distance) return null;
  if (e.bearing.lo !== e.bearing.hi || e.distance.lo !== e.distance.hi) return null;
  const b = e.bearing.lo * RAD;
  const d = e.distance.lo;
  return {
    kind,
    x: d * Math.sin(b),
    z: -d * Math.cos(b),
    span: { start: e.span.start, end: e.span.end },
    elevation: e.elevation,
  };
}
/**
 * the handles a body writes on its own part: its `where`, and the points of its `course([...])` (each a place,
 * or a record that writes a `where`)
 */
function handlesOf(body: Body | null): Handle[] {
  const out: Handle[] = [];
  for (const d of body?.decls ?? []) {
    if (d.k !== 'override') continue;
    if (d.name === 'where') {
      const h = pointOf(d.expr, 'move');
      if (h) out.push(h);
    } else if (d.name === 'course' && d.expr.k === 'call' && d.expr.args[0]?.k === 'list') {
      for (const item of d.expr.args[0].items) {
        const at = item.k === 'record' ? item.fields.find((f) => f.name === 'where')?.value : item;
        const h = at ? pointOf(at, 'knot') : null;
        if (h) out.push(h);
      }
    }
  }
  return out;
}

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
      out.push({ path, name, kind, depth, obj: v, written, handles: handlesOf(body) });
      walk(v, body?.decls ?? [], `${path}.`, depth + 1);
    }
  };
  const root = doc.scene ? bodyOf(doc.scene).body : null;
  walk(scene, root?.decls ?? [], '', 0);
  return out;
}
