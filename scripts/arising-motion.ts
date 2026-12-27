// A person's moves, solved on their ground when the scene is compiled (src/arising/playback.ts keeps them). Solving
// takes seconds, so what was solved is kept until something it is made from changes: the person, their round, the
// land's heights, the body or the solver. A change anywhere else in the scene costs nothing here.
import { readFileSync } from 'node:fs';
import { partsOf } from '../src/arising/apart.ts';
import type { Body } from '../src/arising/body.ts';
// @ts-expect-error (Arising's own modules are JavaScript, checked by tsconfig.arising.json)
import { REST } from '../src/arising/follows.js';
import { movesOf, type Rig, smooth } from '../src/arising/moves.ts';
import { bake, bodySum, type Made, PLACES } from '../src/arising/playback.ts';
import { clear, hashOf, keep, modulesOf, sealed, unsealed } from './arising-kept.ts';

const KEPT = 'node_modules/.cache/arising-motion';
const MOST = 8;
/** the numbers a motion is made from besides the person: the land's heights and the body */
const DATA = [
  'src/arising/bellstone-estuary-heights.bin',
  'scripts/phylomorph-body/body.bin',
  'src/arising/settles.ts',
];
/** what decides a motion besides the person: the solver, what gives it the ground, and those numbers */
const madeBy = (): string =>
  hashOf(
    process.version,
    ...[...modulesOf(['scripts/arising-motion.ts', 'src/arising/ground.js']), ...DATA].flatMap((name) => [
      name,
      readFileSync(name),
    ]),
  );
// (as it was when this was loaded: code that is changed while it runs did not make what it makes)
const CODE = madeBy();

export interface Mover {
  x: number;
  z: number;
  facing: number;
  round: readonly string[];
  age: number;
}
/** all of a motion, and only the pose it opens in */
export interface Motion {
  whole: Uint8Array;
  opens: Uint8Array;
}

function solved(from: Body, person: Mover, middle: readonly [number, number], height: Height, key: string): Motion {
  // (the body looks along its own z, and its x is to its left; Landfall's axes, east, up and south)
  const yaw = Math.PI - (person.facing * Math.PI) / 180;
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const stands = { yaw, x: -middle[0] * c - middle[1] * s, z: -middle[1] * c + middle[0] * s };
  const floor = height(person.x, -person.z);
  const surface = (east: number, south: number) => height(person.x + east, -person.z - south) - floor;
  const made: Made = {
    key,
    ...{ x: person.x, z: person.z, facing: person.facing, round: [...person.round] },
    ...{ body: bodySum(from.rest), ground: PLACES.map(([east, south]) => surface(east, south)) },
  };
  const flesh = { ...from.skin, fit: (pose: string) => from.fits.skin.get(pose) };
  const moves = movesOf(from as Rig, flesh, person.round, REST, stands, surface);
  smooth(moves, person.round, partsOf(from, flesh));
  const frame = { rest: from.rest, parents: from.h.parents };
  return { whole: bake(frame, moves, made), opens: bake(frame, moves, made, true) };
}
type Height = (east: number, north: number) => number;

/** The person's motion, as kept if it was made from the very same things; else solved now, and kept. */
export function motionOf(from: Body, person: Mover, middle: readonly [number, number], height: Height): Motion {
  const key = hashOf(CODE, JSON.stringify([person, middle]));
  const name = `${key}.motion`;
  const kept = unsealed(`${KEPT}/${name}`);
  if (kept) {
    const length = kept.readUInt32LE(0);
    // (copied, so that each begins at a multiple of four)
    return { whole: Uint8Array.from(kept.subarray(4, 4 + length)), opens: Uint8Array.from(kept.subarray(4 + length)) };
  }
  const made = solved(from, person, middle, height, key);
  if (madeBy() !== CODE) return made;
  const size = Buffer.alloc(4);
  size.writeUInt32LE(made.whole.length);
  keep(KEPT, name, sealed(Buffer.concat([size, made.whole, made.opens])));
  clear(KEPT, ['.motion'], MOST);
  return made;
}
