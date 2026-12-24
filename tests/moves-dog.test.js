import { test } from 'node:test';
import { closes } from './moves.js';

test('a round with a pose twice never jumps, and is where it began after each time round', () => {
  closes(['dog', 'dog', 'standing', 'lotus', 'standing']);
});
