import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NOISE, STREAM } from '../src/arising/noise.js';
import { HASH, STREAM as LANDFALL } from '../src/landfall/hash.ts';

test('the ported streams are Landfall streams, by name and id', () => {
  for (const [name, id] of Object.entries(STREAM)) assert.equal(id, LANDFALL[name], `stream ${name}`);
});
test('the ported hash holds every constant of Landfall hash, so the same number makes the same thing', () => {
  const constants = (code) => new Set(code.match(/0x[0-9a-f]{8}/g));
  assert.deepEqual([...constants(NOISE)].sort(), [...constants(HASH)].sort());
});
