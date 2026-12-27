import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hangs } from '../src/arising/breathing.js';
import { focal, project } from '../src/arising/lens.js';

test('the drop hangs at one place of the picture, and as large, wherever one looks and however far one zooms', () => {
  const [w, h] = [390, 844];
  const seen = (pan, tilt, fov) => {
    const [a, b] = [pan, tilt].map((x) => (x * Math.PI) / 180);
    const view = { pan, tilt, fov, lens: 'perspective' };
    const pixel = 1 / focal(view, w, h);
    const forward = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];
    const { at, right, up, grows } = hangs([
      ...forward,
      0,
      Math.cos(a) * pixel,
      0,
      -Math.sin(a) * pixel,
      0,
      0,
      0,
      0,
      0,
      w / 2,
      h / 2,
    ]);
    const beside = (way) => at.map((x, i) => x + 0.5 * grows * way[i]);
    return [at, beside(right), beside(up)].flatMap((p) => project(view, p, w, h).map((x) => x.toFixed(3)));
  };
  for (const [pan, tilt, fov] of [
    [10, 0, 57],
    [350, 8, 90],
    [180, -40, 12],
    [90, 85, 2],
  ])
    assert.deepEqual(seen(pan, tilt, fov), seen(0, 0, 57));
});
