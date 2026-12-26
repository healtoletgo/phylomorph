import assert from 'node:assert/strict';
import { test } from 'node:test';
import { visible } from '../src/arising/plants.js';

// looking north and level through a canvas 1000 x 600, a pixel 1/500 of the distance across
const view = (lens) => [0, 0, 1, 0, 1 / 500, 0, 0, 0, 0, 1 / 500, 0, 0, 500, 300, lens, 0];
// a plant 4 m wide and 10 m tall, its foot at (east, up, south)
const at = (east, south) => [east, 0, south, 10, 5, 2, 5, 0, 0.3, 1, 0, 0, 0, 0, 0, 0];
const reach = (n) => Array.from({ length: n }, () => [2, 10]).flat();

test('a view lists the plants in front of it and none beside or behind it, through every lens', () => {
  const plants = [...at(0, -50), ...at(0, 50), ...at(-400, -50), ...at(20, -50)];
  for (const lens of [0, 1, 2, 3])
    assert.deepEqual(
      visible(view(lens), plants, reach(4), [0, 5, 10, 15, 20], [0, 0, 0, 0]),
      [
        [0, 1],
        [3, 4],
      ],
      `lens ${lens}`,
    );
});

test('a plant with no pieces, or behind nearer land, is not listed', () => {
  const plants = [...at(0, -50), ...at(0, -50), ...at(0, -50)];
  assert.deepEqual(visible(view(0), plants, reach(3), [0, 0, 5, 10], [0, 1, 0]), [[2, 3]]);
});
