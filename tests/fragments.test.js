import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze } from '../src/arising/fragments.js';
import { readLayout } from '../src/arising/radial.js';

const columns = 556;
const rings = 912;
readLayout([columns, rings, 2, -13.65, 1.7]); // the kernel's terrainLayout
const radius = (ring) => 2 * Math.expm1((ring * 2 * Math.PI) / columns);
const grid = (height = 0) => new Float32Array(columns * (rings + 1)).fill(height);
const setRing = (heights, ring, height) => heights.fill(height, ring * columns, (ring + 1) * columns);

test('flat land contributes every authored cell at every bearing', () => {
  const result = analyze(grid());
  assert.deepEqual(result.log, result.physical);
  assert.deepEqual(result.log, {
    median: rings,
    p95: rings,
    min: rings,
    max: rings,
    total: columns * rings,
    counts: Array(columns).fill(rings),
  });
});

test('a ridge hides a higher but shallower hill in its own bearing', () => {
  const heights = grid();
  heights[100 * columns] = 50;
  for (const summary of Object.values(analyze(heights))) {
    assert.equal(summary.counts[0], 100);
    assert.equal(summary.counts[1], rings);
    assert.equal(summary.total, (columns - 1) * rings + 100);
  }
  heights[300 * columns] = 100;
  for (const summary of Object.values(analyze(heights))) {
    assert.equal(summary.counts[0], 100);
  }
});

test('sea masks submerged ground and only the exposed island contributes', () => {
  const heights = grid(-40);
  setRing(heights, 0, 0);
  const before = analyze(heights);
  const shore = 200;
  // The island barely emerges above sea, but part of the rising cell owns
  // sightlines above the preceding water.
  setRing(heights, shore, -13.5);
  const visible = analyze(heights);
  for (const mode of ['log', 'physical']) {
    assert.equal(before[mode].total, columns);
    assert.equal(visible[mode].total, 2 * columns);
  }
  // The flat sea alone yields no land fragments.
  assert.equal(analyze(grid(-14)).physical.total, 0);
});

test('log reconstruction finds an interior maximum missed by the endpoint test', () => {
  const heights = grid();
  const ridge = 400;
  setRing(heights, ridge, 1.7 + radius(ridge));
  setRing(heights, ridge + 1, 1.7 + radius(ridge + 1) - 0.0002);
  const { log, physical } = analyze(heights);
  assert.equal(physical.median, ridge);
  assert.equal(log.median, ridge + 1);
});
