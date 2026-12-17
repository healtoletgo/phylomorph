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
const goesBack = (land: number[]) => Math.max(...land.map((l, i) => (i ? (land[i - 1] as number) - l : 0)));

test('a steady finger has the land under it when the frame is shown', () => {
  const x = (t: number) => 0.8 * t;
  run(x, 40)
    .slice(4)
    .forEach((land, i) => {
      assert.ok(Math.abs(land - x((i + 5) * FRAME + 2 + 2 * FRAME)) < 0.5);
    });
});
test('a finger that stops, at once or slowing down, never has the land snap back', () => {
  const stop = 20 * FRAME;
  assert.ok(goesBack(run((t) => 0.8 * Math.min(t, stop), 60, stop)) < 1e-9);
  assert.ok(goesBack(run((t) => 0.8 * Math.min(t, stop), 60)) < 1e-9); // (it goes on sending the same place)
  const slowing = (t: number) => 200 * (1 - Math.exp(-t / 120));
  assert.ok(goesBack(run(slowing, 60)) < 1e-9);
});
test('a slow finger that stops has the land come to it', () => {
  const stop = 40 * FRAME;
  assert.ok(Math.abs((run((t) => 0.05 * Math.min(t, stop), 80, stop)[79] as number) - 0.05 * stop) < 0.1);
});
test('a finger that has not moved moves nothing, and flings nothing', () => {
  assert.deepEqual(follow([5, 5], 0).step(100, 33), [0, 0]);
  assert.deepEqual(follow([5, 5], 0).flung(100), [0, 0]);
});
test('a trembling finger moves the land much less than it trembles', () => {
  const land = run((t) => (Math.round(t / FRAME) % 4 < 2 ? 0 : 1.5), 60).slice(20);
  assert.ok(Math.max(...land) - Math.min(...land) < 1);
});
test('a finger that turns back takes the land back with it', () => {
  const x = (t: number) => (t < 300 ? 0.8 * t : 240 - 0.8 * (t - 300));
  const land = run(x, 40);
  assert.ok(Math.max(...land) < 240 + 0.8 * 3 * FRAME);
  assert.ok((land[39] as number) < (land[24] as number) - 100);
});
test('a finger let go while it moves flings the land as fast; one that had stopped does not', () => {
  const f = follow([0, 0], 0);
  for (let i = 1; i < 10; i++) f.move([i * FRAME, 0], i * FRAME);
  assert.ok(Math.abs(f.flung(9 * FRAME + 5)[0] - 1) < 0.01);
  assert.deepEqual(f.flung(9 * FRAME + 100), [0, 0]);
});
