import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readCover } from '../src/arising/cover.js';

const stamp = 'ab'.repeat(32);
const runs = { map: [32, 4], beds: [32, 4], table: [36, 2], corners: [44, 1], indices: [48, 2], stones: [52, 1] };
const cover = { stamp, bytes: 56, runs, draws: [] };
function file() {
  const bin = new ArrayBuffer(56);
  new Uint8Array(bin).fill(0xab, 0, 32);
  new Uint8Array(bin, 32).set([1, 2, 3, 4]);
  new Uint16Array(bin, 48).set([7, 8]);
  return bin;
}

test('the cover is read from the runs things.json names', () => {
  const { map, beds, table, stones } = readCover(cover, file());
  assert.deepEqual([...map], [1, 2, 3, 4]);
  assert.deepEqual([...beds], [1, 2, 3, 4]);
  assert.equal(table.length, 2);
  assert.deepEqual([...stones.indices], [7, 8]);
});

test('a cover from another build, or cut short, is refused by name', () => {
  assert.throws(() => readCover({ ...cover, stamp: 'cd'.repeat(32) }, file()), /cover\.bin is not the one/);
  assert.throws(() => readCover(cover, file().slice(0, 40)), /cover\.bin is not the one.*40 bytes, not 56/);
});
