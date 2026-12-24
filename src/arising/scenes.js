// @ts-check
// A scene chooses contributions, an execution strategy, editable occurrences
// and an initial observation. Only the catalogue knows the historical URLs.
import { nameNow } from './lens.js';

/**
 * @typedef {{title:string, terrain?:'coast'|'estuary',
 * benchmark?:'lens', second?:boolean, daylight?:boolean, wind?:boolean,
 * view?:{pan?:number,tilt?:number,fov?:number,hour?:number,
 * sun?:[number,number],brightness?:number,ridge?:number,haze?:number,tint?:number}}} Scene
 */
/** @type {Record<string,Scene>} */
export const scenes = {
  day: {
    title: 'Day & night',
    view: { pan: 299, tilt: 12, fov: 52, hour: 19.1, brightness: 1 },
  },
  pair: {
    title: 'Day & night · Two moons',
    second: true,
    view: { pan: 210, tilt: 30, fov: 52, hour: 19.5, brightness: 1 },
  },
  headland: {
    title: 'The Headland',
    terrain: 'coast',
    view: { pan: 301, tilt: 4, fov: 38, hour: 19.18, ridge: 1, haze: 1, tint: 1 },
  },
  mountains: { title: 'Mountains', terrain: 'estuary' },
  eye: { title: 'Bellstone Estuary', terrain: 'estuary', benchmark: 'lens', wind: true, view: { fov: 57 } },
};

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

/** @param {URLSearchParams} query @param {string} [hash] */
export function readScene(query, hash = '') {
  const id = Object.keys(scenes).find((key) => query.has(key) && !(key === 'day' && query.has('pair'))) ?? 'day';
  const scene = structuredClone(scenes[id]);
  // (the estuary opens when and where its own scene says: mountains.js)
  const when = scene.terrain === 'estuary' ? {} : { date: '2026-06-21', latitude: 40, hour: 10 };
  const view = { ...when, lens: 'perspective', sun: null, ...scene.view };
  if (!scene.terrain) {
    scene.second ??= false;
    scene.daylight = query.has('daylight');
  }
  if (query.has('canvas')) Object.assign(view, { lens: 'canvas', fov: 78 });
  if (id === 'eye') Object.assign(view, readView(hash));
  const views = [
    { name: 'Sun', follow: 0 },
    { name: 'Moon', follow: 1 },
    ...(scene.terrain !== 'coast' ? [{ name: 'Midnight', observation: { hour: 0, pan: 175, tilt: 37, fov: 52 } }] : []),
  ];
  return { id, ...scene, view, views };
}
