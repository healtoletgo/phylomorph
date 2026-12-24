import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGrowth } from '../src/arising/growth.js';

const two = () => createGrowth([{ name: 'The day', leaves: [{ name: 'Noon' }] }, { name: 'The year' }]);

test("a leaf's name is written as the leaf opens, and is whole when it is", () => {
  const growth = two();
  growth.toggle();
  let [before, now, partly] = [0, 0, false];
  growth.advance(now, false);
  for (; now <= 4000; now += 50) {
    growth.advance(now, false);
    const [leaf] = growth.shown();
    if (!leaf) continue;
    assert.ok(leaf.written >= before, 'it never goes back while the stem grows');
    if (leaf.unrolled < 0.2) assert.equal(leaf.written, 0);
    if (leaf.written > 0 && leaf.written < 1) partly = true;
    before = leaf.written;
  }
  assert.ok(partly);
  assert.deepEqual(
    growth.shown().map((leaf) => leaf.written),
    [1, 1],
  );
});

test('where nothing moves, the names are there at once', () => {
  const growth = two();
  growth.toggle();
  growth.advance(0, true);
  assert.deepEqual(
    growth.shown().map((leaf) => leaf.written),
    [1, 1],
  );
});
