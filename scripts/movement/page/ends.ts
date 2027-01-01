// Where a move comes from and what it goes through, in words under the name of where it goes.
import { element } from './messages.ts';

export interface Ends {
  /** null before the body has gone anywhere */
  first: string | null;
  /** the poses that it goes through, or null while the way is still being chosen */
  by: readonly string[] | null;
}
/** @param compared whether several ways are: the title names both ends then */
export function showEnds({ first, by }: Ends, compared: boolean): void {
  element('first').hidden = first === null || compared;
  element('back').hidden = first === null;
  element('first-name').textContent = first ?? '';
  // (until something has moved there is nothing to play)
  element('bar').classList.toggle('waiting', first === null);
  element('by').textContent =
    first === null
      ? 'Pick another pose in the list, and the body goes to it.'
      : !by
        ? ', choosing the way…'
        : by.length
          ? `${compared ? 'By' : ', by'} way of ${by.join(', then ')}`
          : '';
}
/** whether the body first finishes the move before: what the next one goes by is of no use until then */
export function sayFinishing(now: boolean): void {
  element('from').textContent = now ? 'Finishing the move to ' : 'From ';
  element('by').hidden = now;
}
