// Colours that are worked with, a place along a range, and what a matter says of itself (src/language/colour.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DiagError } from '../src/language/diagnostics.ts';
import { evaluate, read, type Value } from '../src/language/eval.ts';

const span = { start: 0, end: 0, line: 1, col: 1 };
const given = (what: string): Value => {
  const scene = evaluate(`let a = color(0.5, 0.1, 140°, 1)
    let b = color(0.7, 0.1, 40°, 1)
    let between = (a, b, f) => a + (b - a) * f
    let leaf = matter { color = a..b; transmission = 0.2..0.4 }
    object { output out: List = [${what}] }`);
  const out = read(scene, 'out', span);
  return out.t === 'list' ? (out.items[0] as Value) : assert.fail('no list');
};
const near = (one: string, other: string): void => {
  const [x, y] = [one, other].map((what) => {
    const v = given(what);
    return v.t === 'color' ? v.of.map((n) => n.v) : v.t === 'num' ? [v.v] : assert.fail(`${what} is a ${v.t}`);
  }) as [number[], number[]];
  for (const [i, n] of x.entries())
    assert.ok(Math.abs(n - (y[i] as number)) < 1e-6, `${one} is ${x}, ${other} is ${y}`);
};
const refused = (what: string, says: RegExp): void =>
  assert.throws(
    () => given(what),
    (e) => e instanceof DiagError && says.test(e.diag.message),
    what,
  );

test('colours add, scale and filter in linear light, and mix as a range does', () => {
  near('a + b - b', 'a');
  near('2 * a / 2', 'a');
  near('between(a, b, 0.3)', 'along(a..b, 0.3)');
  near('a * color(1, 0, 0°, 1)', 'a');
  refused('matter { color = 4 * b }', /more than all of the light/);
  refused('matter { color = a - b }', /less than none of the light/);
  refused('(4 * b)..a', /more than all/);
  refused('a + 1', /needs two numbers/);
});
test('a place along a range, and smoothstep of a number', () => {
  near('along(2..4, 0.25)', '2.5');
  near('along(a, 0.7)', 'a');
  refused('along(2..4, 1.5)', /from 0 to 1/);
  refused('along("x", 0.5)', /range of numbers or of colors/);
  near('smoothstep(1, 3, 2)', '0.5');
  near('smoothstep(1m, 3m, 9m)', '1');
  refused('smoothstep(3, 1, 2)', /hi over lo/);
  refused('smoothstep(1m, 3m, 2)', /plain number/);
});
test('a matter tells its parts', () => {
  near('along(leaf.color, 0)', 'a');
  // (a share of the light is a grey, 0.3 of white)
  near('along(leaf.transmission, 0.5)', 'color(1, 0, 0°, 1) * 0.3');
  near('leaf.roughness', '0.8');
  refused('leaf.shine', /no "shine"/);
  refused('steeper(leaf, leaf, 30°, 0.1).color', /several matters/);
});
