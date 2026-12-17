// Laying a population: many of one thing, one to a cell of a grid over the place its `where` can be positive in, so
// each keeps its place and its number whatever is changed elsewhere. Pure: whether the ground lets a plant stand there
// is asked later, by the scene (plantTrees), which knows the ground as drawn.
import { boxOf, evalField, type Node } from './field.ts';
import { hash3, STREAM } from './hash.ts';

/** cells of a grid: past this many a spacing is a mistake, and laying it would hang the page */
export const MOST_CELLS = 200_000;

export interface Population {
  where: Node;
  spacing: number;
  /** how far in from the edge of `where` it thins, metres */
  edge: number;
  scale: [number, number];
  number: number;
}
/** Whether laying these inputs would examine the same cells and make the same draws. */
export function samePopulation(a: Population, b: Population): boolean {
  const checked = new Map<Node, Node>();
  const sameField = (left: Node, right: Node): boolean => {
    if (left === right || checked.get(left) === right) return true;
    if (left.kind !== right.kind || left.k.length !== right.k.length || left.kids.length !== right.kids.length)
      return false;
    if (!left.k.every((v, i) => Object.is(v, right.k[i]))) return false;
    if (!left.kids.every((kid, i) => sameField(kid, right.kids[i] as Node))) return false;
    checked.set(left, right);
    return true;
  };
  return (
    Object.is(a.spacing, b.spacing) &&
    Object.is(a.edge, b.edge) &&
    Object.is(a.scale[0], b.scale[0]) &&
    Object.is(a.scale[1], b.scale[1]) &&
    (a.number | 0) === (b.number | 0) &&
    sameField(a.where, b.where)
  );
}

/** where each of it stands, its size as a share of the thing's own, and its number; or why it cannot be laid */
export function lay(
  p: Population,
): { x: number; z: number; scale: number; number: number }[] | 'boundless' | 'too many' {
  const box = boxOf(p.where);
  if (!box) return 'boundless';
  const [i0, j0, i1, j1] = box.map((v) => Math.floor(v / p.spacing)) as [number, number, number, number];
  if (i1 < i0 || j1 < j0) return []; // (its where is nowhere over 0)
  if ((i1 - i0 + 1) * (j1 - j0 + 1) > MOST_CELLS) return 'too many';
  const out: { x: number; z: number; scale: number; number: number }[] = [];
  for (let i = i0; i <= i1; i++)
    for (let j = j0; j <= j1; j++) {
      const number = hash3(hash3(p.number | 0, STREAM.POPULATION, i), STREAM.POPULATION, j) >>> 1;
      const draw = (k: number): number => hash3(number, STREAM.POPULATION, k) / 4294967296;
      const x = (i + 0.5 + 0.8 * (draw(0) - 0.5)) * p.spacing;
      const z = (j + 0.5 + 0.8 * (draw(1) - 0.5)) * p.spacing;
      if (evalField(p.where, [x, z]) <= p.edge * draw(2)) continue;
      out.push({ x, z, scale: p.scale[0] + (p.scale[1] - p.scale[0]) * draw(3), number });
    }
  return out;
}
