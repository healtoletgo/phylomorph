// @ts-check
// What of the world can be given another value: by a leaf, a part of a score, or a line one says. Whatever form gives one of
// these is a change of it, so no kind of change is known by name (meta/design/changes.md). The language checks what is
// written by them (src/landfall/form/eval.ts), and the page brings its state to them (motion.js).
import { BODY_LAYERS } from './body-layers.js';
import { LOOKS } from './looks.js';

/** `is`: the dimension of a number, or what else it is. `eg`: what to write. `as`: the page's own word for it. `per`: how many of the
 * language's unit one of the page's is. `unit`: how the page says it.
 * @typedef {{is: 'none' | 'angle' | 'speed' | 'length' | 'whole' | 'day' | 'pose' | readonly string[], many?: boolean, from?: number,
 *   to?: number, eg: string, as?: string, per?: number, unit?: string}} Value */
/** @type {Record<string, Value>} */
export const VALUES = {
  pan: { is: 'angle', from: -360, to: 360, eg: 'pan = 10°', unit: '°' },
  tilt: { is: 'angle', from: -90, to: 90, eg: 'tilt = 10°', unit: '°' },
  fov: { is: 'angle', from: 1, to: 179, eg: 'fov = 40°', unit: '°' },
  date: { is: 'day', eg: 'date = "2026-06-21"' },
  hour: { is: 'none', from: 0, to: 24, eg: 'hour = 10' },
  cumulus: { is: 'none', from: 0, to: 1, eg: 'cumulus = 0.3' },
  windSpeed: { is: 'speed', from: 0, to: 60, eg: 'windSpeed = 5m/s', unit: ' m/s' },
  windFrom: { is: 'angle', from: 0, to: 360, eg: 'windFrom = 270°', unit: '°' },
  windGust: { is: 'none', from: 0, to: 1, eg: 'windGust = 0.3' },
  visibility: { is: 'length', from: 100, to: 1e6, eg: 'visibility = 40km', per: 1000, unit: ' km' },
  aurora: { is: 'none', from: 0, to: 1, eg: 'aurora = 0.3' },
  mist: { is: 'none', from: 0, to: 1, eg: 'mist = 0.3' },
  grown: { is: 'none', from: 0, to: 1, eg: 'grown = 1' },
  moons: { is: 'whole', eg: 'moons = 2' },
  style: { is: LOOKS, eg: 'style = "ink"', as: 'look' },
  layers: { is: BODY_LAYERS, many: true, eg: 'layers = ["bones"]' },
  pose: { is: 'pose', eg: 'pose = "lotus"', as: 'poses' },
};
/** those of the air, which a weather gives */
export const AIR = /** @type {const} */ ([
  'cumulus',
  'windSpeed',
  'windFrom',
  'windGust',
  'visibility',
  'aurora',
  'mist',
]);
