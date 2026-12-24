import assert from 'node:assert/strict';
import test from 'node:test';
import {
  boundedTilt,
  detailField,
  direction,
  expansive,
  focal,
  lenses,
  maxField,
  project,
  viewOf,
  zoom,
} from '../src/arising/lens.js';
import { navigate } from '../src/arising/navigation.js';
import { zoomStrip } from '../src/arising/zoom-strip.js';

const box = { left: 10, top: 20, width: 600, height: 900 };
const { width, height } = box;

function setup(lens, fov = 95) {
  const canvas = new EventTarget();
  const captures = new Set();
  Object.assign(canvas, {
    getBoundingClientRect: () => box,
    width: width * 2,
    height: height * 3,
    setPointerCapture: (id) => captures.add(id),
    hasPointerCapture: (id) => captures.has(id),
    releasePointerCapture: (id) => captures.delete(id),
  });
  let view = { pan: 355, tilt: -6, fov, lens };
  let locked = false;
  const pins = [];
  const current = () => view;
  const cancel = navigate(
    canvas,
    current,
    (patch) => {
      view = { ...view, ...patch };
    },
    (...p) => pins.push(p),
    () => locked,
  );
  const emit = (type, x, y, extra = {}) => {
    const event = new Event(type, { cancelable: true });
    const { at: timeStamp, ...props } = extra;
    if (timeStamp !== undefined) Object.defineProperty(event, 'timeStamp', { value: timeStamp });
    Object.assign(event, {
      clientX: x + box.left,
      clientY: y + box.top,
      button: 0,
      pointerId: 1,
      ...props,
    });
    canvas.dispatchEvent(event);
    return event;
  };
  return { emit, current, cancel, pins, captures, lock: () => (locked = true) };
}

function at(view, x, y) {
  return direction(view, x, y, width, height);
}
function anchored(view, ray, x, y) {
  const p = project(view, ray, width, height);
  assert.ok(p && Math.hypot(p[0] - x, p[1] - y) < 1e-8, `projected to ${p}, expected ${x},${y}`);
}

for (const lens of lenses) {
  test(`${lens}: drag, touch pinch and cursor pinch keep their bearings`, () => {
    const { emit, current, cancel } = setup(lens);
    const held = at(current(), 130, 400);
    emit('pointerdown', 130, 400);
    emit('pointermove', 230, 460);
    emit('pointermove', 240, 450);
    anchored(current(), held, 240, 450);

    const before = current().fov;
    const middle = at(current(), 300, 450);
    emit('pointerdown', 360, 450, { pointerId: 2 });
    emit('pointermove', 405, 500, { pointerId: 2 });
    assert.ok(current().fov < before);
    anchored(current(), middle, 322.5, 475);

    emit('pointerup', 405, 500, { pointerId: 2 });
    const left = at(current(), 240, 450);
    emit('pointermove', 100, 420);
    anchored(current(), left, 100, 420);
    cancel();

    const cursor = at(current(), 330, 120);
    const beforeWheel = current().fov;
    assert.ok(emit('wheel', 330, 120, { ctrlKey: true, deltaMode: 0, deltaY: -24 }).defaultPrevented);
    assert.ok(current().fov < beforeWheel);
    anchored(current(), cursor, 330, 120);

    assert.ok(emit('gesturestart', 330, 120).defaultPrevented);
    emit('gesturechange', 330, 120, { scale: 1.4 });
    emit('gestureend', 330, 120);
    anchored(current(), cursor, 330, 120);
    assert.ok(current().fov < beforeWheel);
  });
}

import { readScene } from '../src/arising/scenes.js';

test('tap maps CSS coordinates to device pixels and cancel clears captures', () => {
  const { emit, current, cancel, pins, captures, lock } = setup('perspective');
  const before = current();
  emit('pointerdown', 150, 300);
  emit('pointermove', 152, 298);
  emit('pointerup', 152, 298);
  assert.deepEqual(pins, [[304, 894]]);
  assert.deepEqual(current(), before);

  emit('pointerdown', 150, 300);
  cancel();
  emit('pointerup', 150, 300);
  assert.equal(captures.size, 0);
  assert.equal(pins.length, 1);

  lock();
  emit('pointerdown', 150, 300);
  emit('wheel', 200, 200, { deltaMode: 0, deltaX: 12, deltaY: 40 });
  assert.equal(captures.size, 0);
  assert.deepEqual(current(), before);
});

