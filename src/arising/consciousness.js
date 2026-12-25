import { action, element, iconButton } from './elements.js';
import { happened, message, messages, onMessage } from './messages.js';
import { createSayField } from './say-field.js';

const eventsKept = 36;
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
      row.classList.toggle('said', entry.said === true);
      row.classList.toggle('wrong', entry.wrong === true);
      row.append(element('span', 'thought-message', entry.label), time);
      if (entry.part) {
        const { name, remove: take } = entry.part;
        const button = action('Remove', () => void take(), 'thought-remove');
        button.setAttribute('aria-label', `Remove ${name} from the scene`);
        row.append(button);
      }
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
    if (!made || made.label !== entry.label || made.wrong !== entry.wrong || made.part !== entry.part) {
      made?.row.remove(); // a repeated or recounted message: draw its row again
      made = { row: mark(entry), label: entry.label, wrong: entry.wrong, part: entry.part };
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
  /** Keep a note, or take one out; it gives why it could not, or nothing. */
  async function persist(noteId, note) {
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
      return `Could not update saved notes. ${error.message}`;
    }
    refresh();
    requestAnimationFrame(history.latest);
    return '';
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
      const why = await persist(noteId, null);
      happened(why || 'Note deleted.');
      if (!why) show(null);
    },
  });
  const write = createSayField(document.getElementById('say'), {
    snapshot: current,
    note: (body, subject, view, attachment) => {
      const note = { id: crypto.randomUUID(), note: true, time: Date.now(), text: body, subject, view, attachment };
      return persist(note.id, note);
    },
  });
  const panel = document.getElementById('thoughts');
  host.append(history.viewport, going, back);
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
    /** what a line in the field is said to, once there is a scene that listens; till then it is a note */
    listens: write.listens,
    select,
    record,
    present,
    busy: (busy) => toggle.classList.toggle('thought-busy', busy),
  };
}
