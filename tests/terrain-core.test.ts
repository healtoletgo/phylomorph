// The terrain's pure core, tested against what its own comments promise: places (peak, lakes), scatter (centres, bin), when (days, sun, moon), journey (the loop).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AROUND, eyeAt, RADIUS, travelled } from '../src/phylomorph/terrain/journey.ts';
import { lakes, peak, type Survey } from '../src/phylomorph/terrain/places.ts';
import { bin, COPY_W, centres, SCATTER_CAP, VARIANTS } from '../src/phylomorph/terrain/scatter.ts';
import { DEFAULT_DATE, dayNumber, heaven, isoOf, sane } from '../src/phylomorph/terrain/when.ts';

const DEG = 180 / Math.PI;

// ---- when
test('dayNumber and isoOf: epoch, round trips, bad input', () => {
  assert.equal(dayNumber('1970-01-01'), 0);
  assert.equal(dayNumber('2000-01-01'), 10957);
  assert.equal(dayNumber('nope'), null);
  assert.equal(dayNumber('2026-3-21'), null);
  for (const iso of ['0000-01-01', '2026-03-21', '9999-12-31', '+010000-06-15', '-001000-02-28']) {
    const n = dayNumber(iso);
    assert.notEqual(n, null, iso);
    assert.equal(isoOf(n as number), iso);
  }
  assert.equal(isoOf(0), '1970-01-01');
});

test('sane: bad date is the default, latitude held to -90..90, non-number is 40', () => {
  assert.deepEqual(sane('garbage', 95), { date: DEFAULT_DATE, lat: 90 });
  assert.deepEqual(sane('2020-02-29', -123), { date: '2020-02-29', lat: -90 });
  assert.equal(sane(5, 'x').lat, 40);
});

test('heaven: equinox noon sun at latitude 40 stands near 50 degrees, due south', () => {
  const h = heaven('2026-03-21', 12, 40);
  assert.ok(Math.abs(h.sun.elevation * DEG - 50) < 1, `elevation ${h.sun.elevation * DEG}`);
  assert.ok(Math.abs(h.sun.bearing - 180) < 5, `bearing ${h.sun.bearing}`);
});

test('heaven: sun rises in the east, sets in the west, is down at midnight', () => {
  const am = heaven('2026-03-21', 6, 40);
  const pm = heaven('2026-03-21', 18, 40);
  assert.ok(Math.abs(am.sun.elevation * DEG) < 5 && Math.abs(am.sun.bearing - 90) < 10);
  assert.ok(Math.abs(pm.sun.elevation * DEG) < 5 && Math.abs(pm.sun.bearing - 270) < 10);
  assert.ok(heaven('2026-03-21', 0, 40).sun.elevation < 0);
});

test('heaven: solstice noon elevations at latitude 40 (73.4 in June, 26.6 in December)', () => {
  assert.ok(Math.abs(heaven('2026-06-21', 12, 40).sun.elevation * DEG - 73.4) < 1);
  assert.ok(Math.abs(heaven('2026-12-21', 12, 40).sun.elevation * DEG - 26.6) < 1);
});

test('heaven: moon phase at a known full moon (2026-12-24 01:28 UT) and new moon (2026-12-09 23:52 UT)', () => {
  const full = heaven('2026-12-24', 1.5, 40).moon;
  assert.ok(full.phase > 0.98, `phase ${full.phase}`);
  assert.ok(Math.abs(full.age - 0.5) < 0.02, `age ${full.age}`);
  const nu = heaven('2026-12-10', 0, 40).moon;
  assert.ok(nu.phase < 0.01, `phase ${nu.phase}`);
  assert.ok(nu.age < 0.05 || nu.age > 0.95, `age ${nu.age}`);
});

test('heaven: outputs are finite and in range; stars are 9 numbers; deterministic', () => {
  for (const [d, hr, lat] of [
    ['2026-03-21', 0, 0],
    ['-005000-07-01', 13.5, -90],
    ['+009000-01-01', 23.99, 90],
  ] as const) {
    const h = heaven(d, hr, lat);
    assert.equal(h.stars.length, 9);
    for (const v of [
      h.sun.elevation,
      h.sun.bearing,
      h.moon.elevation,
      h.moon.bearing,
      h.moon.phase,
      h.moon.age,
      ...h.stars,
    ])
      assert.ok(Number.isFinite(v), `${d} ${v}`);
    assert.ok(h.moon.phase >= 0 && h.moon.phase <= 1 && h.moon.age >= 0 && h.moon.age < 1);
    assert.ok(h.sun.bearing >= 0 && h.sun.bearing < 360);
    assert.deepEqual(heaven(d, hr, lat), h);
  }
});

// ---- journey
test('journey: loop closes at 360, starts at the Sun, stays on a circle of RADIUS', () => {
  const o = eyeAt(0);
  for (const v of o) assert.ok(Math.abs(v) < 1e-9);
  const e = eyeAt(360);
  for (const v of e) assert.ok(Math.abs(v) < 1e-9);
  for (const deg of [30, 90, 180, 271]) {
    const p = eyeAt(deg);
    const q = eyeAt(deg + 360);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs((p[i] as number) - (q[i] as number)) < 1e-9);
  }
  // the far side is a diameter away; every point is within a diameter of home
  assert.ok(Math.abs(Math.hypot(...eyeAt(180)) - 2 * RADIUS) < 1e-9);
  assert.ok(Math.abs(AROUND - 2 * Math.PI * RADIUS) < 1e-12);
  assert.ok(Math.abs(travelled(360) - AROUND) < 1e-9);
  // chord of angle t is 2 R sin(t/2)
  assert.ok(Math.abs(Math.hypot(...eyeAt(90)) - 2 * RADIUS * Math.sin(Math.PI / 4)) < 1e-9);
});

