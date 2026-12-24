// @ts-check
import { BODY_LAYERS } from './body-layers.js';
import { lenses } from './lens.js';
import { LOOKS } from './looks.js';

const ranges = {
  yaw: [-1e8, 1e8],
  pitch: [-90, 90],
  fov: [0, 360],
  latitude: [-90, 90],
  hour: [0, 24],
  brightness: [0, 3],
  haze: [0, 3],
  ridge: [0.25, 2],
  tint: [0, 3],
  lift: [-800, 1400],
  snowLine: [250, 3500],
  grown: [0, 1],
  cumulus: [0, 1],
  windSpeed: [0, 60],
  windFrom: [0, 360],
  windGust: [0, 1],
  visibility: [0.1, 1000],
  aurora: [0, 1],
  mist: [0, 1],
};

export function describe(value) {
  if (Array.isArray(value)) return `array of length ${value.length}`;
  if (value === null) return 'null';
  if (typeof value === 'object') return 'object';
  if (typeof value === 'string') return JSON.stringify(value.slice(0, 64));
  return String(value);
}

function invalid(field, actual, expected) {
  throw new RangeError(`View ${field} received ${describe(actual)}. Use ${expected}.`);
}

export function validateSun(sun) {
  if (sun === null) return;
  if (!Array.isArray(sun) || sun.length !== 2)
    invalid('sun', sun, '[bearing, elevation] in degrees or null for automatic sunlight');
  if (!Number.isFinite(sun[0]) || !Number.isFinite(Math.fround(sun[0])))
    invalid('sun[0]', sun[0], 'a finite bearing in degrees');
  if (!Number.isFinite(sun[1]) || Math.abs(sun[1]) > 90)
    invalid('sun[1]', sun[1], 'an elevation from -90 to 90 degrees');
}

export function validate(v) {
  for (const [key, [min, max]] of Object.entries(ranges)) {
    if (!Object.hasOwn(v, key) && !['yaw', 'pitch', 'fov', 'latitude', 'hour'].includes(key)) continue;
    const n = v[key];
    if (key === 'hour' && !(Number.isFinite(n) && n >= 0 && n < 24))
      invalid(key, n, 'an hour from 0 up to, but excluding, 24');
    if (!Number.isFinite(n) || n < min || n > max) invalid(key, n, `a finite number from ${min} to ${max}`);
  }
  if (!lenses.includes(v.lens)) invalid('lens', v.lens, lenses.join(', '));
  if (
    typeof v.date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(v.date) ||
    !Number.isFinite(Date.parse(v.date)) ||
    new Date(v.date).toISOString().slice(0, 10) !== v.date
  )
    invalid('date', v.date, 'a calendar date in YYYY-MM-DD format');
  validateSun(v.sun);
  if ('layers' in v && !(Array.isArray(v.layers) && v.layers.every((one) => BODY_LAYERS.includes(one))))
    invalid('layers', v.layers, `a list of ${BODY_LAYERS.join(', ')}`);
  if ('look' in v && !LOOKS.includes(v.look)) invalid('look', v.look, LOOKS.join(', '));
  if ('moons' in v && !(Number.isInteger(v.moons) && v.moons >= 0))
    invalid('moons', v.moons, 'a whole number of 0 or more');
  if ('snow' in v && typeof v.snow !== 'boolean') invalid('snow', v.snow, 'true or false');
}

export function validatePatch(patch, opening) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) invalid('patch', patch, 'an object of view fields');
  for (const key of Object.keys(patch)) {
    if (!Object.hasOwn(opening, key) && key !== 'elevation' && key !== 'animation')
      throw new RangeError(
        `Unknown view field "${key.slice(0, 64)}". Available fields include ${Object.keys(opening).join(', ')}.`,
      );
  }
  if ('animation' in patch && !Number.isFinite(patch.animation))
    invalid('animation', patch.animation, 'finite elapsed seconds');
}

export function unitDirection(d) {
  if (
    d?.length !== 3 ||
    !Number.isFinite(d[0]) ||
    !Number.isFinite(d[1]) ||
    !Number.isFinite(d[2]) ||
    Math.abs(Math.hypot(d[0], d[1], d[2]) - 1) > 0.001
  )
    throw new RangeError(`Sky sample received ${describe(d)}. Supply a finite unit direction [east, up, north].`);
  return new Float32Array(d);
}
