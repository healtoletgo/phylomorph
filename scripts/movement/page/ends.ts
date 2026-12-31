// The two ends of a move, under the stage: a still of the body in each of the two poses, with its name.
import { type Body, fk, type Pose } from '../../../src/arising/body.ts';
import type { Timed } from './clocking.ts';
import type { Stage } from './gl.ts';
import { element } from './messages.ts';

export interface End {
  name: string;
  pose: Pose;
}
export interface Ends {
  /** null before the body has gone anywhere */
  first: End | null;
  last: End;
  /** the poses that it goes through, or null while the way is still being chosen */
  by: readonly string[] | null;
}
/** @param move what is stopped at the end whose still is pressed
 * @returns shows the ends, and whether several ways are compared, which go through poses of their own */
export function endsOn(body: Body, stage: Stage, move: () => Timed) {
  element('first').onclick = () => move().seek(0);
  element('last').onclick = () => move().seek(move().seconds());
  function show(end: 'first' | 'last', of: End | null, says: string): void {
    const button = element(end);
    button.hidden = !of;
    element(`${end}-name`).textContent = of?.name ?? '';
    if (!of) return;
    button.setAttribute('aria-label', `${says}: ${of.name}`);
    button.dataset['tip'] = says;
    const still = button.querySelector('canvas');
    if (!still) throw new Error(`The page has no canvas for the ${end} pose of a move.`);
    const size = [still.clientWidth, still.clientHeight].map((x) => Math.round(x * devicePixelRatio));
    const [width, height] = size as [number, number];
    // (a part of the page that is not shown has no size, and its still is made when it is)
    if (!width || !height) return;
    Object.assign(still, { width, height });
    stage.still(fk(body, of.pose), still);
  }
  const say = ({ first, last, by }: Ends, compared: boolean): void => {
    show('first', first, 'Show the beginning');
    show('last', last, first ? 'Show the end' : 'The pose it is in');
    element('bar').classList.toggle('waiting', !first);
    element('by').textContent = !first
      ? 'Pick another pose in the list, and the body goes to it.'
      : !by
        ? 'Choosing the way…'
        : by.length && !compared
          ? `by way of ${by.join(', then ')}`
          : '';
  };
  let said: [Ends, boolean] | null = null;
  // (a still is as large as its place in the page, which a narrow window has smaller)
  addEventListener('resize', () => {
    if (said) say(...said);
  });
  return (...now: [Ends, boolean]): void => {
    said = now;
    say(...now);
  };
}
