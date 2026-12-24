import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTime } from '../src/arising/time.js';

test('a time goes on with its clock, stands while it is paused, and never goes back', () => {
  let at = 100;
  const time = createTime(() => at);
  at = 105;
  assert.equal(time.now(), 5);
  time.pause();
  at = 200;
  assert.equal(time.now(), 5);
  time.pause();
  at = 300;
  time.resume();
  assert.equal(time.now(), 5);
  at = 301;
  assert.equal(time.now(), 6);
  time.resume();
  at = 50; // held at an earlier time, for a measurement
  assert.equal(time.now(), 6);
  at = 51;
  assert.equal(time.now(), 7);
});
