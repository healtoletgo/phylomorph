/**
 * What a worker makes of what it is asked: seconds of work the page does not wait on. `name` is its file, `doing` the
 * words an error starts with.
 * @param {string} name @param {string} doing @param {any} asked @returns {Promise<any>}
 */
export function ask(name, doing, asked) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL(`./${name}.js?v=BUILD_ID`, import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      worker.terminate();
      resolve(data);
    };
    worker.onerror = (event) => {
      worker.terminate();
      const why = event.message || `${name}.js did not load`;
      reject(new Error(`${doing}: ${why} (${event.filename ?? ''}:${event.lineno ?? ''}). Reload the page.`));
    };
    worker.postMessage(asked);
  });
}
