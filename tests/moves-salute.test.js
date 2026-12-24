import { test } from 'node:test';
import { closes } from './moves.js';

test('a salute to the sun never jumps, and is where it began after each time round', () => {
  closes(['standing', 'reach', 'fold', 'plank', 'cobra', 'dog', 'fold', 'reach', 'standing', 'tree', 'warrior']);
});
