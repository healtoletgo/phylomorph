// The worker that lays the populations of flowers when a line adds one: half a million points, which the page does not wait on.
import { bedsMap, type Sown } from './bed-map.ts';
import { Mistake } from './mistake.ts';
// @ts-expect-error (Arising's own modules are JavaScript, checked by tsconfig.arising.json)
import { readLayout } from './radial.js';

self.onmessage = ({ data: { layout, ...sown } }: MessageEvent<Sown & { layout: ArrayLike<number> }>) => {
  readLayout(layout);
  try {
    self.postMessage({ map: bedsMap(sown) });
  } catch (error) {
    // (a person's own mistake is told where they made it; any other is the page's, and ends the worker)
    if (!(error instanceof Mistake)) throw error;
    self.postMessage({ mistake: error.message });
  }
};
