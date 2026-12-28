// The movement library: what is committed stands on our body, and the body gets to it (meta/design/movement-library.md).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { checkedPoses, poseOf, traveller } from '../scripts/movement/library.ts';
import { pointsOf } from '../scripts/movement/points.ts';
import { retargeter } from '../scripts/movement/retarget.ts';
import { body } from '../scripts/movement/rig.ts';
import { between, shaper } from '../scripts/movement/shape.ts';
import { checked } from '../scripts/movement/take.ts';
import { harmonicsAt, harmonicsIn } from '../scripts/movement/variation.ts';
import { fk } from '../src/arising/body.ts';

const folder = new URL('../scripts/movement/library/', import.meta.url);
const read = (name) => JSON.parse(fs.readFileSync(new URL(name, folder), 'utf8'));
const files = fs
  .readdirSync(folder)
  .filter((name) => name.startsWith('poses'))
  .sort();
const poses = files.flatMap((name) => read(name).poses);
const shape = shaper(body);

test('every pose of the library stands on the floor, and says where it comes from', () => {
  for (const name of files) checkedPoses(read(name), name);
  assert.equal(
    new Set(files.flatMap((name) => read(name).poses.map((pose) => `${name} ${pose.name}`))).size,
    poses.length,
  );
  for (const pose of poses) {
    const low = Math.min(...fk(body, poseOf(body, pose)).wp.map((at) => at[1]));
    assert.ok(low > 0.005 && low < 0.1, `${pose.name}: its lowest bone is ${low.toFixed(3)} m over the floor`);
  }
});
test('poses that do not say what they were made from are refused', () => {
  const whole = read('poses.json');
  const one = whole.poses[0];
  const of = (pose, from = whole.from) => ({ ...whole, from, poses: [pose] });
  assert.ok(checkedPoses(of(one), 'one'));
  assert.throws(() => checkedPoses({ ...whole, format: 'poses 1' }, 'one'), /poses 1/);
  assert.throws(() => checkedPoses(of(one, []), 'one'), /Nothing says where/);
  assert.throws(() => checkedPoses(of({ ...one, takes: undefined }), 'one'), /its takes or its page/);
  assert.throws(() => checkedPoses(of({ ...one, holds: one.holds + 1 }), 'one'), /holds/);
});
test('the other side of a pose has each hand and foot as high as the other one was', () => {
  for (const pose of poses) {
    const [a, b] = [poseOf(body, pose), poseOf(body, pose, true)].map((made) => pointsOf(body, fk(body, made)));
    for (const name of ['wrist', 'ankle', 'knee', 'elbow'])
      assert.ok(Math.abs(a[`${name}.L`][1] - b[`${name}.R`][1]) < 0.03, `${pose.name}: ${name}`);
  }
});
test('the body gets to a pose from another, over the floor and without a jump', () => {
  const travel = traveller(body, read('rules.json'), poses, read('links.json'));
  let now = poseOf(body, poses[0]);
  for (let k = 1; k <= 4; k++) {
    const entry = (k * 211) % poses.length;
    const trip = travel.to(now, entry, k % 2 === 0);
    assert.ok(trip.seconds > 0.2 && trip.seconds < 20);
    let last = null;
    for (let t = 0; t < trip.seconds + 1 / 30; t += 1 / 30) {
      now = trip.at(Math.min(t, trip.seconds));
      const { wp } = fk(body, now);
      assert.ok(
        Math.min(...wp.map((at) => at[1])) > 0.005,
        `${poses[entry].name}: under the floor at ${t.toFixed(2)} s`,
      );
      if (last) {
        const far = Math.max(
          ...wp.map((at, i) => Math.hypot(at[0] - last[i][0], at[1] - last[i][1], at[2] - last[i][2])),
        );
        assert.ok(far < 0.4, `${poses[entry].name}: a bone jumps ${far.toFixed(2)} m at ${t.toFixed(2)} s`);
      }
      last = wp;
    }
    const there = shape(fk(body, now));
    assert.ok(between(there, shape(fk(body, poseOf(body, poses[entry], k % 2 === 0)))) < 1, poses[entry].name);
  }
});
test('a seed draws a way of its own, the same each time, between the same poses', () => {
  const travel = traveller(body, read('rules.json'), poses, read('links.json'));
  const from = poseOf(body, poses[0]);
  const far = (a, b) => between(shape(fk(body, a)), shape(fk(body, b)));
  const [usual, one, again, other] = [undefined, 1, 1, 2].map((seed) => travel.to(from, 211, false, seed));
  assert.deepEqual(one.by, usual.by);
  assert.equal(one.seconds, again.seconds);
  assert.notEqual(one.seconds, other.seconds);
  const half = (trip) => trip.at(trip.seconds / 2);
  assert.deepEqual(half(one), half(again));
  assert.ok(far(half(one), half(other)) > 0.5);
  for (const trip of [one, other]) {
    assert.ok(far(trip.at(0), from) < 0.01);
    assert.ok(far(trip.at(trip.seconds), usual.at(usual.seconds)) < 1);
  }
});
test('a drift at the end of a move is not learned as waves, and a wave is learned as itself', () => {
  const seen = (stray) => harmonicsIn(Array.from({ length: 21 }, (_, i) => stray(i / 20)));
  for (const size of seen((x) => x * (1 - x) ** 2)) assert.ok(Math.abs(size) < 1e-6);
  seen((x) => harmonicsAt(x)[2]).forEach((size, k) => {
    assert.ok(Math.abs(size - (k === 2 ? 1 : 0)) < 1e-6);
  });
});
test('the points of our own body put it back in the pose they are of', () => {
  const retarget = retargeter(body);
  const sk = fk(body, poseOf(body, poses[0]));
  const made = fk(body, retarget(pointsOf(body, sk)).pose);
  assert.ok(between(shape(made), shape(sk)) < 6);
});
test('a take that is not whole is refused, and says what is wrong', () => {
  const take = {
    ...{ format: 'take 1', name: 'one', person: 'one', says: '', sizes: 'measured', worked: [], points: ['head'] },
    source: { url: 'a', licence: 'b', credit: 'c', sha256: '0'.repeat(64) },
    ...{ times: [0, 1], frames: [[[0, 1, 0]], [[0, 1, 0]]] },
  };
  assert.equal(checked(take), take);
  assert.throws(() => checked({ ...take, source: { ...take.source, licence: '' } }), /licence/);
  assert.throws(() => checked({ ...take, times: [1, 0] }), /time/);
  assert.throws(() => checked({ ...take, frames: [[[0, 1, 0]]] }), /frame/);
});
