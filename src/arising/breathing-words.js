// What a breathing or an attending says on the page: when to breathe in and out, and which breath it is; and its button among the page's
// own controls.
import { begunIn } from '../language/rounds.ts';
import { message } from './messages.js';

const SAID = { coming: '', in: 'Breathe in', out: 'Breathe out', closed: 'Rest', gathering: '', home: '' };

/** `tell` is called again and again, for as long as the page is.
 * @param {() => ReturnType<typeof import('./processes.js').createProcesses>} processes */
export function createWords(processes) {
  const words = document.createElement('p');
  words.className = 'breathing-words';
  words.setAttribute('role', 'status');
  document.body.append(words);
  // (for someone who cannot see what the drops say)
  const spoken = document.createElement('p');
  spoken.className = 'spoken';
  spoken.setAttribute('role', 'status');
  document.body.append(spoken);
  const button = document.getElementById('breathe');
  button.hidden = true;
  /** what goes on whose breaths lay a circle, until the last is laid */
  const breathing = () =>
    processes()
      .going()
      .findLast((one) => {
        const at = processes().stage(one);
        return at?.drop && at.breath < at.count && at.doing !== 'gathering' && at.doing !== 'home';
      });
  let told = '';
  /** something to say for a few seconds, and when it was said (ms) */
  let note = { text: '', at: 0 };
  return {
    /** Give the button the first leaf whose own breaths lay a circle, of those that a touch of the scene's forms begins; `begin` starts one.
     * @param {any[]} leaves @param {(leaf: any) => void} begin */
    offer(leaves, begin) {
      const first = begunIn(leaves).find(
        (leaf) => 'score' in leaf && leaf.score.contents.some((part) => 'circle' in part),
      );
      button.hidden = !first;
      button.onclick = () => {
        const one = breathing();
        if (one) processes().stop(one);
        else begin(first);
      };
    },
    /** Say why something did not come; it is kept among the page's messages too. */
    say(text) {
      message(text);
      note = { text, at: performance.now() };
    },
    /** Say what is seen, to a screen reader only. */
    speak(text) {
      spoken.textContent = text;
    },
    tell() {
      // (a breath is said where attention is guided by it, or a drop shows it; led by itself, it is only heard)
      const now = processes()
        .going()
        .map((one) => ({ ...processes().stage(one), guides: one.needs.includes('light') }))
        .findLast(({ doing, drop, guides }) => doing && (drop || guides));
      const line = now ? SAID[now.doing] : '';

      const noted = performance.now() - note.at < 5000 ? note.text : '';
      const next = ['in', 'out'].includes(now?.doing)
        ? [line, [now.breath + 1, now.count].filter(Boolean).join(' of ')].join(' · ')
        : line;
      button.textContent = breathing() ? 'Stop breathing' : 'Breathe';
      const shown = noted || next;
      // (these breaths are seen in a drop, and said only to whoever can't see it; attention has no drop)
      words.className = now?.drop && !noted ? 'spoken' : 'breathing-words';
      if (shown !== told) {
        told = shown;
        words.textContent = shown;
      }
    },
  };
}
