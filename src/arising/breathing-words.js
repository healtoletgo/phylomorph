// What a breathing or an attending says on the page: when to breathe in and out, and which breath it is; and its button among the page's
// own controls.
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
  const written = ({ leaf, seed }) =>
    leaf.breathing ? [{ leaf, seed }] : (leaf.leaves ?? []).flatMap((inner) => written({ leaf: inner, seed }));
  const breathing = () =>
    processes()
      .going()
      .findLast(({ kind }) => kind === 'breathing');
  let told = '';
  /** something to say for a few seconds, and when it was said (ms) */
  let note = { text: '', at: 0 };
  return {
    /** Give the button the first breathing among the leaves a scene's seeds begin with; `begin` starts one from its seed.
     * @param {{leaf: any, seed: any}[]} leaves @param {(leaf: any, seed: any) => void} begin */
    offer(leaves, begin) {
      const [first] = leaves.flatMap(written);
      button.hidden = !first;
      button.onclick = () => {
        const one = breathing();
        if (one) processes().stop(one);
        else begin(first.leaf, first.seed);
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
      const now = processes().going().map(processes().stage).findLast(Boolean);
      const line = now ? SAID[now.doing] : '';

      const noted = performance.now() - note.at < 5000 ? note.text : '';
      const next = ['in', 'out'].includes(now?.doing) ? `${line} · ${now.breath + 1} of ${now.count}` : line;
      button.textContent = breathing() ? 'Stop breathing' : 'Breathe';
      const shown = noted || next;
      // (a breathing is seen in its drop, and said only to whoever can't see it; an attending has no drop)
      words.className = breathing() && !noted ? 'spoken' : 'breathing-words';
      if (shown !== told) {
        told = shown;
        words.textContent = shown;
      }
    },
  };
}
