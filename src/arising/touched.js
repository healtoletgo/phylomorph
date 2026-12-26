// What of the world stands at a place that was touched: told by where the place is, since a picture knows how far each
// thing is and not which it is.

import { sea } from './radial.js';
import { isOf } from './regions.js';
import { wideOf } from './room.js';

/** @typedef {{name: string, size: number, person: boolean, thing: any}} Stood `size`: how large it is, metres; `thing`: which of them it is */

const GRASS = 1.1; // metres over the land that a blade beside a trunk may reach
const ROCK = 0.8; // of a rock's width, how far from its middle its shape may reach, as it leans
const TRUNK = 0.06; // of a tree's height, how far from its middle its trunk and roots may be
const LEANS = 1.25; // times its half width, how far out a branch may reach

/** A form that says what a touch does. What is drawn of it, or of a part of it, names it by its path.
 * @typedef {{path: string, touched: import('../language/eval.ts').Leaf, regions: import('./regions.js').Region[]}} Form `regions`:
 * the water and the land that are its own */

/** All that stands. @param {any} world things.json's */
export const standing = ({ seeds, rocks, plants, words, people }) => [seeds, rocks, plants, words, people].flat();

/**
 * @param {{people: any[], rocks: any[], plants: any[], looks?: any[], words?: any[]}} things things.json's
 * @param {number[]} place east, up over the land there, and north, metres @returns {Stood|null} null: the land, and its grass
 */
export function touched({ people, rocks, plants, looks = [], words = [] }, [east, up, north]) {
  const away = ({ x, z }) => Math.hypot(x - east, -z - north);
  const someone = people.find((one) => away(one) < one.width / 2 + 0.1 && up < one.height + 0.3);
  if (someone)
    return {
      name: 'Someone',
      size: Math.max(someone.height, someone.width),
      person: true,
      thing: someone.of ?? someone,
    };
  const rock = rocks.find((one) => up > 0.04 && away(one) < ROCK * one.width && up < 1.4 * one.height);
  if (rock) return { name: 'Rock', size: Math.max(rock.height, rock.width), person: false, thing: rock };
  // (words face the Eye: they are wide across the way to them, and thin along it)
  const said = words.find((one) => {
    const [far, wide] = [Math.hypot(one.x, one.z), wideOf(one.text, one.height)];
    const across = Math.abs(east * one.z + north * one.x) / far;
    return away(one) < wide / 2 + 0.3 && Math.abs(Math.hypot(east, north) - far) < 0.5 && across < wide / 2 + 0.1;
  });
  if (said) return { name: 'Words', size: wideOf(said.text, said.height), person: false, thing: said };
  let [best, nearest] = [null, 1];
  for (const one of plants) {
    if (up > 1.1 * one.height + 0.5) continue;
    const from = away(one);
    const wide = (LEANS * one.width) / 2;
    if (from > wide) continue;
    if (one.trunkWidth > 0 && up < GRASS && from > TRUNK * one.height) continue;
    if (!(one.trunkWidth > 0) && up < 0.08) continue;
    if (from / wide < nearest) [best, nearest] = [one, from / wide];
  }
  if (!best) return null;
  const { name } = typeof best.look === 'number' ? looks[best.look] : best.look;
  return { name, size: Math.max(best.height, best.width), person: false, thing: best };
}

const SLACK = 1.5; // metres over or under the water or the land that a touch of it may be
/** The form whose land or water a place is: the one that holds it by the smallest region, then the innermost, then the one
 * written last. @param {Form[]} forms @param {import('./ground.js').Ground} land @param {number[]} place east, up from the
 * Eye, and north, metres @returns {Form|null} */
export function holding(forms, land, [east, up, north]) {
  const [ground, level] = [land.height(east, north), land.water(east, north)];
  let best = /** @type {{form: Form, r: number, deep: number}|null} */ (null);
  for (const form of forms) {
    const deep = form.path.split('.').length;
    for (const one of form.regions) {
      if ((one.x - east) ** 2 + (one.z + north) ** 2 >= one.r ** 2) continue;
      if (!isOf(one, up + land.eye, ground, level, sea, SLACK)) continue;
      if (!best || one.r < best.r || (one.r === best.r && deep >= best.deep)) best = { form, r: one.r, deep };
    }
  }
  return best?.form ?? null;
}
