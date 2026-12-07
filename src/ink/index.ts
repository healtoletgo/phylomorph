// The ink core's one face (docs/ink/core.html): what the app imports, and what a design page has as the global Ink.
export { type BenchResult, type BenchSize, bench, drawAt, loseContext, pixels } from './bench.ts';
export { type Camera, type CameraSpec, cameraAtEye, type Projection, projection } from './camera.ts';
export type { Division } from './divide.ts';
export {
  type Drop,
  type DropOptions,
  drop,
  fromRadius,
  given,
  lengthOf,
  narrowing,
  type Point,
  type Point3,
  type Profile,
  pointAlong,
  radiusOf,
  type Sides,
  type StrokeOptions,
  spaced,
  stroke,
  totalMass,
} from './drops.ts';
export { coverage, fieldAt, thickness } from './field.ts';
export type { Frame } from './frame.ts';
export { onInk, onTriangles } from './hit.ts';
export {
  BACK_THROUGH,
  type Colours,
  coloursOf,
  dropColour,
  hex,
  INK_TRANSLUCENCY,
  type Material,
  type Palette,
  type Pattern,
  palettes,
  type Rgb,
  reliefTerm,
  styles,
  surfaceOf,
  type Term,
  termsOf,
} from './material.ts';
export { type Breath, bell, breath, cycle, type Mover, span } from './movers.ts';
export { FLOOR_PX, fitName, textSetting } from './name.ts';
export { hash01, noise, rng } from './number.ts';
export { occlusionOf, thicknessOf } from './occlusion.ts';
export { boxOf, measure, type Place } from './places.ts';
export { change, emit, join, lock, move, oscillate, split } from './primitives.ts';
export { type Inputs, type Mesh, type Scene, scene, type Thing, type ThingSpec } from './scene.ts';
export { budget, detail, type Step } from './size.ts';
export {
  COMPRESSION_RADIUS,
  COMPRESSION_SCALE,
  compress,
  compressionAt,
  cue,
  DEFAULT_EYE,
  type Eye,
  eyeHeight,
  HORIZON,
  project,
  radiusAt,
  scaleAt,
} from './space.ts';
export { NO_SWAY, type Sway, type Wind } from './sway.ts';
export { cosEase, ease, easeIO, mix, smooth, spring, TAU, wrap } from './time.ts';
export { bloom, confirm, divide, gather, grey, lay, lean, massOf, settle, soak, swell, turn, warm } from './verbs.ts';
