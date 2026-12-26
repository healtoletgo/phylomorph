import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hangs } from '../src/arising/breathing.js';

test('the drop hangs at one place of the picture, wherever one looks', () => {
  const over = (pan, tilt) => {
    const [a, b] = [pan, tilt].map((x) => (x * Math.PI) / 180);
    const { at, up } = hangs([Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)]);
    const along = at[0] * Math.sin(a) * Math.cos(b) + at[1] * Math.sin(b) + at[2] * Math.cos(a) * Math.cos(b);
    return [along / Math.hypot(...at), at.reduce((sum, x, i) => sum + x * up[i], 0)].map((x) => x.toFixed(6));
  };
  for (const [pan, tilt] of [
    [10, 0],
    [350, 8],
    [180, -40],
    [90, 85],
  ])
    assert.deepEqual(over(pan, tilt), over(0, 0));
});
