import { ground } from './ground.js';
import { message } from './messages.js';
import { clearance, columns, rings } from './radial.js';

// The bell: the seed's stone sounds, a light blooms on it, and one ring of light runs out over the land; where the ring
// meets the water, rings go out there. The sound is worked out here, with no recording: a bowl's partials, each a pair a
// little apart, so that it beats (meta/design/brought-forward.md).

const LONG = 11; // seconds one stroke sounds
const RING = { far: 170, long: 11 }; // metres the light runs, and in how many seconds
const GOES = 1; // seconds to die away, let go early
const AHEAD = 90; // seconds before it is due that a stroke is given to the sound's clock
const WAITS = 3; // seconds the browser has to let the page sound
const LOW = 146; // Hz, its lowest partial
/** each partial: times the lowest, how loud, seconds it takes to die, and how far apart its pair is, Hz */
const PARTIALS = [
  [1, 1, 4.6, 0.5],
  [2.76, 0.42, 3, 0.9],
  [5.18, 0.2, 1.7, 1.4],
  [8.2, 0.08, 0.8, 2.1],
  [11.7, 0.035, 0.35, 3],
];

/** one stroke, a second's `rate` numbers from -1 to 1 @param {number} rate @returns {Float32Array<ArrayBuffer>} */
export function stroke(rate) {
  const sound = new Float32Array(Math.ceil(LONG * rate));
  for (const [times, loud, dies, apart] of PARTIALS)
    for (const side of [-0.5, 0.5]) {
      // (a wave turned a step at a time, and a little shorter each: no sine and no exponential for each number)
      const turn = (2 * Math.PI * (LOW * times + side * apart)) / rate;
      const less = Math.exp(-1 / (dies * rate));
      const [c, s] = [Math.cos(turn) * less, Math.sin(turn) * less];
      let [x, y] = [0.17 * loud, 0];
      for (let i = 0; i < sound.length; i++) {
        sound[i] += y;
        [x, y] = [x * c - y * s, x * s + y * c];
      }
    }
  // it is struck softly, and is gone by the end
  const [soft, last] = [0.012 * rate, 0.5 * rate];
  for (let i = 0; i < sound.length; i++) sound[i] *= Math.min(1, i / soft, (sound.length - i) / last);
  return sound;
}

/**
 * @param {{attention: Awaited<ReturnType<typeof import('./attention.js').createAttention>>, still: () => boolean, levels: Float32Array,
 *   clock: () => number, time: import('./time.js').Time, touch: (way: number[], distance: number) => unknown, volume: HTMLInputElement}} given
 *   `clock` is the scene's, seconds, and `time` the bell's own; `touch` sends rings over the water from a place; `levels`: the water's
 */
