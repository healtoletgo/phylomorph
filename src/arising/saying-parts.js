// @ts-check
// What lines add to the scene, by their names: added, said again, taken away, and there again when the page opens. The text the
// language reads for them is said-lines.js's, and what the layers draw is added.js's; here is what is told, and what is kept.
import { DiagError, diag } from '../language/diagnostics.ts';
import { createAdded } from './added.js';
import { answered, happened, message, recalled, storyOf, told as toldAgain } from './messages.js';
import { givesItself, madeFrom, madeOf, mentions, saidIn } from './said-lines.js';

/** a mistake in a line that the language itself does not see @param {string} problem @param {string} help */
export const mistaken = (problem, help) =>
  new DiagError(diag('type-mismatch', { start: 0, end: 0, line: 1, col: 1 }, problem, help));
export const short = (/** @type {number} */ x) => String(Number(x.toPrecision(3)));
/** the greater of two turns, right and up, in degrees @param {number[]} off */
const turn = ([right, up]) =>
  Math.abs(right) > Math.abs(up)
    ? `${Math.round(Math.abs(right))}° to the ${right > 0 ? 'right' : 'left'}`
    : `${Math.round(Math.abs(up))}° ${up > 0 ? 'up' : 'down'}`;
/** A line's thing with a place written into it, if it says none; and a height, if its words leave that to the scene.
 * @param {import('../language/eval.ts').Addition} thing @param {string} made @param {import('./room.js').Spot} at */
function placed(thing, made, at) {
  if (thing.placed) return made;
  const [away, way] = [Math.hypot(at.x, at.z), (Math.atan2(at.x, -at.z) * 180) / Math.PI];
  const high = thing.height === null ? `; height = ${short(at.height)}m` : '';
  const says = `where = @${short((way + 360) % 360)}°/${short(away)}m${high}`;
  // (a form that takes a place as its input is given it from outside)
  return /\binput\s+where\b/.test(made) ? `${made} { ${says} }` : saidIn(made, says);
}

/**
 * @param {{reader: import('./reader.js').Asks, current: () => any,
 *   room: ReturnType<typeof import('./room.js').createRoom>, kept: ReturnType<typeof import('./kept.js').createKept>,
 *   show: (added: import('./reader.js').Added) => Promise<void>, inTurn: (change: () => Promise<any>) => Promise<any>}} page
 */
