// @ts-check
// A lost GPU comes back only with a new page. The view is kept over the reload, so that the scene opens as it was.
import { renamed } from './lens.js';
import { message } from './messages.js';

const KEY = 'arising.reconnect';
/** the least time between two reloads, ms: a scene that loses the GPU each time it opens must not reload for ever */
const APART = 60000;

/** Open the scene again with this view. @returns whether it will; if not, the message says why, and the page stays.
 * @param {object} view @param {string} why */
export function reconnect(view, why) {
  try {
    const last = Number(JSON.parse(sessionStorage.getItem(KEY) ?? '{}').at ?? 0);
    if (Date.now() - last < APART) {
      message('The GPU was lost twice within a minute, so the scene was not opened again by itself. Reload the page.');
      return false;
    }
    if ([...document.querySelectorAll('textarea')].some((field) => field.value.trim())) {
      message(
        'The scene was not opened again by itself, to keep the note being written. Copy it, then reload the page.',
      );
      return false;
    }
    sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), scene: location.search, view, why }));
  } catch (error) {
    message(`Could not keep the view, so the scene was not opened again by itself. ${String(error)}. Reload the page.`);
    return false;
  }
  location.reload();
  return true;
}

/** Whether a view is kept for this scene. */
export function kept() {
  try {
    const { view, scene } = JSON.parse(sessionStorage.getItem(KEY) ?? '{}');
    return Boolean(view) && scene === location.search;
  } catch (error) {
    message(`Could not look for the view from before the GPU was lost. ${String(error)}`);
    return false;
  }
}

/** Give the view kept over the reload, once, to `open`. @param {(view: any) => void} open */
export function reconnected(open) {
  try {
    const { view, ...rest } = JSON.parse(sessionStorage.getItem(KEY) ?? '{}');
    if (!view) return;
    // (its time stays, for the least time between two)
    sessionStorage.setItem(KEY, JSON.stringify({ at: rest.at }));
    if (rest.scene !== location.search) return;
    message(`The GPU was lost at ${new Date(rest.at).toISOString()}, and the scene was opened again. ${rest.why}`);
    open(renamed(view));
  } catch (error) {
    message(`Could not bring back the view from before the GPU was lost. ${String(error)}`);
  }
}
