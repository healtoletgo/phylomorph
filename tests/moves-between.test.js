import { test } from 'node:test';
import { checked } from './moves.js';

test('and with another pose between them they can', () => {
  checked('lotus', 'standing', 'dog', 'standing');
});
