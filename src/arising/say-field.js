// @ts-check
// The one place a person writes: at the foot of the picture, and of the history when it is open over it. What is written is
// said to the scene (saying.js) and is a line of the conversation (messages.js), as its answer is; over the picture the
// answer is shown for a while, and it is that same line. One that was taken leaves the field. One that was refused stays, to
// be mended, or kept as a private note in place of the line. What has a photo or a recording with it is a note.

import { chip, iconButton } from './elements.js';
import { answered, answerTo, happened, messages, onMessage, removeRefused, said, storyOf } from './messages.js';

/** seconds an answer is shown over the picture; what was wrong stays until the line changes */
const SHOWN = 9;
/** the most a photo or a recording may be, bytes */
const LIMIT = 900 * 1024;

/** @typedef {{id: string, label: string}} Subject */
function readMedia(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** What goes along with the words: the place they are linked to, and a photo or a recording. @param {HTMLElement} chips */
function along(chips) {
  /** @type {Subject | null} */
  let subject = null;
  const picker = document.createElement('input');
  Object.assign(picker, { type: 'file', accept: 'image/*,audio/*', hidden: true });
  const place = chip(
    'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    'Remove location link',
    () => reference(null),
  );
  const media = chip('M20 11 11 20a6 6 0 0 1-8-8l9-9a4 4 0 0 1 6 6l-9 9a2 2 0 0 1-3-3l9-9', 'Remove attachment', () =>
    empty(),
  );
  const file = () => picker.files?.[0];
  const update = () => media.show(file()?.name);
  function empty() {
    picker.value = '';
    update();
  }
  /** @param {Subject | null} next */
  function reference(next) {
    subject = next;
    place.show(next?.label);
  }
  picker.addEventListener('change', update);
  chips.append(picker, place.node, media.node);
  reference(null);
  update();
  return { file, empty, reference, pick: () => picker.click(), subject: () => subject };
}

/**
 * @param {HTMLFormElement} form
 * @param {{snapshot: () => any, note: (text: string, subject: Subject | null, view: any, media: any) => Promise<string>}} notes
 *   `note` gives why it could not be kept, or nothing
 */
export function createSayField(form, notes) {
  const get = (/** @type {string} */ name) => /** @type {HTMLElement} */ (form.querySelector(name));
  const field = /** @type {HTMLTextAreaElement} */ (get('textarea'));
  const [answer, keeps, inner] = [get('output'), get('.say-keep'), get('.say-inner')];
  const with_ = along(get('.say-chips'));
  /** @type {((text: string, line: import('./messages.js').Message) => Promise<any>) | null} */
  let say = null;
  let timer = 0;
  /** the message shown over the picture @type {import('./messages.js').Message | null} */
  let shown = null;
  /** @param {import('./messages.js').Message | null} entry */
  function show(entry) {
    clearTimeout(timer);
    shown = entry;
    // (its first line: the rest is for the history)
    answer.textContent = entry?.label.split('\n')[0] ?? '';
    const wrong = entry?.wrong === true;
    keeps.hidden = !(wrong && refused()?.label === field.value.trim());
    form.classList.toggle('wrong', wrong);
    if (wrong) field.setAttribute('aria-invalid', 'true');
    else field.removeAttribute('aria-invalid');
    if (entry && !wrong) timer = window.setTimeout(() => show(null), SHOWN * 1000);
  }
  /** what was said last, if it was refused */
  function refused() {
    const line = messages.findLast((one) => one.said);
    return line?.wrong ? line : undefined;
  }
  function size() {
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }
  /** It was taken: the field is empty again, unless more was written since. @param {string} text */
  function taken(text) {
    if (field.value.trim() === text) field.value = '';
    size();
    // (with a finger, the keyboard goes, so that one sees what the line did)
    if (matchMedia('(pointer: coarse)').matches) field.blur();
  }
  /** Keep it as a note; a line that was refused is taken out of the conversation, with its answer, as it is the note now.
   * @param {string} text */
  async function keep(text) {
    const file = with_.file();
    if (file && (file.size > LIMIT || !/^(image|audio)\//.test(file.type)))
      return show(happened('Choose a photo or a recording under 900 KB.', { wrong: true }));
    const subject = with_.subject();
    const view = notes.snapshot();
    const media = file && { kind: file.type.split('/')[0], name: file.name, url: await readMedia(file) };
    const linked = subject && { id: subject.id, label: subject.label };
    const why = await notes.note(text, linked, view, media);
    if (why) return show(happened(why, { wrong: true }));
    removeRefused(text);
    with_.empty();
    show(happened('Kept as a note on this device.'));
    taken(text);
  }
  /** @param {string} text @param {NonNullable<typeof say>} to */
  async function speak(text, to) {
    const line = said(text);
    try {
      await to(text, line);
    } catch (error) {
      // (what was wrong is the line's answer already, unless it failed before it could be read)
      if (!answerTo(line))
        answered(line, `The line was not read. ${String(error)}`, { wrong: true, more: storyOf(error) });
    }
    show(answerTo(line) ?? null);
    if (!line.wrong) taken(text);
  }
  /** One at a time. @param {(text: string) => Promise<void>} does */
  async function send(does) {
    const text = field.value.trim();
    if (form.classList.contains('asking') || (!text && !with_.file())) return field.focus();
    form.classList.add('asking');
    try {
      await does(text);
    } catch (error) {
      show(happened(`The note was not kept. ${String(error)}`, { wrong: true }));
    } finally {
      form.classList.remove('asking');
    }
  }
  field.addEventListener('input', () => {
    // (a phone's keyboard curls the quotes, and the language's are straight)
    const straight = field.value.replace(/[“”„]/g, '"');
    if (straight !== field.value) {
      const at = field.selectionStart;
      field.value = straight;
      field.setSelectionRange(at, at);
    }
    size();
    show(null);
  });
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      field.blur();
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
    const last = messages.findLast((one) => one.said);
    if (event.key !== 'ArrowUp' || field.value || !last) return;
    event.preventDefault();
    field.value = last.label;
    size();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void send((text) => (say && !with_.file() ? speak(text, say) : keep(text)));
  });
  keeps.addEventListener('click', () => void send(keep));
  // (what is shown is a line of the conversation: gone from there, it is gone from here)
  onMessage(() => {
    if (shown && !messages.includes(shown)) show(null);
  });
  const attach = iconButton('Attach a photo or a recording to a note', 'M12 4v16M4 12h16', with_.pick);
  attach.className = 'say-attach';
  field.before(attach);
  // (the sheet is as tall as what is in it: viewer.css)
  new ResizeObserver(() => document.body.style.setProperty('--say-inner', `${inner.offsetHeight}px`)).observe(inner);
  // (a phone's keyboard lies over the foot of the page)
  const over = window.visualViewport;
  const lift = () => {
    const under = over ? Math.max(0, window.innerHeight - over.height - over.offsetTop) : 0;
    document.body.style.setProperty('--keyboard', `${under}px`);
  };
  if (over) for (const when of ['resize', 'scroll']) over.addEventListener(when, lift);
  form.hidden = false;
  return {
    reference: with_.reference,
    /** From now on what is written is said to the scene; until then it is kept as a note. @param {NonNullable<typeof say>} to */
    listens(to) {
      say = to;
      field.placeholder = 'sky { moons = 5 }';
      get('[type=submit]').textContent = 'Say';
    },
  };
}
