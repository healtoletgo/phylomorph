import { outOfSight } from './becoming.js';
import { body } from './clock.js';
import { ground } from './ground.js';
import { clearance, columns, rings } from './radial.js';

// Attending: the light of attention (attention.js) rests on one thing after another, so many breaths on each. It
// brightens on each breath in and softens on each breath out, and on the last of them a ring of light runs out from the
// thing over the land, toward the next (meta/design/brought-forward.md).

const rad = Math.PI / 180;
const LEAST = 0.3; // how strong the light is at the end of a breath out, of 1
const MEADOW = [17, 12, 8, 5, 3]; // metres to where the flowers' light may be: the first that is not in the water
const GOES = 1.2; // seconds to go out, let go early
const ease = (x) => x * x * (3 - 2 * x);
const wayOf = (yaw, pitch) => [
  Math.sin(yaw * rad) * Math.cos(pitch * rad),
  Math.sin(pitch * rad),
  Math.cos(yaw * rad) * Math.cos(pitch * rad),
];
/** the way to a place from the Eye, and how far it is, metres */
const toward = (place) => {
  const distance = Math.hypot(...place);
  return { way: place.map((x) => x / distance), distance };
};
/** @typedef {{way: number[], distance: number, wide: number, onPerson: boolean}} Place where the light is: the way there,
 *   metres (0: the sky), and how far it reaches (0: the usual)
 * @typedef {{yaw: number, pitch: number, fov: number}} Gaze
 * @typedef {{at: (share: number) => Place, gaze: Gaze, foot: number[]|null}} Seen a thing: where the light is at each
 *   share of its time there, how the thing is looked at, and where its ring starts from (null: the sky, it has none) */

/**
 * @param {{attention: Awaited<ReturnType<typeof import('./attention.js').createAttention>>, people: any[], bodies: import('./people.js').Bodies, levels: Float32Array, still: () => boolean, sound: ReturnType<typeof import('./breath-sound.js').createBreathSound>, volume: HTMLInputElement,
 *   far: (way: number[]) => number}} given `people` are things.json's, `levels` the water's; `far`: metres to the land or the sea along a way, 0
 *   for the sky
 */