// ---- places
const survey = (res: number, f: (x: number, z: number) => number): Survey => {
  const h = new Float32Array(res * res);
  for (let j = 0; j < res; j++)
    for (let i = 0; i < res; i++) h[j * res + i] = f((i + 0.5) / res - 0.5, (j + 0.5) / res - 0.5);
  return { h, res, ext: 1000 };
};

test('peak: finds a single hill at its place; null on flat land; below-sea ignored', () => {
  const s = survey(64, (x, z) => 100 * Math.exp(-((x - 0.1) ** 2 + (z + 0.05) ** 2) / 0.005));
  const p = peak(s, 0);
  assert.ok(p);
  assert.equal(p.label, 'peak');
  assert.ok(Math.abs(p.x - 100) < 25 && Math.abs(p.z + 50) < 25, `${p.x},${p.z}`);
  assert.equal(
    peak(
      survey(64, () => 5),
      5,
    ),
    null,
  );
  assert.deepEqual(peak(s, 0), p);
});

test('peak: the nearer of two equal hills wins', () => {
  const s = survey(
    64,
    (x, z) => 100 * Math.exp(-((x - 0.1) ** 2 + z * z) / 0.003) + 100 * Math.exp(-((x + 0.3) ** 2 + z * z) / 0.003),
  );
  const p = peak(s, 0);
  assert.ok(p && p.x > 0);
});

test('lakes: finds a basin, ignores ponds under 0.2%, orders nearest first, labels 1..n', () => {
  // two basins: a big one near the middle, a bigger-distance one, and a 1-cell pit
  const s = survey(64, (x, z) => {
    if (Math.hypot(x - 0.05, z) < 0.1) return -10;
    if (Math.hypot(x + 0.3, z - 0.1) < 0.07) return -10;
    return 10;
  });
  s.h[10 * 64 + 10] = -10; // a pond of one cell
  const l = lakes(s, 0);
  assert.equal(l.length, 2);
  assert.deepEqual(
    l.map((p) => p.label),
    ['lake 1', 'lake 2'],
  );
  assert.ok(Math.abs((l[0] as { x: number }).x - 50) < 40);
  assert.ok(Math.abs((l[1] as { x: number }).x + 300) < 40);
  assert.equal(
    lakes(
      survey(32, () => 10),
      0,
    ).length,
    0,
  );
});

// ---- scatter
test('centres: deterministic by number and salt; different numbers differ', () => {
  const a = centres(7, 20, 0.5, undefined, 3);
  assert.deepEqual(centres(7, 20, 0.5, undefined, 3), a);
  assert.notDeepEqual(centres(8, 20, 0.5, undefined, 3).pts, a.pts);
  assert.notDeepEqual(centres(7, 20, 0.5, undefined, 4).pts, a.pts);
  assert.ok(a.pts.length > 10);
  assert.equal(a.pts.length, a.vsel.length);
});

test('centres: spacing is kept (need * mean width) and the count is capped', () => {
  const ev = 1;
  const { pts } = centres(1, 20, ev, undefined, 0);
  const m = 0.4 + 0.6 * ev; // need = 1: no two centres closer than the spacing
  let min = Infinity;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const p = pts[i] as [number, number];
      const q = pts[j] as [number, number];
      min = Math.min(min, Math.hypot(p[0] - q[0], p[1] - q[1]));
    }
  assert.ok(min >= 20 * m - 1e-6, `closest ${min}`);
  const big = centres(1, 1, 1, undefined, 0);
  assert.ok(big.pts.length <= SCATTER_CAP);
  assert.equal(big.capped, true);
  for (const v of big.vsel) assert.ok(v >= 0 && v < 1);
});

test('bin: every copy lands in its bin, sorted by bin then laying index; geometry holds', () => {
  const { pts, vsel } = centres(5, 30, 0.6, undefined, 1);
  const sc = bin(pts.length, pts, vsel, 10);
  const [ox, oz, B, reach] = sc.geom;
  assert.equal(reach, 10);
  assert.ok(B >= 20);
  assert.equal(sc.copies.length, COPY_W * 4);
  assert.equal(sc.bins.length, sc.gx * sc.gz * 2);
  let total = 0;
  for (let c = 0; c < sc.gx * sc.gz; c++) {
    const start = sc.bins[c * 2] as number;
    const count = sc.bins[c * 2 + 1] as number;
    total += count;
    let last = -1;
    for (let k = start; k < start + count; k++) {
      const x = sc.copies[k * 4] as number;
      const z = sc.copies[k * 4 + 1] as number;
      const variant = sc.copies[k * 4 + 2] as number;
      const idx = sc.copies[k * 4 + 3] as number;
      assert.equal(Math.floor((z - oz + 1e-3) / B) * sc.gx + Math.floor((x - ox + 1e-3) / B), c);
      assert.ok(variant >= 0 && variant < VARIANTS && Number.isInteger(variant));
      assert.ok(idx > last);
      last = idx;
    }
  }
  assert.equal(total, pts.length);
  assert.equal(bin(0, [], [], 5).gx, 1);
});

test('heaven: the moon is about half a degree across, and its north pole is a unit vector that differs by latitude', () => {
  const north = heaven('2026-12-24', 3.5, 40).moon;
  const south = heaven('2026-12-24', 3.5, -40).moon;
  for (const m of [north, south]) {
    const width = (2 * m.radius * 180) / Math.PI;
    assert.ok(width > 0.48 && width < 0.58, `the moon is ${width} degrees across`);
    assert.ok(Math.abs(Math.hypot(...m.pole) - 1) < 1e-9);
  }
  assert.ok(Math.abs(north.pole[1] - south.pole[1]) > 0.1, 'the pole stands differently over the two latitudes');
});
