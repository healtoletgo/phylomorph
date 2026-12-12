// The current's solve off the page's thread (a module Worker): the page posts the bed, the world's flow and the last potential; the worker answers with the field when it has settled,
// or with the error's words. Nothing here touches the page.

import { currentOf, type WorldPart } from './current.ts';

export type CurrentJob = { id: number; bed: Float32Array; world: WorldPart; warm?: Float32Array };
export type CurrentReply =
  | { id: number; on: boolean; data: Float32Array; notes: string[]; phi?: Float32Array; ms: number }
  | { id: number; error: string; stack?: string };

declare const self: {
  onmessage: ((e: { data: CurrentJob }) => void) | null;
  postMessage: (m: CurrentReply, transfer?: Transferable[]) => void;
};

self.onmessage = (e) => {
  const { id, bed, world, warm } = e.data;
  try {
    const t0 = performance.now();
    const c = currentOf(bed, world, warm);
    const reply: CurrentReply = {
      id,
      on: c.on,
      data: c.data,
      notes: c.notes,
      ...(c.phi ? { phi: c.phi } : {}),
      ms: performance.now() - t0,
    };
    self.postMessage(reply, [c.data.buffer, ...(c.phi ? [c.phi.buffer] : [])]);
  } catch (err) {
    self.postMessage({
      id,
      error: err instanceof Error ? err.message : String(err),
      ...(err instanceof Error && err.stack ? { stack: err.stack } : {}),
    });
  }
};
