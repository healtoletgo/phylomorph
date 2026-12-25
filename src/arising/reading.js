// @ts-check
// The page's side of the language's worker (reader-worker.js): it asks, and an answer or an error comes back as if it had been
// read here. A worker that fails, or never answers, is ended, and the next question starts another: it had nothing to lose.
import { DiagError } from '../landfall/form/diagnostics.ts';
import { waitFor } from './messages.js';
import { Mistake } from './mistake.ts';

/** @param {any} wrong what the worker could not do */
function errorOf({ diag, mistake, message, stack }) {
  if (diag) return new DiagError(diag);
  if (mistake) return new Mistake(message);
  return Object.assign(new Error(message), { stack });
}

/** @param {string} source the scene's file @param {string} library @returns {import('./reader.js').Asks} */
export function askReader(source, library) {
  /** @type {{ask: (ask: string, of: any[]) => Promise<any>, end: () => void} | null} */
  let open = null;
  function start() {
    const worker = new Worker(new URL('./reader-worker.js?v=BUILD_ID', import.meta.url), { type: 'module' });
    /** @type {Map<number, {resolve: (answer: any) => void, reject: (error: unknown) => void}>} */
    const waiting = new Map();
    let asked = 0;
    /** @param {Error} error */
    function fail(error) {
      worker.terminate();
      if (open === mine) open = null;
      for (const { reject } of waiting.values()) reject(error);
      waiting.clear();
    }
    worker.onmessage = ({ data: { id, answer, wrong } }) => {
      const one = waiting.get(id);
      waiting.delete(id);
      if (wrong) one?.reject(errorOf(wrong));
      else one?.resolve(answer);
    };
    worker.onmessageerror = () => fail(new Error('reader-worker.js sent an answer that could not be read.'));
    worker.onerror = (event) =>
      fail(
        new Error(
          `${event.message || 'reader-worker.js did not load'} (${event.filename ?? ''}:${event.lineno ?? ''})`,
        ),
      );
    const mine = {
      /** @param {string} ask @param {any[]} of */
      ask(ask, of) {
        const id = ++asked;
        return new Promise((resolve, reject) => {
          waiting.set(id, { resolve, reject });
          worker.postMessage({ id, ask, of });
        });
      },
      end: () => fail(new Error('The language took too long, and was stopped.')),
    };
    // (what is wrong with the file itself fails every question after it, which says so)
    mine.ask('open', [source, library]).catch(fail);
    return mine;
  }
  /** @param {string} ask */
  const question =
    (ask) =>
    async (/** @type {any[]} */ ...of) => {
      open ??= start();
      const one = open;
      const reply = one.ask(ask, of);
      try {
        return await waitFor('Reading what was said (reader-worker.js)', reply);
      } catch (error) {
        if (!(error instanceof DiagError || error instanceof Mistake)) one.end();
        throw error;
      }
    };
  return { line: question('line'), named: question('named'), added: question('added'), own: question('own') };
}
