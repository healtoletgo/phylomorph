import assert from 'node:assert/strict';
import { test } from 'node:test';
import { roomImpulse } from '../src/sound/bells/room.ts';
import { moments, room } from '../src/sound/breath.ts';

const told = (of, step = 1000) => {
  const next = moments(of);
  const all = [];
  for (let t = step; t < 1000 + step; t += step) all.push(...next(t));
  return all;
};
test('a breath is silent at its turns, loudest within, brightest when full, and over with the last', () => {
  const all = told({ count: 3, inhale: 4, exhale: 6 });
  const at = (t) => all.find((one) => Math.abs(one.t - t) < 0.011);
  for (const t of [0.02, 4, 10, 14, 20, 30]) assert.ok(at(t).loud < 0.003, `at ${t} s: ${at(t).loud}`);
  for (const t of [2, 12, 22]) assert.ok(at(t).loud > 0.1);
  assert.ok(at(4).bright > 3 * at(10).bright);
  assert.ok(Math.abs(all.at(-1).t - 30) < 0.021);
  assert.ok(all.every(({ loud, bright }) => Number.isFinite(loud) && Number.isFinite(bright)));
});
test('it is the same however it is asked for', () => {
  const of = { count: 2, inhale: 3, exhale: 5 };
  assert.deepEqual(told(of, 0.7), told(of));
});
test('its room is the hall of Bell & Silence, dying faster', async () => {
  const rate = 8000;
  const [ours, hall] = [await room(rate), roomImpulse('hall', rate)];
  const k = Math.log(1000) * (1 / 1.2 - 1 / 2.6);
  for (const c of [0, 1]) {
    const due = [...hall[c].subarray(0, ours[c].length)].map((x, i) => x * Math.exp((-k * i) / rate));
    const whole = Math.sqrt(due.reduce((sum, x) => sum + x * x, 0));
    for (const [i, x] of due.entries()) assert.ok(Math.abs(x / whole - ours[c][i]) < 1e-5, `${c}, ${i}`);
  }
});
