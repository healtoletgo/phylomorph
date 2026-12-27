import assert from 'node:assert/strict';
import { test } from 'node:test';
import { annualAngle, compassRotation, dailyAngle, daysIn, describe, momentOf } from '../src/arising/orientation.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);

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

test('a leap year has a day more', () => assert.deepEqual([daysIn('2026-12-24'), daysIn('2028-01-01')], [365, 366]));

test('description reads heading, time and date', () => {
  assert.equal(describe(35, 14, '2026-08-14'), 'Heading northeast, 35 degrees. Time 14:00. August 14.');
  assert.equal(describe(-10, 0.5, '2026-01-02'), 'Heading north, 350 degrees. Time 00:30. January 2.');
});

test('the moment it is now is the day and the time of the clock on the wall', () => {
  assert.deepEqual(momentOf(new Date(2026, 11, 27, 23, 45)), { date: '2026-12-27', hour: 23.75 });
  assert.deepEqual(momentOf(new Date(2026, 0, 1, 0, 0)), { date: '2026-01-01', hour: 0 });
});
