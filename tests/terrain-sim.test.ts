// The water simulation's counting (simcount.ts): the steps due from a clock, the window's lattice, the shape a governor knob gives. The GPU part is checked by the page's smoke and the pictures.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_CATCH_UP, SIM_EXTENT, simShape, stepsDue, windowAt } from '../src/phylomorph/terrain/simcount.ts';

test('steps are counted from the clock: the same clock, the same steps, at any frame rate', () => {
  assert.deepEqual(stepsDue(1, 60, null), { run: 0, done: 60, dropped: 0 }); // the first frame starts there
  assert.deepEqual(stepsDue(1.0 + 1 / 60, 60, 60), { run: 1, done: 61, dropped: 0 });
  assert.deepEqual(stepsDue(1.5, 60, 60), { run: 30, done: 90, dropped: 0 });
  const a = stepsDue(2, 60, 60); // one jump of a second, or in two halves: the same total
  const b1 = stepsDue(1.5, 60, 60);
  const b2 = stepsDue(2, 60, b1.done);
  assert.equal(a.run, MAX_CATCH_UP);
  assert.equal(b1.run + b2.run, 60);
});
test('a long gap drops the lag and a clock that went back resyncs', () => {
  assert.deepEqual(stepsDue(100, 60, 60), { run: 0, done: 6000, dropped: 0 }); // a pause of over two seconds resyncs, which is no fault
  assert.deepEqual(stepsDue(2.5, 60, 60), { run: MAX_CATCH_UP, done: 150, dropped: 150 - 60 - MAX_CATCH_UP }); // a long frame: catches up as far as the cap, says so
  assert.deepEqual(stepsDue(1, 60, 600), { run: 0, done: 60, dropped: 0 });
});
test('the window is a whole number of texels and holds the eye', () => {
  for (const [n, c] of [
    [256, [3.3, -7.9]],
    [128, [-1000.01, 12345.6]],
    [192, [0, 0]],
  ] as const) {
    const texel = SIM_EXTENT / n;
    const w = windowAt([c[0], c[1]], n, texel);
    assert.ok(Math.abs(w.x / texel - Math.round(w.x / texel)) < 1e-6);
    assert.ok(w.x <= c[0] && c[0] < w.x + SIM_EXTENT);
    assert.ok(w.z <= c[1] && c[1] < w.z + SIM_EXTENT);
  }
});
test('the knob lowers the texels and the rate, never raises them', () => {
  const shapes = [1, 0.85, 0.7, 0.5, 0.3].map(simShape);
  for (let i = 1; i < shapes.length; i++) {
    assert.ok((shapes[i] as { n: number }).n <= (shapes[i - 1] as { n: number }).n);
    assert.ok((shapes[i] as { hz: number }).hz <= (shapes[i - 1] as { hz: number }).hz);
  }
});
