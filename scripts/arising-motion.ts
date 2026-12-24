// A person's moves, solved on their ground when the scene is compiled (src/arising/playback.ts keeps them). Solving
// takes seconds, so what was solved is kept until something it is made from changes: the person, their round, the
// land's heights, the body or the solver. A change anywhere else in the scene costs nothing here.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { movesOf, type Rig, smooth } from '../src/arising/moves.ts';
import { bake, bodySum, type Made, PLACES } from '../src/arising/playback.ts';
import type { Body } from '../src/phylomorph/body.ts';

const KEPT = 'node_modules/.cache/arising-motion';
const MOST = 8;
/** what decides a motion besides the person */
const FROM = [
  ...['bearing', 'flesh', 'grounded', 'limbs', 'moves', 'playback', 'turns'].map((name) => `src/arising/${name}.ts`),
  ...['src/arising/ground.js', 'src/arising/radial.js', 'src/arising/bellstone-estuary-heights.bin'],
  ...['src/phylomorph/body.ts', 'scripts/phylomorph-body/body.bin', 'scripts/arising-motion.ts'],
];

export interface Mover {
  x: number;
  z: number;
  facing: number;
  poses: readonly string[];
  hold: number;
  age: number;
}
/** all of a motion, and only the pose it opens in */
export interface Motion {
  whole: Uint8Array;
  opens: Uint8Array;
}

function solved(from: Body, person: Mover, middle: readonly [number, number], height: Height): Motion {
  // (the body looks along its own z, and its x is to its left; Landfall's axes, east, up and south)
  const yaw = Math.PI - (person.facing * Math.PI) / 180;
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const stands = { yaw, x: -middle[0] * c - middle[1] * s, z: -middle[1] * c + middle[0] * s };
  const floor = height(person.x, -person.z);
  const surface = (east: number, south: number) => height(person.x + east, -person.z - south) - floor;
  const made: Made = {
    ...{ x: person.x, z: person.z, facing: person.facing, poses: [...person.poses], hold: person.hold },
    ...{ body: bodySum(from.rest), ground: PLACES.map(([east, south]) => surface(east, south)) },
  };
  const flesh = { ...from.skin, fit: (pose: string) => from.fits.skin.get(pose) };
  const moves = movesOf(from as Rig, flesh, person.poses, person.hold, stands, surface);
  smooth(moves, person.poses);
  const frame = { rest: from.rest, parents: from.h.parents };
  return { whole: bake(frame, moves, made), opens: bake(frame, moves, made, true) };
}
type Height = (east: number, north: number) => number;

/** The person's motion, as kept if it was made from the very same things; else solved now, and kept. */
export function motionOf(from: Body, person: Mover, middle: readonly [number, number], height: Height): Motion {
  const hash = createHash('sha256').update(JSON.stringify([process.version, person, middle]));
  for (const name of FROM) hash.update(readFileSync(name));
  const file = `${KEPT}/${hash.digest('hex')}`;
  if (existsSync(file)) {
    const bytes = readFileSync(file);
    const length = bytes.readUInt32LE(0);
    // (copied, so that each begins at a multiple of four)
    return {
      whole: Uint8Array.from(bytes.subarray(4, 4 + length)),
      opens: Uint8Array.from(bytes.subarray(4 + length)),
    };
  }
  const made = solved(from, person, middle, height);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(made.whole.length);
  // (whole or not at all: two builds may run at once)
  mkdirSync(KEPT, { recursive: true });
  writeFileSync(`${file}.${process.pid}`, Buffer.concat([size, made.whole, made.opens]));
  renameSync(`${file}.${process.pid}`, file);
  const age = (name: string) => statSync(`${KEPT}/${name}`, { throwIfNoEntry: false })?.mtimeMs ?? 0;
  const all = readdirSync(KEPT).map((name) => ({ name, at: age(name) }));
  for (const { name } of all.sort((a, b) => b.at - a.at).slice(MOST)) rmSync(`${KEPT}/${name}`, { force: true });
  return made;
}
