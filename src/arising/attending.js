import { HAND } from './attention.js';
import { body, outOfSight } from './clock.js';
import { ease } from './curves.js';
import { breathIn } from './light.js';
import { sightOf } from './regions.js';
import { estuary } from './shape.js';

// What plays an `attention`: its light (attention.js) rests on one form, and the view turns there, until another takes it or its score
// is over. It brightens and softens with the scene's breath, and as it leaves, a ring of light runs out from the form over the
// land, toward the next (meta/design/leaves-made-of-less.md).

const rad = Math.PI / 180;
const LEAST = 0.3; // how strong the light is at the end of a breath out, of 1
const MEADOW = [17, 12, 8, 5, 3]; // metres to where the flowers' light may be: the first that is not in the water
const COMES = 1.5; // seconds for the light to come to a form, and to leave it at the end of its time there
const GOES = 1.2; // seconds to go out, let go early
const RUNS = 6; // seconds its ring runs, ending with its time
const wayOf = (pan, tilt) => [
  Math.sin(pan * rad) * Math.cos(tilt * rad),
  Math.sin(tilt * rad),
  Math.cos(pan * rad) * Math.cos(tilt * rad),
];
/** the way to a place from the Eye, and how far it is, metres */
const toward = (place) => {
  const distance = Math.hypot(...place);
  return { way: place.map((x) => x / distance), distance };
};
/** @typedef {{way: number[], distance: number, wide: number, solid: boolean}} Place where the light is: the way there,
 *   metres (0: the sky), how far it reaches (0: the usual), and whether it is on what stands and not on the land
 * @typedef {{pan: number, tilt: number, fov: number}} View
 * @typedef {{at: (share: number) => Place, view: View, foot: number[]|null}} Seen a thing: where the light is at each
 *   share of its time there, how the thing is looked at, and where its ring starts from (null: the sky, it has none) */

