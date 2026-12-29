// The variants of the pose that the body is in, by number: 0 is the one in the list.
import type { Entry } from '../library.ts';
import { element } from './messages.ts';

/** @param of a pose with its variants, asked of any of them
 * @param go goes to one of them */
export function variants(of: (pose: Entry) => readonly Entry[], go: (pose: Entry) => void): (now: Entry) => void {
  const [box, row] = [element('variants'), element('numbers')];
  let shown: readonly Entry[] = [];
  return (now) => {
    const all = of(now);
    if (all !== shown) {
      shown = all;
      box.hidden = all.length < 2;
      row.replaceChildren(
        ...all.map((one, i) => {
          const button = Object.assign(document.createElement('button'), {
            ...{ type: 'button', textContent: String(i), title: one.name },
          });
          button.onclick = () => go(one);
          return button;
        }),
      );
    }
    [...row.children].forEach((button, i) => {
      button.setAttribute('aria-current', String(all[i] === now));
      if (all[i] === now) button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  };
}
