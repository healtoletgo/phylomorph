// What a breathing or an attending says on the page: when to breathe in and out, and which breath it is; and its button among the page's
// own controls.
import { message } from './messages.js';

const SAID = { coming: '', in: 'Breathe in', out: 'Breathe out', closed: 'Rest', gathering: '', home: '' };

/** `leaves`: each leaf the scene's seeds begin with, and its seed. `begin` starts a breathing from a seed, and `letGo` lets it go. `tell` is
 * called again and again, for as long as the page is. */
export function createWords({ breathing, attending, leaves, begin, letGo }) {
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
  const written = ({ leaf, seed }) =>
    leaf.breathing
      ? [{ of: leaf.breathing, seed }]
      : (leaf.leaves ?? []).flatMap((inner) => written({ leaf: inner, seed }));
  const [first] = leaves.flatMap(written);
  button.hidden = !first;
  button.onclick = () => {
    if (breathing.stage()) letGo();
    else begin(first.of, first.seed);
  };
  let told = '';
  /** something to say for a few seconds, and when it was said (ms) */
  let note = { text: '', at: 0 };
  return {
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
      const own = breathing.stage();
      const stage = attending.stage() ?? own;
      const line = stage ? SAID[stage.doing] : '';
      const noted = performance.now() - note.at < 5000 ? note.text : '';
      const next = ['in', 'out'].includes(stage?.doing) ? `${line} · ${stage.breath + 1} of ${stage.count}` : line;
      button.textContent = own ? 'Stop breathing' : 'Breathe';
      const shown = noted || next;
      if (shown !== told) {
        told = shown;
        words.textContent = shown;
      }
    },
  };
}
