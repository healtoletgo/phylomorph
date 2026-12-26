import assert from 'node:assert/strict';
import test from 'node:test';
import { follow, type Look, seenAt, turnedTo } from '../src/landfall/follow.ts';

const FRAME = 1000 / 60;
/** where the land is drawn each frame, for a finger at x(t) that sends nothing after `still` */
const run = (x: (t: number) => number, frames: number, still = Number.POSITIVE_INFINITY) => {
  const f = follow([x(0), 0], 0);
  return Array.from({ length: frames }, (_, i) => {
    const t = (i + 1) * FRAME;
    if (t <= still) f.move([x(t), 0], t);
    return f.at(FRAME)[0];
  });
};
const goesBack = (land: number[]) => Math.max(...land.map((l, i) => (i ? (land[i - 1] as number) - l : 0)));

test('a quick steady finger has the land under it a frame on', () => {
  const x = (t: number) => 0.8 * t;
  const land = run(x, 40);
  for (let i = 4; i < 40; i++) assert.ok(Math.abs((land[i] as number) - x((i + 2) * FRAME)) < 0.5);
});
test('a slow finger has the land exactly under it, and its trembling is no larger', () => {
  const slow = run((t) => 0.06 * t, 40);
  for (let i = 0; i < 40; i++) assert.ok(Math.abs((slow[i] as number) - 0.06 * (i + 1) * FRAME) < 1e-9);
  const land = run((t) => (Math.round(t / FRAME) % 4 < 2 ? 0 : 1.5), 60);
  assert.ok(Math.max(...land) - Math.min(...land) <= 1.5 + 1e-9);
});
test('a finger that stops, at once or slowing down, never has the land snap back', () => {
  const stop = 20 * FRAME;
  for (const still of [stop, Number.POSITIVE_INFINITY]) {
    const land = run((t) => 0.8 * Math.min(t, stop), 60, still);
    assert.ok(goesBack(land) < 1e-9);
    assert.ok((land[59] as number) - 0.8 * stop < 0.8 * FRAME + 0.1); // (ahead by a frame at the most)
  }
  assert.ok(goesBack(run((t) => 200 * (1 - Math.exp(-t / 120)), 60)) < 1e-9);
});
test('a finger that turns back takes the land back with it at once', () => {
  const x = (t: number) => (t < 300 ? 0.8 * t : 240 - 0.8 * (t - 300));
  const land = run(x, 40);
  assert.ok((land[20] as number) < (land[18] as number));
  assert.ok(Math.abs((land[39] as number) - x(41 * FRAME)) < 3);
});
test('a finger let go while it moves flings; one that had stopped, or never moved, does not', () => {
  const f = follow([0, 0], 0);
  for (let i = 1; i < 10; i++) f.move([i * FRAME, 0], i * FRAME);
  assert.ok(Math.abs(f.flung(9 * FRAME + 5)[0] - 1) < 0.01);
  assert.deepEqual(f.flung(9 * FRAME + 100), [0, 0]);
  assert.deepEqual(follow([5, 5], 0).flung(10), [0, 0]);
});
test('what is held is at the finger wherever on the screen it goes', () => {
  for (const pitch of [-1.2, -0.3, 0, 0.5, 1.1]) {
    let look: Look = { yaw: 3, pitch };
    const what = seenAt(look, [-0.3, 0.5]);
    for (let k = 0; k <= 20; k++) {
      const spot = [-0.3 + 0.025 * k, 0.5 - 0.03 * k] as const;
      look = turnedTo(what, spot, look);
      const now = seenAt(look, spot);
      if (Math.abs(look.pitch) > 1.5) break; // (straight up is as far as the view goes)
      assert.ok(Math.abs(now.pitch - what.pitch) < 1e-9 && Math.abs(Math.sin(now.yaw - what.yaw)) < 1e-9);
    }
  }
});