export function createParts({ reader, current, room, kept, show, inTurn }) {
  const added = createAdded(reader, show);
  /** Have these parts, then keep the change to what is kept: a line that no longer reads is kept too, and stands nowhere.
   * @param {import('./kept.js').Part[]} parts @param {(was: import('./kept.js').Kept) => import('./kept.js').Kept} change */
  async function have(parts, change) {
    const fresh = await added.set(parts);
    return { fresh, unkept: kept.write(change(kept.read())) };
  }
  /** Add a part to the scene. @param {import('../language/eval.ts').Addition} thing @param {string} line
   * @param {RegExpExecArray | null} part @param {import('./messages.js').Message} by */
  async function add(thing, line, part, by) {
    if (!room.ready()) throw mistaken('The scene is still loading.', 'Say it again when it is there.');
    let { next, parts: known } = kept.read();
    const free = async (/** @type {string} */ it) =>
      !known.some(({ name: old }) => old === it) && !(await reader.named(added.parts(), it));
    let name = part?.[1] ?? `${thing.adds}${next}`;
    if (part && known.some(({ name: old }) => old === name)) return sayAgain(thing, line, name, by);
    if (part && !(await free(name)))
      throw mistaken(
        `There is a “${name}” already, and only what was said can be changed.`,
        'Write another name for it.',
      );
    while (!part && !(await free(name))) name = `${thing.adds}${++next}`;
    const made = placed(thing, madeOf(line).trim(), room.find(thing, current()));
    const whole = `part ${name} = ${made}`;
    const one = { name, line: whole, time: by.time };
    const { fresh, unkept } = await have([...added.parts(), one], (was) => ({
      ...{ next: part ? next : next + 1, parts: [...was.parts, one] },
    }));
    if (!fresh[0]) throw mistaken(`“${name}” adds nothing that shows.`, 'Write a thing with a place and a height.');
    by.part = { name, remove: () => inTurn(() => remove(name)) };
    const seen = `${thing.text === null ? name : `“${thing.text.trim()}”`} ${seenThere(fresh, thing.text)}`;
    // (made from what was said, it may have been meant to change that)
    const from = !part && known.some(({ name: old }) => old === thing.adds) && thing.adds;
    const instead = from && `${from} is as it was. To change it, say part ${from} = ${line.trim()}`;
    answered(by, [seen, whole, instead, unkept].filter(Boolean).join('\n'));
    return { added: name };
  }
  /** Say again what a part is. In the line its name means what it was. @param {import('../language/eval.ts').Addition} thing
   * @param {string} line @param {string} name @param {import('./messages.js').Message} by */
  async function sayAgain(thing, line, name, by) {
    const [all, saved] = [added.parts(), kept.read().parts];
    const old = /** @type {import('./kept.js').Part} */ (saved.find((it) => it.name === name));
    if (givesItself(line.slice(line.indexOf('=') + 1), name))
      throw mistaken(
        `“${name}” is two things in this line.`,
        `Leave out ${name} = … inside it, or say it as another part.`,
      );
    const follow = madeFrom(all, name);
    const loop = follow.find((it) => mentions(madeOf(line), it));
    if (loop)
      throw mistaken(`${name} can’t be made from ${loop}, for ${loop} is made from ${name}.`, `Change ${loop} first.`);
    // (one that no longer reads is not there, and what is said now takes its place)
    const [was] = all.some((it) => it.name === name) ? await reader.own(all, name) : [];
    const spot = was && { x: was.x, z: was.z, height: room.highAt(was) };
    const whole = `part ${name} = ${placed(thing, madeOf(line).trim(), spot ?? room.find(thing, current()))}`;
    const one = {
      name,
      line: whole,
      time: by.time,
      before: [...(old.before ?? []), { line: old.line, time: old.time }],
    };
    const put = (/** @type {import('./kept.js').Part[]} */ parts) =>
      parts.some((it) => it.name === name) ? parts.map((it) => (it.name === name ? one : it)) : [...parts, one];
    const now = await reader.own(put(all), name).catch((error) => blamed(error, put(all), name, follow));
    if (!now[0]) throw mistaken(`“${name}” would be nothing that shows.`, 'Write a thing with a place and a height.');
    if (was && JSON.stringify(now) === JSON.stringify(await reader.own(all, name))) {
      answered(by, `Nothing changes: ${name} is so already.`);
      return { changed: [] };
    }
    const { unkept } = await have(put(all), (before) => ({ ...before, parts: put(before.parts) }));
    toldAgain((it) => {
      if (it.part?.name === name) delete it.part;
    });
    by.part = { name, remove: () => inTurn(() => remove(name)) };
    const also =
      follow.length > 0 &&
      `${follow.join(' and ')} ${follow.length > 1 ? 'are' : 'is'} made from it, and may change too.`;
    const seen = `${name} is changed. It ${seenThere(added.these(now), thing.text)}`;
    answered(by, [seen, whole, also, `It was: ${old.line}`, unkept].filter(Boolean).join('\n'));
    return { changed: [{ name, from: old.line, to: whole }] };
  }
  /** Whose mistake it is when a part is said again: its own, or of one that is made from it. @param {any} error
   * @param {import('./kept.js').Part[]} parts @param {string} name @param {string[]} follow @returns {Promise<never>} */
  async function blamed(error, parts, name, follow) {
    if (!(error instanceof DiagError) || follow.length === 0) throw error;
    await reader.own(
      parts.filter((one) => !follow.includes(one.name)),
      name,
    ); // (it throws if the line itself is wrong)
    const who = follow.join(' and ');
    throw mistaken(
      `${who} ${follow.length > 1 ? 'are' : 'is'} made from ${name}, and could not be from this: ${error.diag.message}`,
      `Change or remove ${who} first.`,
    );
  }
  /** What one needs to know of how things stand there. @param {any[]} things @param {string | null} text */
  function seenThere(things, text) {
    const [{ x, z }] = things;
    const height = Math.max(...things.map((it) => it.height ?? 0.5)); // (a stir has none: it lies there)
    const { wet, hidden, inside, off, cut } = room.seen({ x, z, height }, text, current(), things);
    const parts = [`stands ${short(Math.hypot(x, z))} m away`];
    if (inside) parts.push(`in ${inside}`);
    if (wet) parts.push('in the water');
    if (off) parts.push(`out of the picture: look ${turn(off)}`);
    else if (cut) parts.push('partly out of the picture');
    return `${parts.join(', ')}.${hidden && hidden !== inside ? ` It is behind ${hidden} from here.` : ''}`;
  }
  /** Take a part out of the scene; the line that added it stays where it was said. @param {string} name */
  async function remove(name) {
    try {
      const less = (/** @type {import('./kept.js').Part[]} */ all) => all.filter((it) => it.name !== name);
      const { unkept } = await have(less(added.parts()), (was) => ({ ...was, parts: less(was.parts) }));
      toldAgain((it) => {
        if (it.part?.name === name) delete it.part;
      });
      happened([`${name} is removed.`, unkept].filter(Boolean).join('\n'));
    } catch (error) {
      const why = error instanceof DiagError ? `Another line uses it: ${error.diag.message}` : String(error);
      message(`${name} can’t be removed. ${why}`, { wrong: true, more: storyOf(error) });
    }
  }
  /** What lines added before, when the page opens again: they stand as they did, and are in the history where they were. */
  async function again() {
    const { parts } = kept.read();
    if (parts.length === 0) return;
    const lines = new Map(
      parts.map((it) => {
        for (const one of it.before ?? []) recalled(one.line, one.time);
        return [it.name, recalled(it.line, it.time)];
      }),
    );
    const stand = (/** @type {typeof parts} */ those) => {
      for (const { name } of those) {
        const line = lines.get(name);
        if (line) line.part = { name, remove: () => inTurn(() => remove(name)) };
      }
      toldAgain(() => {});
    };
    try {
      await added.set(parts);
      return stand(parts);
    } catch (error) {
      message(`Not all that was added to this scene can stand there now, so each is tried by itself. ${String(error)}`);
    }
    // (one that no longer reads doesn't take the others with it; it is kept, for the scene may have its name again)
    /** @type {typeof parts} */
    const good = [];
    for (const part of parts)
      try {
        await added.set([...good, part]);
        good.push(part);
      } catch (error) {
        const line = lines.get(part.name);
        const why = error instanceof DiagError ? `${error.diag.message} ${error.diag.help}` : String(error);
        if (line) answered(line, `This no longer stands in the scene. ${why}`, { wrong: true, more: storyOf(error) });
      }
    stand(parts); // (one that stands nowhere can be removed as well)
  }
  return { now: added.parts, add, again };
}
