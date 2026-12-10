// worker.js: the renderer's home when the browser can draw to an OffscreenCanvas in a worker. The page sends `init` with the canvas; everything after goes through render.js.
import { start } from './render.js?v=2026-12-10T05%3A33%3A04.971Z';
self.onmessage = (e) => {
  if (e.data.type !== 'init') return;
  start(e.data.canvas, self); // takes over self.onmessage
  self.onmessage(e);
};
