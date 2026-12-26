// src/arising/owners.js
var poseThing = (person) => person ? `pose of person ${person + 1}` : "pose";
function createOwners() {
  const held = /* @__PURE__ */ new Map();
  function lose(thing, to) {
    const owner = held.get(thing);
    held.delete(thing);
    if (owner?.needs.includes(thing)) owner.lost(thing, to);
  }
  return {
    /** Give one that begins all it needs and uses. @param {Owner} owner */
    take(owner) {
      for (const thing of /* @__PURE__ */ new Set([...owner.needs, ...owner.uses])) {
        if (!owner.needs.includes(thing) && held.get(thing)?.needs.includes(thing)) continue;
        lose(thing, owner.name);
        held.set(thing, owner);
      }
    },
    /** Someone acts, and takes a thing from whatever has it. They keep it from none that begins later. @param {Thing} thing */
    act: (thing) => lose(thing, "you"),
    /** Whether any process has it. */
    taken: (thing) => held.has(thing),
    has: (thing, owner) => held.get(thing) === owner,
    /** What one had is no one's, when it has ended. @param {Owner} owner */
    release(owner) {
      for (const [thing, one] of held) if (one === owner) held.delete(thing);
    }
  };
}

export {
  poseThing,
  createOwners
};
