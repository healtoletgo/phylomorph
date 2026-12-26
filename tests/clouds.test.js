import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noiseLattice } from '../src/arising/cloud-noise.ts';
import { lattice } from '../src/arising/noise.js';

test("the clouds' noise is Landfall's, to the bit, so the same clouds stand in both skies", () => {
  assert.deepEqual(lattice(), noiseLattice());
});
