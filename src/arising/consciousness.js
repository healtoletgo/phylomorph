import { message, messages, onMessage } from './messages.js';

const eventsKept = 36;
const attachmentLimit = 900 * 1024;
const shortDate = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function readNotes(key) {
  const saved = JSON.parse(localStorage.getItem(key) ?? '[]');
  if (!Array.isArray(saved)) throw new Error('The saved history is not a list of notes.');
  return saved;
}

function readableNote(note) {
  if (!note?.note || typeof note.id !== 'string' || !note.id || typeof note.text !== 'string') return null;
  if (!note.view || typeof note.view !== 'object' || Array.isArray(note.view)) return null;
  if (note.subject != null && typeof note.subject.label !== 'string') return null;
  const { attachment } = note;
  if (
    attachment != null &&
    (!['image', 'audio'].includes(attachment.kind) ||
      typeof attachment.name !== 'string' ||
      typeof attachment.url !== 'string')
  )
    return null;
  const time = typeof note.time === 'string' ? Date.parse(note.time) : note.time;
  if (typeof time !== 'number' || !Number.isFinite(new Date(time).getTime())) return null;
  return { ...note, time };
}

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
  const controls = [submit, field, picker, addMedia, selection.clear, attachment.clear];
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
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
    for (const control of controls) control.disabled = true;
    try {
      const view = save.snapshot();
      const media = file && { kind: file.type.split('/')[0], name: file.name, url: await readMedia(file) };
      if (await save.note(text, linked, view, media)) {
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

export function startConsciousness({ id, current, restore, close, fail }) {
  const host = document.querySelector('#thought-content');
  const toggle = document.querySelector('#thoughts-toggle');
  const key = `arising-thoughts:${id}`;
  let notes = [];
  let noteRows = new Map();
  let skipped = 0;
  const events = [];
  let previous = null;
  let moving = false;
  const show = recall();
  function refresh() {
    try {
      const saved = readNotes(key);
      const ids = new Map();
      for (const entry of saved) ids.set(entry?.id, (ids.get(entry?.id) ?? 0) + 1);
      const rows = new Map();
      for (const entry of saved) {
        if (ids.get(entry?.id) !== 1) continue;
        const data = JSON.stringify(entry);
        const note = noteRows.get(data) ?? readableNote(entry);
        if (note) rows.set(data, note);
      }
      noteRows = rows;
      notes = [...rows.values()];
      const hidden = saved.length - notes.length;
      if (hidden && hidden !== skipped) message(`Saved notes could not be read (${hidden}). Their data was kept.`);
      skipped = hidden;
      history.update(notes, events);
    } catch (error) {
      message(`Could not read saved notes. ${error.message}`);
    }
  }
  async function persist(noteId, note, confirmation) {
    try {
      if (!navigator.locks) throw new Error('This browser cannot safely update notes across tabs.');
      await navigator.locks.request(key, { signal: AbortSignal.timeout(3000) }, () => {
        const saved = readNotes(key);
        const matches = saved.filter((entry) => entry?.id === noteId);
        if (note ? matches.length !== 0 : matches.length !== 1 || !readableNote(matches[0]))
          throw new Error('The saved note changed in another tab.');
        const next = note ? [...saved, note] : saved.filter((entry) => entry?.id !== noteId);
        localStorage.setItem(key, JSON.stringify(next));
      });
    } catch (error) {
      message(`Could not update saved notes. ${error.message}`);
      return false;
    }
    refresh();
    message(confirmation);
    requestAnimationFrame(history.latest);
    return true;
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
    remove: async (noteId) => {
      if (await persist(noteId, null, 'Note deleted.')) show(null);
    },
  });
  const write = composer({
    save: {
      snapshot: current,
      note: (body, subject, view, attachment) => {
        const note = { id: crypto.randomUUID(), note: true, time: Date.now(), text: body, subject, view, attachment };
        return persist(note.id, note, 'Note saved on this device.');
      },
    },
  });
  const panel = document.getElementById('thoughts');
  host.append(history.viewport, going, back, write.form);
  new MutationObserver(() => {
    if (!panel.hidden) history.latest();
  }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  onMessage(() => history.update(notes, events));
  refresh();
  window.addEventListener('storage', (event) => {
    if (event.storageArea === localStorage && (event.key === key || event.key === null)) refresh();
  });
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
    busy: (busy) => toggle.classList.toggle('thought-busy', busy),
  };
}
