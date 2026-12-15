import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BladePool } from '../src/landfall/bladepool.ts';

test('a block is kept, grown by a new one, and the old one freed to be reused', () => {
  const p = new BladePool(64);
  const a = p.block(1, 8);
  assert.deepEqual(a, { base: 0, size: 8, fresh: true });
  assert.deepEqual(p.block(1, 4), { base: 0, size: 8, fresh: false }); // fewer: the same block
  assert.deepEqual(p.block(1, 8), { base: 0, size: 8, fresh: false });
  const g = p.block(1, 16); // more: a bigger one, aligned to its size
  assert.deepEqual(g, { base: 16, size: 16, fresh: true });
  assert.deepEqual(p.block(2, 8), { base: 0, size: 8, fresh: true }); // the freed 8 is reused
});

test('a full pool says so, and reset empties it', () => {
  const p = new BladePool(16);
  assert.ok(p.block(1, 8));
  assert.ok(p.block(2, 8));
  assert.equal(p.block(3, 8), null);
  p.reset();
  assert.deepEqual(p.block(3, 8), { base: 0, size: 8, fresh: true });
});
