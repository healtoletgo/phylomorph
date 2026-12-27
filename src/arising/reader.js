// @ts-check
// What the language says, for the page: the scene's file with the lines added to it, read whole, so that a line's names, ranges
// and errors are the scene's own and any kind of thing comes by the one path. All it answers follows from what it is asked, and
// it keeps only the latest reading. The page asks it in a worker (reader-worker.js), for a scene takes tenths of a second to read.
import { DiagError, diag } from '../language/diagnostics.ts';
import { evaluate, isNamed, readLine, worldOf } from '../language/eval.ts';
import { bedDrawn, formDrawn, plantDrawn, rockDrawn, undrawn, wordsDrawn } from './drawn.ts';
import { sourceOf } from './said-lines.js';

/** @typedef {import('./kept.js').Part} Part */
/** @typedef {{words: any[], rocks: any[], plants: any[], beds: any[], stirs: import('./stirs.js').Stir[], forms: import('./touched.js').Form[]}} Added what the layers draw
 * besides the file's, and which of it answers a touch */
/** @typedef {import('../language/eval.ts').Addition} Addition */
/** @typedef {import('../language/eval.ts').Weather} Weather */
/** @template {(...asked: any[]) => any} F @typedef {(...asked: Parameters<F>) => Promise<ReturnType<F>>} Asked */
/** @typedef {ReturnType<typeof createReader>} Reader */
/** what the page has of it: each answer comes when it comes @typedef {{[K in keyof Reader]: Asked<Reader[K]>}} Asks */

/** a list without another's, each as often as it is there; they are the same if all they say is @param {any[]} all @param {any[]} less */
function without(all, less) {
  /** @type {Map<string, number>} */
  const had = new Map();
  for (const one of less.map((it) => told(it))) had.set(one, (had.get(one) ?? 0) + 1);
  return all.filter((one) => {
    const key = told(one);
    const left = had.get(key) ?? 0;
    if (left > 0) had.set(key, left - 1);
    return left === 0;
  });
}
/** each way a plant looks, by a number: thousands share one, and it is long @type {Map<string, number>} */
const looks = new Map();
/** @type {WeakMap<object, number>} */
const numbered = new WeakMap();
/** @param {any} look */
function numberOf(look) {
  const had = numbered.get(look);
  if (had !== undefined) return had;
  const said = JSON.stringify(look);
  const number = looks.get(said) ?? looks.size;
  looks.set(said, number);
  numbered.set(look, number);
  return number;
}
/** A thing as text, to tell whether it is the same as another. @param {unknown} thing */
const told = (thing) =>
  JSON.stringify(thing, (key, value) => (key === 'look' && value?.program ? numberOf(value) : value));
/** a mistake a person can mend @param {string} problem @param {string} help */
const mistake = (problem, help) => new DiagError(diag('not-yet', { start: 0, end: 0, line: 1, col: 1 }, problem, help));

/** @param {string} source the scene's file @param {string} library */
export function createReader(source, library) {
  const end = source.lastIndexOf('}');
  /** @param {string} lines */
  function reading(lines) {
    const scene = evaluate(source.slice(0, end) + lines + source.slice(end), {}, library);
    const world = /** @type {any} */ (worldOf(scene));
    return { lines, scene, world, undrawn: undrawn(scene) };
  }
  const base = reading('');
  const known = Object.fromEntries(Object.entries(base.world).map(([name, value]) => [name, told(value)]));
  let latest = base;
  /** The scene with these parts, one of them perhaps not drawn. @param {Part[]} parts @param {string} [hidden] */
  function sceneWith(parts, hidden) {
    const lines = parts.map((part) => sourceOf(part, part.name !== hidden)).join('');
    if (lines === '') return base;
    if (lines !== latest.lines) latest = reading(lines);
    return latest;
  }
  return {
    /** What a line says in the scene with these parts: a leaf, or a thing it adds.
     * @param {Part[]} parts @param {Weather} now @param {string} line @returns {any} */
    line: (parts, now, line) => readLine(sceneWith(parts).scene, now, line),
    /** Whether the scene with these parts has the name already. @param {Part[]} parts @param {string} name */
    named: (parts, name) => isNamed(sceneWith(parts).scene, name),
    /** What the layers draw besides the file's when it has these parts; what no layer takes yet is a mistake.
     * @param {Part[]} parts @returns {Added} */
    added(parts) {
      const { world, undrawn: all } = sceneWith(parts);
      const last = parts.at(-1)?.name;
      const stray = all.find((one) => !base.undrawn.some((had) => had.path === one.path));
      if (stray) throw mistake(stray.problem, stray.help);
      for (const [name, value] of Object.entries(world)) {
        if (['words', 'rocks', 'plants', 'beds', 'stirs', 'forms'].includes(name) || told(value) === known[name])
          continue;
        if (name === 'notDrawn')
          throw mistake(
            `Nothing draws “${last}”.`,
            'Write words, a rock, a plant, a population of flowers or grass, a stir, or a form with a radius.',
          );
        if (name === 'stands')
          throw mistake(
            'There is one meadow, and another grass is sown in it.',
            `Write part ${last} = population { of = grass { height = 60cm..100cm }; where = within(@N/20m, 5m); spacing = 7cm }.`,
          );
        const what = name === 'people' ? 'A person' : `What changes the scene’s ${name}`;
        throw mistake(`${what} can’t be added while the scene runs yet.`, `Write it in the scene’s file: ${last}.`);
      }
      return {
        words: without(world.words, base.world.words).map(wordsDrawn),
        rocks: without(world.rocks, base.world.rocks).map(rockDrawn),
        plants: without(world.plants, base.world.plants).map(plantDrawn),
        beds: without(world.beds, base.world.beds).map(bedDrawn),
        stirs: without(world.stirs, base.world.stirs),
        forms: without(world.forms, base.world.forms).map(formDrawn),
      };
    },
    /** What one of these parts draws by itself. @param {Part[]} parts @param {string} name @returns {any[]} */
    own(parts, name) {
      const [{ world }, { world: rest }] = [sceneWith(parts), sceneWith(parts, name)];
      return [
        ...without(world.words, rest.words).map(wordsDrawn),
        ...without(world.rocks, rest.rocks).map(rockDrawn),
        ...without(world.plants, rest.plants).map(plantDrawn),
        ...without(world.beds, rest.beds).map(bedDrawn),
        ...without(world.stirs, rest.stirs),
      ];
    },
  };
}
