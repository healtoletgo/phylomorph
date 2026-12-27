// A motion as it is kept: what is played is what was solved, all the way round (meta/design/grounded.md).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readBody } from '../src/arising/body.ts';
import { movesOf } from '../src/arising/moves.ts';
import { bake, bodySum, played } from '../src/arising/playback.ts';
import { settled } from '../src/arising/settles.ts';

const file = readFileSync('scripts/phylomorph-body/body.bin');
const body = settled(readBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer));
const poses = ['standing', 'tree'];
const solved = movesOf(body, { ...body.skin, fit: () => undefined }, poses, 1);
const frame = { rest: body.rest, parents: body.h.parents };
const made = { key: 'a test', x: 0, z: 0, facing: 0, round: poses, body: bodySum(body.rest), ground: [] };
const whole = bake(frame, solved, made);
type Moves = { at: (t: number) => { bones: { wp: ArrayLike<number>[] } } };
/** the furthest any joint is in one from where it is in the other, metres */
const apart = (a: Moves, t: number, b: Moves, u: number): number => {
  const [p, q] = [a.at(t).bones.wp, b.at(u).bones.wp];
  return Math.max(...p.map((at, i) => Math.hypot(...[0, 1, 2].map((k) => (at[k] as number) - (q[i]?.[k] as number)))));
};

test('a kept motion is the solved one within 1 cm, at any time and any time round', () => {
  const moves = played(frame, whole);
  for (let t = 0; t < solved.long; t += 0.37) assert.ok(apart(moves, t, solved, t) < 0.01, `${t} s`);
  assert.ok(apart(moves, 0.5, moves, 0.5 + 1000 * solved.long) < 1e-3);
  assert.ok(apart(moves, solved.long - 1e-4, moves, 0) < 0.01);
});
test('the pose one opens in is where the whole motion begins', () => {
  const opens = played(frame, bake(frame, solved, made, true));
  assert.ok(apart(opens, 0, played(frame, whole), 0) < 0.01);
  assert.equal(opens.made.key, 'a test');
});
test('a motion that is cut off is refused', () => {
  assert.throws(() => played(frame, whole.slice(0, whole.length - 8)), /Run npm run arising/);
});
