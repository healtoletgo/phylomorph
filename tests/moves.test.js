import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { movesOf } from '../src/arising/moves.ts';
import { readBody } from '../src/phylomorph/body.ts';

const file = readFileSync('scripts/phylomorph-body/body.bin');
const body = readBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
/** the furthest any joint goes from one time to another */
const most = (moves, a, b) => {
  const [p, q] = [moves.at(a).bones.wp, moves.at(b).bones.wp];
  return Math.max(...p.map((at, i) => Math.hypot(...at.map((x, k) => x - q[i][k]))));
};

test('a person never jumps, and is where they began after each time round', () => {
  // (the last two do not close by themselves: 0.8 m and 133 degrees)
  for (const poses of [
    ['lotus', 'reach', 'dog', 'warrior', 'triangle'],
    ['standing', 'reach', 'fold', 'plank', 'cobra', 'dog', 'fold', 'reach', 'standing', 'tree', 'warrior'],
    ['dog', 'standing', 'lotus'],
    ['dog', 'dog', 'standing', 'lotus'],
  ]) {
    const moves = movesOf(body, poses, 2, { yaw: 1, x: 0.3, z: -0.2 });
    for (let t = 0; t < moves.long; t += 0.05)
      assert.ok(most(moves, t, t + 0.05) < 0.2, `${poses.join()} jumps ${most(moves, t, t + 0.05)} m at ${t} s`);
    assert.ok(most(moves, 0, moves.long) < 1e-4);
    assert.ok(most(moves, 1, moves.long + 1) < 1e-4);
  }
});
test('the same pose twice is held twice as long, and one pose for good', () => {
  const twice = movesOf(body, ['reach', 'reach', 'dog'], 3);
  assert.equal(most(twice, 1.5, 5.9), 0);
  assert.ok(most(twice, 1.5, 8) > 0.02);
  const one = movesOf(body, ['lotus'], 3);
  assert.equal(one.long, 3);
  assert.equal(most(one, 0, 2.9), 0);
});
test('a pose the body does not know is refused by name', () => {
  assert.throws(() => movesOf(body, ['handstand'], 3), /"handstand".*standing/s);
  assert.throws(() => movesOf(body, [], 3), /none/);
});