export function createAttending({ attention, people, bodies, levels, still, far, sound, volume }) {
  let land = /** @type {import('./ground.js').Ground|null} */ (null);
  /** @type {{seen: Seen[], breaths: number, inhale: number, exhale: number, began: number, with_: import('./processes.js').With, time: import('./time.js').Time}|null} */
  let now = null;
  /** when it was let go, seconds (Infinity: it was not) */
  let gone = Infinity;
  let index = -1; // the thing the light is on
  let sent = -1; // the last thing whose ring was sent

  /** @param {any} thing the scene's own @param {any} v the view @param {Gaze} gaze @returns {Seen | {hidden: string}} */
  function find(thing, v, gaze) {
    if (!land) throw new Error('Attending: set the terrain (setTerrain) before it starts.');
    if (thing === 'sun' || thing === 'moon') {
      const light = thing === 'sun' ? 0 : 1;
      const hidden = outOfSight(v, light);
      if (hidden) return { hidden };
      const [yaw, pitch] = body(v, light);
      const place = { way: wayOf(yaw, pitch), distance: 0, wide: 0, onPerson: false };
      return { at: () => place, gaze: { yaw, pitch: Math.max(0, 0.8 * pitch), fov: gaze.fov }, foot: null };
    }
    if (thing === 'stars') {
      if (body(v, 0)[1] > -6) return { hidden: 'The stars are not out now.' };
      const place = { way: wayOf(gaze.yaw, 34), distance: 0, wide: 260, onPerson: false };
      return { at: () => place, gaze: { yaw: gaze.yaw, pitch: 26, fov: Math.max(74, gaze.fov) }, foot: null };
    }
    if (thing === 'flowers') {
      const { water, height } = land;
      const dry = MEADOW.map((away) => [Math.sin(gaze.yaw * rad), Math.cos(gaze.yaw * rad)].map((x) => away * x)).find(
        ([x, y]) => height(x, y) > water(x, y),
      );
      if (!dry) return { hidden: 'There are no flowers that way.' };
      const [east, north] = dry;
      const foot = [east, land.height(east, north) - land.eye, north];
      const place = { ...toward(foot), wide: 4, onPerson: false };
      return { at: () => place, gaze: { ...gaze, pitch: Math.min(gaze.pitch, -3) }, foot };
    }
    if (thing.view) {
      const { pan: yaw, tilt: pitch, fov } = thing.view;
      const way = wayOf(yaw, pitch);
      const distance = far(way);
      const place = { way, distance, wide: 0, onPerson: false };
      return { at: () => place, gaze: { yaw, pitch, fov }, foot: distance ? way.map((x) => x * distance) : null };
    }
    const person = people[thing.person];
    if (!person) throw new Error(`Attending: nobody here is number ${thing.person} of ${people.length}.`);
    const [on, , out] = bodies.now(thing.person).middle;
    const foot = [on, land.height(on, out) - land.eye, out];
    // (along the body, whichever way it lies as the light goes)
    const at = (share) => {
      const along = bodies.chakras(thing.person);
      const x = Math.min(share, 0.9999) * (along.length - 1);
      const [a, b] = [along[Math.floor(x)], along[Math.floor(x) + 1]];
      return { ...toward(a.map((n, k) => n + (b[k] - n) * (x % 1))), wide: 0, onPerson: true };
    };
    const { distance } = toward(foot);
    const pitch = Math.atan2(foot[1] + person.height / 2, Math.hypot(foot[0], foot[2])) / rad;
    const near = (2 * Math.atan(1.6 / distance)) / rad;
    return { at, gaze: { yaw: Math.atan2(foot[0], foot[2]) / rad, pitch, fov: Math.max(12, near) }, foot };
  }
  function prepare() {
    if (!now) return;
    // (a selection takes the light at once)
    if (!now.with_.lit()) return end();
    const { seen, breaths, inhale, exhale } = now;
    const [t, breath] = [now.time.now() - now.began, inhale + exhale];
    const each = breaths * breath;
    if (t >= each * seen.length || now.time.now() > gone + GOES) {
      now = null;
      return attention.clear();
    }
    const i = Math.floor(t / each);
    const [there, inBreath] = [t - i * each, t % breath];
    const one = seen[i];
    if (i !== index) {
      index = i;
      if (i) now.with_.lead(one.gaze);
    }
    const last = there >= each - exhale;
    if (last && sent < i && one.foot && !still() && gone === Infinity) {
      sent = i;
      const next = seen[i + 1]?.foot;
      const { way, distance } = toward(one.foot);
      const reach = next ? Math.hypot(...next.map((n, k) => n - one.foot[k])) : 1.7 * distance;
      attention.runOut(way, distance, 1.15 * reach, exhale);
    }
    const comes = there < inhale ? 0 : LEAST;
    const rising = inBreath < inhale;
    const x = rising ? ease(inBreath / inhale) : ease(1 - (inBreath - inhale) / exhale);
    const from = rising ? comes : last ? 0 : LEAST;
    const goes = Math.max(0, 1 - Math.max(0, now.time.now() - gone) / GOES);
    const strength = still() ? Number(gone === Infinity) : (from + (1 - from) * x) * goes;
    attention.lead(one.at(still() ? 0.5 : there / each), strength);
  }
  function end() {
    now = null;
  }
  return {
    name: 'attending',
    /** what one takes when it begins (processes.js) */
    ...{ needs: ['light', 'breath'], uses: [] },
    prepare: () => now?.with_.alone(prepare),
    setTerrain(packed) {
      land = ground(packed.slice(0, columns * (rings + 1)), packed[0] + clearance, levels);
    },
    destroy: end,
    /** Begin. @param {{on: any[], breaths: number, inhale: number, exhale: number}} of @param {any} v the view
     * @param {Gaze} gaze where one looked before @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing | {hidden: string}} */
    begin({ on, breaths, inhale, exhale }, v, gaze, with_) {
      const all = on.map((thing) => find(thing, v, gaze));
      const seen = /** @type {Seen[]} */ (all.filter((one) => !('hidden' in one)));
      const passed = [...new Set(all.map((one) => ('hidden' in one ? one.hidden : '')))].join(' ').trim();
      if (!seen.length) return { hidden: passed };
      const { time } = with_;
      const mine = { seen, breaths, inhale, exhale, began: time.now(), with_, time };
      const breath = sound({ count: breaths * seen.length, inhale, exhale }, mine.began, with_);
      now = mine;
      [index, sent, gone] = [-1, -1, Infinity];
      /** Which breath it is, as the breathing tells it, or null. */
      function stage() {
        if (now !== mine || gone < Infinity) return null;
        const each = inhale + exhale;
        const t = time.now() - mine.began;
        const doing = t % each < inhale ? 'in' : 'out';
        return { doing, breath: Math.floor(t / each), count: breaths * seen.length };
      }
      return {
        ...{ gaze: seen[0].gaze, passed },
        moving: () => now === mine,
        /** (the light goes early) */
        stop() {
          if (now === mine && gone === Infinity) {
            gone = time.now();
            breath.end();
          }
        },
        end() {
          breath.end();
          if (now !== mine) return;
          end();
          attention.clear();
        },
        stage,
        pause: breath.pause,
        resume: breath.resume,
        controls: [volume],
        progress() {
          const at = stage();
          return at ? `breath ${at.breath + 1} of ${at.count}` : '';
        },
        // (no press is on it: a press is a selection, and takes the light)
      };
    },
    moving: () => now !== null,
  };
}
