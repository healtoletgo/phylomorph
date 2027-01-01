// The page in a small window, as on a phone: the body has all of it, and the library, the rest of the controls and the sources open over
// it, one at a time. Each control is there once: it is moved to where a small window has it, and back.
import { element, say, words } from './messages.ts';

/** what counts as small is said here alone: style.css goes by the class */
const SMALL = '(max-width: 860px), (max-height: 480px)';
/** how far a finger may go and have tapped, CSS pixels */
const TAP = 8;
/** where each is in a small window, in this order */
const toggleOf = (id: string): HTMLElement => element(id).closest('label') ?? element(id);
const PLACES: readonly (readonly [() => HTMLElement, string])[] = [
  [() => element('side'), 'scene'],
  [() => element('posed'), 'rest'],
  [() => toggleOf('sides'), 'rest'],
  [() => toggleOf('wander'), 'rest'],
  [() => toggleOf('figure'), 'rest'],
  [() => toggleOf('mirror'), 'rest'],
  [() => toggleOf('closeups'), 'rest'],
  [() => toggleOf('painted'), 'rest'],
  [() => element('copy'), 'rest'],
  [() => element('sources'), 'rest'],
  [() => element('timing'), 'rest'],
  [() => element('pace'), 'steering'],
  [() => element('known'), 'sourced'],
];
type Sheet = 'library' | 'more' | 'sources';
const SHEETS: readonly Sheet[] = ['library', 'more', 'sources'];

export function sheets(): void {
  const small = matchMedia(SMALL);
  const places = PLACES.map(([of, into]) => {
    const one = of();
    const home = document.createComment(one.id);
    one.before(home);
    return { one, home, into: element(into) };
  });
  let open: Sheet | null = null;
  const show = (sheet: Sheet | null): void => {
    open = sheet;
    document.body.dataset['sheet'] = sheet ?? '';
    element('caption').hidden = sheet !== 'sources';
    for (const each of SHEETS) element(each).setAttribute('aria-expanded', String(each === sheet));
    dispatchEvent(new Event('resize'));
    // (a list that was not shown has lost its place)
    if (sheet === 'library')
      element('list').querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'center' });
  };
  const place = (): void => {
    document.documentElement.classList.toggle('small', small.matches);
    for (const { one, home, into } of places) {
      if (small.matches) into.append(one);
      else home.after(one);
    }
    if (!small.matches && open !== 'sources') show(null);
    // (a video that is moved stops)
    const video = element<HTMLVideoElement>('video');
    if (video.srcObject) video.play().catch((error: unknown) => say(`The camera's picture stopped: ${words(error)}`));
    // (what is drawn as large as its place is drawn again)
    dispatchEvent(new Event('resize'));
  };
  for (const each of SHEETS)
    element(each).onclick = () => {
      // (where there is room the library stands beside the stage, and is put away)
      if (small.matches || each !== 'library') return show(open === each ? null : each);
      document.body.classList.toggle('alone');
      dispatchEvent(new Event('resize'));
    };
  element('sources-close').onclick = () => {
    show(null);
    element(small.matches ? 'more' : 'sources').focus();
  };
  // (whoever has picked one wants to see the body go to it)
  element('list').addEventListener('click', (e) => {
    if (open === 'library' && (e.target as HTMLElement).closest('button')) show(null);
  });
  const stage = element('stage');
  let down: [number, number] = [0, 0];
  stage.addEventListener('pointerdown', (e) => {
    down = [e.clientX, e.clientY];
  });
  stage.addEventListener('click', (e) => {
    if (small.matches && open && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < TAP) show(null);
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') show(null);
  });
  small.addEventListener('change', place);
  place();
}
