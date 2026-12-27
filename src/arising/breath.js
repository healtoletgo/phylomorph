// @ts-check
import { airOf, BREATHS } from '../sound/breath.ts';
import { ease } from './curves.js';

// The breath of the scene: there is one, the person's own (Shawn, 2026-12-27). It is slow and goes on by itself, until a guided
// breathing or an attending leads it. How full it is goes into the picture's values (light.wgsl, breathNow), and all that breathes
// reads it there; a heart asks how its air flows.

/** seconds a breath takes that nobody leads, and the share of it that is in: a body at rest lets go more slowly */
const OWN = 9;
const IN = 0.44;
const WRITTEN = { count: Infinity, inhale: IN * OWN, exhale: (1 - IN) * OWN };
/** how far round it is, of 1 with its fullest at a half, so much of its time into it; and the other way about */
const roundAt = (/** @type {number} */ share) => (share < IN ? share / (2 * IN) : 1 - (1 - share) / (2 * (1 - IN)));
const shareOf = (/** @type {number} */ round) => (round < 0.5 ? 2 * IN * round : 1 - 2 * (1 - IN) * (1 - round));
/** seconds it takes to come over to who leads it */
const JOINS = 1.5;
/** how full it stays when nothing may move by itself */
const RESTS = 0.7;

/** How full a breath is that is led, 0 to 1, so many seconds after the first began.
 * @param {{inhale: number, exhale: number}} of @param {number} t */
export function fullness({ inhale, exhale }, t) {
  const into = t % (inhale + exhale);
  return into < inhale ? ease(into / inhale) : 1 - ease((into - inhale) / exhale);
}

/** @typedef {import('../sound/breath.ts').Breaths} Breaths
 * @param {() => number} clock the scene's, seconds @param {() => boolean} still */
export function createBreath(clock, still) {
  /** who leads it: the breaths, when the first begins by their own time, and how their air flows (null: no body can breathe so)
   * @type {{of: Breaths, began: number, time: import('./time.js').Time, flows: ReturnType<typeof airOf> | null} | null} */
  let guide = null;
  /** who led it at the last picture @type {Breaths | null} */
  let led = null;
  /** its own: how far through a breath it was, of 1, and when */
  let own = { share: 0, at: clock() };
  /** how full it was at the last picture, and how much fuller than its guide's it was when they took it */
  let full = 0;
  let gap = 0;

  const shareAt = (/** @type {number} */ at) => (((own.share + (at - own.at) / OWN) % 1) + 1) % 1;
  const into = (/** @type {NonNullable<typeof guide>} */ { time, began }) => time.now() - began;
  const longOf = (/** @type {Breaths} */ { count, inhale, exhale }) => count * (inhale + exhale);
  /** the breaths that lead it now, or null: none before the first and after the last */
  function leading() {
    if (!guide) return null;
    const t = into(guide);
    return t >= 0 && t < longOf(guide.of) ? guide.of : null;
  }

  return {
    /** Lead it. Gives what lets it go. @param {Breaths} of @param {number} began @param {import('./time.js').Time} time */
    lead(of, began, time) {
      const can = [of.inhale, of.exhale].every((x) => x >= BREATHS.least && x <= BREATHS.most);
      const mine = { of, began, time, flows: can ? airOf(of) : null };
      guide = mine;
      return () => {
        if (guide === mine) guide = null;
      };
    },
    /** How full it is at this picture, 0 to 1. @param {number | null} held the moment a measurement holds the clock at */
    now(held) {
      const at = held ?? clock();
      const of = leading();
      if (of && guide) {
        const t = into(guide);
        if (of !== led) gap = full - fullness(of, t);
        led = of;
        full = fullness(of, t) + gap * (1 - ease(t / JOINS));
      } else {
        // (let go, it goes on by itself from as full as it is, and out)
        if (led) own = { share: shareOf(1 - Math.acos(1 - 2 * Math.min(1, Math.max(0, full))) / (2 * Math.PI)), at };
        led = null;
        full = 0.5 - 0.5 * Math.cos(2 * Math.PI * roundAt(held === null ? shareAt(at) : (held / OWN) % 1));
      }
      return still() ? RESTS : full;
    },
    air: {
      /** How the air flows so many seconds from now: in is over 0, and out under. @param {number} ahead */
      at(ahead) {
        if (guide?.time.paused() && leading()) return 0;
        if (guide) {
          const t = into(guide) + ahead;
          if (t >= 0 && t < longOf(guide.of)) return guide.flows?.(t) ?? 0;
          if (t >= 0) return Math.sin(2 * Math.PI * roundAt(((t - longOf(guide.of)) / OWN) % 1));
        }
        return Math.sin(2 * Math.PI * roundAt(shareAt(clock() + ahead)));
      },
      /** the breaths going on now, as they are written */
      written: () => leading() ?? WRITTEN,
    },
  };
}

/** What plays a `breath`: it leads the one there is, is heard, and draws nothing.
 * @param {{breathSound: ReturnType<typeof import('./breath-sound.js').createBreathSound>, volume: HTMLInputElement}} given
 * @returns {import('./processes.js').Kind} */
export const createLed = ({ breathSound, volume }) => ({
  needs: ['breath'],
  uses: [],
  controls: [volume],
  /** @param {{inhale: number, exhale: number}} of */
  begin({ inhale, exhale }, _state, _view, with_) {
    let over = false;
    const { time, until = Infinity } = with_;
    const each = inhale + exhale;
    /** how many there are till its score is over (undefined: there is no end) */
    const count = until === Infinity ? undefined : Math.max(1, Math.round(until / each));
    /** which one it is, and whether in or out */
    function stage() {
      const t = time.now();
      return over ? null : { doing: t % each < inhale ? 'in' : 'out', breath: Math.floor(t / each), count };
    }
    const sound = breathSound.begin({ count: Infinity, inhale, exhale }, 0, with_);
    const end = () => {
      if (!over) sound.end();
      over = true;
    };
    return {
      ...{ moving: () => !over, stop: end, end, pause: sound.pause, resume: sound.resume },
      stage,
      progress() {
        const at = stage();
        return at && count ? `breath ${Math.min(count, at.breath + 1)} of ${count}` : `a breath of ${each} s`;
      },
    };
  },
});
