// Slow (about 2 s: the sky's integrals at a second eye height): the full check runs it (`npm test`), the quick gate does not (`npm run test:quick`).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exposureFromAir, lightFromAir } from '../../src/ink/air.ts';
import type { Eye } from '../../src/ink/space.ts';

const moved: Eye = { at: [40, 1.87, -25], up: [0, 1, 0] };

test('the light and exposure depend on the eye height, not its place across the ground', () => {
  const sun: [number, number, number] = [0.6, 0.3, 0.74];
  const a = lightFromAir(sun);
  const b = lightFromAir(sun, undefined, moved);
  assert.deepEqual(a, b);
  assert.deepEqual(exposureFromAir(sun, a), exposureFromAir(sun, b, 1, moved));
  const high = lightFromAir(sun, undefined, { at: [40, 3000, -25], up: [0, 1, 0] });
  assert.notDeepEqual(a.key.amount, high.key.amount);
});
