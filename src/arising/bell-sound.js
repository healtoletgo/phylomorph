// @ts-check
import { strike } from '../sound/strike.ts';

// What the bell sounds like (bell.js): a bell of Bell & Silence, worked out from its resonances with no recording (src/sound).

const BELL = 'Earth'; // which of Bell & Silence's bells it is
const AHEAD = 90; // seconds before it is due that a stroke is given to the sound's clock
const LATE = 3; // seconds after it is due that a stroke still sounds, when the browser held it back
const GOES = 1; // seconds to die away, cut off

/** @param {ReturnType<typeof import('./sounds.js').createSounds>} sounds */
export function createBellSound(sounds) {
  let long = /** @type {number|null} */ (null);
  /** @param {AudioContext} context */
  async function make(context) {
    const { rate, channels } = await strike(BELL);
    const sound = context.createBuffer(channels.length, channels[0].length, rate);
    for (const [i, channel] of channels.entries()) sound.copyToChannel(channel, i);
    long = sound.duration;
    return sound;
  }
  /** The sound of one bell. Each stroke is given to the sound's own clock well before it is due, so a picture that falls behind
   * never holds it up. @param {{count: number, interval: number}} of @param {number} began by its own time
   * @param {import('./processes.js').With} with_ */
  function begin({ count, interval }, began, with_) {
    const { time, alone } = with_;
    let on = /** @type {{context: AudioContext, sound: AudioBuffer, out: GainNode}|null} */ (null);
    /** the next stroke to give, and the timer that gives them */
    let next = 0;
    let timer = 0;
    /** those given, and when each sounds, by the sound's clock */
    let given = /** @type {{i: number, at: number, source: AudioBufferSourceNode}[]} */ ([]);
    /** Give the sound's clock the strokes that are due soon. */
    function give() {
      if (!on || time.paused() || on.context.state !== 'running') return;
      const { context, sound, out } = on;
      for (; next < count; next++) {
        const due = began + next * interval - time.now();
        if (due > AHEAD) return;
        if (due < -LATE) continue;
        const source = new AudioBufferSourceNode(context, { buffer: sound });
        source.connect(out);
        const at = context.currentTime + Math.max(0, due);
        source.start(at);
        given.push({ i: next, at, source });
      }
      clearInterval(timer);
    }
    function giveOn() {
      clearInterval(timer);
      timer = window.setInterval(() => alone(give), (1000 * AHEAD) / 4);
      give();
    }
    /** The strokes that have not sounded are taken back, and one that is ringing rings out. */
    function pause() {
      clearInterval(timer);
      if (!on) return;
      const { currentTime } = on.context;
      const back = given.filter(({ at }) => at > currentTime);
      for (const { source } of back) source.stop();
      if (back[0]) next = back[0].i;
      given = [];
    }
    const again = () => {
      pause();
      giveOn();
    };
    const play = (context, sound, out) => {
      on = { context, sound, out };
      giveOn();
    };
    const one = sounds.begin('The bell', with_, make, play, { again });
    return {
      pause,
      resume: () => on && giveOn(),
      /** Fade what sounds, and give it no more strokes. */
      end() {
        clearInterval(timer);
        on = null;
        one.end(GOES);
      },
    };
  }
  /** `long()`: seconds a stroke rings, once its sound is made */
  return { begin, long: () => long };
}
