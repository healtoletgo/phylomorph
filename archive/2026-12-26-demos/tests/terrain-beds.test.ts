// biome-ignore-all lint/style/noNonNullAssertion: a test indexes what it just built
// Rivers in Terrain's land language: a course with a width, depth, slope and flow is a bed (terrain/course.ts samples it once; the water lab alone still reads it: Terrain draws no path beds, a bed is a trench).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bankAt,
  bedHeight,
  bedsOf,
  type BedCourse as Course,
  curveAt,
  isBed,
  polylines,
} from '../src/phylomorph/terrain/course.ts';
import { metres, num } from '../src/phylomorph/terrain/language.ts';

const pt = (x: number, z: number) => ({ distance: Math.hypot(x, z), angle: (Math.atan2(z, x) * 180) / Math.PI });
const say = (what: string) => {
  throw new Error(what);
};
const line = (x0: number, z0: number, x1: number, z1: number, rest: Partial<Course> = {}): Course => ({
  points: [pt(x0, z0), pt((x0 + x1) / 2, (z0 + z1) / 2), pt(x1, z1)],
  ...rest,
});

test('a course with a bed value is a bed; one without is not', () => {
  assert.equal(isBed({ points: [pt(0, 0), pt(1, 1)], radius: 5 }), false);
  assert.equal(isBed({ points: [pt(0, 0), pt(1, 1)], width: 3 }), true);
  assert.equal(isBed({ points: [pt(0, 0), pt(1, 1)], flow: 2 }), true);
});

test('width and depth taper from the first end to the last', () => {
  const [b] = bedsOf([line(0, 0, 100, 0, { width: [10, 30], depth: [2, 6] })], undefined, say);
  const v = polylines([b!])[0]!.verts;
  assert.ok(Math.abs(v[0]!.w - 10) < 1e-9 && Math.abs(v[0]!.d - 2) < 1e-9);
  assert.ok(Math.abs(v.at(-1)!.w - 30) < 1e-9 && Math.abs(v.at(-1)!.d - 6) < 1e-9);
  const mid = v[Math.floor(v.length / 2)]!;
  assert.ok(mid.w > 15 && mid.w < 25);
  // the cut at the two ends is each end's depth (the bed's floor), below 0
  assert.ok(Math.abs(bedHeight([b!], 0, 0) + 2) < 1e-6);
  assert.ok(Math.abs(bedHeight([b!], 100, 0) + 6) < 1e-6);
  assert.ok(Math.abs(bedHeight([b!], 50, 400)) === 0);
});

test('one number is the same at both ends', () => {
  const [b] = bedsOf([line(0, 0, 100, 0, { width: 8, depth: 3 })], undefined, say);
  for (const q of b!.verts) assert.ok(q.w === 8 && q.d === 3);
});

test('the flow a course adds is carried', () => {
  const [b] = bedsOf([line(0, 0, 100, 0, { width: 8, flow: 12.5 })], undefined, say);
  assert.equal(b!.flow, 12.5);
});

test('the bank slope sets the fall: a gentler bank is wider', () => {
  const steep = bedsOf([line(0, 0, 100, 0, { width: 10, depth: 4, slope: 60 })], undefined, say)[0]!;
  const gentle = bedsOf([line(0, 0, 100, 0, { width: 10, depth: 4, slope: 20 })], undefined, say)[0]!;
  assert.ok(gentle.fall > steep.fall);
  // 12 m from the middle: 7 m past the edge of a 10 m bed; the steep bank has all but met the land, the gentle one not
  assert.ok(bedHeight([steep], 50, 12) > bedHeight([gentle], 50, 12));
});

test('a one-place course is a round pool', () => {
  const b = bedsOf([{ points: [pt(10, 20)], width: 8, depth: 3 }], undefined, say)[0]!;
  const at = (dx: number, dz: number) => bedHeight([b], 10 + dx, 20 + dz);
  assert.ok(Math.abs(at(0, 0) + 3) < 1e-9);
  assert.ok(Math.abs(at(3, 0) - at(0, 3)) < 1e-9 && Math.abs(at(3, 0) - at(-2.1, 2.1)) < 1e-6);
  assert.ok(at(3, 0) < -2.9 && at(20, 0) === 0);
});

