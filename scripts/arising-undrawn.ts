// What the estuary says that Arising doesn't draw: refused by the build and by `npm run vision -- --try`, at its line.
import { undrawn } from '../src/arising/drawn.ts';
import type { Obj } from '../src/landfall/form/eval.ts';

/** What only another page draws, built from the same scene: said each time the scene is compiled, and not refused. */
const ELSEWHERE: Record<string, string> = {
  'meadow.damping': 'Bedrock',
  'meadow.lean': 'Bedrock',
};

/** `notes`: what is drawn elsewhere; `refused`: what is drawn nowhere, with what to write. Asked when all that is drawn
 * has been read. */
export function undrawnIn(scene: Obj): { notes: string[]; refused: string[] } {
  const [notes, refused]: [string[], string[]] = [[], []];
  for (const { path, line, col, problem, help } of undrawn(scene)) {
    const where = ELSEWHERE[path];
    if (where) notes.push(`${line}:${col} ${path} is drawn by ${where}, and not here.`);
    else refused.push(`${line}:${col} ${problem}\n  ${help}`);
  }
  return { notes, refused };
}
