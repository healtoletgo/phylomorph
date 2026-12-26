// @ts-check
// The scene, and what the page's address may say of it.
import { nameNow } from './lens.js';

/** `id` is what this device keeps notes and added forms under: it doesn't change. */
const scene = { id: 'eye', title: 'Bellstone Estuary' };

// A view in the address of The Eye: `#pan=270&tilt=-10&fov=40` (degrees). A bad value stops the page with a message.
const limits = { pan: [0, 360], tilt: [-90, 90], fov: [1, 120] };
/** @param {string} hash */
function readView(hash) {
  /** @type {Record<string, number>} */
  const view = {};
  for (const [said, text] of new URLSearchParams(hash.replace(/^#/, ''))) {
    const name = nameNow(said);
    const range = limits[/** @type {keyof typeof limits} */ (name)];
    const value = Number(text);
    if (!range || text.trim() === '' || !Number.isFinite(value) || value < range[0] || value > range[1])
      throw new Error(
        `The view "${said}=${text}" in the address is not valid. Write instead: ${Object.entries(limits)
          .map(([key, [low, high]]) => `${key}=<${low} to ${high}>`)
          .join(' and/or ')}, joined by &.`,
      );
    view[name] = value;
  }
  return view;
}

/** Retired scenes and methods, so that an old address says why it shows something else. */
export const retired = ['invisible', 'prefix', 'scan', 'direct', 'first', 'moons'];

/** Arising's first scenes, kept as they were last built, at their own address. */
const FIRST = ['day', 'pair', 'headland', 'mountains'];
/** Where an old address has moved to, if it has. @param {URLSearchParams} query */
export const movedTo = (query) => (FIRST.some((id) => query.has(id)) ? `../arising-first/index.html?${query}` : null);

/** @typedef {ReturnType<typeof readScene>} Scene */
/** (when and where it opens is the scene's own to say: mountains.js) @param {URLSearchParams} query @param {string} [hash] */
export function readScene(query, hash = '') {
  const lens = query.has('canvas') ? { lens: 'canvas', fov: 78 } : { lens: 'perspective', fov: 57 };
  return {
    ...scene,
    view: { sun: null, ...lens, ...readView(hash) },
    views: [
      { name: 'Sun', follow: 0 },
      { name: 'Moon', follow: 1 },
      { name: 'Midnight', observation: { hour: 0, pan: 175, tilt: 37, fov: 52 } },
    ],
  };
}
