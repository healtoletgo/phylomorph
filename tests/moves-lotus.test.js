import { test } from 'node:test';
import { closes } from './moves.js';

test('a round from lotus never jumps, and is where it began after each time round', () => {
  closes(['lotus', 'reach', 'dog', 'warrior', 'triangle']);
});
