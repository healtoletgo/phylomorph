// What the estuary says that Arising doesn't draw: refused by the build and by `npm run vision -- --try`, at its line.
import { undrawn } from '../src/arising/drawn.ts';
import type { Obj } from '../src/language/eval.ts';

/** What the scene keeps for later: said each time it is compiled, and not refused. They are the meadow's two dreamed
 * patches, which only Bedrock drew. */
const LATER = ['meadow.of.damping', 'meadow.of.lean'];

/** `notes`: what waits to be drawn; `refused`: the rest that isn't drawn, with what to write. Asked when all that is
 * drawn has been read. */
export function undrawnIn(scene: Obj): { notes: string[]; refused: string[] } {
  const [notes, refused]: [string[], string[]] = [[], []];
  for (const { path, line, col, problem, help } of undrawn(scene)) {
    if (LATER.includes(path)) notes.push(`${line}:${col} ${path} is not drawn yet.`);
    else refused.push(`${line}:${col} ${problem}\n  ${help}`);
  }
  return { notes, refused };
}
