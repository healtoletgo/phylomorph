// @ts-check
// Where a person says a line to the scene (saying.js): one line at the foot of the picture, with its answer over it. It is not
// the private note, which nobody answers. A line that was taken leaves the field; one with a mistake stays, to be mended.

import { message } from './messages.js';

/** seconds an answer is shown; what was wrong stays until the line changes */
const SHOWN = 9;

const short = (/** @type {unknown} */ x) => (typeof x === 'number' ? String(Number(x.toPrecision(3))) : String(x));
/** What came of a line, in words. @param {any} result */
function wordsOf({ changed, began }) {
  if (began) return `${began[0].toUpperCase()}${began.slice(1)} began.`;
  if (!changed.length) return 'It is so already.';
  return changed
    .map(({ name, from, to }) => (from == null ? `${name}: ${short(to)}` : `${name}: ${short(from)} to ${short(to)}`))
    .join(', ');
}

/** @param {HTMLFormElement} form with an input, a button and an output @param {(line: string) => Promise<any>} say */
export function createSayField(form, say) {
  const field = /** @type {HTMLInputElement} */ (form.querySelector('input'));
  const answer = /** @type {HTMLOutputElement} */ (form.querySelector('output'));
  let last = '';
  let timer = 0;
  /** @param {string} words @param {boolean} wrong */
  function show(words, wrong) {
    clearTimeout(timer);
    answer.textContent = words;
    form.classList.toggle('wrong', wrong);
    if (wrong) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
    if (words && !wrong) timer = window.setTimeout(() => show('', false), SHOWN * 1000);
  }
  field.addEventListener('input', () => {
    // (a phone's keyboard curls the quotes, and the language's are straight)
    const straight = field.value.replace(/[“”„]/g, '"');
    if (straight !== field.value) {
      const at = field.selectionStart;
      field.value = straight;
      field.setSelectionRange(at, at);
    }
    show('', false);
  });
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      field.blur();
    }
    if (event.key !== 'ArrowUp' || field.value || !last) return;
    event.preventDefault();
    field.value = last;
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.classList.contains('asking')) return show('Still reading the last line…', false);
    const line = field.value.trim();
    form.classList.add('asking');
    try {
      const result = await say(line);
      last = line;
      if (result.began === null) return show(result.why, true);
      if (field.value.trim() === line) field.value = '';
      show(wordsOf(result), false);
      // (with a finger, the keyboard goes, so that one sees what the line did)
      if (matchMedia('(pointer: coarse)').matches) field.blur();
    } catch (error) {
      const { problem, help } = /** @type {any} */ (error);
      // (a mistake in the line is in the messages already: saying.js)
      if (!problem) message(`The line was not said: ${line}\n${String(error)}`);
      show(problem ? `${problem} ${help}` : String(error), true);
    } finally {
      form.classList.remove('asking');
    }
  });
  // (a phone's keyboard lies over the foot of the page)
  const over = window.visualViewport;
  const lift = () => {
    const under = over ? Math.max(0, window.innerHeight - over.height - over.offsetTop) : 0;
    document.body.style.setProperty('--keyboard', `${under}px`);
  };
  over?.addEventListener('resize', lift);
  over?.addEventListener('scroll', lift);
  form.hidden = false;
}
