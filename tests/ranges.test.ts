import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tideAt } from '../src/phylomorph/terrain/coast.ts';
import { generatorsOf, WATER_PRESETS, type WaterItemR } from '../src/phylomorph/water/features.ts';
import {
  checkedRange,
  componentsOf,
  partsOf,
  signalAt,
  signalOf,
  tideLevel,
  tideOf,
} from '../src/phylomorph/water/ranges.ts';
import { addressOf, newScene, readScene, surgeOf, swellOf, worldOf } from '../src/phylomorph/water2/scene.ts';
import { SCENE_DEFS } from '../src/phylomorph/water2/scenes.ts';

/** a value that must be there */
function must<T>(x: T | undefined | null, what: string): T {
  if (x === undefined || x === null) throw new Error(`${what} is missing`);
  return x;
}
const say = (m: string) => {
  throw new Error(m);
};
const sceneOf = (id: string) => {
  const d = SCENE_DEFS.find((x) => x.id === id);
  assert.ok(d, id);
  return newScene(d.parts());
};

test('components are deterministic by seed and stay within their range', () => {
  const a = componentsOf([2, 3.4], 5, 'period');
  assert.deepEqual(a, componentsOf([2, 3.4], 5, 'period'));
  assert.notDeepEqual(a, componentsOf([2, 3.4], 6, 'period'));
  assert.equal(a.length, 6);
  for (const v of a) assert.ok(v >= 2 && v <= 3.4, String(v));
  const p = partsOf({ period: [2, 3], direction: [60, 120] }, 1);
  assert.equal(p.n, 6);
  for (const v of p.of['direction'] as number[]) assert.ok(v >= 60 && v <= 120);
  for (const ph of p.phase) assert.ok(ph >= 0 && ph < 2 * Math.PI);
});

test('a range collapsed to one value is one component of phase 0: the single-value behaviour exactly', () => {
  for (const r of [2.5, [2.5, 2.5] as const]) {
    const p = partsOf({ period: r }, 3);
    assert.deepEqual([p.n, p.phase, p.weight, p.of['period']], [1, [0], 1, [2.5]]);
  }
  const t = tideOf(0.9, 30, 7);
  for (const x of [0, 7.5, 22.5, 41]) assert.equal(tideLevel(t, x), tideAt(0.9, 30, x));
  assert.equal(signalOf([1, 1], 0, 'h'), undefined);
  assert.equal(signalAt(undefined, 0.4, 12), 0.4);
  const item = WATER_PRESETS.point.make(1, 0) as WaterItemR;
  const g = must(generatorsOf([item]).waves[0], 'the wave');
  assert.equal(g.parts, undefined);
  assert.equal(g.heightSignal, undefined);
  assert.equal(g.period, 0.9);
  assert.equal(g.height, 0.035);
});

test('a ranged wavemaker is drawn into components, and its height wanders within its thumbs, smoothly', () => {
  const item = { ...WATER_PRESETS.point.make(1, 0), period: [0.7, 1.1], height: [0.02, 0.05] } as WaterItemR;
  const g = must(generatorsOf([item]).waves[0], 'the wave');
  assert.equal(g.parts?.period.length, 6);
  const sig = must(g.heightSignal, 'its height signal');
  let prev = signalAt(sig, 0, 0);
  for (let t = 0.03; t < 300; t += 0.03) {
    const h = signalAt(sig, 0, t);
    assert.ok(h >= 0.02 && h <= 0.05, String(h));
    assert.ok(Math.abs(h - prev) < 0.001, `jump at ${t}`);
    prev = h;
  }
});

test('a range with its thumbs the wrong way round is said, and the other way round is used', () => {
  const said: string[] = [];
  assert.deepEqual(
    checkedRange([3, 1], 'the period', 2, (m) => said.push(m)),
    [1, 3],
  );
  assert.match(said[0] ?? '', /the period is the range 3 to 1.*used 1 to 3/);
  assert.equal(
    checkedRange('x', 'the height', 0.5, (m) => said.push(m)),
    0.5,
  );
  assert.match(said[1] ?? '', /not a number or a range: used 0.5/);
  assert.throws(
    () => generatorsOf([{ ...WATER_PRESETS.point.make(1, 0), period: [2, 1] } as WaterItemR]),
    /low above its high/,
  );
});

test('the swell of a ranged sea is components inside its ranges; a course flow that is a range surges inside its thumbs', () => {
  const { scene } = sceneOf('sets');
  const sw = swellOf(scene, say);
  assert.equal(sw.parts?.period.length, 6);
  for (const d of must(sw.parts, 'its parts').direction) assert.ok(d >= 60 && d <= 120);
  for (const p of must(sw.parts, 'its parts').period) assert.ok(p >= 2 && p <= 3.4);
  assert.ok(sw.heightSignal);
  const river = sceneOf('straight').scene;
  const surge = must(surgeOf(river.courses, say), 'the surge');
  assert.ok(surge);
  for (let t = 0; t < 200; t += 1) {
    const g = surge(t);
    assert.ok(g >= 0.8 - 1e-9 && g <= 1.2 + 1e-9, String(g));
  }
  assert.equal(surgeOf([{ points: [], flow: 3 }], say), undefined);
});

test('the address: a range round trips as a range, a single value as a single value', () => {
  for (const id of ['sets', 'straight', 'coast']) {
    const { scene } = sceneOf(id);
    const back = readScene(addressOf(scene), () => scene);
    assert.deepEqual(back.notes, [], id);
    assert.deepEqual(back.scene.water, scene.water, id);
    assert.deepEqual(back.scene.sea, scene.sea, id);
    assert.deepEqual(back.scene.courses, scene.courses, id);
  }
  const { scene } = sceneOf('coast');
  Object.assign(must(scene.sea, 'the sea'), { swellHeight: 0.4, swellDirection: [80, 100] });
  const text = decodeURIComponent(addressOf(scene));
  assert.match(text, /"swellHeight":0.4,/);
  assert.match(text, /"swellDirection":\[80,100\]/);
  assert.ok(worldOf(scene, say).tide);
});

test('every scene builds a world without a note', () => {
  for (const d of SCENE_DEFS) {
    const { scene } = newScene(d.parts());
    const notes: string[] = [];
    worldOf(scene, (m) => notes.push(m));
    assert.deepEqual(notes, [], d.id);
  }
});