test('plain wheel carries the view horizontally and vertically', () => {
  const { emit, current } = setup('perspective');
  const start = current();
  emit('wheel', 100, 200, { deltaMode: 0, deltaX: 12, deltaY: -40 });
  const step = 180 / Math.PI / focal(start, width, height);
  assert.ok(Math.abs(current().pan - start.pan - (30 * step) / Math.cos((start.tilt * Math.PI) / 180)) < 1e-8);
  assert.ok(Math.abs(current().tilt - start.tilt - 100 * step) < 1e-8);
  assert.equal(current().fov, start.fov);
});

test('two fingers on a trackpad never zoom, however straight they go; a mouse wheel does', () => {
  const { emit, current } = setup('perspective');
  const { fov, tilt } = current();
  // straight up, then sideways, then a step that happens to look like a notch in the middle of the scroll
  const steps = [
    [0, -2, 6],
    [0, -9, 27],
    [3, -8, 24],
    [0, -32, 120],
    [0, -4, 12],
  ];
  for (const [i, [deltaX, deltaY, wheelDeltaY]] of steps.entries())
    emit('wheel', 100, 200, { deltaMode: 0, deltaX, deltaY, wheelDeltaY, at: 1000 + 16 * i });
  assert.equal(current().fov, fov);
  assert.ok(current().tilt > tilt);
  const looked = current().fov;
  emit('wheel', 100, 200, { deltaMode: 0, deltaX: 0, deltaY: -4, wheelDeltaY: 120, at: 3000 });
  assert.ok(current().fov < looked, 'a notch of a mouse wheel zooms in');
  const closer = current().fov;
  emit('wheel', 100, 200, { deltaMode: 1, deltaX: 0, deltaY: -1, wheelDeltaY: 0, at: 5000 });
  assert.ok(current().fov < closer, 'a wheel that counts lines zooms in');
});

test('a flick coasts after release and another press catches it without pinning', (t) => {
  let lastId = 0;
  const frames = new Map();
  globalThis.requestAnimationFrame = (cb) => {
    frames.set(++lastId, cb);
    return lastId;
  };
  globalThis.cancelAnimationFrame = (id) => frames.delete(id);
  t.after(() => {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });
  const { emit, current, pins } = setup('perspective');
  emit('pointerdown', 150, 300, { at: 0 });
  emit('pointermove', 175, 300, { at: 20 });
  emit('pointermove', 200, 300, { at: 35 });
  emit('pointerup', 200, 300, { at: 37 });
  const before = current().pan;
  assert.equal(frames.size, 1);
  const run = frames.get(lastId);
  frames.delete(lastId);
  run(performance.now() + 16);
  assert.ok(current().pan < before);
  assert.equal(frames.size, 1);
  emit('pointerdown', 150, 300);
  emit('pointerup', 150, 300);
  assert.equal(frames.size, 0);
  assert.equal(pins.length, 0);
});

test('long-edge field and round trips survive rotation, zoom and the north seam', () => {
  for (const lens of lenses)
    for (const fov of [5.2, 50, 78, 120])
      for (const [w, h] of [
        [393, 671],
        [1440, 900],
        [800, 800],
      ]) {
        const view = { lens, fov, pan: 359.8, tilt: lens === 'canvas' ? 0 : 87 };
        const ray = direction(view, w / 2, h / 2, w, h);
        const edge = direction(view, w >= h ? w : w / 2, w >= h ? h / 2 : h, w, h);
        const dot = ray.reduce((s, n, i) => s + n * edge[i], 0);
        assert.ok(Math.abs((Math.acos(dot) * 360) / Math.PI - fov) < 1e-8);
        for (const [x, y] of [
          [0, 0],
          [w, h],
          [w / 2, h / 2],
          [w / 4, h / 3],
        ]) {
          const [u, v] = project(view, direction(view, x, y, w, h), w, h);
          assert.ok(Math.hypot(x - u, y - v) < 1e-7);
        }
      }
});

test('Canvas translates every landmark equally across north and zooms uniformly', () => {
  const v = { lens: 'canvas', pan: 357, tilt: 12, fov: 90 };
  const points = [
    [240, 100],
    [300, 450],
    [500, 620],
  ];
  for (const [x, y] of points) {
    const ray = at(v, x, y);
    anchored({ ...v, pan: 4, tilt: 20 }, ray, x - 70, y + 80);
    anchored({ ...v, fov: 45 }, ray, 300 + 2 * (x - 300), 450 + 2 * (y - 450));
  }
  assert.equal(boundedTilt({ ...v, tilt: 85 }, 600, 900), 45);
  assert.equal(boundedTilt({ ...v, tilt: -85 }, 900, 600), -60);
});

