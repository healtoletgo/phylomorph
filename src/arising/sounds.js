// @ts-check
import { message } from './messages.js';

// What the page sounds through, one for all that sounds: the browser's sound, made when something first sounds, and the page's volume.

const LEVEL = 2.8; // how much louder than Bell & Silence all of it is, so that its deep bell all but fills what can sound
const WAITS = 3; // seconds the browser has to let the page sound

/**
 * An iPhone silences a page's sound with its silent switch, unless the page plays as music does. So a silent recording goes round
 * while something sounds, as in Bell & Silence (its src/bells/audio.ts), and newer browsers are told so outright.
 */
function createHold() {
  const { audioSession } = /** @type {{audioSession?: {type: string}}} */ (navigator);
  if (audioSession) audioSession.type = 'playback';
  const rate = 8000;
  const bytes = rate; // half a second, two bytes each
  const wav = new DataView(new ArrayBuffer(44 + bytes));
  const words = { 0: 'RIFF', 8: 'WAVEfmt ', 36: 'data' };
  for (const [at, word] of Object.entries(words))
    for (const [i, letter] of [...word].entries()) wav.setUint8(Number(at) + i, letter.charCodeAt(0));
  for (const [at, x] of Object.entries({ 4: 36 + bytes, 16: 16, 24: rate, 28: 2 * rate, 40: bytes }))
    wav.setUint32(Number(at), x, true);
  for (const [at, x] of Object.entries({ 20: 1, 22: 1, 32: 2, 34: 16 })) wav.setUint16(Number(at), x, true);
  const url = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
  const silence = Object.assign(document.createElement('audio'), { src: url, loop: true, hidden: true });
  silence.setAttribute('playsinline', '');
  silence.setAttribute('x-webkit-airplay', 'deny');
  document.body.append(silence);
  return {
    on() {
      silence.play().catch((error) => {
        // (a pause that comes before it began is no failure)
        if (error.name !== 'AbortError') message(`With its silent switch on, a phone may not sound: ${error.message}`);
      });
    },
    off: () => silence.pause(),
    destroy() {
      silence.pause();
      silence.remove();
      URL.revokeObjectURL(url);
    },
  };
}

/** Do this at the first touch or key, in that very event, as an iPhone needs; at once if there has been one. No browser lets a
 * page sound before. @param {() => void} act @returns {boolean} whether it was done at once */
function onceTouched(act) {
  const touched = () => navigator.userActivation?.hasBeenActive ?? true;
  if (touched()) {
    act();
    return true;
  }
  const kinds = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
  function tried() {
    if (!touched()) return; // (a finger that drags is not one, to a browser)
    for (const kind of kinds) window.removeEventListener(kind, tried, true);
    act();
  }
  for (const kind of kinds) window.addEventListener(kind, tried, true);
  return false;
}

/** @param {HTMLInputElement} volume the page's own control */
export function createSounds(volume) {
  let audio = /** @type {{context: AudioContext, out: AudioNode, hold: ReturnType<typeof createHold>}|null} */ (null);
  /** what each sound is made from, once made, or while it is @type {Map<string, Promise<any>>} */
  const made = new Map();
  /** those sounding now @type {Set<{level: () => void, again: () => void}>} */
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
    let stopped = false;
    context.onstatechange = () => {
      const runs = context.state === 'running';
      if (runs && stopped) for (const one of all) one.again();
      stopped = !runs;
    };
    out.connect(new DynamicsCompressorNode(context, held)).connect(context.destination);
    audio = { context, out, hold: createHold() };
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
   * @param {{again?: () => void, refused?: () => void}} then `again`: the browser had stopped the sound's clock, and it runs again, so
   *   what was given to it is late; `refused`: it will not sound
   */
  function begin(name, { alone, say }, make, play, { again, refused } = {}) {
    let loud = /** @type {GainNode|null} */ (null);
    let over = false;
    async function sound() {
      const { context, out, hold } = open();
      hold.on();
      const sounds = () => context.state === 'running';
      if (!sounds()) {
        const late = new Promise((done) => setTimeout(done, 1000 * WAITS));
        await Promise.race([context.resume(), late]);
        if (over) return;
        if (!sounds()) {
          say(`${name} is silent: the browser has not let it begin in ${WAITS} s.`);
          return refused?.();
        }
      }
      const from = await once(name, () => make(context));
      if (over) return;
      loud = new GainNode(context, { gain: loudness() });
      loud.connect(out);
      play(context, from, loud);
      if (Number(volume.value) === 0) say(`${name} sounds, and the volume is at 0.`);
    }
    const one = {
      again: () => loud && again && alone(again),
      level() {
        if (loud && audio) loud.gain.setTargetAtTime(loudness(), audio.context.currentTime, 0.05);
      },
      /** Let it die away. @param {number} seconds */
      end(seconds) {
        over = true;
        all.delete(one);
        if (loud && audio) loud.gain.setTargetAtTime(0, audio.context.currentTime, seconds / 4);
        loud = null;
        setTimeout(() => all.size === 0 && audio?.hold.off(), 2000 * seconds);
      },
    };
    all.add(one);
    // (its error ends what sounds, which has begun by then)
    const start = () =>
      void sound().catch((error) =>
        alone(() => {
          throw error;
        }),
      );
    // (what began by itself is let sound by the first touch, from where it then is)
    if (!onceTouched(() => over || start())) message(`${name} will sound once you touch the page.`);
    return one;
  }
  // (a call, or another app, may have taken the sound while the page was out of sight)
  function back() {
    if (!audio || !all.size || document.hidden || audio.context.state === 'running') return;
    audio.hold.on();
    audio.context.resume().catch((error) => message(`The page's sound did not come back: ${error}`));
  }
  document.addEventListener('visibilitychange', back);
  return {
    begin,
    destroy() {
      document.removeEventListener('visibilitychange', back);
      audio?.hold.destroy();
      audio?.context.close().catch((error) => message(`The page's sound did not close: ${error}`));
    },
  };
}
