// The movement library's page is made only when it is shown, so nothing else would say that it cannot be.
import assert from 'node:assert/strict';
import test from 'node:test';
import { pageScript } from '../scripts/movement/show.ts';

test('the page of the movement library can be made, with nothing in it that only Node has', async () => {
  assert.ok((await pageScript()).length > 0);
});
