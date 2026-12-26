// biome-ignore-all lint/style/noNonNullAssertion: a test indexes what it just built
// Stage 3: the flow is set only where water enters and carried down; the current's solver gives the same field warm as from rest; the scenes show the flow.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BedCourse as Course } from '../src/phylomorph/terrain/course.ts';
import { currentOf } from '../src/phylomorph/water/current.ts';
import { DOMAIN, GRID } from '../src/phylomorph/water/glsl.ts';
import { carriedOf, flowEnds, placeAt } from '../src/phylomorph/water2/scene.ts';
import { defOf, sceneOf } from '../src/phylomorph/water2/scenes.ts';

const say = (what: string) => {
  throw new Error(what);
};
const coursesOf = (id: string) => sceneOf(defOf(id)).scene.courses;
/** a course through places (x, z), for the cases no scene of the picker shows */
const course = (places: [number, number][], rest: Omit<Course, 'points'>): Course => ({
  points: places.map(([x, z]) => placeAt(x, z)),
  ...rest,
});

test('two springs add their flow, the river below carries the sum, and it leaves at the world edge', () => {
  const c = [
    course(
      [
        [-18, -13],
        [-12, -9],
        [-4, 0],
      ],
      { width: 4, depth: 1.2, flow: 3 },
    ),
    course(
      [
        [-18, 13],
        [-12, 9],
        [-4, 0],
      ],
      { width: 4, depth: 1.2, flow: 5 },
    ),
    course(
      [
        [-4, 0],
        [14, 0],
        [40, 0],
      ],
      { width: [6, 8], depth: 1.5 },
    ),
  ];
  assert.deepEqual(carriedOf(c, say), [3, 5, 8]);
  const ends = flowEnds(c, say);
  assert.deepEqual(
    ends.map((e) => e.q).sort((a, b) => a - b),
    [-8, 3, 5],
  );
});

test('a delta: the inflow is the main course only, and the three arms carry a third each; the Y sums', () => {
  const arm = { width: [4, 2.5] as [number, number], depth: [1.5, 1] as [number, number] };
  const c = [
    course(
      [
        [-40, 0],
        [-24, 0],
        [-8, 0],
      ],
      { width: 7, depth: 1.5, flow: 9 },
    ),
    course(
      [
        [-8, 0],
        [6, -9],
        [22, -19],
        [40, -28],
      ],
      arm,
    ),
    course(
      [
        [-8, 0],
        [12, 0],
        [40, 0],
      ],
      arm,
    ),
    course(
      [
        [-8, 0],
        [6, 9],
        [22, 19],
        [40, 28],
      ],
      arm,
    ),
  ];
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
  const breakwater = (places: [number, number][]) => course(places, { width: 3, depth: -4, slope: 70 });
  const c = [
    breakwater([
      [-14, 8],
      [-13, -4],
      [-6, -15],
    ]),
    breakwater([
      [14, 8],
      [13, -4],
      [6, -15],
    ]),
  ];
  assert.deepEqual(flowEnds(c, say), []);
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
