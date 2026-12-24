import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lattice } from '../src/arising/clouds.js';
import { noiseLattice } from '../src/landfall/sky/sky/noise.ts';

test("the clouds' noise is Landfall's, to the bit, so the same clouds stand in both skies", () => {
  assert.deepEqual(lattice(), noiseLattice());
});
