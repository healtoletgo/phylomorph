// What the tests of a person's moves share. Those that go all through a round are a file each, so that they run at once.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partsOf } from '../src/arising/apart.ts';
import { readBody } from '../src/arising/body.ts';
import { movesOf, smooth } from '../src/arising/moves.ts';
import { settled } from '../src/arising/settles.ts';

const file = readFileSync('scripts/phylomorph-body/body.bin');
export const body = settled(readBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)));
/** the furthest any joint is in one from where it is in the other */
const apart = (p, q) => Math.max(...p.map((at, i) => Math.hypot(...at.map((x, k) => x - q[i][k]))));
/** the furthest any joint goes from one time to another */
export const most = (moves, a, b) => apart(moves.at(a).bones.wp, moves.at(b).bones.wp);

/** a round never jumps, and is where it began after each time round */
export function closes(poses) {
  const moves = movesOf(body, { ...body.skin, fit: () => undefined }, poses, 2, { yaw: 1, x: 0.3, z: -0.2 });
  // (each time is made once: a whole making of a body is what takes the time)
  let before = moves.at(0).bones.wp;
  for (let t = 0.1; t < moves.long; t += 0.1) {
    const now = moves.at(t).bones.wp;
    const jump = apart(before, now);
    assert.ok(jump < 0.4, `${poses.join()} jumps ${jump} m at ${t} s`);
    before = now;
  }
  assert.ok(most(moves, 0, moves.long) < 1e-4);
  assert.ok(most(moves, 1, moves.long + 1) < 1e-4);
}

/** refuses a round that jumps, or in which the body passes through itself */
export const checked = (...poses) =>
  smooth(movesOf(body, { ...body.skin, fit: () => undefined }, poses, 1), poses, partsOf(body, body.skin));
