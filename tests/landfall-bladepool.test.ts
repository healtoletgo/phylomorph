import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BladePool } from '../src/landfall/bladepool.ts';

test('a block is kept, grown by a new one, and the old one freed to be reused', () => {
  const p = new BladePool(64);
  p.begin();
  assert.deepEqual(p.block(1, 8), { base: 0, size: 8, fresh: true });
  assert.deepEqual(p.block(1, 4), { base: 0, size: 8, fresh: false }); // fewer: the same block
  const g = p.block(1, 16); // more: a bigger one, aligned to its size
  assert.equal(g?.fresh, true);
  assert.equal(g?.size, 16);
  assert.equal((g?.base ?? 1) % 16, 0);
  assert.equal(p.used, 16); // the old 8 was freed
});

test('freed space merges and serves a bigger block', () => {
  const p = new BladePool(16);
  p.begin();
  assert.ok(p.block(1, 4));
  assert.ok(p.block(2, 4));
  assert.ok(p.block(3, 8));
  p.begin();
  // full; the new listing asks 8 rows: the earliest-asked stale blocks go until two 4s merge
  const b = p.block(4, 8);
  assert.equal(b?.size, 8);
  assert.equal(p.used, 16);
});

test("a listing's own blocks are never evicted; a full pool of them says so", () => {
  const p = new BladePool(16);
  p.begin();
  assert.ok(p.block(1, 8));
  assert.ok(p.block(2, 8));
  assert.equal(p.block(3, 8), null);
  p.reset();
  assert.deepEqual(p.block(3, 8), { base: 0, size: 8, fresh: true });
});

test('the least recently asked block goes first', () => {
  const p = new BladePool(16);
  p.begin();
  assert.ok(p.block(1, 8));
  p.begin();
  assert.ok(p.block(2, 8));
  p.begin();
  assert.equal(p.block(2, 8)?.fresh, false); // still kept
  assert.equal(p.block(3, 8)?.fresh, true); // evicts 1, not 2
  assert.equal(p.block(2, 8)?.fresh, false);
  assert.equal(p.block(1, 8), null); // 2 and 3 are this listing's
});
