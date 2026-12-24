// The grounding rules that hold on any ground, or are about what is refused or said (meta/design/grounded.md).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { type Stance, stanceOf } from '../src/arising/bearing.ts';
import { movesOf } from '../src/arising/moves.ts';
import { atAge, readBody } from '../src/phylomorph/body.ts';
import { bearing, held, stood } from './grounded.ts';

const HOLD = 2;
const OFF = 0.01;
const LOOP = 'lotus standing reach fold plank cobra dog fold reach standing tree warrior triangle'.split(' ');
const file = readFileSync('scripts/phylomorph-body/body.bin');
const body = atAge(readBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer), 45);
const flesh = { ...body.skin, fit: (pose: string) => body.fits.skin.get(pose) };

test('a knee that bears brings the body down to it', () => {
  const stance: Stance = { bears: ['knee.L', 'knee.R', 'palm.L', 'palm.R'] };
  stood('plank', stance, () =>
    assert.deepEqual(
      bearing(
        'plank',
        held('plank', () => 0),
        OFF,
        'held',
      ),
      [],
    ),
  );
});

test('a pose that would float is refused by name', () => {
  assert.throws(() => stanceOf('seated'), /"seated".*bears.*hovers/s);
  for (const stance of [{ bears: [] }, { hovers: -0.1 }, { hovers: Number.NaN }])
    stood('tree', stance, () => assert.throws(() => stanceOf('tree'), /"tree".*Write \{ bears/s));
});

test('what a held pose cannot reach is said, and on level ground nothing is', () => {
  assert.deepEqual(movesOf(body, flesh, LOOP, HOLD).floating, []);
  const steep = movesOf(body, flesh, ['dog'], HOLD, undefined, (_, z) => Math.tan((40 * Math.PI) / 180) * z);
  assert.ok(steep.floating.some(({ pose, bearer, gap }) => pose === 'dog' && bearer.startsWith('ball') && gap > 0.05));
});
