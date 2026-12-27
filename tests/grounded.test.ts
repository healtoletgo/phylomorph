// The grounding rules that hold on any ground, or are about what is refused or said (meta/design/grounded.md).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { type Stance, stanceOf } from '../src/arising/bearing.ts';
import { atAge, readBody } from '../src/arising/body.ts';
import { movesOf } from '../src/arising/moves.ts';
import { settled } from '../src/arising/settles.ts';
import { bearing, held, stood } from './grounded.ts';

const HOLD = 2;
const OFF = 0.01;
const LOOP =
  'lotus standing reach fold plank cobra dog fold reach standing tree warrior triangle warrior standing'.split(' ');
const file = readFileSync('scripts/phylomorph-body/body.bin');
const raw = settled(readBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer));
const body = atAge(raw, 45);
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

test('hands that lie on the knees go where the knees go, on any ground and at any age', () => {
  const tilted = (_: number, z: number) => Math.tan((20 * Math.PI) / 180) * z;
  for (const years of [6, 25, 45, 90])
    for (const surface of [() => 0, tilted]) {
      const one = atAge(raw, years);
      const moves = movesOf(
        one,
        { ...one.skin, fit: (pose) => one.fits.skin.get(pose) },
        ['lotus'],
        HOLD,
        undefined,
        surface,
      );
      assert.deepEqual(
        moves.floating.filter(({ bearer }) => bearer.startsWith('hand')),
        [],
      );
      const { wp } = moves.at(0).bones;
      const at = (bone: string) => wp[one.h.bones.indexOf(bone)] as number[];
      for (const side of ['L', 'R']) {
        const [knee, hip, wrist] = [`lowerleg01.${side}`, `upperleg01.${side}`, `wrist.${side}`].map(at) as [
          number[],
          number[],
          number[],
        ];
        // how far the wrist is from the nearest place on the thigh
        const along = hip.map((x, k) => x - (knee[k] as number));
        const share =
          along.reduce((sum, x, k) => sum + x * ((wrist[k] as number) - (knee[k] as number)), 0) /
          along.reduce((sum, x) => sum + x * x, 0);
        const near = Math.min(Math.max(share, 0), 1);
        const off = Math.hypot(...wrist.map((x, k) => x - (knee[k] as number) - near * (along[k] as number)));
        assert.ok(
          off < 0.14 && near < 0.6,
          `${years} years: ${side} is ${off.toFixed(3)} m off the thigh, ${near.toFixed(2)} up it`,
        );
      }
    }
});

test('they sit down and stand up without turning round', () => {
  const moves = movesOf(body, flesh, ['lotus', 'standing'], HOLD);
  const facing = (t: number): number => {
    const [x, y, z, w] = moves.at(t).bones.wq[0] as [number, number, number, number];
    return (Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)) * 180) / Math.PI;
  };
  const first = facing(0);
  for (let t = 0; t < moves.long; t += 0.1) {
    const turned = Math.abs(((facing(t) - first + 540) % 360) - 180);
    assert.ok(turned < 6, `turned ${turned.toFixed(1)} degrees at ${t.toFixed(1)} s`);
  }
});