/** @param {import('./light.js').LayerContext} _context @param {import('./layers.js').Scene} scene */
export function createAttending({ pictureValues }, { things: { people }, bodies, still, far, layer }) {
  let land = /** @type {import('./ground.js').Ground|null} */ (null);
  /** those going on, the newest last: one lets go as the next comes @type {Set<{prepare: () => void, moves: () => boolean}>} */
  const all = new Set();

  /** @param {any} thing the scene's own @param {any} v the scene as it is @param {View} view @returns {Seen | {hidden: string}} */
  function find(thing, v, view) {
    if (!land) throw new Error('Attention: set the land (setLand) before it starts.');
    if (thing === 'sun' || thing === 'moon') {
      const light = thing === 'sun' ? 0 : 1;
      const hidden = outOfSight(v, light);
      if (hidden) return { hidden };
      const [pan, tilt] = body(v, light);
      const place = { way: wayOf(pan, tilt), distance: 0, wide: 0, solid: false };
      return { at: () => place, view: { pan, tilt: Math.max(0, 0.8 * tilt), fov: view.fov }, foot: null };
    }
    if (thing === 'stars') {
      if (body(v, 0)[1] > -6) return { hidden: 'The stars are not out now.' };
      const place = { way: wayOf(view.pan, 34), distance: 0, wide: 260, solid: false };
      return { at: () => place, view: { pan: view.pan, tilt: 26, fov: Math.max(74, view.fov) }, foot: null };
    }
    if (thing === 'flowers') {
      if (!estuary.meadow.flowers.length) return { hidden: 'No flowers grow in this meadow.' };
      const { water, height } = land;
      const dry = MEADOW.map((away) => [Math.sin(view.pan * rad), Math.cos(view.pan * rad)].map((x) => away * x)).find(
        ([x, y]) => height(x, y) > water(x, y),
      );
      if (!dry) return { hidden: 'There are no flowers that way.' };
      const [east, north] = dry;
      const foot = [east, land.height(east, north) - land.eye, north];
      const place = { ...toward(foot), wide: 4, solid: false };
      return { at: () => place, view: { ...view, tilt: Math.min(view.tilt, -3) }, foot };
    }
    if (thing.view) {
      const { pan, tilt, fov } = thing.view;
      const way = wayOf(pan, tilt);
      const distance = far(way);
      const place = { way, distance, wide: 0, solid: false };
      return { at: () => place, view: { pan, tilt, fov }, foot: distance ? way.map((x) => x * distance) : null };
    }
    if (thing.shown) {
      const sight = sightOf(thing.shown);
      const hidden = sight.hidden(land);
      if (hidden) return { hidden };
      const { at: middle, r, stands } = sight.middle(land);
      const near = toward(middle);
      const wide = Math.min(Math.max(0.075 * near.distance, r), 0.5 * near.distance);
      const place = { ...near, wide, solid: stands };
      return { at: () => place, view: sight.view(land), foot: middle };
    }
    const person = people[thing.person];
    if (!person) throw new Error(`Attention: nobody here is number ${thing.person} of ${people.length}.`);
    const [on, , out] = bodies.now(thing.person).middle;
    const foot = [on, land.height(on, out) - land.eye, out];
    // (along the body, whichever way it lies as the light goes)
    const at = (share) => {
      const along = bodies.chakras(thing.person);
      const x = Math.min(share, 0.9999) * (along.length - 1);
      const [a, b] = [along[Math.floor(x)], along[Math.floor(x) + 1]];
      return { ...toward(a.map((n, k) => n + (b[k] - n) * (x % 1))), wide: HAND, solid: true };
    };
    const { distance } = toward(foot);
    const tilt = Math.atan2(foot[1] + person.height / 2, Math.hypot(foot[0], foot[2])) / rad;
    const near = (2 * Math.atan(1.6 / distance)) / rad;
    return { at, view: { pan: Math.atan2(foot[0], foot[2]) / rad, tilt, fov: Math.max(12, near) }, foot };
  }
  return {
    name: 'attention',
    /** what one takes when it begins (processes.js) */
    ...{ needs: ['light'], uses: ['view'] },
    prepare() {
      for (const one of all) one.prepare();
    },
    setLand(given) {
      land = given;
    },
    destroy: () => all.clear(),
    /** Begin. @param {{on: any}} of @param {any} v the scene as it is @param {View} view where one looked before
     * @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing | {hidden: string}} */
    begin({ on }, v, view, with_) {
      // (a field as wide as one looked with, not as the form before was looked at)
      const from = with_.written ?? view;
      const seen = find(on, v, from);
      if ('hidden' in seen) return seen;
      const { time, lit, alone, until = Infinity, next } = with_;
      /** when it was let go early, seconds (Infinity: it was not) */
      let gone = Infinity;
      let sent = false;
      const comes = Math.min(COMES, until / 3);
      const runs = Math.min(RUNS, until / 2);
      function end() {
        if (!all.delete(one)) return;
        if (lit() && !all.size) layer('light').clear();
      }
      function step() {
        const t = time.now();
        // (a selection takes the light at once)
        if (!lit() || t >= until || t >= gone + GOES) return end();
        if (!sent && t >= until - runs && gone === Infinity) {
          sent = true;
          const to = next?.['attention'] && find(next['attention'].on, v, from);
          const beyond = to && 'foot' in to ? to.foot : null;
          const { foot } = seen;
          if (foot && !still()) {
            const { way, distance } = toward(foot);
            const reach = beyond ? Math.hypot(...beyond.map((n, k) => n - foot[k])) : 1.7 * distance;
            layer('light').runOut(way, distance, 1.15 * reach, runs);
          }
        }
        const rests = LEAST + (1 - LEAST) * breathIn(pictureValues());
        const goes = Math.min(ease(t / comes), ease((until - t) / comes), 1 - Math.max(0, t - gone) / GOES);
        const strength = still() ? Number(gone === Infinity) : rests * goes;
        const share = still() || until === Infinity ? 0.5 : t / until;
        // (as one leaves and the next comes, the light is the next's)
        if ([...all].at(-1) === one) layer('light').lead(seen.at(share), strength);
        return undefined;
      }
      const one = { prepare: () => alone(step), moves: () => !time.paused() };
      all.add(one);
      return {
        view: seen.view,
        moving: () => all.has(one),
        /** (the light goes early) */
        stop() {
          if (gone === Infinity) gone = time.now();
        },
        finish: end,
        end,
        // (no press is on it: a press is a selection, and takes the light)
      };
    },
    moving: () => [...all].some((one) => one.moves()),
  };
}
