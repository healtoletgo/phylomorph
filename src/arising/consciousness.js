import { message, messages, onMessage } from './messages.js';
import { formatNumbers } from './pressure.js';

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
  if (run) button.addEventListener('click', run);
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

function svgIcon(path) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS(svg.namespaceURI, 'path');
  line.setAttribute('d', path);
  svg.append(line);
  return svg;
}

function iconButton(label, path, run) {
  const button = action('', run);
  button.setAttribute('aria-label', label);
  button.append(svgIcon(path));
  return button;
}

function timeline({ revisit, remove }) {
  const list = element('ol', 'thought-timeline');
  list.setAttribute('aria-label', 'Message history');
  list.setAttribute('aria-live', 'polite');
  const viewport = element('div', 'thought-history');
  const latest = () => {
    list.scrollTop = list.scrollHeight;
    syncArrow();
  };
  const down = iconButton('Scroll to latest entry', 'M12 4v16m-7-7 7 7 7-7', latest);
  down.className = 'thought-latest';
  down.hidden = true;
  viewport.append(list, down);
  function syncArrow() {
    down.hidden = list.scrollHeight - list.clientHeight - list.scrollTop <= 1;
  }
  /** whether the end is in view, and is to stay so as entries come and the list's room changes */
  let follows = true;
  list.addEventListener('scroll', () => {
    follows = list.scrollHeight - list.scrollTop - list.clientHeight < 6;
    syncArrow();
  });
  list.addEventListener('toggle', syncArrow, true);
  list.addEventListener('load', syncArrow, true);
  new ResizeObserver(() => (follows ? latest() : syncArrow())).observe(list);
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
  // One row per entry for as long as it is listed. An open note and a playing
  // recording survive every other entry that arrives.
  const rowOf = new WeakMap();
  const rowFor = (entry) => {
    let made = rowOf.get(entry);
    // (a note has no label, so a missing row is asked for by itself)
    if (!made || made.label !== entry.label) {
      made?.row.remove(); // a repeated or recounted message: draw its row again
      made = { row: mark(entry), label: entry.label };
      rowOf.set(entry, made);
    }
    return made.row;
  };
  const update = (notes, events) => {
    const entries = [...notes, ...events, ...messages].sort((a, b) => a.time - b.time);
    const rows = entries.map(rowFor);
    const listed = new Set(rows);
    for (const row of [...list.children]) if (!listed.has(row)) row.remove();
    let at = list.firstElementChild;
    for (const row of rows) {
      if (row === at) at = at.nextElementSibling;
      else list.insertBefore(row, at);
    }
    if (follows) latest();
    else syncArrow();
  };
  return { viewport, latest, update };
}

function chip(path, removeLabel, remove) {
  const node = element('div', 'thought-chip');
  const label = element('span');
  const clear = iconButton(removeLabel, 'M6 6l12 12M6 18 18 6', remove);
  node.append(svgIcon(path), label, clear);
  return {
    node,
    clear,
    show(text) {
      node.hidden = !text;
      label.textContent = text ?? '';
      label.title = label.textContent;
    },
  };
}

function composer({ save }) {
  const form = element('form', 'thought-write');
  const field = element('textarea');
  field.rows = 1;
  field.setAttribute('aria-label', 'Private note, saved in this browser');
  function sizeField() {
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight + 2}px`;
  }
  field.addEventListener('input', sizeField);
  field.maxLength = 4000;
  const chips = element('div', 'thought-chips');
  const selection = chip(
    'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
    'Remove location link',
    () => reference(null),
  );
  const picker = element('input');
  picker.type = 'file';
  picker.accept = 'image/*,audio/*';
  picker.hidden = true;
  const attachment = chip(
    'M20 11 11 20a6 6 0 0 1-8-8l9-9a4 4 0 0 1 6 6l-9 9a2 2 0 0 1-3-3l9-9',
    'Remove attachment',
    () => {
      picker.value = '';
      updateFile();
    },
  );
  chips.append(selection.node, attachment.node);
  function updateFile() {
    const file = picker.files[0];
    attachment.show(file?.name);
    if (file && file.size > attachmentLimit) message('Choose an attachment under 900 KB.');
  }
  const row = element('div', 'thought-entry');
  const addMedia = iconButton('Attach photo or audio', 'M12 4v16M4 12h16', () => picker.click());
  const submit = iconButton('Save private note', 'M3 3l18 9-18 9 3-9zM6 12h15');
  submit.className = 'thought-save';
  submit.type = 'submit';
  row.append(addMedia, field, submit);
  let subject = null;
  function reference(next) {
    subject = next;
    selection.show(next?.label);
  }
  reference(null);
  updateFile();
  picker.addEventListener('change', updateFile);
  form.append(picker, chips, row);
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
    const controls = [submit, field, addMedia, selection.clear, attachment.clear];
    for (const control of controls) control.disabled = true;
    try {
      const view = save.snapshot();
      const media = file && { kind: file.type.split('/')[0], name: file.name, url: await readMedia(file) };
      if (save.note(text, linked, view, media)) {
        field.value = picker.value = '';
        sizeField();
        updateFile();
      }
    } catch (error) {
      message(`Could not save the note. ${error.message}`);
    } finally {
      for (const control of controls) control.disabled = false;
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

export function startConsciousness({ id, current, restore, close, diagnostics, fail }) {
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
      requestAnimationFrame(history.latest);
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
  /** where what goes on now is shown: after the last entry */
  const going = element('div');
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
  // The pressure numbers: updated only while this panel is open, and the timer stops once they stop changing.
  let ticker = 0;
  let still = 0;
  function refresh() {
    ticker = 0;
    if (panel.hidden) return;
    const { flight, pressure } = diagnostics();
    const text = formatNumbers(pressure.snapshot(), flight);
    still = text === readout.textContent ? still + 1 : 0;
    readout.textContent = text;
    if (still < 2 || pressure.pending) ticker = window.setTimeout(refresh, 250);
  }
  /** A new measurement or draw: show it now if the panel is open, and start following it again. */
  function numbers() {
    still = 0;
    if (!panel.hidden && !ticker) refresh();
  }
  host.append(history.viewport, going, back, write.form);
  new MutationObserver(() => {
    clearTimeout(ticker);
    ticker = 0;
    if (panel.hidden) return;
    refresh();
    history.latest();
  }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  history.update(notes, events);
  onMessage(() => history.update(notes, events));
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
    going,
    select,
    record,
    present,
    numbers,
    busy: (busy) => toggle.classList.toggle('thought-busy', busy),
  };
}
