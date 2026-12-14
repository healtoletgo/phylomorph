// Round 2 of Landfall next: the kernel evaluator (src/landfall/form/eval.ts): objects with late-bound self, extend, omit, functions,
// application, and the checker's errors at spans.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { evalField, shapeHash, valueHash } from '../src/landfall/field.ts';
import { DiagError } from '../src/landfall/form/diagnostics.ts';
import { evaluate, groundOf, lookup, type Value } from '../src/landfall/form/eval.ts';

const source = readFileSync(new URL('../src/landfall/scenes/round2.form', import.meta.url), 'utf8');
const world = (src: string, s: { hillAmp: number; hillScale: number; peak: number }) => {
  const n = (v: number) => ({ v, dim: 'length' as const });
  return groundOf(evaluate(src, { hillAmp: n(s.hillAmp), hillScale: n(s.hillScale), peak: n(s.peak) }));
};
const read = (src: string, name = 'out'): Value => {
  const o = evaluate(src);
  // a scene's member by name, through the public lookup + a one-field world
  const m = lookup(o, name);
  assert.ok(m, `no member ${name}`);
  return (o as unknown as { cache: Map<string, Value> }).cache.get(name) as Value;
};
const num = (v: Value): number => {
  assert.equal(v.t, 'num');
  return (v as { v: number }).v;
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

test('an object: inputs, outputs and lets; a let is local', () => {
  const src = 'object { input a: Number = 2\n let b = a * 10\n output out: Number = b + 1 }';
  assert.equal(num(read(src)), 21);
  assert.equal(
    diagOf('let o = object { let x = 1\n output y: Number = x }\n object { part p = o.x }').code,
    'no-member',
  );
});
test('self is late-bound: an extension changes what the base reads', () => {
  const src = `let base = object { input a: Number = 2
    output out: Number = a * 10 }
  base { a = 5 }`;
  assert.equal(num(read(src)), 50);
  // and through self by name, in a part
  const nested = `let base = object { input a: Number = 1
    output twice: Number = a + self.a }
  base { a = 4 }`;
  assert.equal(num(read(nested, 'twice')), 8);
});
test('extend adds members and overrides may read self', () => {
  const src =
    'let b = object { input a: Number = 3 }\n b { input c: Number = 4\n a = c + 1\n output out: Number = a * c }';
  assert.equal(num(read(src)), 20);
});
test('omit drops an inherited member; reading it is an error at the read', () => {
  const src = 'let b = object { part x = 1\n output out: Number = 2 }\n b { omit x }';
  assert.equal(num(read(src)), 2);
  assert.equal(diagOf('let b = object { part x = 1 }\n b { omit y }').code, 'omit-unknown');
  assert.equal(diagOf('let b = object { part x = 1 }\n object { part z = (b { omit x }).x }').code, 'no-member');
});
test('functions and application: lambdas close over their scope, objects hold them, partial use works', () => {
  const src = `let twice = f => x => f(f(x))
  let inc = n => n + 1
  object { output out: Number = twice(inc)(5)
    part sq = (a, b) => a * b }`;
  assert.equal(num(read(src)), 7);
  assert.equal(diagOf('object { output out: Number = (a => a)(1, 2) }').code, 'bad-call');
});
test('a record is an object, and extends like one', () => {
  const src = 'let r = { w = 3; h = 4 }\n object { output out: Number = (r { h = 10 }).w * (r { h = 10 }).h }';
  assert.equal(num(read(src)), 30);
});
test('inputs: required, typed, and settable only if inputs', () => {
  assert.equal(diagOf('object { input a: Length\n output out: Length = a }').code, 'unbound-input');
  assert.equal(diagOf('object { input a: Length = 5 }').code, 'type-mismatch');
  assert.equal(diagOf('object { output a: Number = 1 } { a = 2 }').code, 'output-override');
  assert.equal(diagOf('object { input a: Number = 1 } { b = 2 }').code, 'unknown-input');
  assert.equal(diagOf('object { output a: Number = b\n output b: Number = a }').code, 'cycle');
  assert.equal(diagOf('object { output a: Number = 1m + 1 }').code, 'dimension-mismatch');
});
test('fields: natives build a DAG and + adds fields', () => {
  const src =
    'object { output height: Field = noise(1000m, 10m, 4, 1) + cone(0m, 0m, 50m, 100m) + cone(10m, 0m, 5m, 100m) }';
  const f = groundOf(evaluate(src));
  assert.equal(f.kind, 'add');
  assert.equal(f.kids.length, 2); // noise, and the cones packed
  assert.ok(Math.abs(evalField(f, [0, 0]) - evalField(f, [0, 0])) === 0);
});
test('a non-lowerable field expression is an error at its span, by name', () => {
  const src = 'object { output height: Field = noise(1000m, 10m, 4, 1) * cone(0m, 0m, 50m, 100m) }';
  const d = diagOf(src);
  assert.equal(d.code, 'not-lowerable');
  assert.equal(src.slice(d.span.start, d.span.end), 'noise(1000m, 10m, 4, 1) * cone(0m, 0m, 50m, 100m)');
  assert.equal(d.span.line, 1);
  const t = 'object { output height: Field = sum([noise(1000m, 10m, 4, 1), "grass"]) }';
  const e = diagOf(t);
  assert.equal(e.code, 'not-lowerable');
  assert.equal(t.slice(e.span.start, e.span.end), '[noise(1000m, 10m, 4, 1), "grass"]');
  assert.equal(diagOf('object { output height: Field = 5m }').code, 'not-lowerable');
  assert.equal(diagOf('object { part p = object { output height: Field = object } }').code, 'not-lowerable'); // checked through parts
});
test('a native refuses the wrong unit at the argument', () => {
  const src = 'object { output height: Field = cone(0m, 0m, 50, 100m) }';
  const d = diagOf(src);
  assert.equal(d.code, 'dimension-mismatch');
  assert.equal(src.slice(d.span.start, d.span.end), '50');
});
test('round2.form is round 1 ground: a constant changes the value and not the shape; a new pin changes neither shape', () => {
  const a = world(source, { hillAmp: 60, hillScale: 5000, peak: 900 });
  const b = world(source, { hillAmp: 60, hillScale: 5000, peak: 1200 });
  assert.equal(shapeHash(a), shapeHash(b));
  assert.notEqual(valueHash(a), valueHash(b));
  // the peak of the first cone, by hand: 900 at (7000,-1500) plus hills of at most 2 * 60
  const at = evalField(a, [7000, -1500]);
  assert.ok(at > 840 && at < 960, String(at));
  const withPin = groundOf(
    evaluate(
      'object { output height: Field = sum([noise(5000m, 60m, 18, 3), cone(7000m, -1500m, 900m, 6000m), cone(4000m, 3000m, 300m, 2500m), cone(-3000m, -2000m, 450m, 3500m), cone(1m, 1m, 5m, 50m)]) }',
    ),
  );
  assert.equal(shapeHash(a), shapeHash(withPin));
});
