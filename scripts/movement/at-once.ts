// Long jobs shared among a few workers. This is the only place that says how many: the machine has other work to do.
import { Worker } from 'node:worker_threads';

export const AT_ONCE = 3;
/** what one worker may keep, MB: with no limit each lets several GB of what it is done with pile up before it clears any */
const ROOM = 2048;
/** Have the file `self` run as a worker on every item, and give what came of each, in the order of the items: how many workers there
 * are changes nothing. A worker finds its share in `workerData.mine` and the rest of `data` beside it, and posts one result an item. */
export async function atOnce<T>(self: string, items: readonly unknown[], data: object = {}): Promise<T[]> {
  const parts = await Promise.all(
    Array.from(
      { length: AT_ONCE },
      (_, part) =>
        new Promise<T[]>((done, fail) => {
          const mine = items.filter((_item, i) => i % AT_ONCE === part);
          const run = new Worker(new URL(self), {
            workerData: { ...data, mine },
            resourceLimits: { maxOldGenerationSizeMb: ROOM },
          });
          let answered = false;
          run.on('message', (made: T[]) => {
            answered = true;
            if (made.length === mine.length) done(made);
            else fail(new Error(`A worker of ${self} was given ${mine.length} things to do and did ${made.length}.`));
          });
          run.on('error', fail);
          run.on('exit', (code) => {
            if (code || !answered)
              fail(new Error(`A worker of ${self} ended with ${code}${answered ? '' : ' and gave no answer'}.`));
          });
        }),
    ),
  );
  return items.map((_, i) => (parts[i % AT_ONCE] as T[])[Math.floor(i / AT_ONCE)] as T);
}
