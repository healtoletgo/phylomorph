// The variants of the pose that the body is in: a list of them, and a step either way.
import type { Entry } from '../library.ts';
import { element } from './messages.ts';

/** @param of a pose with its variants, asked of any of them
 * @param go goes to one of them */
export function variants(of: (pose: Entry) => readonly Entry[], go: (pose: Entry) => void): (now: Entry) => void {
  const [box, list] = [element('variants'), element<HTMLSelectElement>('variant')];
  let shown: readonly Entry[] = [];
  const pick = (i: number): void => go(shown[(i + shown.length) % shown.length] as Entry);
  list.onchange = () => pick(list.selectedIndex);
  element('variant-before').onclick = () => pick(list.selectedIndex - 1);
  element('variant-after').onclick = () => pick(list.selectedIndex + 1);
  return (now) => {
    const all = of(now);
    if (all !== shown) {
      shown = all;
      box.hidden = all.length < 2;
      // (numbered as their names are: the pose itself has no number)
      list.replaceChildren(
        ...all.map(
          (_, i) => new Option(i ? `Variant ${i} of ${all.length - 1}` : `Usual, of ${all.length - 1} variants`),
        ),
      );
    }
    list.selectedIndex = all.indexOf(now);
  };
}
