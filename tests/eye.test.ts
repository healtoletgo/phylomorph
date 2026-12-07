import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exposureFromAir, lightFromAir } from '../src/ink/air.ts';
import { compress, DEFAULT_EYE, type Eye } from '../src/ink/space.ts';

const moved: Eye = { at: [40, 1.87, -25], up: [0, 1, 0] };

test('compress centres on the eye', () => {
  const [x, y, z] = compress(40, 1.87, -25, undefined, 1, moved);
  assert.deepEqual([x, y, z], [40, 1.87, -25]);
  const [a, , b] = compress(40.5, 1.87, -25, undefined, 1, moved);
  assert.ok(Math.abs(a - 40.5) < 0.05 && Math.abs(b + 25) < 1e-9, 'identity near the eye');
  assert.deepEqual(compress(3, 2, 4), compress(3, 2, 4, undefined, 1, DEFAULT_EYE));
});

test('the light and exposure depend on the eye height, not its place across the ground', () => {
  const sun: [number, number, number] = [0.6, 0.3, 0.74];
  const a = lightFromAir(sun);
  const b = lightFromAir(sun, undefined, moved);
  assert.deepEqual(a, b);
  assert.deepEqual(exposureFromAir(sun, a), exposureFromAir(sun, b, 1, moved));
  const high = lightFromAir(sun, undefined, { at: [40, 3000, -25], up: [0, 1, 0] });
  assert.notDeepEqual(a.key.amount, high.key.amount);
});
