import assert from 'node:assert/strict';
import { test } from 'node:test';
import { message, messages, waitFor } from '../src/arising/messages.js';

test('the same message again counts instead of adding a row', () => {
  message('probe');
  message('probe');
  assert.deepEqual(
    messages.filter((m) => m.key === 'probe').map((m) => m.label),
    ['probe ×2'],
  );
});

test('slow work is named after a second and given up on at its limit, by seconds the page was awake', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const before = messages.length;
  let failed = '';
  const waiting = waitFor('a thing', new Promise(() => {}), 3).catch((error) => {
    failed = error.message;
  });
  t.mock.timers.tick(1000);
  assert.equal(messages.at(-1).label, 'Still waiting for a thing.');
  assert.equal(messages.length, before + 1);
  t.mock.timers.tick(1000);
  await Promise.resolve();
  assert.equal(failed, '');
  t.mock.timers.tick(1000);
  await waiting;
  assert.equal(failed, 'Timed out waiting for a thing after 3 s. Reload the scene.');
});

test('work that ends in time is handed on, and leaves no timer', async () => {
  assert.equal(await waitFor('a thing', Promise.resolve(7)), 7);
});
