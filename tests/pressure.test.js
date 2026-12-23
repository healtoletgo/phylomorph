import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  arcPath,
  bandRadii,
  convergenceDeadline,
  createPressure,
  displayTarget,
  formatNumbers,
  loadColor,
  loadPercent,
  representation,
  SETTLING,
  smoothedLoad,
} from '../src/arising/pressure.js';

const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);
const fall = (t, i) => smoothedLoad(200, 0, 0, SETTLING[i], t);

function harness(visible = () => true) {
  let now = 0;
  const callbacks = [];
  const paints = [];
  const p = createPressure({
    clock: () => now,
    request: (f) => {
      callbacks.push(f);
      return () => callbacks.splice(callbacks.indexOf(f), 1);
    },
    paint: (arcs) => paints.push(arcs),
    visible,
  });
  const advance = (to) => {
    while (callbacks.length && now < to) {
      now = Math.min(to, now + 1 / 60);
      for (const f of callbacks.splice(0)) f();
    }
    now = to;
  };
  return { p, callbacks, paints, advance, at: (t) => (now = t) };
}
const settled = (cpu, gpu) => {
  const h = harness();
  if (cpu !== null) h.p.measure(0, cpu);
  if (gpu !== null) h.p.measure(1, gpu);
  return { ...h, arcs: h.paints.at(-1) };
};
const hasArc = (arcs, from, to) => arcs.slice(from, to).every((a) => a.d !== '');

test('geometry: hemispheres and presets', () => {
  const cpu = settled(100, 0).arcs;
  assert.ok(hasArc(cpu, 0, 3) && cpu.slice(3).every((a) => a.d === ''));
  const gpu = settled(0, 100).arcs;
  assert.ok(hasArc(gpu, 3, 6) && gpu.slice(0, 3).every((a) => a.d === ''));
  const full = settled(100, 100).arcs;
  assert.ok(full.every((a) => a.d !== '' && a.stroke === '#E7463A'));
  const extreme = settled(200, 200).arcs;
  assert.ok(extreme.every((a) => a.stroke === '#762AC4'));
  const half = settled(50, 50).arcs;
  assert.match(half[0].d, /A19.75 19.75 0 0 1 1.25 21$/);
  assert.match(half[3].d, /A19.75 19.75 0 0 0 40.75 21$/);
  assert.ok(settled(0, 0).arcs.every((a) => a.d === ''));
});

test('geometry: exact semicircle, sweep flags, no hemisphere crossing', () => {
  assert.equal(arcPath('cpu', 42, 19.75, 100), 'M21 40.75A19.75 19.75 0 0 1 21 1.25');
  assert.equal(arcPath('gpu', 42, 19.75, 400), 'M21 40.75A19.75 19.75 0 0 0 21 1.25');
  assert.equal(arcPath('cpu', 42, 19.75, 0), '');
  for (const load of [1, 25, 50, 75, 99.9, 100, 150, 200, 1000]) {
    const cpu = arcPath('cpu', 42, 19.75, load).match(/ ([\d.]+) ([\d.]+)$/);
    const gpu = arcPath('gpu', 42, 19.75, load).match(/ ([\d.]+) ([\d.]+)$/);
    assert.ok(Number(cpu[1]) <= 21 && Number(gpu[1]) >= 21, `load ${load}`);
  }
  near(Number(arcPath('cpu', 42, 19.75, 25).match(/ ([\d.]+) [\d.]+$/)[1]), 21 - 19.75 * Math.sin(Math.PI / 4), 0.001);
});

test('geometry: absolute thickness and valid interior', () => {
  for (const d of [16, 42, 64]) {
    const bands = bandRadii(d);
    assert.deepEqual(
      bands.map((b) => b.width),
      [2.5, 1.5, 1],
    );
    assert.ok(bands.every((b) => b.radius > 0));
    near(bands.at(-1).radius - 0.5, d / 2 - 5, 1e-9);
  }
  assert.deepEqual(
    bandRadii(42).map((b) => b.radius),
    [19.75, 17.75, 16.5],
  );
  assert.throws(() => bandRadii(11), /interior/);
  assert.deepEqual(
    representation([1, 1, 1, 1, 1, 1], 64).map((a) => a.width),
    [2.5, 1.5, 1, 2.5, 1.5, 1],
  );
});

