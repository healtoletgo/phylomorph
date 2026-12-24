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
  let view = { pan: 0, tilt: 0, fov: 50, hour: 10 };
  const move = (patch) => {
    view = { ...view, ...patch };
  };
  const by = (thing) => ({ take: () => owners.act(thing), taken: () => owners.taken(thing) });
  const change = (patch) => {
    owners.act('pan' in patch ? 'view' : 'hour');
    move(patch);
  };
  const motion = createMotion({
    ...{ current: () => view, change, hour: by('hour'), view: by('view') },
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
  return { motion, owners, owner, on, pass, pan: () => view.pan };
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
