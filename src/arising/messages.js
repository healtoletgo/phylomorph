// @ts-check
// Startup can report progress before the viewer and note composer exist.
/** @type {{time: number, label: string, key?: string, count?: number, dropped?: number}[]} */
export const messages = [];
const changes = new EventTarget();
export function onMessage(render) {
  changes.addEventListener('message', render);
}
const KEPT = 500;
/** label -> its entry, so the same message again counts (×N) instead of adding a row. */
const seen = new Map();
/** Show `label` in `output`, and log it as a message. @param {HTMLElement} output @param {string} label */
export function status(output, label) {
  output.textContent = label;
  message(label);
}
/** Log `label`: the same text again counts (×N). @param {string} label */
export function message(label) {
  if (!label) return;
  const old = seen.get(label);
  if (old) {
    old.count = (old.count ?? 1) + 1;
    old.label = `${label} ×${old.count}`;
  } else {
    const entry = { time: Date.now(), label, key: label };
    messages.push(entry);
    seen.set(label, entry);
  }
  told();
}
/** Log that something happened, in its place in time: the same again is another entry. @param {string} label */
export function happened(label) {
  messages.push({ time: Date.now(), label });
  told();
}
function told() {
  if (messages.length > KEPT) {
    // The oldest go; the first entry says how many, and the copied report carries it.
    const [first] = messages;
    const note = first.dropped === undefined ? { time: first.time, label: '', dropped: 0 } : first;
    if (note !== first) messages.unshift(note);
    for (const gone of messages.splice(1, messages.length - KEPT)) {
      seen.delete(gone.key);
      note.dropped = (note.dropped ?? 0) + (gone.count ?? 1);
    }
    note.label = `${note.dropped} earlier messages were dropped; Messages keeps the latest ${KEPT}.`;
  }
  changes.dispatchEvent(new Event('message'));
}

/** Name slow work while it is pending, and give up on it after so many seconds. The caller cleans up what it began.
 * The seconds are counted one at a time while the page runs: a phone that slept through a load comes back to it, not to an error.
 * @template T @param {string} name @param {Promise<T>} work @param {number} limit seconds @returns {Promise<T>} */
export async function waitFor(name, work, limit = 30) {
  let waited = 0;
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setInterval(() => {
      waited++;
      if (waited === 1) message(`Still waiting for ${name}.`);
      if (waited >= limit) reject(new Error(`Timed out waiting for ${name} after ${limit} s. Reload the scene.`));
    }, 1000);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearInterval(timer);
  }
}
