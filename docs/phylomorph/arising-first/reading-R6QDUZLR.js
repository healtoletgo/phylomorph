import {
  DiagError
} from "./chunk-KYCZK7F3.js";
import {
  Mistake
} from "./chunk-IVYYABCI.js";
import {
  waitFor
} from "./chunk-4IKX3TAF.js";

// src/arising/reading.js
function errorOf({ diag, mistake, message, stack }) {
  if (diag) return new DiagError(diag);
  if (mistake) return new Mistake(message);
  return Object.assign(new Error(message), { stack });
}
function askReader(source, library) {
  let open = null;
  function start() {
    const worker = new Worker(new URL("./reader-worker.js?v=2639b971", import.meta.url), { type: "module" });
    const waiting = /* @__PURE__ */ new Map();
    let asked = 0;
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
    worker.onmessageerror = () => fail(new Error("reader-worker.js sent an answer that could not be read."));
    worker.onerror = (event) => fail(
      new Error(
        `${event.message || "reader-worker.js did not load"} (${event.filename ?? ""}:${event.lineno ?? ""})`
      )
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
      end: () => fail(new Error("The language took too long, and was stopped."))
    };
    mine.ask("open", [source, library]).catch(fail);
    return mine;
  }
  const question = (ask) => async (...of) => {
    open ??= start();
    const one = open;
    const reply = one.ask(ask, of);
    try {
      return await waitFor("Reading what was said (reader-worker.js)", reply);
    } catch (error) {
      if (!(error instanceof DiagError || error instanceof Mistake)) one.end();
      throw error;
    }
  };
  return { line: question("line"), named: question("named"), added: question("added"), own: question("own") };
}
export {
  askReader
};
