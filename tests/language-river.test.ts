// Round 4 of Landfall: a course with values at its knots, the trench's lowering, a written level against the ground's running minimum, and the estuary scene whole.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DiagError } from '../src/language/diagnostics.ts';
import { evaluate, lookup, type Value } from '../src/language/eval.ts';
import {
  add,
  cone,
  evalField,
  flat,
  lower,
  noise,
  riverLevelAt,
  shapeHash,
  standsWhere,
  trenchOf,
  valueHash,
} from '../src/language/field.ts';
import { world } from '../src/language/read.ts';

const file = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const prelude = file('language/prelude.form');
const read = (src: string, name = 'out'): Value => {
  const o = evaluate(src);
  assert.ok(lookup(o, name), `no member ${name}`);
  return (o as unknown as { cache: Map<string, Value> }).cache.get(name) as Value;
};
const diagOf = (src: string): DiagError['diag'] => {
  try {
    evaluate(src);
  } catch (e) {
    if (e instanceof DiagError) return e.diag;
    throw e;
  }
  assert.fail('expected a diagnostic');
};
const reaches = (levels: (number | undefined)[]) =>
  levels.map((level, i) => ({ x: -300 + 200 * i, z: 0, width: 12, depth: 2, valleyWidth: 80, level }));

test('a course carries the lengths its places write, the same at every place', () => {
  const c = read(
    'object { part out = course([{ where = @E/10m; width = 3m; depth = 1m }, { where = @E/50m; width = 5m; depth = 2m }]) }',
  ) as { knots: number[][]; values: Record<string, number[]> };
  assert.equal(c.knots.length, 2);
  assert.deepEqual(c.values, { depth: [1, 2], width: [3, 5] });
  const plain = read('object { part out = course([@E/10m, @E/50m]) }') as { values: Record<string, number[]> };
  assert.deepEqual(plain.values, {});
  assert.equal(
    diagOf('object { part out = course([{ where = @E/10m; width = 3m }, { where = @E/50m }]) }').code,
    'bad-call',
  );
  assert.equal(diagOf('object { part out = course([{ width = 3m }, { width = 3m }]) }').code, 'type-mismatch');
});

test('a trench with written levels cuts its bed to the level less the depth; it never raises the ground', () => {
  const land = flat(50);
  const t = trenchOf(land, reaches([20, 20, 20]));
  assert.ok(Math.abs(evalField(t, [-100, 0]) - 18) < 1e-9, 'the floor is level minus depth');
  assert.equal(evalField(t, [-100, 200]), 50, 'far from the valley the land is its own');
  const edge = evalField(t, [-100, 6]); // the bed's edge: the water's level
  assert.ok(Math.abs(edge - 20) < 1e-9, String(edge));
  const bank = evalField(t, [-100, 20]);
  assert.ok(bank > 20 && bank < 50);
  // a level above the ground cuts nothing
  assert.equal(evalField(trenchOf(land, reaches([80, 80, 80])), [-100, 0]), 50);
});

test('an omitted level is the ground running minimum down the course', () => {
  // the ground falls along the course, then rises into a hill: the level never climbs back
  const land = add(
    flat(100),
    cone({ x: -300, z: 0, height: -60, radius: 200 }),
    cone({ x: 100, z: 0, height: 80, radius: 250 }),
  );
  const t = trenchOf(land, reaches([undefined, undefined, undefined, undefined]));
  const at = (x: number) => riverLevelAt(t, [x, 0]);
  const ground = (x: number) => evalField(land, [x, 0]);
  const lowestSoFar = (x: number) => Math.min(...[-300, -100, 100, 300].filter((q) => q <= x).map(ground));
  assert.ok(Math.abs(at(-300) - ground(-300)) < 1e-9);
  assert.ok(at(100) <= at(-100) + 1e-9, 'the level does not climb');
  assert.ok(Math.abs(at(100) - lowestSoFar(100)) < 1e-9, `${at(100)} vs ${lowestSoFar(100)}`);
  assert.ok(Math.abs(evalField(t, [100, 0]) - (at(100) - 2)) < 1e-9, 'the bed sits under that level');
  // a written level is honoured where the ground would say otherwise
  const w = trenchOf(land, reaches([95, 95, 95, 95]));
  assert.ok(Math.abs(riverLevelAt(w, [100, 0]) - 95) < 1e-9);
  assert.throws(() => trenchOf(land, reaches([1, undefined, 1])), /write all of them or none/);
});

test('a trench lowers to one program: no pass when the levels are written, a pass over the course when they are the ground', () => {
  const land = add(noise({ scale: 800, amp: 20, octaves: 6, seed: 1 }), cone({ x: 0, z: 0, height: 100, radius: 500 }));
  const written = lower(trenchOf(land, reaches([5, 4, 3])));
  const low = lower(trenchOf(land, reaches([undefined, undefined, undefined])));
  assert.equal(written.passes.length, 0);
  assert.equal(low.passes.length, 1);
  assert.ok(low.passes[0]?.course && low.passes[0].course > 3, 'a texel a sample of the smoothed course');
  assert.match(low.glsl, /uLevel\d+/);
  assert.doesNotMatch(written.glsl, /uLevel\d+/);
  assert.notEqual(
    shapeHash(trenchOf(land, reaches([5, 4, 3]))),
    shapeHash(trenchOf(land, reaches([undefined, undefined, undefined]))),
  );
  // moving a bed (its constants) is a bake and no recompile; a rise in the written level likewise
  const a = trenchOf(land, reaches([5, 4, 3]));
  const b = trenchOf(land, reaches([6, 4, 3]));
  assert.equal(shapeHash(a), shapeHash(b));
  assert.notEqual(valueHash(a), valueHash(b));
  assert.equal(lower(a).glsl, lower(b).glsl);
  // the water's surface is a function of its own
  assert.match(written.glsl, /float F_water/);
  assert.match(lower(land).glsl, /F_water\(vec2 p, float s\) \{ return -1e5; \}/);
});

