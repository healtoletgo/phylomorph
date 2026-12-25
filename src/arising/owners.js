// @ts-check

/**
 * A thing there is one of, and what goes on that may have it. `needs` and `uses` are the things it takes: without one it needs
 * it ends, and without one it uses it goes on.
 * @typedef {'breath' | 'light' | 'steps' | 'drops' | 'hour' | 'heart' | 'view' | 'pose' | `pose of person ${number}`} Thing
 * @typedef {{needs: readonly Thing[], uses: readonly Thing[], lost: (thing: Thing, to: string) => void, name: string}} Owner
 */

/** whose pose there is one of @param {number} person @returns {Thing} */
export const poseThing = (person) => (person ? `pose of person ${person + 1}` : 'pose');

/** One owner for each thing (meta/design/processes.md). The newest takes it, but never what it only uses from one that needs it.
 * What an owner loses it does not get back. */
export function createOwners() {
  /** @type {Map<Thing, Owner>} */
  const held = new Map();
  /** @param {Thing} thing @param {string} to */
  function lose(thing, to) {
    const owner = held.get(thing);
    held.delete(thing);
    if (owner?.needs.includes(thing)) owner.lost(thing, to);
  }
  return {
    /** Give one that begins all it needs and uses. @param {Owner} owner */
    take(owner) {
      for (const thing of new Set([...owner.needs, ...owner.uses])) {
        if (!owner.needs.includes(thing) && held.get(thing)?.needs.includes(thing)) continue;
        lose(thing, owner.name);
        held.set(thing, owner);
      }
    },
    /** Someone acts, and takes a thing from whatever has it. They keep it from none that begins later. @param {Thing} thing */
    act: (thing) => lose(thing, 'you'),
    /** Whether any process has it. */
    taken: (/** @type {Thing} */ thing) => held.has(thing),
    has: (/** @type {Thing} */ thing, /** @type {Owner} */ owner) => held.get(thing) === owner,
    /** What one had is no one's, when it has ended. @param {Owner} owner */
    release(owner) {
      for (const [thing, one] of held) if (one === owner) held.delete(thing);
    },
  };
}
