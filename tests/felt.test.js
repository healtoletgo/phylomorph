import assert from 'node:assert/strict';
import { test } from 'node:test';
import { meets } from '../src/arising/people.js';

// One triangle a metre across, 5 m north of the Eye, as a person of 1 m.
const CORNER = 24;
const bin = new ArrayBuffer(3 * CORNER + 8);
const view = new DataView(bin);
for (const [i, at] of [
  [-0.5, 0, 0],
  [0.5, 0, 0],
  [0, 1, 0],
].entries())
  for (const [n, x] of at.entries()) view.setFloat32(i * CORNER + 4 * n, x, true);
new Uint16Array(bin, 3 * CORNER, 3).set([0, 1, 2]);
const person = { corners: [0, 3], indices: [0, 3], height: 1, width: 1 };
const toward = (x, y, z) => [x, y, z].map((n) => n / Math.hypot(x, y, z));
const met = (way) => meets(bin, 3 * CORNER, person, [0, -0.5, 5], way);

test('a way that meets a person says how far they are', () => {
  assert.ok(Math.abs(met([0, 0, 1]) - 5) < 1e-6);
  assert.ok(Math.abs(met(toward(0, -0.4, 5)) - Math.hypot(0.4, 5)) < 1e-6);
});
test('a way beside them, or away from them, meets no one', () => {
  assert.equal(met(toward(0.45, 0.4, 5)), Infinity);
  assert.equal(met(toward(1, 1, 0)), Infinity);
  assert.equal(met([0, 0, -1]), Infinity);
});
