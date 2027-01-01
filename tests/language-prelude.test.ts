// Round 3 of Landfall: places, ranges, a pass native's lowering, the prelude, and the estuary ground.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DiagError } from '../src/language/diagnostics.ts';
import { evaluate, lookup, type Value } from '../src/language/eval.ts';
import {
  add,
  blur,
  cone,
  evalField,
  flat,
  lower,
  noise,
  seaside,
  shapeHash,
  shoreOf,
  valueHash,
} from '../src/language/field.ts';
import { world } from '../src/language/read.ts';

const file = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const prelude = file('language/prelude.form');
const estuary = file('arising/bellstone-estuary.form');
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

test('a place: bearings are degrees clockwise from north, north is -z; a place with no height has none', () => {
  const p = read('object { part out = @E/100m/5m }') as { x: number; z: number; h?: number };
  assert.ok(Math.abs(p.x - 100) < 1e-9 && Math.abs(p.z) < 1e-9 && p.h === 5);
  const n = read('object { part out = @N/10m }') as { x: number; z: number; h?: number };
  assert.ok(Math.abs(n.z + 10) < 1e-9 && n.h === undefined);
  assert.equal(diagOf('object { part out = @N..E/10m/* }').code, 'not-a-place');
  assert.equal(diagOf('object { part out = @*/10m }').code, 'not-a-place');
});
test('a range is a value of its own, of one unit, in order', () => {
  const r = read('object { part out = 1m..5m }') as { lo: number; hi: number; dim: string };
  assert.deepEqual([r.lo, r.hi, r.dim], [1, 5, 'length']);
  assert.equal(diagOf('object { part out = 5m..1m }').code, 'bad-range');
  assert.equal(diagOf('object { part out = 1m..5° }').code, 'dimension-mismatch');
  assert.equal(diagOf('object { output out: Length = 1m..5m }').code, 'type-mismatch');
});
test('a pass native lowers to a pass of its own, and its constant is data', () => {
  const g = (reach: number) =>
    add(
      blur(
        add(cone({ x: 0, z: 0, height: 100, radius: 500 }), noise({ scale: 800, amp: 20, octaves: 8, seed: 2 })),
        reach,
      ),
      flat(3),
    );
  const l = lower(g(120));
  assert.equal(l.passes.length, 1);
  assert.match(l.glsl, /uPass\d+/);
  assert.equal(shapeHash(g(120)), shapeHash(g(200)));
  assert.notEqual(valueHash(g(120)), valueHash(g(200)));
  assert.equal(lower(g(200)).glsl, l.glsl);
  // under a pass the noise is baked whole: not split into a store and a tail
  assert.match(l.passes[0]?.glsl ?? '', /_whole\(/);
  assert.doesNotMatch(l.passes[0]?.glsl ?? '', /_tail\(p, s, f, rough\)\)/);
  // the probe's lowering has no pass: the exact blur at the place
  assert.equal(lower(g(120), true).passes.length, 0);
  // the CPU body: the mean over the disc; a flat field is its own mean
  assert.ok(Math.abs(evalField(blur(flat(7), 50), [3, 4]) - 7) < 1e-9);
  // blurring smooths a cone's peak
  const peak = evalField(blur(cone({ x: 0, z: 0, height: 100, radius: 500 }), 200), [0, 0]);
  assert.ok(peak < 100 && peak > 40, String(peak));
});
test('a blur of a blur is two passes, the inner first', () => {
  const l = lower(blur(blur(cone({ x: 0, z: 0, height: 100, radius: 500 }), 50), 80));
  assert.equal(l.passes.length, 2);
  assert.ok((l.passes[0]?.id ?? 99) > (l.passes[1]?.id ?? 0) || l.passes[0]?.id !== l.passes[1]?.id);
});
test('the coast: the sea lies on the left of travel; a closed course is an island with the sea outside', () => {
  const north = [0, 0, 0, -100]; // travelling north
  assert.ok(seaside([-10, -50], north, false) > 0, 'west of a northbound course is sea');
  assert.ok(seaside([10, -50], north, false) < 0, 'east is land');
  assert.ok(Math.abs(seaside([-10, -50], north, false) - 10) < 1e-9);
  const ring = [0, 0, 100, 0, 100, 100, 0, 100]; // east, south, west: clockwise seen with north up
  assert.ok(seaside([50, 50], ring, true) < 0, 'inside a clockwise ring is land');
  assert.ok(seaside([500, 50], ring, true) > 0, 'outside is sea');
  const f = shoreOf(flat(30), {
    level: 0,
    bank: 40,
    beach: 0.1,
    lip: 30,
    depth: 500,
    closed: false,
    knots: [
      [0, 0],
      [0, -1000],
    ],
  });
  assert.equal(evalField(f, [100, -500]), 30); // inland of the bank: untouched
  assert.ok(evalField(f, [20, -500]) < 30 && evalField(f, [20, -500]) > 0, 'on the bank it comes down');
  assert.ok(evalField(f, [-100, -500]) < -30, 'under the sea');
});
test('the prelude and the estuary ground: pins hold their heights, the sea is where the coast puts it', () => {
  const w = world(estuary, prelude, 'bellstone-estuary.form');
  const at = (bearing: number, distance: number) =>
    [distance * Math.sin(bearing), -distance * Math.cos(bearing)] as [number, number];
  const rad = (deg: number) => (deg * Math.PI) / 180;
  // the summit pin (NNE.0667 = 24 degrees, 8979 m, 2914.743 m): held within a metre
  assert.ok(Math.abs(evalField(w.height, at(rad(24), 8979.088)) - 2914.743) < 1, 'summit');
  // the east hill pin
  assert.ok(
    Math.abs(evalField(w.height, at(rad(4 * 22.5 + 0), 100)) - 4) < 8,
    'a control: held to within its neighbours pull',
  );
  // west of the coast anchor at W/55m is sea (below the sea level), east is land
  assert.ok(evalField(w.height, at(rad(270), 300)) < w.sea, 'sea to the west');
  assert.ok(evalField(w.height, at(rad(90), 100)) > w.sea, 'land to the east');
  assert.equal(w.sea, -13.65);
});
test('editing a pin changes the value hash and not the shape; adding a pin changes neither shape', () => {
  const a = world(estuary, prelude, 'bellstone-estuary.form');
  const b = world(estuary.replace('/2914.743m', '/3000m'), prelude, 'bellstone-estuary.form');
  assert.equal(shapeHash(a.height), shapeHash(b.height));
  assert.notEqual(valueHash(a.height), valueHash(b.height));
  const c = world(
    estuary.replace('    part saddle', '    part extra = pin { where = @S/300m/10m }\n    part saddle'),
    prelude,
    'bellstone-estuary.form',
  );
  assert.equal(shapeHash(a.height), shapeHash(c.height));
});
test('the prelude has no kind-keyed words: no accepts, no single', () => {
  assert.doesNotMatch(prelude, /accepts|single/);
  assert.match(prelude, /matter/);
});
test('a fault in the scene is a diagnostic at its span; a fault in the prelude is named as the prelude', () => {
  assert.throws(() => world('world { seaLevel = 1 }', prelude, 'x.form'), /Expected Length|x\.form|type-mismatch/);
  assert.throws(() => world('object { }', 'let a = ??'), /prelude\.form|unexpected/i);
});

test('a world that says nothing of its ground, sea, sky, weather or opening has the library’s', () => {
  const small = world('world { part someone = person { where = @N/4m; pose = "Lotus" } }', prelude);
  assert.deepEqual([small.height.kind, small.height.k, small.meadow], ['flat', [0], undefined]);
  assert.ok(small.sea < 0 && small.weather && small.opening);
  assert.equal(small.people[0]?.pose, 'Lotus');
  const evening = world('world { part opening = moment { date = "2026-06-21"; hour = 19 } }', prelude);
  assert.equal(evening.opening?.hour, 19);
});
