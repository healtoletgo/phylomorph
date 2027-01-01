// A sum of numbers that are known is worked out by one table, and one in a plant's program by another: they say the same.
import assert from 'node:assert/strict';
import test from 'node:test';
import { KNOWN, SUMS } from '../src/language/later.ts';

test('a sum is the same worked out now as in a program', () => {
  assert.deepEqual(Object.keys(KNOWN).sort(), Object.keys(SUMS).sort());
  for (const [name, write] of Object.entries(SUMS) as [keyof typeof SUMS, (...a: string[]) => string][])
    for (const a of [
      [2, 3, 5],
      [-1.5, 0.25, 7],
      [0, -4, 1],
      [37.5, 2, -3],
    ]) {
      const given = a.slice(0, write.length || 3);
      const names = given.map((_, i) => `n${i}`);
      const inProgram = new Function(...names, `return ${write(...names)}`)(...given);
      assert.equal(KNOWN[name](...given), inProgram, `${name} of ${given}`);
    }
});
