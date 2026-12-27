import assert from 'node:assert/strict';
import { test } from 'node:test';
import { along, looped, nearest, withOne } from '../src/arising/view-loop.js';

const view = (name, pan, tilt = 0, fov = 40) => ({ name, pan, tilt, fov });
const names = (loop) => loop.map(({ name }) => name).join(' ');

test('the views are one loop to the right, whatever order they are written in', () => {
  const written = [view('north', 5), view('west', 270), view('up', 8, 40), view('east', 90), view('south', 180)];
  assert.equal(names(looped(written)), 'north up east south west');
  assert.equal(names(withOne(looped(written), { ...view('Sun', 130, 20), body: 0 })), 'north up east Sun south west');
  assert.equal(nearest(looped(written), view('', 350)), 0);
});

test('between the last and the first the eye goes on by the shorter way', () => {
  const loop = looped([view('a', 10, 0, 20), view('b', 120), view('c', 330, 10, 80)]);
  assert.deepEqual(along(loop, 2.5), { pan: 350, tilt: 5, fov: 40 });
  assert.equal(along(loop, -0.5).pan, 350);
  assert.equal(looped([view('only', 10)]).length, 1);
});
