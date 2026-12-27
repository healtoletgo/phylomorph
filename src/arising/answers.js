// @ts-check
// The forms that say what a touch does: which one answers for a place, where each is nearest in sight, and what it opens into
// grows before. Told by where a form is, whatever kind it is (language/eval.ts, formsOf).

import { sightOf } from './regions.js';
import { standing, TRUNK } from './touched.js';

/** @typedef {import('./touched.js').Form} Form */
/** @typedef {import('./ground.js').Ground} Ground */
/** @typedef {{form: Form, name: string, at: number[], reach: number}} Answer `at`: from the Eye, east, up and north; `reach`: for
 * what is one thing, how far from its middle it is there to be touched, metres; 0 for what is wide */

const NEAR = [20, 15, 11, 8, 6, 4, 2.5, 1.5]; // metres away that a menu may grow, near enough to read

/** @param {{world: any, land: () => Ground | null, people: () => any[]}} given `people`: where each is now */
export function createAnswers({ world, land, people }) {
  /** where each form of many parts, or of land or water, is nearest: worked out once for each land
   * @type {WeakMap<Form, {of: Ground, at: number[] | null}>} */
  let nearest = new WeakMap();
  /** what is drawn of it, and of its parts that don't answer for themselves @param {Form} form @returns {any[]} */
  const drawnOf = (form) => standing(world).filter((one) => one.form === form.path);
  /** the one thing a form is, if it is one @param {Form} form */
  function oneOf(form) {
    const drawn = drawnOf(form);
    const wide = form.regions.some(({ on }) => typeof on === 'string');
    return drawn.length === 1 && !wide ? drawn[0] : null;
  }
  /** @param {Form} form @param {Ground} now */
  function nearestOf(form, now) {
    const had = nearest.get(form);
    if (had?.of === now) return had.at;
    const alive = people();
    // (people are where they are now)
    const stands = drawnOf(form).map((one) => {
      const { x, z, height, width = height } = alive.find(({ of }) => of === one) ?? one;
      return { x, z, r: width / 2, on: height };
    });
    const at = sightOf([...stands, ...form.regions]).nearest(now)?.at ?? null;
    nearest.set(form, { of: now, at });
    return at;
  }
  return {
    oneOf,
    /** the form that answers for what is drawn, or null @param {any} thing @returns {Form | null} */
    formOf: (thing) => world.forms.find((/** @type {Form} */ one) => one.path === thing.form) ?? null,
    /** the forms have changed */
    forget() {
      nearest = new WeakMap();
    },
    /** All that answer: what is one thing wherever it stands, and what is wide where some of it is in sight.
     * @returns {Answer[]} */
    all() {
      const now = land();
      if (!now) return [];
      return world.forms.flatMap((/** @type {Form} */ form) => {
        const thing = oneOf(form);
        const { name } = form.touched;
        if (!thing) {
          const at = nearestOf(form, now);
          return at ? [{ form, name, at, reach: 0 }] : [];
        }
        const is = people().find((one) => one.of === thing) ?? thing;
        const up = now.height(is.x, -is.z) - now.eye + (is.height ? Math.min(1.2, is.height / 2) : 0.05);
        return [
          { form, name, at: [is.x, up, -is.z], reach: is.trunkWidth === undefined ? is.width / 2 : TRUNK * is.height },
        ];
      });
    },
    /** What a form's menu grows before: the one thing it is, or dry ground toward the place touched. @param {Form} form
     * @param {number[]} at */
    before(form, [east, , north]) {
      const now = land();
      const thing = oneOf(form);
      if (thing || !now) return thing;
      const far = Math.hypot(east, north);
      const places = NEAR.map((away) => [(east * away) / far, (north * away) / far]);
      const dry = places.find(([e, n], i) => NEAR[i] <= Math.max(far, 1.5) && now.water(e, n) < now.height(e, n) - 0.1);
      if (!dry) throw new Error('There is no dry ground toward it for what it opens into to grow from.');
      return { x: dry[0], z: -dry[1] };
    },
  };
}
