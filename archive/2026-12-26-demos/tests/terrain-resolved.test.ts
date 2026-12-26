// resolved(size, footprint): the share of a feature that a sample that wide shows. The TypeScript twin (math.ts) and the GLSL (resolved.glsl) are one formula.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { resolved } from '../src/phylomorph/terrain/math.ts';

test('resolved: whole at two footprints across, none at one, smooth and falling between', () => {
  assert.equal(resolved(2, 1), 1);
  assert.equal(resolved(100, 1), 1);
  assert.equal(resolved(1, 1), 0);
  assert.equal(resolved(1, 50), 0);
  let last = 1;
  for (let r = 0.5; r <= 1; r += 0.05) {
    const s = resolved(1, r);
    assert.ok(s <= last, `falls: ${s} after ${last} at ${r}`);
    last = s;
  }
  assert.ok(Math.abs(resolved(1, 0.75) - 0.5) < 1e-12);
});

test('resolved: the GLSL twin names the same two knees', () => {
  const text = readFileSync(new URL('../src/phylomorph/terrain/resolved.glsl', import.meta.url), 'utf8');
  assert.match(text, /1\.0 - smoothstep\(0\.5, 1\.0, footprint \/ size\)/);
});
