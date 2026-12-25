// @ts-check
// The worker the scene's language is read in (reader.js); the page's side of it is reading.js.
import { DiagError } from '../landfall/form/diagnostics.ts';
import { Mistake } from './mistake.ts';
import { createReader } from './reader.js';

/** @type {any} */
let reader = null;
self.onmessage = ({ data: { id, ask, of } }) => {
  try {
    if (ask === 'open') reader = createReader(of[0], of[1]);
    self.postMessage({ id, answer: ask === 'open' ? null : reader[ask](...of) });
  } catch (error) {
    // (an error keeps only its words on the way, so what kind it is goes beside it)
    const kind = error instanceof DiagError ? { diag: error.diag } : { mistake: error instanceof Mistake };
    self.postMessage({
      id,
      wrong: {
        ...kind,
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : '',
      },
    });
  }
};
