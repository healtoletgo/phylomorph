import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inOrder } from '../src/arising/plants-added.js';
import { meetsLeaf } from '../src/arising/plants-stand.js';
import { touched } from '../src/arising/touched.js';

const things = {
  people: [{ x: 0, z: -10, height: 1.7, width: 0.8 }],
  rocks: [{ x: 5, z: -10, height: 1, width: 2 }],
  plants: [
    { look: 0, x: 10, z: -10, height: 10, width: 4, trunkWidth: 0.4 },
    { look: 1, x: 11, z: -10, height: 0.7, width: 1, trunkWidth: 0 },
  ],
  looks: [{ name: 'Pine' }, { name: 'Shrub' }],
};
const name = (...place) => touched(things, place)?.name ?? null;
test('what was touched is told by where it is', () => {
  assert.equal(name(0.2, 1, 10), 'Someone');
  assert.equal(name(5.8, 0.4, 10), 'Rock');
  assert.equal(name(10.1, 0.8, 10), 'Pine');
  assert.equal(name(8.5, 5, 10), 'Pine');
  assert.equal(name(11, 0.4, 10), 'Shrub');
});
test('the land and its grass are nobody’s', () => {
  assert.equal(name(8.5, 0.6, 10), null);
  assert.equal(name(0, 0, 40), null);
  assert.equal(name(5, 0.01, 10), null);
});
test('a way meets the leaf before it, and none that is folded away', () => {
  // one plant 10 m north, one leaf 2 m up, half a metre wide to either side (Landfall's z is south)
  const plants = Float32Array.from([0, 0, -10, 4, 0, 0, 0, 0, 0, 0, 1, 1]);
  const data = new Float32Array(16);
  data.set([0, 1.5, -10, 0, 1, 0, 0.5, 0.5]);
  new Uint32Array(data.buffer)[8] = 2;
  const laid = { plants, reach: Float32Array.of(1, 4) };
  const pieces = { data, first: Uint32Array.of(0, 1) };
  const far = Math.hypot(10, 2);
  assert.ok(Math.abs(meetsLeaf(laid, pieces, [0, 2 / far, 10 / far]) - far) < 1e-3);
  assert.equal(meetsLeaf(laid, pieces, [0, 0, 1]), Infinity);
  assert.equal(meetsLeaf(laid, pieces, [0, 0, -1]), Infinity);
  plants[10] = 0;
  assert.equal(meetsLeaf(laid, pieces, [0, 2 / far, 10 / far]), Infinity);
});

test('plants that lines add are drawn where they stand among the others, the farthest first', () => {
  // ten of the file's, and three added: before the fourth, before the fourth too, and nearer than all
  const before = [3, 3, 10];
  assert.deepEqual(inOrder([[0, 13]], 10, before), [
    [0, 3],
    [10, 11],
    [11, 12],
    [3, 10],
    [12, 13],
  ]);
  assert.deepEqual(
    inOrder(
      [
        [5, 8],
        [10, 11],
        [12, 13],
      ],
      10,
      before,
    ),
    [
      [10, 11],
      [5, 8],
      [12, 13],
    ],
  );
  assert.deepEqual(inOrder([[1, 4]], 10, before), [[1, 4]]);
});
