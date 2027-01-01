// What a page is given of the packs is made or learned: no way that is one recorded person's leaves this machine.
import assert from 'node:assert/strict';
import test from 'node:test';
import { published } from '../scripts/movement/pack-files.ts';
import { packFor } from '../src/arising/packed.ts';

test('a link is published without the ways that people were recorded going, and refused if it has no other', () => {
  const [made, theirs] = [
    { model: 'a model', seconds: 1 },
    { people: 1, seconds: 2 },
  ];
  assert.deepEqual(published({ from: 'A', to: 'B', ways: [theirs, made] }).ways, [made]);
  assert.throws(() => published({ from: 'A', to: 'B', ways: [theirs] }), /From A to B there are only recorded ways/);
});
test('the smallest pack with the poses is brought, and a pose that none has is told with names like it', () => {
  const listed = [
    { name: 'Core', file: 'core', poses: ['Lotus', 'Staff'] },
    { name: 'More', file: 'more', poses: ['Lotus', 'Staff', 'Boat'] },
  ];
  assert.equal(packFor(['Staff', 'Lotus, other side'], listed).name, 'Core');
  assert.equal(packFor(['Staff', 'Boat'], listed).name, 'More');
  assert.throws(() => packFor(['lotuss'], listed), /No pack has the pose "lotuss". Poses with names like it: Lotus/);
});