test('color: stops, beyond purple, independence, continuity', () => {
  assert.equal(loadColor(0), '#50B873');
  assert.equal(loadColor(50), '#E6C537');
  assert.equal(loadColor(75), '#F08A3C');
  assert.equal(loadColor(150), '#B04FD0');
  assert.equal(loadColor(100), '#E7463A');
  assert.equal(loadColor(200), '#762AC4');
  assert.equal(loadColor(displayTarget(400)), '#762AC4');
  assert.notEqual(loadColor(1), '#50B873');
  assert.notEqual(loadColor(150), loadColor(160));
  const arcs = representation([10, 50, 90, 10, 50, 90]);
  assert.equal(new Set(arcs.slice(0, 3).map((a) => a.stroke)).size, 3);
  let prev = loadColor(0);
  const dist = (a, b) =>
    [1, 3, 5].reduce((s, i) => s + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0);
  for (let l = 0.5; l <= 210; l += 0.5) {
    const c = loadColor(l);
    assert.ok(dist(prev, c) <= 12, `jump at ${l}`);
    prev = c;
  }
});

test('smoothing: the spec example, deadlines, overload clamp', () => {
  near(fall(2, 2), 29.91);
  near(fall(4, 2), 4.47);
  near(fall(6, 2), 0.67);
  assert.equal(fall(8, 2), 0);
  assert.equal(fall(2, 1), 0);
  assert.equal(fall(0.25, 0), 0);
  assert.ok(fall(0.24, 0) > 0 && fall(1.9, 1) > 0 && fall(7.9, 2) > 0);
  for (const s of SETTLING) near(convergenceDeadline(200, 0, 0, s), s, 1e-9);
  assert.equal(convergenceDeadline(0.05, 0, 3, 8), 3);
  assert.equal(displayTarget(1000), 200);
  const h = settled(1000, null);
  h.p.measure(0, 0);
  h.advance(8);
  assert.ok(h.paints.at(-1).every((a) => a.d === ''));
});

test('smoothing: rise leads, fall retreats first, interrupted is continuous, stable merges', () => {
  const h = harness();
  h.p.measure(0, 0);
  h.at(1);
  h.p.measure(0, 100);
  h.advance(1.1);
  const arc = (arcs, i) => {
    const [, x, y] = arcs[i].d.match(/ ([\d.]+) ([\d.]+)$/);
    return -Math.atan2(21 - Number(x), Number(y) - 21);
  };
  let a = h.paints.at(-1);
  assert.ok(arc(a, 0) < arc(a, 1) && arc(a, 1) < arc(a, 2), 'rise: the outer arc leads the medium and slow');
  h.advance(30);
  a = h.paints.at(-1);
  assert.ok(a.slice(0, 3).every((x) => x.stroke === a[0].stroke));
  h.p.measure(0, 0);
  h.advance(30.3);
  a = h.paints.at(-1);
  assert.equal(a[0].d, '');
  assert.notEqual(a[2].d, '');
  // interrupted: value at the transition equals the old curve's value
  const g = harness();
  g.p.measure(1, 200);
  g.at(0);
  g.p.measure(1, 0);
  g.advance(2);
  const before = smoothedLoad(200, 0, 0, 8, 2);
  g.p.measure(1, 200);
  assert.equal(g.paints.length > 0, true);
  near(smoothedLoad(before, 200, 2, 8, 2), before, 1e-9);
});

test('smoothing: elapsed time, not frame count; hidden resume is exact', () => {
  const regular = harness();
  regular.p.measure(0, 200);
  regular.p.measure(0, 40);
  regular.advance(1.5);
  const irregular = harness();
  irregular.p.measure(0, 200);
  irregular.p.measure(0, 40);
  irregular.at(1.5);
  irregular.p.resume();
  assert.equal(regular.paints.at(-1)[2].d, irregular.paints.at(-1)[2].d);
  let hidden = false;
  const h = harness(() => !hidden);
  h.p.measure(0, 200);
  hidden = true;
  h.p.suspend();
  h.p.measure(0, 0);
  assert.equal(h.callbacks.length, 0);
  h.at(100);
  hidden = false;
  h.p.resume();
  assert.ok(h.paints.at(-1).every((a) => a.d === ''));
  assert.equal(h.callbacks.length, 0);
});

