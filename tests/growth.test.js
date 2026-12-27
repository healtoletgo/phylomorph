import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGrowth } from '../src/arising/growth.js';

const leafAt = (text, up, touched = { name: text }) => ({
  at: [0, up, 0],
  way: [1, 0, 0],
  length: 0.5,
  along: up,
  text,
  touched,
});
const plant = (...shoots) => ({
  strands: [
    {
      line: [
        [0, 0, 0, 0.02],
        [0, 1, 0, 0.01],
      ],
      from: 0,
    },
  ],
  shoots,
  long: 1,
});
const two = () =>
  createGrowth(
    plant(leafAt('The day', 0.3, { name: 'The day', plant: plant(leafAt('Noon', 0.3)) }), leafAt('The year', 0.5)),
  );

test("a leaf's name is written as the leaf opens, and is whole when it is", () => {
  const growth = two();
  growth.toggle();
  let [before, now, partly] = [0, 0, false];
  growth.advance(now, false);
  for (; now <= 4000; now += 50) {
    growth.advance(now, false);
    const [first] = growth.shown();
    if (!first) continue;
    assert.ok(first.written >= before, 'it never goes back while the stem grows');
    if (first.unrolled < 0.2) assert.equal(first.written, 0);
    if (first.written > 0 && first.written < 1) partly = true;
    before = first.written;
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
