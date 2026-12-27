// Where the person at the page really is, for the sliders that can go there (eye.js): the moment by their own clock, and
// their latitude by their browser, which is asked for only when they press Here, or read when they have allowed it before.
import { message } from './messages.js';
import { momentOf } from './orientation.js';

/** milliseconds a browser may look for where it is, and how old an answer it may give */
const LOOKS = 15_000;
const OLD = 3_600_000;

/** @param {() => void} changed when more is known */
export function createPresent(changed) {
  /** degrees, to a tenth: about 11 km. It stays in the page until someone goes there @type {number | null} */
  let latitude = null;
  let looking = false;
  let asked = false;
  /** @returns {Promise<boolean>} whether it is known now */
  async function look() {
    if (looking) return false;
    looking = true;
    changed();
    try {
      if (!navigator.geolocation) throw new Error('this browser cannot tell a page where it is');
      /** @type {GeolocationPosition} */
      const found = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: LOOKS, maximumAge: OLD });
      });
      if (!Number.isFinite(found.coords.latitude)) throw new Error('the browser gave a place with no latitude');
      latitude = Math.round(found.coords.latitude * 10) / 10;
      return true;
    } catch (error) {
      const refused = error.code === 1;
      const next = refused
        ? 'Allow this page your location in the browser, then press Here again.'
        : 'Press Here again.';
      message(`Where you are is not known: ${error.message || `error ${error.code}`}. ${next}`, { wrong: true });
      return false;
    } finally {
      looking = false;
      changed();
    }
  }
  return {
    /** What a slider would show were it there: null if it has no such place, or it is not known.
     * @param {string} axis @returns {{date: string, hour: number} | {latitude: number} | null} */
    of(axis) {
      if (axis === 'date' || axis === 'hour') return momentOf(new Date());
      return axis === 'latitude' && latitude !== null ? { latitude } : null;
    },
    looking: () => looking,
    look,
    /** The latitude slider is open: read where they are, if they have let this page know before. */
    async allowed() {
      if (asked || latitude !== null) return;
      asked = true;
      try {
        const { state } = await navigator.permissions.query({ name: 'geolocation' });
        if (state === 'granted') await look();
      } catch (error) {
        message(`Whether this page may know where you are could not be read: ${String(error)}. Here still asks.`);
      }
    },
  };
}