test('each lens stops short of folding and can zoom back out from a single ray', () => {
  for (const [w, h] of [
    [393, 671],
    [671, 393],
    [800, 800],
    [1600, 700],
  ]) {
    for (const lens of lenses) {
      const fov = maxField(lens, w, h);
      if (lens === 'perspective') assert.equal(fov, 179);
      if (lens === 'stereographic') assert.equal(fov, 359);
      if (lens === 'equidistant') assert.ok((fov * Math.hypot(w, h)) / Math.max(w, h) < 360);
      if (lens === 'canvas') {
        assert.ok(fov <= 360 && (fov * h) / Math.max(w, h) <= 180);
        if (w >= h * 2) assert.equal(fov, 360);
      }
      const v = { lens, fov, tilt: 0, pan: 358 };
      for (const [x, y] of [
        [0.5, 0.5],
        [w - 0.5, h - 0.5],
        [w / 2, h / 2],
      ]) {
        const ray = direction(v, x, y, w, h);
        const shown = project(v, ray, w, h);
        // A rectilinear lens hides a ray within 0.05 of its edge-on plane (the corners of a 179 degree view; lens.js).
        if (!shown) {
          assert.equal(lens, 'perspective');
          continue;
        }
        const [u, t] = shown;
        assert.ok(Math.hypot(x - u, y - t) < 1e-6, lens);
      }
      const zero = { ...v, fov: 0 };
      assert.deepEqual(direction(zero, 0, 0, w, h), direction(zero, w, h, w, h));
      assert.ok(zoom(zero, 0.9) > 0);
    }
  }
});

for (const lens of lenses) {
  test(`${lens} zoom needs a second pull to cross either normal end`, () => {
    const limit = maxField(lens, width, height);
    const strip = zoomStrip(lens, limit);
    for (const [sign, edge, extreme] of [
      [-1, detailField, 0.1],
      [1, expansive, limit],
    ]) {
      assert.equal(strip.pull(57, sign * 1000), edge);
      assert.equal(strip.pull(edge, sign * 20), edge);
      assert.equal(strip.pull(edge, sign * 1000), extreme);
    }
    for (const mark of strip.marks) assert.equal(strip.position(mark.field), mark.x);
    const { emit, current } = setup(lens);
    emit('pointerdown', 290, 450);
    emit('pointerdown', 300, 450, { pointerId: 2 });
    emit('pointermove', 590, 450, { pointerId: 2 });
    assert.equal(current().fov, detailField);
    emit('pointermove', 291, 450, { pointerId: 2 });
    assert.equal(current().fov, expansive);
  });
}

for (const lens of lenses) {
  test(`${lens} gestures never jump from a field outside the normal range`, () => {
    // Scrolling down widens the field and scrolling up narrows it.
    for (const [start, outward] of [
      [120, 1],
      [2, -1],
    ]) {
      const { emit, current } = setup(lens, start);
      const wheel = (deltaY) => emit('wheel', 300, 450, { ctrlKey: true, deltaMode: 0, deltaX: 0, deltaY });
      wheel(outward);
      assert.equal(current().fov, start);
      wheel(-outward);
      const change = (current().fov - start) * outward;
      assert.ok(change < 0 && change > -0.05 * start, `one inward step from ${start} reached ${current().fov}`);
    }
  });
}

test('a saved view keeps where one looks and no hour, and one saved under the old names still opens', () => {
  const saved = { fov: 33, lens: 'perspective', date: '2026-10-01', hour: 18, sun: null };
  const view = { pan: 200, tilt: 11, fov: 33, lens: 'perspective' };
  assert.deepEqual(viewOf({ ...saved, yaw: 200, pitch: 11 }), view);
  assert.deepEqual(viewOf({ ...saved, pan: 200, tilt: 11 }), view);
});
test('an address opens at its view, under the old names too, and a bad one says what was written', () => {
  const opened = (hash) => {
    const { pan, tilt, fov } = readScene(new URLSearchParams('eye'), hash).view;
    return [pan, tilt, fov];
  };
  assert.deepEqual(opened('#pan=270&tilt=-10&fov=40'), [270, -10, 40]);
  assert.deepEqual(opened('#yaw=270&pitch=-10&fov=40'), [270, -10, 40]);
  assert.throws(() => opened('#yaw=400'), /"yaw=400".*pan=<0 to 360>/);
});
