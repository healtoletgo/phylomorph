// Where a move comes from and what it goes through, in words under the name of where it goes.
import { element, iconOf } from './messages.ts';

export interface Ends {
  /** null before the body has gone anywhere */
  first: string | null;
  /** the poses that it goes through, or null while the way is still being chosen */
  by: readonly string[] | null;
  /** when it is in each of those, as shares of the whole; null for several ways, which mark their own (sides.ts) */
  passes: readonly number[] | null;
}
/** a mark on the slider for each pose that is gone through */
export function markPasses(passes: readonly number[]): void {
  element('passes').replaceChildren(
    ...passes.map((share) => {
      const mark = document.createElement('i');
      mark.style.setProperty('--at', String(share));
      return mark;
    }),
  );
}
export function showEnds({ first, by, passes }: Ends): void {
  element('first').hidden = first === null;
  element('back').hidden = first === null;
  iconOf(element('back'), 'before', `Back to ${first}`);
  if (passes) markPasses(passes);
  element('first-name').textContent = first ?? '';
  element('by').textContent =
    first === null
      ? 'Pick a pose from the library, or press the die.'
      : !by
        ? ', choosing the way…'
        : by.length
          ? `, by way of ${by.join(', then ')}`
          : '';
}
/** whether the body first finishes the move before: what the next one goes by is of no use until then */
export function sayFinishing(now: boolean): void {
  element('from').textContent = now ? 'Finishing the move to ' : 'From ';
  element('by').hidden = now;
}
