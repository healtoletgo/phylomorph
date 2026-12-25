import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hangs } from '../src/arising/breathing.js';

test('the drop goes with the view, the shorter way round', () => {
  const looking = (deg) => [Math.sin((deg * Math.PI) / 180), 0, Math.cos((deg * Math.PI) / 180)];
  const bearing = ({ faces: [a] }) => Math.round(((((a * 180) / Math.PI) % 360) + 360) % 360);
  const first = hangs(null, looking(350), 0.5);
  assert.equal(bearing(first), 350);
  assert.equal(bearing(hangs(first.faces, looking(10), 0.5)), 0);
  assert.equal(bearing(hangs(first.faces, looking(10), 1)), 10);
  assert.ok(first.at[1] > 0, 'over the middle of the view');
});