export function createBell({ attention, clock, time, still, levels, touch, volume }) {
  let land = /** @type {import('./ground.js').Ground|null} */ (null);
  let audio = /** @type {{context: AudioContext, sound: AudioBuffer}|null} */ (null);
  let loud = /** @type {GainNode|null} */ (null);
  /** @type {{count: number, interval: number, began: number, stone: number[], shore: {place: number[], after: number}|null}|null} */
  let now = null;
  let gone = Infinity; // when it was let go, seconds
  let struck = -1; // the last stroke whose light was sent
  let struckAt = 0; // when it was struck, and when the rings still running meet the water, by the scene's clock
  let meets = /** @type {number[]} */ ([]);
  let leads = true; // whether the light is the bell's: a selection takes it
  const loudness = () => Number(volume.value) ** 2;
  volume.addEventListener('input', () => {
    const [shown] = volume.labels?.[0]?.getElementsByTagName('output') ?? [];
    if (shown) shown.value = `${Math.round(100 * Number(volume.value))}%`;
    if (loud && audio) loud.gain.setTargetAtTime(loudness(), audio.context.currentTime, 0.05);
  });
  /** the strokes not yet given to the sound's clock: the next one, and the timer that gives them */
  let next = 0;
  let timer = 0;
  /** those given, and when each sounds, by the sound's clock */
  let given = /** @type {{i: number, at: number, one: AudioBufferSourceNode}[]} */ ([]);
  /** Give the sound's clock the strokes that are due soon. */
  function give() {
    if (!now || !audio || !loud || time.paused()) return;
    for (; next < now.count; next++) {
      const due = now.began + next * now.interval - time.now();
      if (due > AHEAD) return;
      if (due < -1) continue; // (its time went by while the browser was asked)
      const one = audio.context.createBufferSource();
      one.buffer = audio.sound;
      one.connect(loud);
      const at = audio.context.currentTime + Math.max(0, due);
      one.start(at);
      given.push({ i: next, at, one });
    }
    clearInterval(timer);
  }
  function giveOn() {
    clearInterval(timer);
    timer = window.setInterval(give, (1000 * AHEAD) / 4);
    give();
  }
  /** Fade what sounds now, and give it no more strokes. @param {number} seconds */
  function hush(seconds) {
    clearInterval(timer);
    if (loud && audio) loud.gain.setTargetAtTime(0, audio.context.currentTime, seconds / 4);
    loud = null;
  }
  /** what sounds, made once: the page may be refused it, and `ring` tells of that */
  function made() {
    if (audio) return audio;
    const context = new AudioContext();
    const numbers = stroke(context.sampleRate);
    const held = context.createBuffer(1, numbers.length, context.sampleRate);
    held.copyToChannel(numbers, 0);
    audio = { context, sound: held };
    return audio;
  }
  /** Sound the strokes of `now`. Each is given to the sound's own clock well before it is due, so a picture that falls
   * behind never holds it up. Says that it sounds once it does, or why it does not. @param {(text: string) => void} say */
  async function ring(say) {
    const mine = now;
    try {
      const { context } = made();
      if (context.state !== 'running') {
        const late = new Promise((_, no) => {
          setTimeout(() => no(new Error(`the browser has not let it begin in ${WAITS} s`)), 1000 * WAITS);
        });
        await Promise.race([context.resume(), late]);
      }
      if (!mine || now !== mine || gone < Infinity) return;
      const out = context.createGain();
      out.gain.value = loudness();
      // (strokes that ring over one another are kept within what can sound)
      out.connect(context.createDynamicsCompressor()).connect(context.destination);
      loud = out;
      next = 0;
      given = [];
      giveOn();
      say(Number(volume.value) > 0 ? 'The bell sounds.' : 'The bell sounds, and its volume is at 0.');
    } catch (error) {
      say(`The bell is silent: ${error instanceof Error ? error.message : error}.`);
    }
  }
  /** the water nearest the stone, and when the ring gets there, seconds after the stroke */
  function shoreOf(stone) {
    if (!land) return null;
    for (let away = 2; away < RING.far; away += 1.5)
      for (let b = 0; b < 48; b++) {
        const a = (b / 48) * 2 * Math.PI;
        const [east, north] = [stone[0] + away * Math.sin(a), stone[2] + away * Math.cos(a)];
        const level = land.water(east, north);
        if (land.height(east, north) < level - 0.15)
          return { place: [east, level - land.eye, north], after: (away / RING.far) * RING.long };
      }
    return null;
  }
  const toward = (place) => {
    const distance = Math.hypot(...place);
    return { way: place.map((x) => x / distance), distance };
  };
  return {
    name: 'bell',
    prepare() {
      if (!now) return;
      const { count, interval, began, stone, shore } = now;
      const t = time.now() - began;
      if (t > (count - 1) * interval + LONG || time.now() > gone + GOES) {
        now = null;
        if (leads) attention.clear();
        return;
      }
      if (t < 0) return;
      const { way, distance } = toward(stone);
      const i = Math.min(count - 1, Math.floor(t / interval));
      if (i > struck && gone === Infinity) {
        struck = i;
        // (what is struck rings out by the scene's clock, though the bell is paused)
        struckAt = clock() - (t - i * interval);
        if (shore) meets.push(struckAt + shore.after);
        if (!still() && leads) attention.runOut(way, distance, RING.far, RING.long);
      }
      const met = meets.filter((at) => at <= clock());
      if (shore && met.length && gone === Infinity) {
        meets = meets.slice(met.length);
        const to = toward(shore.place);
        touch(to.way, to.distance);
      }
      const since = Math.max(0, clock() - struckAt);
      const goes = Math.max(0, 1 - Math.max(0, time.now() - gone) / GOES);
      const bloom = Math.min(1, since / 0.12) * Math.exp(-since / 2.6) * goes;
      if (leads) attention.lead({ way, distance, wide: 1.1, onPerson: false }, bloom);
    },
    setTerrain(packed) {
      land = ground(packed.slice(0, columns * (rings + 1)), packed[0] + clearance, levels);
    },
    destroy() {
      now = null;
      clearInterval(timer);
      audio?.context.close().catch((error) => message(`The bell's sound did not close: ${error}`));
    },
    /** Ring it. @param {{count: number, interval: number}} of @param {any} _view @param {{yaw: number, pitch: number, fov: number}} gaze
     * @param {{home: () => number[], say: (text: string) => void}} with_ `home`: where its stone is, from the Eye */
    start(of, _view, gaze, { home, say }) {
      const stone = home();
      hush(GOES);
      now = { ...of, began: time.now() + 0.05, stone, shore: shoreOf(stone) };
      [gone, struck, meets, leads] = [Infinity, -1, [], true];
      void ring(say); // (it says itself what goes wrong)
      // (one looks its way, with the stone low in the picture and the land it lights before one)
      const degrees = 180 / Math.PI;
      const down = Math.atan2(stone[1], Math.hypot(stone[0], stone[2])) * degrees;
      const fov = Math.max(gaze.fov, 50);
      return { gaze: { yaw: Math.atan2(stone[0], stone[2]) * degrees, pitch: down + 0.24 * fov, fov } };
    },
    /** Let it die away. Whether it was sounding. */
    letGo() {
      if (!now || gone < Infinity) return false;
      gone = time.now();
      hush(GOES);
      return true;
    },
    /** Pause it: the strokes that have not sounded are taken back, and one that is ringing rings out. */
    pause() {
      time.pause();
      if (!audio) return;
      const { currentTime } = audio.context;
      const back = given.filter(({ at }) => at > currentTime);
      for (const { one } of back) one.stop();
      if (back[0]) next = back[0].i;
      given = [];
    },
    resume() {
      time.resume();
      if (now && loud) giveOn();
    },
    /** A selection or an attending takes the light, and the bell sounds on. */
    yield() {
      leads = false;
    },
    moving: () => now !== null,
    find: () => false,
  };
}
