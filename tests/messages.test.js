import assert from 'node:assert/strict';
import { test } from 'node:test';
import { message, messages } from '../src/arising/messages.js';

test('the same message again counts instead of adding a row', () => {
  message('probe');
  message('probe');
  assert.deepEqual(
    messages.filter((m) => m.key === 'probe').map((m) => m.label),
    ['probe ×2'],
  );
});
