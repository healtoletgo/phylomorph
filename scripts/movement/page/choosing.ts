// Asks the worker (worker.ts) which way to go, one question at a time.
import type { Pose } from '../../../src/arising/body.ts';
import type { Choice } from '../library.ts';
import { say } from './messages.ts';

export interface Asked {
  id: number;
  start: Pose;
  entry: number;
  mirrored: boolean;
}
export type Told = { id: number; choice: Choice } | { id: number; error: string } | { broken: string };
interface Waiting {
  asked: Asked;
  done: (choice: Choice | null) => void;
  fail: (error: Error) => void;
}
/** asks for the choice; it comes to null if the same asker has asked for another since */
export type Chooser = (start: Pose, entry: number, mirrored: boolean) => Promise<Choice | null>;

/** Askers who share the worker, which is made when it is first asked, or `now`: it reads the whole library.
 * Each has one question at most that waits, the last: what it asked before is not worked out any more, or if
 * it is being worked out its answer is dropped. */
export function choosers(made: () => Worker, now = false): () => Chooser {
  let worker: Worker | null = null;
  const slots: (Waiting | null)[] = [];
  let busy: { one: Waiting; slot: number } | null = null;
  let broken: Error | null = null;
  let ids = 0;
  function next(): void {
    if (busy) return;
    const slot = slots.findIndex(Boolean);
    const one = slots[slot];
    if (!one) return;
    [busy, slots[slot]] = [{ one, slot }, null];
    working().postMessage(one.asked);
  }
  function breaks(why: string): void {
    broken = new Error(`What chooses the ways has stopped: ${why}. Load the page again.`);
    say(broken.message);
    for (const one of [busy?.one, ...slots]) one?.fail(broken);
    slots.fill(null);
    busy = null;
  }
  const told = ({ data }: MessageEvent<Told>): void => {
    if ('broken' in data) {
      breaks(data.broken);
      return;
    }
    if (broken) return;
    if (busy?.one.asked.id !== data.id)
      throw new Error(`The worker answered question ${data.id}, which was not asked.`);
    const { one } = busy;
    busy = null;
    if ('error' in data) one.fail(new Error(data.error));
    else one.done(data.choice);
    next();
  };
  function working(): Worker {
    if (worker) return worker;
    worker = made();
    worker.onmessage = told;
    worker.onerror = (e) => breaks(e.message || 'it could not be loaded');
    return worker;
  }
  if (now) working();
  return () => {
    const slot = slots.push(null) - 1;
    return (start, entry, mirrored) =>
      new Promise((done, fail) => {
        if (broken) return fail(broken);
        slots[slot]?.done(null);
        if (busy?.slot === slot) busy.one.done(null);
        // (as it is now: the page may go on with the body)
        const asked = { id: ++ids, start: { p: [...start.p] as Pose['p'], q: start.q.slice() }, entry, mirrored };
        slots[slot] = { asked, done, fail };
        next();
      });
  };
}
