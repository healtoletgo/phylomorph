// @ts-check
import { message } from './messages.js';

// What the page sounds through, one for all that sounds: the browser's sound, made when something first sounds, and the page's volume.

const LEVEL = 2.8; // how much louder than Bell & Silence all of it is, so that its deep bell all but fills what can sound
const WAITS = 3; // seconds the browser has to let the page sound

/** @param {HTMLInputElement} volume the page's own control */
export function createSounds(volume) {
  let audio = /** @type {{context: AudioContext, out: AudioNode}|null} */ (null);
  /** what each sound is made from, once made, or while it is @type {Map<string, Promise<any>>} */
  const made = new Map();
  /** those sounding now @type {Set<{level: () => void}>} */
  const all = new Set();
  const loudness = () => Number(volume.value) ** 2;
  volume.addEventListener('input', () => {
    const [shown] = volume.labels?.[0]?.getElementsByTagName('output') ?? [];
    if (shown) shown.value = `${Math.round(100 * Number(volume.value))}%`;
    for (const one of all) one.level();
  });
  function open() {
    if (audio) return audio;
    const context = new AudioContext();
    // (only what is too loud to sound is held back: strokes that ring over one another)
    const held = { threshold: -2, knee: 0, ratio: 20, attack: 0.001, release: 0.2 };
    const out = new GainNode(context, { gain: LEVEL });
    out.connect(new DynamicsCompressorNode(context, held)).connect(context.destination);
    audio = { context, out };
    return audio;
  }
  /** @template T @param {string} name @param {() => Promise<T>} make @returns {Promise<T>} */
  function once(name, make) {
    const making = made.get(name) ?? make();
    made.set(name, making);
    making.catch(() => made.delete(name)); // (the next asks again; this one's error goes to who awaits it)
    return making;
  }

  /**
   * Something begins to sound; `play` is called when it can, with where it plays into. It says so when it cannot be heard.
   * @template T @param {string} name as in "The bell" @param {import('./processes.js').With} with_
   * @param {(context: AudioContext) => Promise<T>} make what it sounds from, made once
   * @param {(context: AudioContext, made: T, out: GainNode) => void} play
   */
  function begin(name, { alone, say }, make, play) {
    let loud = /** @type {GainNode|null} */ (null);
    let over = false;
    async function sound() {
      const { context, out } = open();
      const sounds = () => context.state === 'running';
      if (!sounds()) {
        const late = new Promise((done) => setTimeout(done, 1000 * WAITS));
        await Promise.race([context.resume(), late]);
        if (over) return;
        if (!sounds()) return say(`${name} is silent: the browser has not let it begin in ${WAITS} s.`);
      }
      const from = await once(name, () => make(context));
      if (over) return;
      loud = new GainNode(context, { gain: loudness() });
      loud.connect(out);
      play(context, from, loud);
      if (Number(volume.value) === 0) say(`${name} sounds, and the volume is at 0.`);
    }
    const one = {
      level() {
        if (loud && audio) loud.gain.setTargetAtTime(loudness(), audio.context.currentTime, 0.05);
      },
      /** Let it die away. @param {number} seconds */
      end(seconds) {
        over = true;
        all.delete(one);
        if (loud && audio) loud.gain.setTargetAtTime(0, audio.context.currentTime, seconds / 4);
        loud = null;
      },
    };
    all.add(one);
    // (its error ends what sounds, which has begun by then)
    sound().catch((error) =>
      alone(() => {
        throw error;
      }),
    );
    return one;
  }
  return {
    begin,
    destroy() {
      audio?.context.close().catch((error) => message(`The page's sound did not close: ${error}`));
    },
  };
}
