import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { movesOf, smooth } from '../src/arising/moves.ts';
import { readBody } from '../src/phylomorph/body.ts';

const file = readFileSync('scripts/phylomorph-body/body.bin');
const body = readBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
/** the furthest any joint is in one from where it is in the other */
const apart = (p, q) => Math.max(...p.map((at, i) => Math.hypot(...at.map((x, k) => x - q[i][k]))));
/** the furthest any joint goes from one time to another */
const most = (moves, a, b) => apart(moves.at(a).bones.wp, moves.at(b).bones.wp);

test('a person never jumps, and is where they began after each time round', () => {
  // (the last two do not close by themselves: 0.8 m and 133 degrees)
  for (const poses of [
    ['lotus', 'reach', 'dog', 'warrior', 'triangle'],
    ['standing', 'reach', 'fold', 'plank', 'cobra', 'dog', 'fold', 'reach', 'standing', 'tree', 'warrior'],
    ['dog', 'standing', 'lotus', 'standing'],
    ['dog', 'dog', 'standing', 'lotus', 'standing'],
  ]) {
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
});
test('the same pose twice is held twice as long, and one pose for good', () => {
  const twice = movesOf(body, { ...body.skin, fit: () => undefined }, ['reach', 'reach', 'dog'], 3);
  assert.equal(most(twice, 1.5, 5.9), 0);
  assert.ok(most(twice, 1.5, 8) > 0.02);
  const one = movesOf(body, { ...body.skin, fit: () => undefined }, ['lotus'], 3);
  assert.equal(one.long, 3);
  assert.equal(most(one, 0, 2.9), 0);
});
test('a pose the body does not know is refused by name', () => {
  assert.throws(
    () => movesOf(body, { ...body.skin, fit: () => undefined }, ['handstand'], 3),
    /"handstand".*standing/s,
  );
  assert.throws(() => movesOf(body, { ...body.skin, fit: () => undefined }, [], 3), /none/);
});
test('poses that cannot follow each other without a jump are refused by name', () => {
  const round = (...poses) => smooth(movesOf(body, { ...body.skin, fit: () => undefined }, poses, 1), poses);
  assert.throws(
    () => round('lotus', 'dog', 'standing'),
    /from "lotus" to "dog" a joint jumps .*Write another pose between/,
  );
  round('lotus', 'standing', 'dog', 'standing');
});
