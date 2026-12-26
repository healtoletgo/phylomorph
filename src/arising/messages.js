// @ts-check
// The conversation: everything said to the scene, everything it answers, and what happens in it, each a line, in order. All
// that a person reads is a view of it: the history lists the lines, and an answer over the picture is one of them.
/**
 * `said`: a person or an agent said it; else the page did. `wrong`: it could not be done; on a line said, that it was refused.
 * `to`: the line it answers. `part`: what a line added to the scene that is there still. `more`: what a report needs besides. (Startup can report progress before the viewer and the field exist.)
 * @typedef {{time: number, label: string, key?: string, count?: number, dropped?: number, said?: boolean, wrong?: boolean,
 *   to?: Message, more?: string, part?: {name: string, remove: () => Promise<void>}}} Message
 */
/** @type {Message[]} */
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
/** Log `label`: the same text again counts (×N), and is the latest line again. @param {string} label
 * @param {{wrong?: boolean, more?: string}} [how] @returns {Message | undefined} the line it is */
export function message(label, how = {}) {
  if (!label) return undefined;
  const old = seen.get(label);
  if (!old) {
    const entry = { time: Date.now(), label, key: label, ...how };
    seen.set(label, entry);
    return add(entry);
  }
  const count = (old.count ?? 1) + 1;
  Object.assign(old, { time: Date.now(), count, label: `${label} ×${count}`, ...how });
  messages.splice(messages.indexOf(old), 1);
  return add(old);
}
/** Log that something happened, in its place in time: the same again is another entry. @param {string} label
 * @param {{wrong?: boolean}} [how] */
export const happened = (label, how = {}) => add({ time: Date.now(), label, ...how });
/** @param {Message} entry @returns {Message} */
function add(entry) {
  messages.push(entry);
  tell();
  return entry;
}
/** Someone says a line. @param {string} label */
export const said = (label) => add({ time: Date.now(), label, said: true });
/** A line said before the page was opened, whose part is in the scene again. @param {string} label @param {number} time */
export const recalled = (label, time) => add({ time, label, said: true });
/** Change what the messages say of themselves, and have them shown again. @param {(one: Message) => void} change */
export function told(change) {
  messages.forEach(change);
  tell();
}
/** The page answers a line. What the scene has already told of it since is the answer, and is not told twice.
 * @param {Message} line @param {string} label @param {{wrong?: boolean, more?: string}} [how] @returns {Message} */
export function answered(line, label, how = {}) {
  line.wrong = how.wrong === true;
  const since = messages.slice(messages.indexOf(line) + 1);
  const made = since.find((one) => !one.said && !one.to && (one.key ?? one.label) === label);
  if (!made) return add({ time: Date.now(), label, to: line, ...how });
  Object.assign(made, { to: line, ...how });
  tell();
  return made;
}
/** The answer to a line. @param {Message} line */
export const answerTo = (line) => messages.findLast((one) => one.to === line);
/** Take out the lines that said this and were refused, with their answers: it is kept as a private note instead, and is no
 * longer in what a report copies. @param {string} label */
export function removeRefused(label) {
  const gone = messages.filter((one) => one.said && one.wrong && one.label === label);
  for (const one of messages.filter((it) => gone.includes(it) || (it.to && gone.includes(it.to)))) {
    messages.splice(messages.indexOf(one), 1);
    // (or the same text later would be counted on a line that is gone)
    if (one.key !== undefined && seen.get(one.key) === one) seen.delete(one.key);
  }
  tell();
}
/** An error's words and stack, and those of each of its causes. @param {any} error */
export function storyOf(error) {
  const through = new Set();
  const chain = [];
  for (let cause = error; cause != null && !through.has(cause); cause = cause.cause) {
    through.add(cause);
    // (Safari's stack leaves the words out)
    const [words, stack] = [String(cause), String(cause.stack ?? '')];
    chain.push(stack.includes(words) ? stack : `${words}\n${stack}`);
  }
  return chain.join('\nCaused by ');
}
/** A message as a report has it. @param {Message} entry */
export const reported = ({ time, label, said: by, more }) =>
  `${new Date(time).toISOString()}  ${by ? '> ' : ''}${label}${more ? `\n${more}` : ''}`;
function tell() {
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
