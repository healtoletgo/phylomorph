import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMotion } from '../src/arising/motion.js';
import { createOwners } from '../src/arising/owners.js';

/** A page's motion with its frames given by hand: `pass` gives one every 100 ms. */
function page(t) {
  let frames = new Map();
  let id = 0;
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  globalThis.requestAnimationFrame = (step) => {
    frames.set(++id, step);
    return id;
  };
  globalThis.cancelAnimationFrame = (one) => frames.delete(one);
  t.after(() => {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });
  const owners = createOwners();
  const on = { busy: false };
  let view = {
    ...{ pan: 0, tilt: 0, fov: 50, hour: 10, mist: 0, aurora: 0, grown: 1, moons: 1 },
    poses: ['lotus', 'tree'],
  };
  const move = (patch) => {
    view = { ...view, ...patch };
  };
  const change = (patch) => {
    owners.act('pan' in patch ? 'view' : 'hour');
    move(patch);
  };
  const motion = createMotion({
    ...{ current: () => view, change, owners },
    ...{ still: () => false, busy: () => on.busy },
  });
  const pass = (seconds) => {
    for (const end = now + seconds * 1000; now < end; ) {
      now += 100;
      const due = frames;
      frames = new Map();
      for (const step of due.values()) step(now);
    }
  };
  const owner = { needs: [], uses: ['view'], lost() {}, name: 'a practice' };
  return { motion, owners, owner, on, pass, move, pan: () => view.pan, now: () => view };
}

test('a turn one makes ends when a practice takes the view, and does not take it back', (t) => {
  const { motion, owners, owner, pass, pan } = page(t);
  motion.glide({ pan: 90 }, 2);
  pass(1);
  owners.take(owner);
  const at = pan();
  pass(2);
  assert.ok(at > 0 && at < 90);
  assert.equal(pan(), at);
  assert.equal(owners.has('view', owner), true);
});
test('a turn takes the view from a practice as it begins, and a hand on the picture ends both', (t) => {
  const { motion, owners, owner, pass, pan } = page(t);
  owners.take(owner);
  motion.glide({ pan: 90 }, 2);
  assert.equal(owners.taken('view'), false);
  pass(2.2);
  assert.ok(Math.abs(pan() - 90) < 1e-6);
  owners.take(owner);
  motion.halt();
  assert.equal(owners.taken('view'), false);
});
test('a turn waits while the page is busy, and goes on from where it was', (t) => {
  const { motion, on, pass, pan } = page(t);
  motion.glide({ pan: 90 }, 2);
  pass(1);
  const at = pan();
  on.busy = true;
  pass(30);
  assert.equal(pan(), at);
  on.busy = false;
  pass(0.1);
  assert.ok(pan() > at && pan() < 60);
  pass(1.2);
  assert.ok(Math.abs(pan() - 90) < 1e-6);
});
test('values come each in its own time, and what nothing lies between is so at once', (t) => {
  const { motion, pass, now } = page(t);
  motion.come({ mist: 1, aurora: 0, hour: 9, grown: 0.5, moons: 3, poses: { 1: 'dog' } });
  assert.deepEqual([now().moons, now().poses, now().mist], [3, ['lotus', 'dog'], 0]);
  assert.deepEqual(motion.coming(), { mist: 1, aurora: 0, hour: 9, grown: 0.5, sun: null });
  pass(3);
  assert.ok(now().mist > 0.4 && now().mist < 0.6);
  assert.ok(now().hour > 20 || now().hour < 9, 'onward through the day');
  pass(2.2);
  assert.equal(now().hour, 9);
  pass(1);
  assert.equal(now().mist, 1);
  assert.ok(now().grown > 0.5);
  pass(2);
  assert.equal(now().grown, 0.5);
  assert.deepEqual(motion.coming(), {});
});
test('a hand on one of those on their way ends them', (t) => {
  const { motion, pass, move, now } = page(t);
  motion.come({ mist: 1 });
  pass(1);
  move({ mist: 0.7 });
  pass(6);
  assert.equal(now().mist, 0.7);
});
test('a second change lets the first go on, and an hour given frees a held Sun', (t) => {
  const { motion, pass, move, now } = page(t);
  motion.come({ mist: 0.5 });
  pass(2);
  motion.come({ aurora: 0.5 });
  pass(6.2);
  assert.deepEqual([now().mist, now().aurora], [0.5, 0.5]);
  const given = [];
  motion.come({ hour: 10 }, { change: (patch) => given.push(patch) && move(patch), take() {}, taken: () => false });
  assert.deepEqual(given, [{ hour: 10 }]);
});
