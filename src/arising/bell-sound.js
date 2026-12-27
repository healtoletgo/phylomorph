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
  /** The sound of one stroke. It is given to the sound's own clock well before it is due, so a picture that falls behind never holds
   * it up. @param {number} struck when it is due, by its own time @param {import('./processes.js').With} with_
   * @param {number} [pitch] times its own frequency */
  function begin(struck, with_, pitch = 1) {
    const { time, alone } = with_;
    let on = /** @type {{context: AudioContext, sound: AudioBuffer, out: GainNode}|null} */ (null);
    let timer = 0;
    /** the stroke, once given, and when it sounds, by the sound's clock */
    let given = /** @type {{at: number, source: AudioBufferSourceNode}|null} */ (null);
    function give() {
      if (!on || given || time.paused() || on.context.state !== 'running') return;
      const { context, sound, out } = on;
      const due = struck - time.now();
      if (due > AHEAD) return;
      clearInterval(timer);
      if (due < -LATE) return;
      const source = new AudioBufferSourceNode(context, { buffer: sound, playbackRate: pitch });
      source.connect(out);
      const at = context.currentTime + Math.max(0, due);
      source.start(at);
      given = { at, source };
    }
    function giveOn() {
      clearInterval(timer);
      timer = window.setInterval(() => alone(give), (1000 * AHEAD) / 4);
      give();
    }
    /** A stroke that has not sounded is taken back, and one that is ringing rings out. */
    function pause() {
      clearInterval(timer);
      if (!on || !given || given.at <= on.context.currentTime) return;
      given.source.stop();
      given = null;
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
      /** Fade what sounds. */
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
