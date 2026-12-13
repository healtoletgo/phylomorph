// biome-ignore-all lint/style/noNonNullAssertion: a test indexes what it just built
// The sea (the water lab's stage 2): Terrain's `sea` step (coast.ts and sea.glsl), the coast's side, the beach's profile, the tide, the swell's stretch of the world's edge, the precedence of a course's end,
// the breakwater, and the scenes that use them.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { build } from 'esbuild';
import {
  coastOf,
  RIM_SAMPLES,
  rimMask,
  SEA_DEFAULTS,
  seaCut,
  seaHeight,
  seaward,
  tideAt,
  wetState,
} from '../src/phylomorph/terrain/coast.ts';
import { bedHeight, bedsOf } from '../src/phylomorph/terrain/course.ts';
import { type Step, say as sayStep } from '../src/phylomorph/terrain/language.ts';
import { midOf } from '../src/phylomorph/water/ranges.ts';
import { levelAt, newSea, placeAt, swellOf, WORLD_R } from '../src/phylomorph/water2/scene.ts';
import { defOf, SCENE_DEFS, sceneOf } from '../src/phylomorph/water2/scenes.ts';
import { endKind, inTheSea, isBreakwater, snapPoint } from '../src/phylomorph/water2/shape.ts';

// land.ts imports GLSL as text, so it is bundled the way the page's build does it
const root = new URL('../', import.meta.url);
const built = await build({
  stdin: {
    contents: `export { compile } from ${JSON.stringify(new URL('src/phylomorph/terrain/land.ts', root).pathname)};`,
    resolveDir: root.pathname,
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'es2022',
  loader: { '.glsl': 'text', '.svg': 'text' },
  define: { __BUILT__: '"test"' },
  logLevel: 'silent',
});
const file = join(mkdtempSync(join(tmpdir(), 'sea-test-')), 'land.mjs');
writeFileSync(file, built.outputFiles[0]?.text ?? '');
const { compile } = (await import(file)) as { compile: typeof import('../src/phylomorph/terrain/land.ts').compile };
const say = (what: string) => {
  throw new Error(what);
};
/** a coast along +x through z = 0, ends on the edge */
const across = (own = {}) => newSea([placeAt(-40, 0), placeAt(0, 0), placeAt(40, 0)], own);

test('the sea lies to the right of the coast: the coast along +x has the sea at negative z, and reversed it has it at positive z', () => {
  const c = coastOf(across(), say)!;
  assert.ok(seaward(c.verts, 0, -5) > 0);
  assert.ok(seaward(c.verts, 0, 5) < 0);
  assert.ok(Math.abs(seaward(c.verts, 10, -3) - 3) < 1e-6);
  const back = coastOf(newSea([placeAt(40, 0), placeAt(0, 0), placeAt(-40, 0)]), say)!;
  assert.ok(seaward(back.verts, 0, -5) < 0);
  assert.ok(seaward(back.verts, 0, 5) > 0);
});

test('the beach: no cut on the land, the slope from the coast, a level floor at the depth', () => {
  const c = coastOf(across({ depth: 3, slope: 10 }), say)!;
  assert.equal(seaCut(c, 0, 4), 0);
  assert.equal(seaCut(c, 0, 0.0001) < 0.001, true);
  const tan = Math.tan((10 * Math.PI) / 180);
  assert.ok(Math.abs(seaCut(c, 3, -2) - 2 * tan) < 1e-6, `${seaCut(c, 3, -2)}`);
  assert.ok(Math.abs(seaCut(c, 3, -60) - 3) < 1e-6);
  let last = 0;
  for (let d = 0; d <= 40; d += 0.25) {
    const h = seaCut(c, 0, -d);
    assert.ok(h >= last - 1e-9 && h <= 3 + 1e-9, `not monotonic at ${d}`);
    last = h;
  }
  assert.equal(seaHeight(c, 0, -60), -seaCut(c, 0, -60));
  // a slope or depth that is not a number is said, not guessed
  assert.throws(() => coastOf({ ...across(), slope: Number.NaN }, say), /sea slope/);
});

test('the sea step is in the land language: it compiles to a pass with the coast texture, no notes, and says itself in words', () => {
  const sea = across({ tideRange: 0.8, swellHeight: 0.6 });
  const land = [
    { op: 'flat', level: 1.5 },
    { op: 'union', how: 'sum', softness: 0, with: [[sea]] },
  ] as unknown as Step[];
  const c = compile(land, 50 / 512, 200);
  assert.deepEqual(c.notes, []);
  assert.equal(c.beds.length, 1);
  assert.ok(c.beds[0]!.data[0] === -40 && c.beds[0]!.data.length > 4);
  assert.ok(c.passes.some((p) => (p.beds ?? []).length === 1));
  assert.match(
    sayStep(sea as unknown as Step),
    /^Sea beyond a coast of 3 points, 3 m deep, beaches at 10°, tide 0.8 m in 30 s, swell 0.6 m every 6 s from 0°/,
  );
  // a coast of one place is left out, with a note, and cuts nothing
  const lone = compile(
    [
      { op: 'flat', level: 1.5 },
      { op: 'union', how: 'sum', softness: 0, with: [[{ ...sea, points: [placeAt(1, 1)] }]] },
    ] as unknown as Step[],
    50 / 512,
    200,
  );
  assert.equal(lone.notes.length, 1);
  assert.match(lone.notes[0]!, /at least 2 are needed/);
});

test('the tide rises and falls by its range about the level; the swell is the sea’s', () => {
  assert.equal(tideAt(0, 30, 7), 0);
  assert.ok(Math.abs(tideAt(1, 40, 10) - 0.5) < 1e-9);
  assert.ok(Math.abs(tideAt(1, 40, 30) + 0.5) < 1e-9);
  // a sea of single values (the thumbs together): the tide and the swell are exactly the single-value ones
  const s = sceneOf(defOf('coast')).scene;
  Object.assign(s.sea!, { tideRange: 0.9, tidePeriod: 30, swellHeight: 0.35, swellPeriod: 2.5, swellDirection: 90 });
  assert.ok(Math.abs(levelAt(s, 0) - s.config.sea) < 1e-9);
  assert.ok(levelAt(s, 7.5) > s.config.sea && levelAt(s, 22.5) < s.config.sea);
  assert.deepEqual(swellOf(s), { height: 0.35, period: 2.5, direction: 90 });
  assert.equal(swellOf(sceneOf(defOf('straight')).scene).height, 0);
});

test('the tide wets the beach: a texel that is newly wet starts as still water, and no state goes NaN or spikes', () => {
  assert.deepEqual(wetState(false, true, 5, -3), { now: 0, before: 0 });
  assert.deepEqual(wetState(true, true, 0.1, 0.2), { now: 0.1, before: 0.2 });
  assert.deepEqual(wetState(true, false, 0.1, 0.2), { now: 0.1, before: 0.2 });
  // a row of texels down the beach (the profile of the land), the tide over a period, each dry texel holding a garbage state; the rule is the shader's
  const c = coastOf(across({ depth: 3, slope: 10 }), say)!;
  const level = 0.5;
  const xs = Array.from({ length: 200 }, (_, i) => -i * 0.1);
  const bed = xs.map((z) => 1.5 + seaHeight(c, 0, z));
  const state = xs.map(() => ({ now: 7, before: -7 }));
  let was = bed.map((b) => level - b >= 0.01);
  let newly = 0;
  let worst = 0;
  for (let step = 0; step <= 600; step++) {
    const lv = level + tideAt(0.9, 30, step * 0.1);
    const nowWet = bed.map((b) => lv - b >= 0.01);
    nowWet.forEach((w, i) => {
      if (w && !was[i]) newly++;
      const next = wetState(was[i]!, w, state[i]!.now, state[i]!.before);
      state[i] = { now: Number.isFinite(next.now) ? next.now : Number.NaN, before: next.before };
      if (w && !was[i]) assert.deepEqual(state[i], { now: 0, before: 0 });
      if (w && was[i]) worst = Math.max(worst, Math.abs(state[i]!.now));
      if (!w) state[i] = { now: 7, before: -7 };
    });
    was = nowWet;
  }
  assert.ok(newly > 0, 'the tide wet no texel');
  assert.ok(worst < 7 + 1e-9);
  assert.ok(state.every((x) => Number.isFinite(x.now) && Number.isFinite(x.before)));
});

test('the swell enters only across the sea’s stretch of the world’s edge', () => {
  const c = coastOf(across(), say)!;
  const m = rimMask(c, WORLD_R);
  assert.equal(m.length, 4 * RIM_SAMPLES);
  const edge = (e: number) => [...m.slice(e * RIM_SAMPLES, (e + 1) * RIM_SAMPLES)];
  assert.ok(
    edge(2).every((v) => v === 1),
    'the edge z = -r is all sea',
  );
  assert.ok(
    edge(3).every((v) => v === 0),
    'the edge z = +r is all land',
  );
  assert.equal(edge(0)[10], 1);
  assert.equal(edge(0)[RIM_SAMPLES - 10], 0);
  assert.ok(rimMask(undefined, WORLD_R).every((v) => v === 0));
});

test('the precedence of a course’s end: the world’s edge, then inside the sea, then joined, then open', () => {
  const s = sceneOf(defOf('mouth')).scene;
  const river = s.courses[0]!;
  assert.equal(endKind(s, river, 0), 'edge');
  assert.equal(endKind(s, river, river.points.length - 1), 'outlet');
  assert.equal(endKind(s, river, 1), 'open');
  // an end past the edge is the edge even where the sea is
  const out = { points: [placeAt(0, -5), placeAt(0, -40)], width: 4 };
  s.courses.push(out);
  assert.equal(endKind(s, out, 1), 'edge');
  // the outlet beats a join: a place of another course in the sea
  assert.equal(endKind(s, out, 0), 'outlet');
  // a join on the land
  const arm = {
    points: [
      placeAt(10, 20),
      placeAt(
        river.points[1]!.distance * Math.cos((river.points[1]!.angle * Math.PI) / 180),
        river.points[1]!.distance * Math.sin((river.points[1]!.angle * Math.PI) / 180),
      ),
    ],
    width: 3,
  };
  s.courses.push(arm);
  assert.equal(endKind(s, arm, 1), 'join');
  // dragging: an end dropped in the sea stays where it is, even beside another course's place; on the land it snaps to it
  const at = (p: { distance: number; angle: number }) =>
    [p.distance * Math.cos((p.angle * Math.PI) / 180), p.distance * Math.sin((p.angle * Math.PI) / 180)] as const;
  const [rx, rz] = at(river.points[3]!);
  assert.ok(inTheSea(s, rx, rz));
  const dropped = snapPoint(s, out, 0, rx + 0.3, rz + 0.1);
  assert.ok(Math.hypot(...at(dropped)) > 0 && Math.hypot(at(dropped)[0] - rx - 0.3, at(dropped)[1] - rz - 0.1) < 1e-2);
  // the coast's own ends snap to the edge, its middle places do not snap to anything
  const coast = s.sea!;
  const end = snapPoint(s, coast, 0, -24, 5);
  assert.ok(end.distance > WORLD_R + 5);
});

test('a breakwater raises the land by its height, over its width; a river beside it still cuts', () => {
  const wall = { points: [placeAt(-10, 0), placeAt(0, 0), placeAt(10, 0)], width: 3, depth: -4, slope: 70 };
  assert.ok(isBreakwater(wall));
  const beds = bedsOf([wall], undefined, say);
  assert.ok(Math.abs(bedHeight(beds, 0, 0) - 4) < 1e-6, `${bedHeight(beds, 0, 0)}`);
  assert.ok(Math.abs(bedHeight(beds, 0, 1.4) - 4) < 0.5);
  assert.equal(Math.abs(bedHeight(beds, 0, 12)), 0);
  const river = { points: [placeAt(-10, 20), placeAt(10, 20)], width: 4, depth: 1.5, slope: 40 };
  const both = bedsOf([wall, river], undefined, say);
  assert.ok(bedHeight(both, 0, 20) < -1.4);
  assert.ok(bedHeight(both, 0, 0) > 3.9);
  assert.equal(isBreakwater(river), false);
});

test('the scenes of the sea: the coast’s ends are on the edge, the sea has a swell and a tide, and the land compiles clean', () => {
  const ids = SCENE_DEFS.map((d) => d.id);
  for (const id of ['coast', 'mouth', 'sets']) assert.ok(ids.includes(id), id);
  for (const id of ['coast', 'mouth', 'sets']) {
    const { scene, notes } = sceneOf(defOf(id));
    assert.deepEqual(notes, []);
    const sea = scene.sea!;
    assert.ok(sea, `${id} has no sea`);
    assert.ok(
      sea.points[0]!.distance > WORLD_R && sea.points[sea.points.length - 1]!.distance > WORLD_R,
      `${id}: the coast's ends are not on the edge`,
    );
    assert.ok(midOf(sea.swellHeight) > 0 && midOf(sea.tideRange) > 0);
    const c = compile(scene.config.land, 50 / 512, 200);
    // the water lab's river beds are path beds, retired in Terrain: the compile says so, and says nothing else
    assert.deepEqual(
      c.notes.filter((n: string) => !n.includes('path beds are retired')),
      [],
      id,
    );
  }
  const m = sceneOf(defOf('mouth')).scene;
  assert.equal(endKind(m, m.courses[0]!, m.courses[0]!.points.length - 1), 'outlet');
  assert.ok(SEA_DEFAULTS.depth > 0);
});
