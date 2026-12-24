// @ts-check
import { strike } from '../sound/strike.ts';
import { message } from './messages.js';

// What the bell sounds like (bell.js): a bell of Bell & Silence, worked out from its resonances with no recording (src/sound).

const BELL = 'Earth'; // which of Bell & Silence's bells it is
const AHEAD = 90; // seconds before it is due that a stroke is given to the sound's clock
const WAITS = 3; // seconds the browser has to let the page sound
const GOES = 1; // seconds to die away, cut off

/** @param {HTMLInputElement} volume the page's own control */
export function createBellSound(volume) {
  let audio = /** @type {{context: AudioContext, sound: AudioBuffer|null, out: AudioNode}|null} */ (null);
  /** those sounding now @type {Set<{level: () => void}>} */
  const all = new Set();
  const loudness = () => Number(volume.value) ** 2;
  volume.addEventListener('input', () => {
    const [shown] = volume.labels?.[0]?.getElementsByTagName('output') ?? [];
    if (shown) shown.value = `${Math.round(100 * Number(volume.value))}%`;
    for (const one of all) one.level();
  });
  /** what sounds, made once, when a bell is first rung; the page may be refused it @type {Promise<AudioBuffer>|null} */
  let making = null;
  function made() {
    if (!audio) {
      const context = new AudioContext();
      // (only what is too loud to sound is held back: strokes that ring over one another)
      const out = new DynamicsCompressorNode(context, {
        threshold: -2,
        knee: 0,
        ratio: 20,
        attack: 0.001,
        release: 0.2,
      });
      out.connect(context.destination);
      audio = { context, sound: null, out };
    }
    const mine = audio;
    making ??= strike(BELL).then(
      ({ rate, channels }) => {
        const sound = mine.context.createBuffer(channels.length, channels[0].length, rate);
        for (const [i, channel] of channels.entries()) sound.copyToChannel(channel, i);
        mine.sound = sound;
        return sound;
      },
      (error) => {
        making = null; // (the next bell asks again)
        throw error;
      },
    );
    return { ...audio, making };
  }
  /** seconds a stroke rings, once its sound is made */
  const long = () => audio?.sound?.duration;
  /** The sound of one bell. Each stroke is given to the sound's own clock well before it is due, so a picture that falls behind
   * never holds it up. @param {{count: number, interval: number}} of @param {number} began by its own time
   * @param {import('./processes.js').With} with_ */
  function begin({ count, interval }, began, { time, alone, say }) {
    let loud = /** @type {GainNode|null} */ (null);
    let over = false;
    /** the next stroke to give, and the timer that gives them */
    let next = 0;
    let timer = 0;
    /** those given, and when each sounds, by the sound's clock */
    let given = /** @type {{i: number, at: number, source: AudioBufferSourceNode}[]} */ ([]);
    /** Give the sound's clock the strokes that are due soon. */
    function give() {
      if (!audio?.sound || !loud || time.paused()) return;
      for (; next < count; next++) {
        const due = began + next * interval - time.now();
        if (due > AHEAD) return;
        if (due < -WAITS) continue; // (one the browser held back a moment sounds late; a longer gone one, never)
        const source = audio.context.createBufferSource();
        source.buffer = audio.sound;
        source.connect(loud);
        const at = audio.context.currentTime + Math.max(0, due);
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
    const one = {
      /** Sound it. Says so when it cannot be heard. */
      async sound() {
        try {
          const { context, out, making: sound } = made();
          const sounds = () => context.state === 'running';
          if (!sounds()) {
            const late = new Promise((done) => setTimeout(done, 1000 * WAITS));
            await Promise.race([context.resume(), late]);
            if (over) return;
            if (!sounds()) return say(`The bell is silent: the browser has not let it begin in ${WAITS} s.`);
          }
          await sound;
          if (over) return;
          loud = context.createGain();
          loud.gain.value = loudness();
          loud.connect(out);
          giveOn();
          if (Number(volume.value) === 0) say('The bell sounds, and its volume is at 0.');
        } catch (error) {
          // (later: the bell itself has begun by then)
          queueMicrotask(() =>
            alone(() => {
              throw error;
            }),
          );
        }
      },
      /** The strokes that have not sounded are taken back, and one that is ringing rings out. */
      pause() {
        clearInterval(timer);
        if (!audio) return;
        const { currentTime } = audio.context;
        const back = given.filter(({ at }) => at > currentTime);
        for (const { source } of back) source.stop();
        if (back[0]) next = back[0].i;
        given = [];
      },
      resume: () => loud && giveOn(),
      level() {
        if (loud && audio) loud.gain.setTargetAtTime(loudness(), audio.context.currentTime, 0.05);
      },
      /** Fade what sounds, and give it no more strokes. */
      end() {
        over = true;
        all.delete(one);
        clearInterval(timer);
        if (loud && audio) loud.gain.setTargetAtTime(0, audio.context.currentTime, GOES / 4);
        loud = null;
      },
    };
    all.add(one);
    void one.sound(); // (it says itself what goes wrong)
    return one;
  }
  return {
    begin,
    long,
    destroy() {
      audio?.context.close().catch((error) => message(`The bell's sound did not close: ${error}`));
    },
  };
}