test('the whole estuary scene: its river is cut into the ground, its views are written, the rocks and the meadow are drawn, the trees too', () => {
  const w = world(file('arising/bellstone-estuary.form'), prelude, 'bellstone-estuary.form');
  assert.equal(w.views.length, 24);
  const v = w.views.find((x) => x.name === 'River valley');
  assert.deepEqual([v?.pan, v?.tilt, v?.fov], [146, -2, 27]);
  assert.ok(w.river, 'the river has a matter');
  let atSea = 0;
  for (const stroke of w.whitewater) {
    if (evalField(w.height, stroke.from) < w.sea) {
      atSea++;
      assert.ok(evalField(w.height, stroke.to) < w.sea, 'the breaker ends at sea');
      continue;
    }
    assert.ok(Number.isFinite(riverLevelAt(w.height, stroke.from)), 'the painted lip starts in the channel');
    assert.ok(Number.isFinite(riverLevelAt(w.height, stroke.to)), 'the painted tail ends in the channel');
  }
  assert.deepEqual([atSea, w.whitewater.length - atSea], [7, 24]);
  assert.deepEqual(w.notDrawn, [], 'no form waits');
  assert.deepEqual([w.plants.length, w.populations.length], [38, 14]);
  const names = new Set(w.plants.map((t) => t.look.name));
  assert.deepEqual([...names].sort(), ['Fern', 'Paper birch', 'Pine', 'Shrub', 'Tree', 'White cedar']);
  const clump = 'stems = 3';
  assert.ok(file('arising/bellstone-estuary.form').includes(clump));
  assert.throws(
    () => world(file('arising/bellstone-estuary.form').replace(clump, 'stems = 2.5'), prelude),
    /“Paper birch”.*each counts 0 to 10000, whole, not 2.5/,
  );
  // a plant is told by the form it is made from: a reed and a shrub both write their stems
  const kinds = new Set(w.populations.flatMap((p) => p.plants.map((t) => t.look.name)));
  assert.deepEqual([...kinds].sort(), ['Paper birch', 'Pine', 'Reed', 'Shrub', 'White cedar']);
  // and a form made from neither a rock nor a plant is neither, whatever it writes
  const reeds = 'of = reed { height = 1.9m; width = 1m }';
  const estuary = file('arising/bellstone-estuary.form');
  assert.ok(estuary.includes(reeds));
  const own = estuary.replace(reeds, 'of = object { input height: Length = 1.9m; input width: Length = 1m }');
  assert.throws(() => world(own, prelude), /a rock, a tree, a flower or another plant/);
  assert.ok(w.rocks.length > 83, 'the rocks it writes and those of the banks');
  assert.ok(w.meadow, 'the meadow is drawn');
  // the meadow stands inland of the coast: its share is positive on the land and none at sea, and the field Landfall
  // draws it from has a shader form
  assert.ok(evalField(w.meadow.where, [0, 0]) > 0, 'the eye stands in the meadow');
  assert.equal(evalField(w.meadow.where, [-300, 0]), 0, 'the sea to the west is not');
  const stands = standsWhere(w.meadow.where);
  assert.ok(evalField(stands, [0, 0]) > 0 && evalField(stands, [-300, 0]) < 0);
  assert.doesNotThrow(() => lower(stands));
  // the ground's bed: the river's water stands at or above the bed everywhere along it, and meets the sea at the mouth
  const low = lower(w.height);
  assert.ok(
    low.passes.some((p) => p.course !== undefined),
    'the running minimum runs on the GPU as a pass over the course',
  );
  assert.match(low.glsl, /F_water\(vec2 p, float s\) \{ return (?!-1e5)/);
});

test('whitewater can be painted independently, with a bend and optional cover', () => {
  const paint = (stroke: string) =>
    world(
      `world {
        seaLevel = 0m
        groundAtEye = 1m
        part ground = object {
          output height: Field = flat(1m)
          input matter: Matter = plain; input soil: Matter = plain; input pebbles: Matter = plain }
        part sky = sky
        part ocean = ocean { level = 0m }
        part foam = whitewater { from = @N/1m; ${stroke} }
      }`,
      prelude,
    );
  const w = paint('to = @N/4m; width = 75cm; bend = -20cm');
  assert.deepEqual(w.whitewater, [{ from: [0, -1], to: [0, -4], width: 0.75, bend: -0.2, cover: 1 }]);
  assert.throws(() => paint('to = @N/1m; width = 1m'), /different endpoints/);
  assert.throws(() => paint('to = @N/4m; width = 1m; cover = 2'), /cover from 0 to 1/);
});
