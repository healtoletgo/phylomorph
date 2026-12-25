// @ts-check
// What lines add to the scene. A line that makes a thing is written into the scene's own source as a part of it, and the scene
// is read again: so its name, its ranges and its errors are the scene's, and any kind of thing comes by the one path. What the
// scene then has besides its file's is given to the layers that draw it, all of it each time, so that to add, to take away
// and to open the page again are one step.
import { DiagError, diag } from '../landfall/form/diagnostics.ts';
import { evaluate, isNamed, worldOf } from '../landfall/form/eval.ts';
import { rockDrawn, wordsDrawn } from './drawn.ts';

/** @typedef {import('./kept.js').Part} Part */
/** @typedef {{words: any[], rocks: any[]}} Added what the layers draw besides the file's */

/** a list without another's, each as often as it is there; they are the same if all they say is @param {any[]} all @param {any[]} less */
function without(all, less) {
  /** @type {Map<string, number>} */
  const had = new Map();
  for (const one of less.map((it) => JSON.stringify(it))) had.set(one, (had.get(one) ?? 0) + 1);
  return all.filter((one) => {
    const key = JSON.stringify(one);
    const left = had.get(key) ?? 0;
    if (left > 0) had.set(key, left - 1);
    return left === 0;
  });
}
/** A list with the very things of another that say the same: a layer knows them by themselves, and may be moving them.
 * @param {any[]} all @param {any[]} before */
function kept(all, before) {
  const had = new Map(before.map((one) => [JSON.stringify(one), one]));
  return all.map((one) => had.get(JSON.stringify(one)) ?? one);
}
/** a mistake a person can mend @param {string} problem @param {string} help */
const mistake = (problem, help) => new DiagError(diag('not-yet', { start: 0, end: 0, line: 1, col: 1 }, problem, help));

/**
 * @param {string} source the scene's file @param {string} library
 * @param {(added: Added) => Promise<void>} show gives them to the layers
 */
export async function createAdded(source, library, show) {
  const end = source.lastIndexOf('}');
  /** @param {Part[]} parts */
  function sceneOf(parts) {
    const lines = parts.map(({ line }) => `${line}\n`).join('');
    return evaluate(source.slice(0, end) + lines + source.slice(end), {}, library);
  }
  const file = sceneOf([]);
  // (each half is some tenths of a second the first time, and a picture may be drawn between them)
  await new Promise((resolve) => setTimeout(resolve));
  const base = { scene: file, world: /** @type {any} */ (worldOf(file)) };
  const told = Object.fromEntries(Object.entries(base.world).map(([name, value]) => [name, JSON.stringify(value)]));
  let now = {
    ...{ scene: base.scene, parts: /** @type {Part[]} */ ([]) },
    added: /** @type {Added} */ ({ words: [], rocks: [] }),
  };
  /** @param {Part[]} parts */
  function made(parts) {
    if (parts.length === 0) return { scene: base.scene, parts, added: { words: [], rocks: [] } };
    const scene = sceneOf(parts);
    const world = /** @type {any} */ (worldOf(scene));
    const last = parts.at(-1)?.name;
    for (const [name, value] of Object.entries(world)) {
      if (name === 'words' || name === 'rocks' || JSON.stringify(value) === told[name]) continue;
      if (name === 'notDrawn')
        throw mistake(`Nothing draws “${last}”.`, 'Write words, a rock, or a form with a radius.');
      const what = name === 'plants' ? 'A plant' : name === 'people' ? 'A person' : `What changes the scene’s ${name}`;
      throw mistake(`${what} can’t be added while the scene runs yet.`, `Write it in the scene’s file: ${last}.`);
    }
    const added = {
      words: kept(without(world.words, base.world.words).map(wordsDrawn), now.added.words),
      rocks: kept(without(world.rocks, base.world.rocks).map(rockDrawn), now.added.rocks),
    };
    return { scene, parts, added };
  }
  return {
    /** the scene as it is with them, whose names a line may use */
    scene: () => now.scene,
    parts: () => now.parts,
    /** Whether a name is free for a part. @param {string} name */
    free: (name) => !isNamed(now.scene, name),
    /** Have these parts and no others. A mistake in them, or a layer that can't draw them, changes nothing. It gives what is
     * there now and was not before. @param {Part[]} parts */
    async set(parts) {
      const next = made(parts);
      try {
        await show(next.added);
      } catch (error) {
        await show(now.added).catch((again) => {
          throw new Error(`What was there could not be put back: ${again}`, { cause: error });
        });
        throw error;
      }
      const before = now;
      now = next;
      return [...without(next.added.words, before.added.words), ...without(next.added.rocks, before.added.rocks)];
    },
  };
}
