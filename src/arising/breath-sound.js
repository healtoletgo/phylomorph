// @ts-check
import { BREATHS, breathOf, moments, ocean } from '../sound/breath.ts';

// What a breath sounds like, whoever breathes (breathing.js, attending.js): the ocean of Bell & Silence (src/sound/breath.ts).

const AHEAD = 3; // seconds before it is heard that its loudness is given to the sound's clock
const EASE = 0.12; // seconds it takes to fall quiet when it is paused
const GOES = 1.6; // seconds to die away, let go
const longOf = ({ count, inhale, exhale }) => count * (inhale + exhale);

/** @typedef {{pause: () => void, resume: () => void, end: () => void}} Sounding */

/** @param {ReturnType<typeof import('./sounds.js').createSounds>} sounds
 * @param {ReturnType<typeof import('./breath.js').createBreath>} breath the scene's, which these lead */
export function createBreathSound(sounds, breath) {
  /** The sound of some breaths, one after another. @param {import('../sound/breath.ts').Breaths} of
   * @param {number} began when the first begins, by its own time @param {import('./processes.js').With} with_ @returns {Sounding} */
  function begin(of, began, with_) {
    const { time, alone, say } = with_;
    const letGo = breath.lead(of, began, time);
    if ([of.inhale, of.exhale].some((x) => x < BREATHS.least || x > BREATHS.most)) {
      say(`These breaths are silent: one in or out sounds when it takes ${BREATHS.least} to ${BREATHS.most} s.`);
      return { pause() {}, resume() {}, end: letGo };
    }
    const until = moments(of);
    let on = /** @type {{context: AudioContext, sounding: ReturnType<typeof ocean>}|null} */ (null);
    let timer = 0;
    /** those told and not yet heard, kept so that a pause can take them back @type {import('../sound/breath.ts').Moment[]} */
    let told = [];
    /** @param {import('../sound/breath.ts').Moment[]} some */
    function schedule(some) {
      if (!on) return;
      const { context, sounding } = on;
      const start = context.currentTime + began - time.now();
      for (const { t: at, loud, bright } of some) {
        const t = start + at;
        if (t < context.currentTime + 0.03) continue;
        sounding.loud.linearRampToValueAtTime(loud, t);
        for (const low of sounding.bright) low.linearRampToValueAtTime(bright, t);
      }
    }
    function give() {
      if (!on || time.paused() || on.context.state !== 'running') return;
      const t = time.now() - began;
      if (t > longOf(of) + EASE) return end();
      const more = until(t + AHEAD);
      schedule(more);
      told = [...told.filter((moment) => moment.t > t), ...more];
    }
    /** Drop what was given, each value held where it is. */
    function hold() {
      if (!on) return;
      const { currentTime } = on.context;
      for (const value of [on.sounding.loud, ...on.sounding.bright]) {
        value.cancelScheduledValues(currentTime);
        value.setValueAtTime(value.value, currentTime);
      }
    }
    function giveOn() {
      clearInterval(timer);
      timer = window.setInterval(() => alone(give), 500);
      hold();
      schedule(told);
      give();
    }
    function end() {
      letGo();
      clearInterval(timer);
      one.end(GOES);
      on?.sounding.stop(on.context.currentTime + 2 * GOES);
      on = null;
    }
    const again = () => {
      if (!time.paused()) giveOn();
    };
    const play = (context, made, out) => {
      on = { context, sounding: ocean(context, made, out) };
      again();
    };
    const one = sounds.begin('The breath', with_, breathOf, play, { again });
    return {
      pause() {
        clearInterval(timer);
        hold();
        on?.sounding.loud.setTargetAtTime(0, on.context.currentTime, EASE);
      },
      resume: () => on && giveOn(),
      end,
    };
  }
  return { begin };
}