test('joined courses round together; parallel courses near each other do not fuse', () => {
  // a Y: two arms meet at (0, 0) and run on as the stem; the arms and the stem are joined at that place
  const arms = (): Course[] => [
    { points: [pt(-40, -60), pt(-20, -25), pt(0, 0)], width: 10, depth: 3 },
    { points: [pt(40, -60), pt(20, -25), pt(0, 0)], width: 10, depth: 3 },
  ];
  const joined = bedsOf(arms(), undefined, say);
  assert.equal(joined[0]!.joined, 2);
  assert.equal(joined[1]!.joined, 1);
  const apart = bedsOf(
    [
      { points: [pt(-40, -60), pt(-20, -25), pt(-3, 0)], width: 10, depth: 3 },
      { points: [pt(40, -60), pt(20, -25), pt(3, 0)], width: 10, depth: 3 },
    ],
    undefined,
    say,
  );
  assert.equal(apart[0]!.joined, 0);
  // the fillet fills the notch between two joined arms, where the apart pair (their own ends 6 m apart) leaves the notch
  const notch = (beds: ReturnType<typeof bedsOf>, z: number) => bedHeight(beds, 0, z);
  assert.ok(
    notch(joined, -8) <
      notch(
        bedsOf(
          arms()
            .map((c) => ({ ...c, flow: 0 }))
            .map((c) => ({ ...c })),
          undefined,
          say,
        ).map((b) => ({ ...b, joined: 0 })),
        -8,
      ) -
        1e-3,
  );
  // two parallel courses 8 m apart (a 10 m bed has a 5 m half width) with no join are the union of their carves: between them, no deeper than the deeper of the two
  const par = bedsOf(
    [
      { points: [pt(0, 0), pt(0, 50), pt(0, 100)], width: 10, depth: 3 },
      { points: [pt(8, 0), pt(8, 50), pt(8, 100)], width: 10, depth: 3 },
    ],
    undefined,
    say,
  );
  assert.equal(par[0]!.joined, 0);
  const alone = bedHeight([par[0]!], 4, 50);
  assert.ok(Math.abs(bedHeight(par, 4, 50) - Math.min(alone, bedHeight([par[1]!], 4, 50))) < 1e-9);
});

test('the polyline is the centripetal Catmull-Rom curve: through its places, with no wander at them', () => {
  const places = [pt(0, 0), pt(100, 30), pt(200, -20), pt(300, 40)];
  const b = bedsOf([{ points: places, width: 4, amplitude: 25, scale: 60, seed: 3 }], undefined, say)[0]!;
  const xz = places.map((p) => [
    p.distance * Math.cos((p.angle * Math.PI) / 180),
    p.distance * Math.sin((p.angle * Math.PI) / 180),
  ]);
  for (const [x, z] of xz) {
    const near = Math.min(...b.verts.map((v) => Math.hypot(v.x - x!, v.z - z!)));
    assert.ok(near < 1e-6, `place ${x}, ${z} is ${near} m from the polyline`);
  }
  // the spline passes through p1 at 0 and p2 at 1, and a straight run of equal chords is straight
  assert.deepEqual(
    curveAt([0, 0], [1, 0], [2, 0], [3, 0], 0.5).map((q) => Math.round(q * 1e9) / 1e9),
    [1.5, 0],
  );
  const c = curveAt([0, 0], [10, 5], [20, -5], [30, 0], 1);
  assert.ok(Math.hypot(c[0] - 20, c[1] + 5) < 1e-9);
  // the wander is sideways, so the polyline stays within `amplitude` of the unwandered one
  const flat = bedsOf([{ points: places, width: 4, amplitude: 0, scale: 60 }], undefined, say)[0]!;
  const off = Math.max(...b.verts.map((v) => bankAt(flat, v.x, v.z).e + 2));
  assert.ok(off <= 25 + 1e-6 && off > 1, `the wander is ${off} m`);
});

test('a bad value is said, not swallowed', () => {
  const said: string[] = [];
  bedsOf([line(0, 0, 100, 0, { width: Number.NaN })], undefined, (m) => said.push(m));
  assert.ok(said.some((m) => m.includes('width') && m.includes('used')));
  assert.throws(() => bedsOf([line(0, 0, 100, 0, { slope: 'steep' as unknown as number })], undefined, say), /slope/);
});

test('num and metres are the language params (the schema of the pages)', () => {
  const a = num('flow', 'flow (m3/s)', 0, 0, 1000, 1);
  const b = metres('width', 'width (m)', 6, 0.1, 1000, 0.1);
  assert.equal(a.kind, 'num');
  assert.equal(b.length, true);
  assert.equal(a.length, undefined);
});
