import { waitFor } from './messages.js';

/**
 * What a worker makes of what it is asked: seconds of work the page does not wait on. `name` is its file, `doing` the
 * words an error starts with.
 * @param {string} name @param {string} doing @param {any} asked @returns {Promise<any>}
 */
export async function ask(name, doing, asked) {
  const worker = new Worker(new URL(`./${name}.js?v=BUILD_ID`, import.meta.url), { type: 'module' });
  try {
    const reply = new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => resolve(data);
      worker.onmessageerror = () => reject(new Error(`${doing}: unreadable reply from ${name}.js.`));
      worker.onerror = (event) => {
        const why = event.message || `${name}.js did not load`;
        reject(new Error(`${doing}: ${why} (${event.filename ?? ''}:${event.lineno ?? ''}). Reload the page.`));
      };
      worker.postMessage(asked);
    });
    return await waitFor(`${doing} (${name}.js)`, reply);
  } finally {
    worker.terminate();
  }
}
