// say(): one plain phrase per op, from the step's values (its defaults when it holds none); a test that is off is left out.
import assert from 'node:assert/strict';
import test from 'node:test';
import { blank, isOp, OPS, type Step, say, sayLands } from '../src/phylomorph/terrain/language.ts';

const ids = Object.keys(OPS).filter(isOp);

test('say: every op has a phrase at its defaults, which begins with its name', () => {
  for (const id of ids) {
    const phrase = say(blank(id));
    const name = OPS[id].name;
    assert.ok(phrase.toLowerCase().startsWith(name), `${id}: "${phrase}" should begin with "${name}"`);
    assert.ok(!/undefined|NaN|\[object/.test(phrase), `${id}: "${phrase}" holds a broken value`);
  }
});

test('say: values in words, with units, ranges and a true minus', () => {
  assert.equal(say({ op: 'flat', level: -9 }), 'Flat at −9 m');
  assert.equal(say({ op: 'blur', radius: 8 }), 'Blur 8 m');
  assert.equal(
    say({ op: 'cone', distance: 0, angle: 270, radius: 40, height: 9 }),
    'Cone 40 m radius, 9 m high, 0 m out at 270°',
  );
  assert.equal(
    say({ op: 'cone', distance: [150, 210], angle: [0, 360], radius: 300, height: [0.4, 1] }),
    'Cone 300 m radius, 0.4–1 m high, 150–210 m out at 0–360°',
  );
});

test('say: a union names its lands and how it joins them', () => {
  const lands = Array.from({ length: 15 }, () => [{ op: 'flat' }] as Step[]);
  assert.equal(say({ op: 'union', how: 'max', with: lands }), 'Union of 15 lands, highest wins');
  assert.equal(say({ op: 'union', how: 'sum', with: [[{ op: 'flat' }]] }), 'Union of 1 lands, added');
});

test('say: a replace leaves out a test that is off', () => {
  assert.equal(say({ op: 'replace', slope: 30, height: 400 }), 'Replace where steeper than 30° or above 400 m');
  assert.equal(say({ op: 'replace', slope: 90, height: 2300 }), 'Replace where above 2300 m');
  assert.equal(say({ op: 'replace', slope: 30, height: 8000 }), 'Replace where steeper than 30°');
  assert.equal(say({ op: 'replace', slope: 90, height: 8000 }), 'Replace nowhere (both tests off)');
  assert.equal(say({ op: 'replace', slope: 90, height: -4000, how: 'sum' }), 'Replace where above −4000 m, added');
});

test('sayLands: cones across lands become spans', () => {
  const cone = (distance: number, height: number): Step[] => [{ op: 'cone', distance, angle: 0, radius: 40, height }];
  assert.equal(sayLands([cone(0, 9), cone(1000, 105), cone(90, 1.7)]), '3 lands: cones, 0–1000 m out, 1.7–105 m high');
  assert.equal(sayLands([[{ op: 'flat' }], cone(0, 9)]), '2 lands: flat, cone');
});
