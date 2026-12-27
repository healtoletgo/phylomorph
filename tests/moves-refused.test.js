import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checked } from './moves.js';

test('poses that cannot follow each other without a jump are refused by name', () => {
  assert.throws(
    () => checked('lotus', 'dog', 'standing'),
    /from "lotus" to "dog" a joint jumps .*Write another pose between/,
  );
});
