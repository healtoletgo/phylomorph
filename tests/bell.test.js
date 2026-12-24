import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stroke } from '../src/arising/bell.js';

const RATE = 8000;
const loud = (sound, from, to) => {
  const part = sound.subarray(from * RATE, to * RATE);
  return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / part.length);
};
test('a stroke is loud enough, never too loud, and dies away to nothing', () => {
  const sound = stroke(RATE);
  assert.ok(sound.every((x) => Number.isFinite(x) && Math.abs(x) < 0.9));
  const each = [0, 2, 4, 6, 8].map((from) => loud(sound, from, from + 2));
  assert.ok(each[0] > 0.1);
  for (let i = 1; i < each.length; i++) assert.ok(each[i] < each[i - 1]);
  assert.ok(Math.abs(sound[0]) < 1e-3 && Math.abs(sound[sound.length - 1]) < 1e-3);
});
