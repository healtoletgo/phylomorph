import { createBellSound } from './bell-sound.js';

// The bell: the seed's stone sounds, a light blooms on it, and one ring of light runs out over the land; where the ring
// meets the water, rings go out there. The sound is a bell of Bell & Silence, worked out from its
// resonances with no recording (src/sound; meta/design/brought-forward.md).

/** seconds after it begins that it is struck: time enough to give it to the sound's clock */
const STRUCK = 0.05;
/** seconds after it is due that a ring is still sent */
const LATE = 1;
/** crest to crest of the wave it sends through the grass from the stone, metres */
const STIRS = 4;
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

/** @param {import('./light.js').LayerContext} _context @param {import('./layers.js').Scene} scene */
export function createBell(_context, { clock, still, layer, sounds, volume, sendRings }) {
  let land = /** @type {import('./ground.js').Ground|null} */ (null);
  /** the bells going on, each by itself @type {Set<ReturnType<typeof ringing>>} */
  const bells = new Set();
  const bellSound = createBellSound(sounds);
  /** seconds a stroke goes on: as long as it rings, or, with no sound, as its light runs */
  const long = (/** @type {number} */ pitch) => (bellSound.long() ?? RING.long) / pitch;
  /** the last struck of those that have the light */
  const ringingLast = () => [...bells].findLast((one) => one.lights());
  /** One bell, going on. @param {number[]} stone @param {import('./processes.js').With} with_ @param {number} pitch */
  function ringing(stone, with_, pitch) {
    const { time, lit, alone } = with_;
    const sound = bellSound.begin(STRUCK, with_, pitch);
    const shore = shoreOf(land, stone);
    const { way, distance } = toward(stone);
    /** when it was struck, by the scene's clock: it rings out by that, though the bell is paused */
    let struckAt = Infinity;
    /** whether its ring has still to meet the water */
    let meets = shore !== null;
    function step() {
      const late = time.now() - STRUCK;
      if (struckAt === Infinity) {
        if (late < 0) return;
        struckAt = clock() - late;
        // (one struck while the page was out of sight has rung, and its ring has gone)
        if (late < LATE) sendRings(stone, STIRS);
        if (late < LATE && !still() && lit()) layer('attention').runOut(way, distance, RING.far, RING.long);
      }
      const since = clock() - struckAt;
      if (since > long(pitch)) return end();
      if (shore && meets && since >= shore.after) {
        meets = false;
        if (since < shore.after + LATE) sendRings(shore.place);
      }
      const bloom = Math.min(1, since / 0.12) * Math.exp(-since / 2.6);
      // (of bells that ring at once, the light is on the last struck)
      if (lit() && ringingLast() === one) layer('attention').lead({ way, distance, wide: 1.1, solid: false }, bloom);
    }
    function end() {
      bells.delete(one);
      sound.end();
      if (lit() && !ringingLast()) layer('attention').clear();
    }
    const one = {
      sound,
      /** whether its light may change the picture: a paused one still fades, and one to come has none yet */
      moves: () => time.now() >= 0 && (struckAt === Infinity ? !time.paused() : clock() < struckAt + RING.long),
      lights: () => struckAt < Infinity && lit(),
      prepare: () => alone(step),
      end,
      /** (what is ringing rings out) */
      stop() {
        sound.pause();
        if (struckAt === Infinity) end();
      },
    };
    return one;
  }
  return {
    name: 'bell',
    /** what one takes when it begins (processes.js) */
    ...{ needs: [], uses: ['light', 'view'], controls: [volume], ahead: true },
    prepare() {
      for (const one of bells) one.prepare();
    },
    setLand(given) {
      land = given;
    },
    destroy() {
      for (const one of bells) one.end();
    },
    /** Ring it once. @param {{pitch?: number}} of @param {any} _state @param {{pan: number, tilt: number, fov: number}} view
     * @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing} */
    begin({ pitch = 1 }, _state, view, with_) {
      const stone = with_.home();
      const one = ringing(stone, with_, pitch);
      bells.add(one);
      // (one looks its way, with the stone low in the picture and the land it lights before one)
      const degrees = 180 / Math.PI;
      const down = Math.atan2(stone[1], Math.hypot(stone[0], stone[2])) * degrees;
      const fov = Math.max(view.fov, 50);
      return {
        view: { pan: Math.atan2(stone[0], stone[2]) * degrees, tilt: down + 0.24 * fov, fov },
        moving: () => bells.has(one),
        step: one.prepare,
        stop: one.stop,
        end: one.end,
        pause: one.sound.pause,
        resume: one.sound.resume,
      };
    },
    moving: () => [...bells].some((one) => one.moves()),
  };
}
