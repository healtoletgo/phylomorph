import assert from 'node:assert/strict';
import test from 'node:test';
import { follow } from '../src/landfall/follow.ts';

const FRAME = 1000 / 60;
/** the land's place each frame, for a finger at x(t), drawn two frames ahead */
const run = (x: (t: number) => number, frames: number, still = Number.POSITIVE_INFINITY) => {
  const f = follow([x(0), 0], 0);
  let land = x(0);
  return Array.from({ length: frames }, (_, i) => {
    const t = (i + 1) * FRAME;
    if (t <= still) f.move([x(t), 0], t);
    land += f.step(t + 2, 2 * FRAME)[0];
    return land;
  });
};

test('a steady finger has the land under it when the frame is shown', () => {
  const x = (t: number) => 0.8 * t;
  run(x, 40)
    .slice(4)
    .forEach((land, i) => {
      assert.ok(Math.abs(land - x((i + 5) * FRAME + 2 + 2 * FRAME)) < 0.5);
    });
});
test('a finger that stops has the land come to rest exactly under it', () => {
  const stop = 20 * FRAME;
  const land = run((t) => 0.8 * Math.min(t, stop), 40, stop);
  assert.ok(Math.abs((land[39] as number) - 0.8 * stop) < 1e-6);
});
test('a finger that has not moved moves nothing', () => {
  assert.deepEqual(follow([5, 5], 0).step(100, 33), [0, 0]);
});
test('a trembling finger moves the land much less than it trembles', () => {
  const land = run((t) => (Math.round(t / FRAME) % 4 < 2 ? 0 : 1.5), 60).slice(20);
  assert.ok(Math.max(...land) - Math.min(...land) < 0.75);
});
test('a finger that turns back has the land pass it by less than it goes in three frames', () => {
  const x = (t: number) => (t < 300 ? 0.8 * t : 240 - 0.8 * (t - 300));
  assert.ok(Math.max(...run(x, 40)) < 240 + 0.8 * 3 * FRAME);
});
