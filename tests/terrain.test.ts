// The world's number: each part's stream is its own; the land's form is a function of the land's stream alone.
import assert from 'node:assert/strict';
import test from 'node:test';
import { numberOf, setOverride, setWorld } from '../src/ink/number.ts';
import { landStream } from '../src/phylomorph/terrain.ts';

test('the same world gives the same land stream; another world another', () => {
  setWorld(3);
  const a = landStream();
  setWorld(3);
  assert.equal(landStream(), a);
  setWorld(4);
  assert.notEqual(landStream(), a);
  setWorld(0);
});

test('changing the land term does not change the weather number', () => {
  setWorld(7);
  const w = numberOf('weather')();
  setOverride('land', 99);
  assert.equal(numberOf('weather')(), w);
  assert.notEqual(numberOf('land')(), numberOf('weather')());
  setOverride('land', null);
  assert.equal(numberOf('weather')(), w);
  setOverride('weather', 5);
  assert.notEqual(numberOf('weather')(), w);
  setOverride('weather', null);
  assert.equal(numberOf('weather')(), w);
  setWorld(0);
});
