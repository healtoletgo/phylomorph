// biome-ignore-all lint/style/noNonNullAssertion: a test indexes what it just built
// Stage 3: the flow is set only where water enters and carried down; the current's solver gives the same field warm as from rest; the scenes show the flow.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { currentOf } from '../src/phylomorph/water/current.ts';
import { DOMAIN, GRID } from '../src/phylomorph/water/glsl.ts';
import { carriedOf, flowEnds } from '../src/phylomorph/water2/scene.ts';
import { defOf, sceneOf } from '../src/phylomorph/water2/scenes.ts';

const say = (what: string) => {
  throw new Error(what);
};
const coursesOf = (id: string) => sceneOf(defOf(id)).scene.courses;

test('Two springs: the two springs add their flow, the river below carries the sum, and it leaves at the world edge', () => {
  const c = coursesOf('springs');
  assert.deepEqual(carriedOf(c, say), [3, 5, 8]);
  const ends = flowEnds(c, say);
  assert.deepEqual(
    ends.map((e) => e.q).sort((a, b) => a - b),
    [-8, 3, 5],
  );
});

test('Delta: the inflow is the main course only, and the three arms carry a third each; the Y sums', () => {
  const c = coursesOf('delta');
  const carried = carriedOf(c, say);
  assert.equal(carried[0], 9);
  assert.ok(
    carried.slice(1).every((q) => Math.abs(q - 3) < 1e-9),
    `arms ${carried}`,
  );
  const out = flowEnds(c, say).filter((e) => e.q < 0);
  assert.equal(out.length, 3);
  assert.ok(Math.abs(out.reduce((a, e) => a + e.q, 0) + 9) < 1e-9);
});

test('River mouth: the river leaves at its last end, inside the world, in the sea', () => {
  const c = coursesOf('mouth');
  assert.deepEqual(carriedOf(c, say), [5]);
  const sink = flowEnds(c, say).find((e) => e.q < 0)!;
  assert.equal(sink.q, -5);
  assert.ok(Math.hypot(...sink.at) < 25);
});

test('breakwaters add no flow and carry none', () => {
  assert.deepEqual(flowEnds(coursesOf('harbour'), say), []);
});

test('the current started warm settles to the same field as from rest, in far fewer sweeps', () => {
  const bed = new Float32Array(GRID * GRID * 4);
  for (let j = 0; j < GRID; j++)
    for (let i = 0; i < GRID; i++) bed[(j * GRID + i) * 4] = Math.abs((j / GRID) * DOMAIN - DOMAIN / 2) < 4 ? -1 : 1.5;
  const world = { sea: 0.5, flow: 6, courses: [], vortices: [], ends: flowEnds(coursesOf('straight'), say) };
  const cold = currentOf(bed, world);
  assert.ok(cold.phi && cold.on);
  const warm = currentOf(bed, world, cold.phi);
  let worst = 0;
  for (let k = 0; k < cold.data.length; k++)
    worst = Math.max(worst, Math.abs((cold.data[k] as number) - (warm.data[k] as number)));
  assert.ok(worst < 0.01, `fields differ by ${worst} m/s`);
  const sweeps = (n: string[]) => Number(/\((\d+) sweeps\)/.exec(n.join(' '))?.[1]);
  assert.ok(sweeps(warm.notes) < sweeps(cold.notes) / 4, `${sweeps(warm.notes)} vs ${sweeps(cold.notes)} sweeps`);
});
