// Round 1 of Landfall (meta/design/landfall-next.md): the two hashes, the lowering, the caches.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Cache } from '../src/landfall/cache.ts';
import {
  add,
  band,
  cone,
  curve,
  evalField,
  FieldError,
  hash3,
  lower,
  noise,
  pin,
  shapeHash,
  valueHash,
} from '../src/landfall/field.ts';

const ground = (amp: number, peak: number) =>
  add(noise({ scale: 5000, amp, octaves: 12, seed: 3 }), cone({ x: 100, z: 0, height: peak, radius: 900 }));

test('changing a constant keeps the shape hash and changes the value hash and the constants', () => {
  const a = ground(60, 900);
  const b = ground(80, 900);
  assert.equal(shapeHash(a), shapeHash(b));
  assert.notEqual(valueHash(a), valueHash(b));
  assert.equal(valueHash(a), valueHash(ground(60, 900)));
  assert.equal(lower(a).glsl, lower(b).glsl); // one program serves both
  assert.notDeepEqual(lower(a).constants, lower(b).constants);
});
test('adding a term of a native already there changes the value and not the shape (a pin is data)', () => {
  const more = add(ground(60, 900), cone({ x: 0, z: 0, height: 1, radius: 1 }));
  assert.equal(shapeHash(ground(60, 900)), shapeHash(more));
  assert.notEqual(valueHash(ground(60, 900)), valueHash(more));
  assert.equal(lower(more).glsl, lower(ground(60, 900)).glsl);
  assert.equal(lower(more).constants.length, lower(ground(60, 900)).constants.length + 4);
});
test('a field of another native is a new shape', () => {
  assert.notEqual(shapeHash(ground(60, 900)), shapeHash(cone({ x: 0, z: 0, height: 1, radius: 1 })));
});
test('the sum is packed: terms add in any order and nested sums flatten', () => {
  const c = (x: number) => cone({ x, z: 0, height: 10, radius: 100 });
  assert.equal(evalField(add(c(0), add(c(50), c(90))), [40, 0]), evalField(add(c(90), c(50), c(0)), [40, 0]));
  assert.equal(shapeHash(add(c(0), c(1))), shapeHash(c(2)));
});
test('the program cache hits and the bake cache misses when a constant changes', () => {
  const programs = new Cache<string>('programs', 8, () => {});
  const bakes = new Cache<string>('bakes', 8, () => {});
  for (const amp of [60, 80, 60]) {
    const l = lower(ground(amp, 900));
    programs.get(l.shape, () => 'program');
    bakes.get(l.value, () => 'store');
  }
  assert.deepEqual([programs.misses, programs.hits], [1, 2]); // compiled once
  assert.deepEqual([bakes.misses, bakes.hits], [2, 1]); // baked twice; the third is the first again
});
test('the cache drops the least recently used', () => {
  const dropped: number[] = [];
  const c = new Cache<number>('c', 2, (v) => dropped.push(v));
  c.get('a', () => 1);
  c.get('b', () => 2);
  c.get('a', () => 9);
  c.get('c', () => 3);
  assert.deepEqual(dropped, [2]);
});
test('the integer hash is deterministic and band() reads it at lattice points (the GLSL uint hash must give the same bits)', () => {
  assert.equal(hash3(1, 2, 3), hash3(1, 2, 3));
  assert.notEqual(hash3(1, 2, 3), hash3(3, 2, 1));
  assert.equal(band(3, 4, 7), (hash3(3, 4, 7) >>> 8) / 8388608 - 1);
  assert.ok(Math.abs(band(0.5, 0.5, 7)) <= 1);
});
test('the CPU body: a cone peaks at its centre and is zero past its radius', () => {
  const c = cone({ x: 10, z: 20, height: 50, radius: 100 });
  assert.equal(evalField(c, [10, 20]), 50);
  assert.equal(evalField(c, [200, 20]), 0);
  assert.equal(evalField(add(c, c), [10, 20]), 100);
});
test('invalid arguments are errors by name', () => {
  assert.throws(() => noise({ scale: 0, amp: 1, octaves: 4, seed: 1 }), FieldError);
  assert.throws(() => noise({ scale: 10, amp: Number.NaN, octaves: 4, seed: 1 }), /amp/);
  assert.throws(() => add(), /at least one/);
});
test('lowering reads every constant once, in order, through K(i)', () => {
  const l = lower(ground(60, 900));
  assert.equal(l.constants.length, 10); // each native: its term count, then its terms
  assert.deepEqual([...l.constants.slice(0, 5)], [1, 5000, 60, 12, 3]);
  assert.match(l.glsl, /float F_store\(vec2 p, float s\)/);
  assert.match(l.glsl, /float F_tail\(vec2 p, float s, float f, inout float rough\)/);
});

test('a longer sum moves the constants after it, so it is another program; a moved pin is the same one', () => {
  // (the shape hash is the same for both: keyed by it, the page kept a program that read the wrong numbers)
  const land = (...h: number[]) => {
    const pins = h.map((height, i) => ({ x: 500 * i, z: 0, height, radius: 200 }));
    const held = pin(noise({ scale: 300, amp: 20, octaves: 4, seed: 1 }), pins);
    return lower(curve(held, { power: 1.1, contrast: 1.1, height: 100 }));
  };
  assert.equal(land(10, 20).shape, land(10, 30).shape);
  assert.notEqual(land(10, 20).shape, land(10, 20, 30).shape);
});
