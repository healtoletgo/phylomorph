// src/arising/messages.js
var messages = [];
var changes = new EventTarget();
function onMessage(render) {
  changes.addEventListener("message", render);
}
var KEPT = 500;
var seen = /* @__PURE__ */ new Map();
function status(output, label) {
  output.textContent = label;
  message(label);
}
function message(label, how = {}) {
  if (!label) return void 0;
  const old = seen.get(label);
  if (!old) {
    const entry = { time: Date.now(), label, key: label, ...how };
    seen.set(label, entry);
    return add(entry);
  }
  const count = (old.count ?? 1) + 1;
  Object.assign(old, { time: Date.now(), count, label: `${label} \xD7${count}`, ...how });
  messages.splice(messages.indexOf(old), 1);
  return add(old);
}
var happened = (label, how = {}) => add({ time: Date.now(), label, ...how });
function add(entry) {
  messages.push(entry);
  tell();
  return entry;
}
var said = (label) => add({ time: Date.now(), label, said: true });
var recalled = (label, time) => add({ time, label, said: true });
function told(change) {
  messages.forEach(change);
  tell();
}
function answered(line, label, how = {}) {
  line.wrong = how.wrong === true;
  const since = messages.slice(messages.indexOf(line) + 1);
  const made = since.find((one) => !one.said && !one.to && (one.key ?? one.label) === label);
  if (!made) return add({ time: Date.now(), label, to: line, ...how });
  Object.assign(made, { to: line, ...how });
  tell();
  return made;
}
var answerTo = (line) => messages.findLast((one) => one.to === line);
function removeRefused(label) {
  const gone = messages.filter((one) => one.said && one.wrong && one.label === label);
  for (const one of messages.filter((it) => gone.includes(it) || it.to && gone.includes(it.to))) {
    messages.splice(messages.indexOf(one), 1);
    if (one.key !== void 0 && seen.get(one.key) === one) seen.delete(one.key);
  }
  tell();
}
function storyOf(error) {
  const through = /* @__PURE__ */ new Set();
  const chain = [];
  for (let cause = error; cause != null && !through.has(cause); cause = cause.cause) {
    through.add(cause);
    const [words, stack] = [String(cause), String(cause.stack ?? "")];
    chain.push(stack.includes(words) ? stack : `${words}
${stack}`);
  }
  return chain.join("\nCaused by ");
}
var reported = ({ time, label, said: by, more }) => `${new Date(time).toISOString()}  ${by ? "> " : ""}${label}${more ? `
${more}` : ""}`;
function tell() {
  if (messages.length > KEPT) {
    const [first] = messages;
    const note = first.dropped === void 0 ? { time: first.time, label: "", dropped: 0 } : first;
    if (note !== first) messages.unshift(note);
    for (const gone of messages.splice(1, messages.length - KEPT)) {
      seen.delete(gone.key);
      note.dropped = (note.dropped ?? 0) + (gone.count ?? 1);
    }
    note.label = `${note.dropped} earlier messages were dropped; Messages keeps the latest ${KEPT}.`;
  }
  changes.dispatchEvent(new Event("message"));
}
async function waitFor(name, work, limit = 30) {
  let waited = 0;
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setInterval(() => {
      waited++;
      if (waited === 1) message(`Still waiting for ${name}.`);
      if (waited >= limit) reject(new Error(`Timed out waiting for ${name} after ${limit} s. Reload the scene.`));
    }, 1e3);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearInterval(timer);
  }
}

export {
  messages,
  onMessage,
  status,
  message,
  happened,
  said,
  recalled,
  told,
  answered,
  answerTo,
  removeRefused,
  storyOf,
  reported,
  waitFor
};
