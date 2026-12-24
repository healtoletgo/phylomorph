import assert from 'node:assert/strict';
import { test } from 'node:test';
import { movesOf, smooth } from '../src/arising/moves.ts';
import { body, closes, most } from './moves.js';

test('a round that does not close by itself never jumps, and is where it began after each time round', () => {
  // (0.8 m and 133 degrees)
  closes(['dog', 'standing', 'lotus', 'standing']);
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
