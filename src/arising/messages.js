// @ts-check
// Startup can report progress before the viewer and note composer exist.
/** @type {{time: number, label: string}[]} */
export const messages = [];
const changes = new EventTarget();
export function onMessage(render) {
  changes.addEventListener('message', render);
}
/** @param {string} label @param {HTMLElement | null} [output] */
export function message(label, output) {
  if (output) output.textContent = label;
  if (!label) return;
  messages.push({ time: Date.now(), label });
  changes.dispatchEvent(new Event('message'));
}
