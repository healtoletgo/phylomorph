import assert from 'node:assert/strict';
import { test } from 'node:test';
import { windCurve } from '../src/landfall/sky/sky/weather.ts';
import { windRow } from '../src/landfall/wind.ts';

test('the wind row carries the speed in m/s, a unit direction it blows toward, and the gust amount', () => {
  const [speed, x, z, gust] = windRow(7.3, 81.5, 0.75);
  assert.equal(speed, 7.3);
  assert.ok(Math.abs(Math.hypot(x, z) - 1) < 1e-6);
  assert.ok(Math.abs(x - -0.989) < 1e-3 && Math.abs(z - 0.148) < 1e-3, `toward ${x}, ${z}`);
  assert.equal(gust, 0.75);
});

test('a wind from the north blows toward +z, from the west toward +x', () => {
  const n = windRow(1, 0, 0);
  assert.ok(Math.abs(n[1]) < 1e-9 && Math.abs(n[2] - 1) < 1e-9);
  const w = windRow(1, 270, 0);
  assert.ok(Math.abs(w[1] - 1) < 1e-9 && Math.abs(w[2]) < 1e-9);
});

test("the weather blows at the speed whose curve is the meadow's 0.3", () => {
  assert.ok(Math.abs(windCurve(33 * 0.3 ** 1.25) - 0.3) < 1e-9);
});

test('a bad speed or gust amount is an error, not a default', () => {
  assert.throws(() => windRow(-1, 0, 0.5), /speed/);
  assert.throws(() => windRow(Number.NaN, 0, 0.5), /speed/);
  assert.throws(() => windRow(3, 0, 1.5), /gust/);
});
