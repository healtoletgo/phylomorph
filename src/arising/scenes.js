// @ts-check
// A scene chooses contributions, an execution strategy, editable occurrences
// and an initial observation. Only the catalogue knows the historical URLs.
/**
 * @typedef {{title:string, sky?:'light'|'orbit', terrain?:'coast'|'v8', visibility?:'prefix'|'inverse',
 * benchmark:'light'|'edits'|'day'|'coast'|'terrain'|'visibility'|'lens', second?:boolean, daylight?:boolean, wind?:boolean,
 * parts?:{id:string,form:'Moon',label:string}[], view?:{yaw?:number,pitch?:number,fov?:number,hour?:number,
 * sun?:[number,number],brightness?:number,ridge?:number,haze?:number,tint?:number}}} Scene
 */
/** @type {Record<string,Scene>} */
export const scenes = {
  first: {
    title: 'First light',
    sky: 'light',
    benchmark: 'light',
    view: { yaw: 0, pitch: 10, fov: 60, hour: 6.12, sun: [0, 1.8] },
  },
  moons: {
    title: 'Two moons',
    sky: 'light',
    benchmark: 'edits',
    view: { yaw: 0, pitch: 10, fov: 60, hour: 5.6, sun: [0, -6] },
    parts: [{ id: 'moon-a', form: 'Moon', label: 'Moon A' }],
  },
  day: {
    title: 'Day & night',
    sky: 'orbit',
    benchmark: 'day',
    view: { yaw: 299, pitch: 12, fov: 52, hour: 19.1, brightness: 1 },
  },
  pair: {
    title: 'Day & night · Two moons',
    sky: 'orbit',
    benchmark: 'day',
    second: true,
    view: { yaw: 210, pitch: 30, fov: 52, hour: 19.5, brightness: 1 },
  },
  headland: {
    title: 'The Headland',
    terrain: 'coast',
    benchmark: 'coast',
    view: { yaw: 301, pitch: 4, fov: 38, hour: 19.18, ridge: 1, haze: 1, tint: 1 },
  },
  mountains: { title: 'Mountains', terrain: 'v8', visibility: 'prefix', benchmark: 'terrain' },
  invisible: { title: 'Invisible Mountain', terrain: 'v8', visibility: 'inverse', benchmark: 'visibility' },
  eye: { title: 'The Eye', terrain: 'v8', visibility: 'inverse', benchmark: 'lens', wind: true, view: { fov: 57 } },
};

// A view in the address of The Eye: `#yaw=270&pitch=-10&fov=40` (degrees). A bad value stops the page with a message.
const limits = { yaw: [0, 360], pitch: [-90, 90], fov: [1, 120] };
/** @param {string} hash */
export function readView(hash) {
  /** @type {Record<string, number>} */
  const view = {};
  for (const [name, text] of new URLSearchParams(hash.replace(/^#/, ''))) {
    const range = limits[/** @type {keyof typeof limits} */ (name)];
    const value = Number(text);
    if (!range || text.trim() === '' || !Number.isFinite(value) || value < range[0] || value > range[1])
      throw new Error(
        `The view "${name}=${text}" in the address is not valid. Write instead: ${Object.entries(limits)
          .map(([key, [low, high]]) => `${key}=<${low} to ${high}>`)
          .join(' and/or ')}, joined by &.`,
      );
    view[name] = value;
  }
  return view;
}

/** @param {URLSearchParams} query @param {string} [hash] */
export function readScene(query, hash = '') {
  const id =
    Object.keys(scenes).find((key) => query.has(key) && !(key === 'day' && query.has('pair'))) ??
    (query.has('bench') ? 'first' : query.has('replay') ? 'moons' : 'day');
  const scene = structuredClone(scenes[id]);
  const view = { date: '2026-06-21', latitude: 40, hour: 10, lens: 'perspective', sun: null, ...scene.view };
  if (scene.sky === 'orbit') {
    scene.second ??= false;
    scene.daylight = query.has('daylight');
  }
  if (scene.visibility) {
    if (query.has('prefix')) scene.visibility = 'prefix';
    Object.assign(view, { indexed: !query.has('scan') });
  }
  if (query.has('canvas')) Object.assign(view, { lens: 'canvas', fov: 78 });
  if (id === 'eye') Object.assign(view, readView(hash));
  const views = [
    { name: 'Sun', follow: 0 },
    { name: 'Day in a minute', animation: 'cycle' },
    { name: 'Sun sweep', animation: 'sweep', follow: 0 },
    ...(scene.sky === 'light' ? [] : [{ name: 'Moon', follow: 1 }]),
    ...(scene.sky === 'orbit' || scene.visibility
      ? [{ name: 'Midnight', observation: { hour: 0, yaw: 175, pitch: 37, fov: 52 } }]
      : []),
  ];
  return { id, parts: [], ...scene, view, views, direct: query.has('direct') };
}
