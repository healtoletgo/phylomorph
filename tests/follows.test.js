import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFollowing } from '../src/arising/follows.js';

const rest = (from) => ({ long: 1.5, from, route: false });
const way = (from, long) => ({ long, from, route: true });
const sit = () =>
  createFollowing(
    ['sit', 'stand', 'tree', 'stand'],
    [rest(0), way(0, 4), rest(1), way(1, 2), rest(2), way(2, 2), rest(3), way(3, 6)],
  );

test('a body goes on to the pose it is given, and stays there', () => {
  const body = sit();
  body.go(100);
  assert.ok(Math.abs(body.at() - 1.4) < 1e-9);
  body.take('stand');
  body.go(3);
  assert.ok(Math.abs(body.at() - 4.4) < 1e-9);
  body.go(100);
  assert.ok(Math.abs(body.at() - 6.9) < 1e-9);
  body.take('stand');
  body.go(1);
  assert.ok(Math.abs(body.at() - 6.9) < 1e-9);
});
test('it goes on round to one behind it, and is told of one it has no way to', () => {
  const body = sit();
  body.take('tree');
  body.go(100);
  body.take('sit');
  body.go(2);
  assert.ok(body.at() > 10.4);
  body.go(100);
  assert.ok(Math.abs(body.at() - 1.4) < 1e-9);
  assert.throws(() => body.take('dog'), /no way to the pose "dog".*sit, stand, tree/);
});
test('one far behind goes to where it should be, and not round and round', () => {
  const body = sit();
  for (let i = 0; i < 9; i++) for (const pose of ['stand', 'tree', 'stand', 'sit']) body.take(pose);
  body.go(30);
  assert.ok(Math.abs(body.at() - 1.4) < 1e-9);
  body.take('stand');
  body.go(1);
  assert.ok(Math.abs(body.at() - 2.4) < 1e-9);
});
