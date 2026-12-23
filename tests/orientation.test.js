import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  annualAngle,
  compassRotation,
  contrast,
  dailyAngle,
  describe,
  FOREGROUND,
  OBSIDIAN,
  ringGeometry,
} from '../src/arising/orientation.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);

test('default geometry is 42, 5, 5, 22 (geometry_001)', () => {
  assert.deepEqual(ringGeometry(42), { daily: 5, annual: 5, compass: 22 });
});

test('small instruments shrink both rings in proportion (geometry_003, reference sizes)', () => {
  assert.deepEqual(ringGeometry(16), { daily: 1.5, annual: 1.5, compass: 10 });
  assert.deepEqual(ringGeometry(24), { daily: 3.5, annual: 3.5, compass: 10 });
  assert.deepEqual(ringGeometry(32), { daily: 5, annual: 5, compass: 12 });
  assert.deepEqual(ringGeometry(64), { daily: 5, annual: 5, compass: 44 });
  const g = ringGeometry(20, 6, 3);
  near(g.daily / g.annual, 2);
  near(g.compass, 10);
});

test('restoring the size restores the thicknesses (geometry_004)', () => {
  ringGeometry(16);
  assert.deepEqual(ringGeometry(42), { daily: 5, annual: 5, compass: 22 });
});

test('heading turns the compass by minus the heading; 360 equals 0', () => {
  assert.equal(compassRotation(90), -90);
  assert.equal(compassRotation(180), -180);
  assert.equal(compassRotation(270), -270);
  assert.equal(compassRotation(360), compassRotation(0) + 0);
});

test('daily ring is hours over 24', () => {
  for (const [h, a] of [
    [0, 0],
    [6, 90],
    [12, 180],
    [18, 270],
    [24, 360],
  ])
    assert.equal(dailyAngle(h), a);
});

test('annual ring is day of year over days in the year', () => {
  near(annualAngle('2026-01-01'), 0);
  near(annualAngle('2026-12-31'), (360 * 364) / 365);
  near(annualAngle('2026-03-21'), (360 * 79) / 365);
  near(annualAngle('2024-07-02'), (360 * 183) / 366);
  assert.throws(() => annualAngle('soon'), /ISO date/);
});

test('description reads heading, time and date', () => {
  assert.equal(describe(35, 14, '2026-08-14'), 'Heading northeast, 35 degrees. Time 14:00. August 14.');
  assert.equal(describe(-10, 0.5, '2026-01-02'), 'Heading north, 350 degrees. Time 00:30. January 2.');
});

test('every foreground colour has contrast >= 4.5 against obsidian', () => {
  for (const c of FOREGROUND) assert.ok(contrast(c, OBSIDIAN) >= 4.5, `${c} ${contrast(c, OBSIDIAN)}`);
});
