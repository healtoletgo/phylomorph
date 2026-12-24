import assert from 'node:assert/strict';
import { test } from 'node:test';
import { strike } from '../src/sound/strike.ts';

const loud = ({ rate, channels: [sound] }, from, to) => {
  const part = sound.subarray(from * rate, to * rate);
  return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / part.length);
};
test('a stroke is loud enough, never too loud, and dies away to nothing', async () => {
  const stroke = await strike('Earth');
  for (const sound of stroke.channels) assert.ok(sound.every((x) => Number.isFinite(x) && Math.abs(x) <= 0.36));
  const each = [0, 5, 15, 25, 35].map((from) => loud(stroke, from, from + 5));
  assert.ok(each[0] > 0.04);
  for (let i = 1; i < each.length; i++) assert.ok(each[i] < each[i - 1]);
  assert.ok(Math.abs(stroke.channels[0].at(-1)) < 1e-3);
});
test('a bell that is not there is refused by name, with those that are', async () => {
  await assert.rejects(strike('Tin'), /no bell named "Tin". Use one of Earth, Presence/);
});
