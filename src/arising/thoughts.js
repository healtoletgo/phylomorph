import { message, messages, onMessage } from './messages.js';

const eventsKept = 36;
const attachmentLimit = 900 * 1024;
const shortDate = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function element(tag, className = '', text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function action(label, run, className = '') {
  const button = element('button', className, label);
  button.type = 'button';
  button.addEventListener('click', run);
  return button;
}

function readMedia(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function renderMedia(attachment) {
  if (attachment.kind === 'image') {
    const image = element('img');
    image.alt = attachment.name;
    image.src = attachment.url;
    image.loading = 'lazy';
    return image;
  }
  const audio = element('audio');
  audio.controls = true;
  audio.preload = 'none';
  audio.setAttribute('aria-label', attachment.name);
  audio.src = attachment.url;
  return audio;
}

function timeline({ revisit, remove }) {
  const list = element('ol', 'thought-timeline');
  list.setAttribute('aria-label', 'Message history');
  list.setAttribute('aria-live', 'polite');
  const empty = element('p', 'thought-caption', 'Notes and activity will appear here.');
  const mark = (entry) => {
    const row = element('li');
    const time = element('time', 'thought-caption', shortDate.format(entry.time));
    time.dateTime = new Date(entry.time).toISOString();
    if (!entry.note && !entry.view) {
      row.append(element('span', 'thought-message', entry.label), time);
      return row;
    }
    if (!entry.note) {
      const jump = action(entry.label, () => revisit(entry.view), 'thought-jump');
      jump.title = 'Revisit this view';
      row.append(jump, time);
      return row;
    }
    const details = element('details');
    details.dataset.note = entry.id;
    const excerpt = entry.text.trim().slice(0, 72) || entry.attachment?.name;
    const title = element('summary', '', excerpt);
    const sheet = element('div', 'thought-note');
    if (entry.text) sheet.append(element('p', '', entry.text));
    if (entry.subject) sheet.append(element('p', 'thought-caption', entry.subject.label));
    if (entry.attachment) sheet.append(renderMedia(entry.attachment));
    const actions = element('div', 'thought-actions');
    actions.append(
      action('Revisit view', () => revisit(entry.view)),
      action('Delete note', () => remove(entry.id)),
    );
    sheet.append(actions);
    details.append(title, sheet);
    row.append(details, time);
    return row;
  };
  function append(entry) {
    const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 6;
    list.append(mark(entry));
    empty.hidden = true;
    if (atEnd) list.scrollTop = list.scrollHeight;
  }
  const update = (notes, events) => {
    const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 6;
    const expanded = new Set(Array.from(list.querySelectorAll('details[open]'), (details) => details.dataset.note));
    const entries = [...notes, ...events, ...messages].sort((a, b) => a.time - b.time);
    const rows = entries.map(mark);
    for (const row of rows) {
      const details = row.querySelector('details');
      if (details && expanded.has(details.dataset.note)) details.open = true;
    }
    list.replaceChildren(...rows);
    empty.hidden = rows.length > 0;
    if (atEnd) list.scrollTop = list.scrollHeight;
  };
  return { list, empty, update, append };
}

function composer({ save }) {
  const form = element('form', 'thought-write');
  const label = element('label', 'thought-label', 'Private note');
  const field = element('textarea');
  field.rows = 2;
  field.maxLength = 4000;
  label.append(field);
  const selection = element('div', 'thought-reference');
  const selected = element('span');
  const picker = element('input');
  picker.type = 'file';
  picker.accept = 'image/*,audio/*';
  picker.hidden = true;
  const filename = element('span', 'thought-caption');
  const clearMedia = action('Remove attachment', () => {
    picker.value = '';
    updateFile();
  });
  const attachment = element('div', 'thought-reference');
  attachment.append(filename, clearMedia);
  function updateFile() {
    const file = picker.files[0];
    filename.textContent = file?.name ?? '';
    attachment.hidden = !file;
    if (file && file.size > attachmentLimit) message('Choose an attachment under 900 KB.');
  }
  const actions = element('div', 'thought-actions');
  const addMedia = action('Attach photo or audio', () => picker.click());
  const submit = element('button', 'thought-save', 'Save note');
  submit.type = 'submit';
  actions.append(addMedia, submit);
  let subject = null;
  function reference(next) {
    subject = next;
    selection.hidden = !next;
    selected.textContent = next ? `Linked to ${next.label}` : '';
  }
  selection.append(
    selected,
    action('Unlink', () => reference(null)),
  );
  reference(null);
  updateFile();
  picker.addEventListener('change', updateFile);
  form.append(selection, picker, attachment, label, actions);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = field.value.trim();
    const file = picker.files[0];
    if (!text && !file) {
      message('Write a note or attach a file.');
      field.focus();
      return;
    }
    if (file && (file.size > attachmentLimit || !/^(image|audio)\//.test(file.type))) {
      message('Choose a photo or audio file under 900 KB.');
      return;
    }
    const linked = subject && { id: subject.id, label: subject.label };
    submit.disabled = field.disabled = addMedia.disabled = clearMedia.disabled = true;
    try {
      const view = save.snapshot();
      const media = file && { kind: file.type.split('/')[0], name: file.name, url: await readMedia(file) };
      if (save.note(text, linked, view, media)) {
        field.value = picker.value = '';
        updateFile();
      }
    } catch (error) {
      message(`Could not save the note. ${error.message}`);
    } finally {
      submit.disabled = field.disabled = addMedia.disabled = clearMedia.disabled = false;
    }
  });
  return { form, reference };
}

function recall() {
  const bubble = element('aside', 'thought-recall');
  const label = element('strong');
  const excerpt = element('p');
  const dismiss = action('×', hide);
  dismiss.setAttribute('aria-label', 'Dismiss recalled note');
  bubble.setAttribute('aria-label', 'Recalled note');
  bubble.append(label, dismiss, excerpt);
  let timer;
  function hide() {
    clearTimeout(timer);
    bubble.hidden = true;
  }
  hide();
  document.body.append(bubble);
  return (subject, note) => {
    hide();
    if (!subject || !note || !Number.isFinite(subject.x) || !Number.isFinite(subject.y)) return;
    label.textContent = subject.label;
    excerpt.textContent = note.text || note.attachment?.name;
    bubble.style.setProperty('--recall-x', `${subject.x}px`);
    bubble.style.setProperty('--recall-y', `${subject.y}px`);
    bubble.classList.toggle('thought-recall-below', subject.y < 200);
    bubble.hidden = false;
    timer = setTimeout(hide, 7500);
  };
}

export function thoughts({ id, current, restore, close, diagnostics, fail }) {
  const host = document.querySelector('#thought-content');
  const toggle = document.querySelector('#thoughts-toggle');
  const key = `arising-thoughts:${id}`;
  let notes = [];
  let readable = true;
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (
      !Array.isArray(saved) ||
      saved.some(
        (note) =>
          !note?.note || typeof note.text !== 'string' || !Number.isFinite(new Date(note.time).getTime()) || !note.view,
      )
    )
      throw new Error('Invalid note or timestamp in this world’s history.');
    notes = saved;
  } catch (error) {
    notes = [];
    readable = false;
    message(`Could not read saved notes. ${error.message}`);
  }
  const events = [];
  let previous = null;
  let moving = false;
  const show = recall();
  const icon = element('span', 'thought-icon');
  icon.setAttribute('aria-hidden', 'true');
  icon.append(element('i'), element('i'), element('i'));
  toggle.prepend(icon);

  function persist(next, confirmation) {
    if (!readable) {
      message('Saved notes could not be read. Reload after recovering browser storage to avoid overwriting them.');
      return false;
    }
    try {
      localStorage.setItem(key, JSON.stringify(next));
      notes = next;
      history.update(notes, events);
      message(confirmation);
      requestAnimationFrame(latest);
      return true;
    } catch (error) {
      message(`Could not update saved notes. ${error.message}`);
      return false;
    }
  }
  async function revisit(view, returning = false) {
    if (moving) return;
    moving = true;
    try {
      const before = current();
      await Promise.resolve(restore(view));
      previous = returning ? null : before;
      back.hidden = !previous;
      show(null);
      close();
    } catch (error) {
      fail(error, 'Revisiting a saved view');
    } finally {
      moving = false;
    }
  }
  const back = action('Return to previous view', () => {
    if (previous) void revisit(previous, true);
  });
  back.hidden = true;
  const history = timeline({
    revisit: (view) => void revisit(view),
    remove: (noteId) => {
      if (
        persist(
          notes.filter((entry) => entry.id !== noteId),
          'Note deleted.',
        )
      )
        show(null);
    },
  });
  const write = composer({
    save: {
      snapshot: current,
      note: (body, subject, view, attachment) =>
        persist(
          [...notes, { id: crypto.randomUUID(), note: true, time: Date.now(), text: body, subject, view, attachment }],
          'Note saved on this device.',
        ),
    },
  });
  const panel = document.getElementById('thoughts');
  const readout = document.getElementById('diagnostics');
  function refresh() {
    const { lastDraw, flight } = diagnostics();
    readout.textContent = `${lastDraw.toFixed(2)} ms · ${flight} in flight`;
  }
  let ticker;
  const latest = () => {
    history.list.scrollTop = history.list.scrollHeight;
  };
  const down = action('↓', latest, 'thought-latest');
  down.title = 'Scroll to latest entry';
  down.setAttribute('aria-label', down.title);
  const heading = element('div', 'thought-heading');
  heading.append(element('h3', '', 'History'), down);
  host.append(
    heading,
    history.empty,
    history.list,
    back,
    element('p', 'thought-caption', 'Notes stay in this browser.'),
    write.form,
  );
  new MutationObserver(() => {
    clearInterval(ticker);
    if (panel.hidden) return;
    refresh();
    ticker = setInterval(refresh, 250);
    latest();
  }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  history.update(notes, events);
  onMessage(() => history.append(messages.at(-1)));
  function record(label) {
    events.push({ time: Date.now(), label, view: current() });
    if (events.length > eventsKept) events.shift();
    history.update(notes, events);
  }
  function present(subject) {
    show(subject, subject && notes.findLast((entry) => entry.subject?.id === subject.id));
  }
  function select(subject) {
    write.reference(subject);
    toggle.classList.toggle('thought-selected', !!subject);
    if (subject) record(`Selected ${subject.label}`);
    present(subject);
  }
  return {
    select,
    record,
    present,
    busy: (busy) => toggle.classList.toggle('thought-busy', busy),
  };
}
