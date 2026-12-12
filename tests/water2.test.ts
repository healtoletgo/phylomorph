// biome-ignore-all lint/style/noNonNullAssertion: a test indexes what it just built
// The water lab at /water2/: the address is the scene (it round-trips, and an address that is not a scene opens the default with one note), and every scene of the picker is valid.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bedsOf, xzOf } from '../src/phylomorph/terrain/course.ts';
import { KEYS } from '../src/phylomorph/water/features.ts';
import { addressOf, flowEnds, readScene, WORLD_R } from '../src/phylomorph/water2/scene.ts';
import { DEFAULT_SCENE, defOf, SCENE_DEFS, sceneOf } from '../src/phylomorph/water2/scenes.ts';
import { courseThing, snapPoint } from '../src/phylomorph/water2/shape.ts';

const fallback = () => sceneOf(defOf(DEFAULT_SCENE)).scene;
const say = (what: string) => {
  throw new Error(what);
};

test('the scenes of the picker: the five asked for are there, each with its own id', () => {
  const ids = SCENE_DEFS.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ['straight', 'confluence', 'bend', 'pool', 'harbour']) assert.ok(ids.includes(id), id);
  assert.ok(SCENE_DEFS.length >= 8);
});

for (const def of SCENE_DEFS) {
  test(`scene ${def.id}: valid courses and features, flow in equals flow out`, () => {
    const { scene, notes } = sceneOf(def);
    assert.deepEqual(notes, []);
    assert.ok(scene.courses.length >= 1 && scene.courses.length <= 8);
    bedsOf(scene.courses, undefined, say); // says (throws) on a value that is not a number
    for (const w of scene.water) {
      assert.ok(
        Object.keys(w).every((k) => KEYS[w.kind].includes(k)),
        `${w.kind} holds a number it does not have`,
      );
      assert.ok(w.distance < WORLD_R, `${w.kind} stands outside the world`);
    }
    const ends = flowEnds(scene.courses, say);
    const net = ends.reduce((a, e) => a + e.q, 0);
    assert.ok(Math.abs(net) < 1e-9, `the flow does not balance: ${net}`);
    assert.ok(def.view.dist > 5 && def.view.pitch > 5 && def.view.pitch < 89);
  });
  test(`scene ${def.id}: its address reads back as the same scene`, () => {
    const { scene } = sceneOf(def);
    const back = readScene(addressOf(scene), fallback);
    assert.deepEqual(back.notes, []);
    assert.deepEqual(back.scene.courses, scene.courses);
    assert.deepEqual(back.scene.water, scene.water);
    assert.deepEqual(back.scene.swell, scene.swell);
    assert.equal(back.scene.mirror, scene.mirror);
    assert.equal(back.scene.config.sea, scene.config.sea);
    // and the address of what was read is the address it was read from
    assert.equal(addressOf(back.scene), addressOf(scene));
  });
}

test('the confluence joins its three courses; the harbour joins its mouth to its basin', () => {
  const y = sceneOf(defOf('confluence')).scene;
  const beds = bedsOf(y.courses, undefined, say);
  assert.equal(beds[2]!.joined, 0b011);
  const h = sceneOf(defOf('harbour')).scene;
  assert.equal(bedsOf(h.courses, undefined, say)[0]!.joined, 0b10);
});

test('an address that is not a scene opens the default, with one note', () => {
  const q = (v: unknown) => `#c=${encodeURIComponent(JSON.stringify(v))}`;
  const def = addressOf(fallback());
  const cases: [string, string][] = [
    ['no address', ''],
    [
      'an old basin (the first water lab)',
      q({
        version: 9,
        land: [
          { op: 'flat', level: 0 },
          { op: 'carve', depth: 1, with: [[]] },
        ],
        sea: 0.5,
      }),
    ],
    ['not JSON', '#c=%7Bnope'],
    [
      'an unknown water kind',
      q({ version: 9, land: [{ op: 'flat', level: 1.5 }], water: [{ kind: 'eddy', distance: 1, angle: 1 }] }),
    ],
    [
      'a water property the kind does not have',
      q({
        version: 9,
        land: [{ op: 'flat', level: 1.5 }],
        water: [{ kind: 'calm', distance: 1, angle: 1, period: 3 }],
      }),
    ],
    [
      'a course that is not a bed',
      q({
        version: 9,
        land: [
          { op: 'flat', level: 1.5 },
          {
            op: 'union',
            how: 'sum',
            softness: 0,
            with: [[{ op: 'path', points: [{ points: [{ distance: 1, angle: 0 }], radius: 3 }] }]],
          },
        ],
      }),
    ],
  ];
  for (const [what, hash] of cases) {
    const r = readScene(hash, fallback);
    assert.equal(addressOf(r.scene), def, `${what}: not the default scene`);
    assert.equal(r.notes.length, what === 'no address' ? 0 : 1, `${what}: ${JSON.stringify(r.notes)}`);
  }
});

test('a scene with no course is a ground and nothing else, and reads back', () => {
  const s = sceneOf(defOf('pool')).scene;
  s.courses.length = 0;
  s.config = { ...s.config, land: [{ op: 'flat', level: 1.5 } as never] };
  const r = readScene(addressOf(s), fallback);
  assert.deepEqual(r.notes, []);
  assert.equal(r.scene.courses.length, 0);
});

test('an end dragged to the edge of the world runs off it; an end dropped on a place of another course is that place', () => {
  const s = sceneOf(defOf('confluence')).scene;
  const arm = s.courses[0]!;
  const off = snapPoint(s, arm, 0, -24.5, -5);
  assert.ok(off.distance > WORLD_R + 5);
  const trunkFirst = s.courses[2]!.points[0]!;
  const joined = snapPoint(s, arm, 2, 0.4, 0.3);
  assert.deepEqual(joined, trunkFirst);
  // a place in the middle of a course is not an end: it does not run off the world
  const mid = snapPoint(s, arm, 1, -24.5, -5);
  assert.ok(mid.distance < WORLD_R + 1);
});

test('dragging a place that other courses end at takes their ends with it; the outline is the bed polyline', () => {
  const s = sceneOf(defOf('confluence')).scene;
  const t = courseThing(s, s.courses[2]!, 'Course 3');
  const first = t.grips()[0]!;
  first.drag(2, 1);
  const moved = xzOf(s.courses[2]!.points[0]!);
  for (const k of [0, 1]) {
    const tip = xzOf(s.courses[k]!.points.at(-1)!);
    assert.ok(Math.hypot(tip[0] - moved[0], tip[1] - moved[1]) < 0.01, `arm ${k} stayed behind`);
  }
  assert.ok(t.edges().length === 2 && t.edges()[0]!.length > 10);
});
