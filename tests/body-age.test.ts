// The body at an age: MakeHuman's own age shapes, baked into docs/phylomorph/body.bin (scripts/phylomorph-body.ts).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { atAge, type Body, fk, poseOf, readBody } from '../src/phylomorph/body.ts';

const file = readFileSync(new URL('../docs/phylomorph/body.bin', import.meta.url));
const body = readBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);

/** the right hand's reach: the diagonal of the box about the skin points that its bones move most */
const handSize = (b: Body): number => {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < b.skin.size.length; i++) {
    let best = 0;
    for (let c = 1; c < 4; c++) if ((b.skin.skinW[i * 4 + c] ?? 0) > (b.skin.skinW[i * 4 + best] ?? 0)) best = c;
    if (!/^(hand|metacarpal|finger|thumb)\S*\.R$/.test(b.h.bones[b.skin.skinI[i * 4 + best] ?? 0] ?? '')) continue;
    for (let c = 0; c < 3; c++) {
      lo[c] = Math.min(lo[c] ?? 0, b.skin.pos[i * 3 + c] ?? 0);
      hi[c] = Math.max(hi[c] ?? 0, b.skin.pos[i * 3 + c] ?? 0);
    }
  }
  return Math.hypot(...hi.map((v, c) => v - (lo[c] ?? 0)));
};

test('the body at its own age is the body itself, positions identical', () => {
  const same = atAge(body, body.years);
  assert.equal(same, body);
  assert.deepEqual(Array.from(same.skin.pos), Array.from(body.skin.pos));
  assert.deepEqual(Array.from(same.rest), Array.from(body.rest));
});

test('ages are baked from the baby to the old', () => {
  const years = body.ages.map((a) => a.years);
  assert.equal(Math.min(...years), 1);
  assert.equal(Math.max(...years), 90);
});

test('a baby has a smaller hand than the adult, and a child lies between', () => {
  const [baby, child, adult] = [handSize(atAge(body, 1)), handSize(atAge(body, 11)), handSize(body)];
  assert.ok(baby < child && child < adult, `${baby} ${child} ${adult}`);
  assert.ok(baby < adult * 0.6, `a baby's hand is ${baby} m, an adult's ${adult} m`);
  assert.ok(atAge(body, 1).height < body.height * 0.5);
});

test('between baked ages the body changes steadily, joints with the skin', () => {
  let last = 0;
  for (const y of [1, 2, 3, 4.5, 6, 8, 11, 14, 16, 20, 25]) {
    const b = atAge(body, y);
    const s = handSize(b);
    assert.ok(s >= last, `the hand shrinks at ${y}`);
    last = s;
    const e =
      (b.rest[b.h.bones.indexOf('wrist.R') * 3 + 1] ?? 0) - (b.rest[b.h.bones.indexOf('upperarm01.R') * 3 + 1] ?? 0);
    assert.ok(Number.isFinite(e) && e <= 0, 'the wrist hangs below the shoulder');
  }
});

test('every pose plays at any age', () => {
  for (const y of [1, 11, 60]) {
    const b = atAge(body, y);
    const sk = fk(b, poseOf(b, { kind: 'pose', key: 'lotus' }, 0));
    const hand = sk.wp[b.h.bones.indexOf('finger3-1.R')] ?? [0, 0, 0];
    const floor = Math.min(...sk.wp.map((p) => p[1]));
    assert.ok(hand[1] > floor && hand[1] < b.height + 0.2, `the seated hand is off the floor at ${y}`);
  }
});