test('independence: a cpu measurement leaves gpu anchors and deadline alone', () => {
  const h = harness();
  h.p.measure(1, 200);
  h.p.measure(1, 0);
  h.advance(1);
  const gpuBefore = h.paints
    .at(-1)
    .slice(3)
    .map((a) => a.d);
  h.p.measure(0, 50);
  h.p.measure(0, 80);
  assert.deepEqual(
    h.paints
      .at(-1)
      .slice(3)
      .map((a) => a.d),
    gpuBefore,
  );
});

test('idle: nothing scheduled once converged, at zero, nonzero or overload', () => {
  for (const load of [0, 55, 200, 400]) {
    const h = harness();
    h.p.measure(0, load);
    h.p.measure(1, load);
    h.advance(20);
    assert.equal(h.callbacks.length, 0, `load ${load}`);
    assert.equal(h.p.pending, false);
  }
});

test('idle: identical and invisible changes cause no work; changes wake at once', () => {
  const h = harness();
  h.p.measure(0, 60);
  h.advance(20);
  const paints = h.paints.length;
  assert.equal(h.p.measure(0, 60), false);
  h.p.measure(0, 250);
  h.advance(40);
  const n = h.paints.length;
  assert.equal(h.p.measure(0, 250), false);
  assert.equal(h.p.measure(0, 400), false);
  assert.equal(h.p.measure(0, 1000), false);
  assert.equal(h.paints.length, n);
  assert.equal(h.callbacks.length, 0);
  assert.ok(n > paints);
  h.p.measure(0, 10);
  assert.equal(h.callbacks.length, 1);
  assert.equal(h.p.measure(1, 10), true);
  assert.equal(h.callbacks.length, 1, 'one pending callback at most');
});

test('idle: the renderer going idle settles the ring; unmeasured and unavailable sides stay unmeasured', () => {
  const h = harness();
  h.p.measure(0, 120);
  h.advance(1);
  h.p.idle();
  h.advance(30);
  assert.ok(h.paints.at(-1).every((a) => a.d === ''));
  assert.equal(h.callbacks.length, 0);
  const g = harness();
  g.p.measure(0, 100);
  g.p.idle();
  g.advance(30);
  assert.ok(
    g.paints
      .at(-1)
      .slice(3)
      .every((a) => a.d === '' && a.stroke === ''),
  );
  const before = g.paints.length;
  g.p.idle();
  assert.equal(g.paints.length, before);
});

test('cleanup: suspending cancels the callback; bad input is named', () => {
  const h = harness();
  h.p.measure(0, 200);
  h.p.measure(0, 0);
  assert.equal(h.callbacks.length, 1);
  h.p.suspend();
  assert.equal(h.callbacks.length, 0);
  assert.throws(() => h.p.measure(0, Number.NaN), /finite percent/);
  assert.throws(() => loadPercent(-1), /Frame work/);
  near(loadPercent(25), 150, 1e-9);
});

test('numbers: percents, latest ms, unmeasured sides; settling to idle keeps the last ms', () => {
  const h = harness();
  assert.deepEqual(h.p.snapshot(), [null, null]);
  h.p.measure(0, 150); // 150% of 16.667 ms = 25 ms
  const [cpu, gpu] = h.p.snapshot();
  assert.equal(gpu, null);
  near(cpu.ms, 25, 1e-9);
  assert.deepEqual(cpu.loads, [150, 150, 150]);
  h.p.idle();
  near(h.p.snapshot()[0].ms, 25, 1e-9); // idle is not a measurement
  assert.equal(
    formatNumbers([{ loads: [40.4, 35.6, 20], ms: 6.5 }, null], 2),
    'CPU 40% fast · 36% medium · 20% slow · 6.50 ms\nGPU not measured\n2 in flight',
  );
  assert.throws(() => formatNumbers([null], 0), /snapshot of \[cpu, gpu\]/);
});
