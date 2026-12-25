// @ts-check
// The text a scene's file would have for a part that was said, and said again. A line is read in the world before it, so in
// `part b = b { height = 20m }` the second b is what b was: that stands above it, as `let b_0 = …`, which draws nothing.
import { lex } from '../landfall/form/lex.ts';

/** @typedef {import('./kept.js').Part} Part */

/** What a part's line makes, without its name. @param {string} line */
export const madeOf = (line) => line.replace(/^\s*part\s+\w+\s*=\s*/, '');

/** where a line means a thing by its name: not a member's own name, nor one asked of something else (x.b)
 * @param {string} text @param {string} name */
function uses(text, name) {
  const all = lex(text);
  return all.filter((one, i) => one.k === 'name' && one.v === name && !is(all[i - 1], '.') && !is(all[i + 1], '='));
}
const is = (/** @type {any} */ tok, /** @type {string} */ sign) => tok?.k === 'op' && tok.v === sign;

/** @param {string} text @param {string} name */
export const mentions = (text, name) => uses(text, name).length > 0;
/** Whether it gives something of its own that name, so that the name means two things in it. @param {string} text @param {string} name */
export function givesItself(text, name) {
  const all = lex(text);
  return all.some((one, i) => one.k === 'name' && one.v === name && !is(all[i - 1], '.') && is(all[i + 1], '='));
}

/** @param {string} text @param {string} name @param {string} to */
function renamed(text, name, to) {
  let out = text;
  for (const { span } of uses(text, name).reverse()) out = out.slice(0, span.start) + to + out.slice(span.end);
  return out;
}

/** The part as the scene's file would have it. `drawn`: false leaves it out of the picture, and what is made from it stays.
 * @param {Part} part @param {boolean} [drawn] */
export function sourceOf({ name, line, before = [] }, drawn = true) {
  const all = [...before.map((one) => one.line), line].map(madeOf);
  // (what no later line asks for is gone)
  let first = all.length - 1;
  while (first > 0 && mentions(all[first], name)) first--;
  return all
    .slice(first)
    .map((made, i, { length }) => {
      const its = i === length - 1 ? `${drawn ? 'part' : 'let'} ${name}` : `let ${name}_${i}`;
      return `${its} = ${i === 0 ? made : renamed(made, name, `${name}_${i - 1}`)}\n`;
    })
    .join('');
}

/** The parts that are made from one, or from one of those. @param {Part[]} parts @param {string} name */
export function madeFrom(parts, name) {
  const from = new Set([name]);
  for (let had = 0; had < from.size; ) {
    had = from.size;
    for (const one of parts) {
      const text = sourceOf(one);
      if ([...from].some((it) => it !== one.name && mentions(text, it))) from.add(one.name);
    }
  }
  from.delete(name);
  return [...from];
}

/** A thing's body with more said in it, at its end. @param {string} made @param {string} more */
export function saidIn(made, more) {
  const all = lex(made).filter(({ span }) => span.end > span.start);
  const end = all.at(-1);
  if (!end || !is(end, '}')) return made;
  const inside = made.slice(0, end.span.start).replace(/[;\s]+$/, '');
  return `${inside}${inside.endsWith('{') ? ' ' : '; '}${more} }`;
}
