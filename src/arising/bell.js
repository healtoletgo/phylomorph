import { createBellSound } from './bell-sound.js';
import { ground } from './ground.js';
import { clearance, columns, rings } from './radial.js';

// The bell: the seed's stone sounds, a light blooms on it, and one ring of light runs out over the land; where the ring
// meets the water, rings go out there. The sound is a bell of Bell & Silence, worked out from its
// resonances with no recording (src/sound; meta/design/brought-forward.md).

const RING = { far: 170, long: 11 }; // metres the light runs, and in how many seconds

/** the water nearest the stone, and when the ring gets there, seconds after the stroke
 * @param {import('./ground.js').Ground|null} land @param {number[]} stone */
function shoreOf(land, stone) {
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

/**
 * @param {{attention: Awaited<ReturnType<typeof import('./attention.js').createAttention>>, still: () => boolean, levels: Float32Array,
 *   clock: () => number, touch: (way: number[], distance: number) => unknown, sounds: ReturnType<typeof import('./sounds.js').createSounds>, volume: HTMLInputElement}} given
 *   `clock` is the scene's, seconds; `touch` sends rings over the water from a place; `levels`: the water's
 */
export function createBell({ attention, clock, still, levels, touch, sounds, volume }) {
  let land = /** @type {import('./ground.js').Ground|null} */ (null);
  /** the bells going on, each by itself @type {Set<ReturnType<typeof ringing>>} */
  const bells = new Set();
  const bellSound = createBellSound(sounds);
  /** seconds a stroke goes on: as long as it rings, or, with no sound, as its light runs */
  const long = () => bellSound.long() ?? RING.long;
  /** One bell, going on. @param {{count: number, interval: number}} of @param {number[]} stone
   * @param {import('./processes.js').With} with_ */
  function ringing(of, stone, with_) {
    const { time, lit, alone } = with_;
    const { count, interval } = of;
    const began = time.now() + 0.05;
    const sound = bellSound.begin(of, began, with_);
    const shore = shoreOf(land, stone);
    const { way, distance } = toward(stone);
    let stopped = false;
    let struck = -1; // the last stroke whose light was sent
    let struckAt = 0; // when it was struck, and when the rings still running meet the water, by the scene's clock
    let meets = /** @type {number[]} */ ([]);
    function step() {
      const t = time.now() - began;
      const rung = struck < 0 || clock() > struckAt + long();
      if (stopped ? rung : t > (count - 1) * interval + long()) return end();
      if (t < 0) return;
      const i = Math.min(count - 1, Math.floor(t / interval));
      if (i > struck && !stopped) {
        struck = i;
        // (what is struck rings out by the scene's clock, though the bell is paused)
        struckAt = clock() - (t - i * interval);
        if (shore) meets.push(struckAt + shore.after);
        if (!still() && lit()) attention.runOut(way, distance, RING.far, RING.long);
      }
      const met = meets.filter((at) => at <= clock());
      if (shore && met.length) {
        meets = meets.slice(met.length);
        const to = toward(shore.place);
        touch(to.way, to.distance);
      }
      const since = Math.max(0, clock() - struckAt);
      const bloom = Math.min(1, since / 0.12) * Math.exp(-since / 2.6);
      if (lit()) attention.lead({ way, distance, wide: 1.1, onPerson: false }, bloom);
    }
    function end() {
      bells.delete(one);
      sound.end();
      if (lit()) attention.clear();
    }
    const one = {
      sound,
      prepare: () => alone(step),
      progress: () => (count > 1 && struck >= 0 ? `stroke ${struck + 1} of ${count}` : ''),
      end,
      /** (what is ringing rings out) */
      stop() {
        stopped = true;
        sound.pause();
      },
    };
    return one;
  }
  return {
    name: 'bell',
    /** what one takes when it begins (processes.js) */
    ...{ needs: [], uses: ['light'] },
    prepare() {
      for (const one of bells) one.prepare();
    },
    setTerrain(packed) {
      land = ground(packed.slice(0, columns * (rings + 1)), packed[0] + clearance, levels);
    },
    destroy() {
      for (const one of bells) one.end();
    },
    /** Ring it. @param {{count: number, interval: number}} of @param {any} _view @param {{yaw: number, pitch: number, fov: number}} gaze
     * @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing} */
    begin(of, _view, gaze, with_) {
      const stone = with_.home();
      const one = ringing(of, stone, with_);
      bells.add(one);
      // (one looks its way, with the stone low in the picture and the land it lights before one)
      const degrees = 180 / Math.PI;
      const down = Math.atan2(stone[1], Math.hypot(stone[0], stone[2])) * degrees;
      const fov = Math.max(gaze.fov, 50);
      return {
        gaze: { yaw: Math.atan2(stone[0], stone[2]) * degrees, pitch: down + 0.24 * fov, fov },
        moving: () => bells.has(one),
        progress: one.progress,
        controls: [volume],
        stop: one.stop,
        end: one.end,
        pause: one.sound.pause,
        resume: one.sound.resume,
      };
    },
    moving: () => bells.size > 0,
  };
}
