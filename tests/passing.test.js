import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advance } from '../src/arising/passing.js';

test('a day passes at its rate, over midnight and over the year, and back', () => {
  const from = { date: '2026-12-31', hour: 23 };
  assert.deepEqual(advance(from, 60, 1440), { date: '2027-01-01', hour: 23 });
  assert.deepEqual(advance(from, 7200, 1), { date: '2027-01-01', hour: 1 });
  assert.deepEqual(advance({ date: '2027-01-01', hour: 1 }, 7.2, -1000), { date: '2026-12-31', hour: 23 });
  assert.deepEqual(advance(from, 0, 1000), from);
});
