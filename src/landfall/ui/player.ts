// The controls of something that plays (the day and night): the time left, one round button, and Done. Ported from
// Bell & Silence's player (src/studio/player.ts, its styles, icons and clock), words and looks as they are there: the
// button is Pause while it plays, Resume while paused, Again once complete; Done is the way out, shown when paused or
// complete. Its Discard is left out, as nothing is recorded here that could be discarded.
import { note } from '../log.ts';
import montserrat from './fonts/montserrat.woff2';
import { el } from './ui.ts';

export type PlayerState = 'playing' | 'paused' | 'complete';

const solid = (d: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${d}</svg>`;
const BUTTON: Record<PlayerState, { label: string; icon: string }> = {
  playing: {
    label: 'Pause',
    icon: solid(
      '<rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/>',
    ),
  },
  paused: {
    label: 'Resume',
    icon: solid('<path d="M8 5.5v13a.8.8 0 0 0 1.2.7l10.4-6.5a.8.8 0 0 0 0-1.4L9.2 4.8A.8.8 0 0 0 8 5.5z"/>'),
  },
  complete: {
    label: 'Again',
    icon:
      '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" ' +
      'stroke-linecap="round" stroke-linejoin="round"><path d="M19.39 13.3A7.5 7.5 0 1 1 15.75 5.5"/>' +
      '<path d="M14.7 1.64l1.05 3.86-3.86 1.04"/></svg>',
  },
};

/** the time left: minutes and seconds (0m:05s), with hours past an hour (1h:00m:05s) */
export function clockOf(ms: number): string {
  const s = Math.round(Math.max(0, ms) / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60);
  return h ? `${h}h:${two(m % 60)}m:${two(s % 60)}s` : `${m}m:${two(s % 60)}s`;
}

export function createPlayer(on: { press: () => void; done: () => void }) {
  const face = new FontFace('Montserrat', `url(${montserrat})`, { weight: '300 600' });
  document.fonts.add(face);
  face
    .load()
    .catch((e: unknown) => note(`Montserrat did not load, so the player's words are in the system font (${e})`));
  const box = el('div');
  box.id = 'player';
  box.hidden = true;
  const button = el('button', 'pplay');
  button.type = 'button';
  button.onclick = on.press;
  const done = el('button', 'pword', 'Done');
  done.type = 'button';
  done.onclick = on.done;
  const controls = el('div', 'pcontrols');
  controls.append(button, done);
  const time = el('div', 'ptime');
  time.setAttribute('role', 'timer');
  box.append(controls, time);
  document.body.append(box);
  let shown = '';
  return {
    /** called every frame: only what changed is written */
    show(state: PlayerState, left: number): void {
      box.hidden = false;
      const { label, icon } = BUTTON[state];
      if (button.title !== label) {
        button.title = label;
        button.setAttribute('aria-label', label);
        button.innerHTML = icon;
        done.hidden = state === 'playing';
      }
      const said = state === 'complete' ? '' : `${clockOf(left)}${state === 'paused' ? ' · paused' : ''}`;
      if (said === shown) return;
      shown = said;
      // a unit's letter follows its digits, and is set smaller
      time.replaceChildren(
        ...said
          .split(/((?<=\d)[hms])/)
          .map((part, i) => (i % 2 ? el('span', 'u', part) : document.createTextNode(part))),
      );
    },
    hide(): void {
      box.hidden = true;
    },
  };
}
